// 확장 나중에 켜기 (core/ext-later.js, ui/ext-later.js): made-up extensions are answered by the test itself.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/later1.cjs
const { chromium } = require('playwright');
const { S22U } = require('./device.cjs');
const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const SHOT_DIR = process.env.SHOT_DIR || '.';
let failed = 0;
const check = (label, ok, extra = '') => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`); if (!ok) failed++; };

const FAKE = {
    'zz-slow': { display_name: '느린 확장', loading_order: 200, js: 'index.js', css: 'style.css' },
    'zz-next': { display_name: '다음 확장', loading_order: 201, js: 'index.js' },
    'zz-prompt': { display_name: '프롬프트 확장', loading_order: 202, js: 'index.js', generate_interceptor: 'zzNothing' },
    'zz-hook': { display_name: '훅 확장', loading_order: 203, js: 'index.js', hooks: { activate: 'zzInit' } },
    'zz-broken': { display_name: '깨진 확장', loading_order: 204, js: 'index.js' },
};
const script = (id) => `
    const { eventSource, eventTypes } = SillyTavern.getContext();
    const log = (window.zz ??= []);
    log.push(['${id}', 'run', !!document.getElementById('preloader') || !!document.querySelector('#loader.splash-screen')]);
    export function zzInit() { log.push(['${id}', 'hook']); }
    jQuery(() => {
        for (const e of ['APP_READY', 'SETTINGS_LOADED', 'EXTENSION_SETTINGS_LOADED', 'CHAT_CHANGED', 'CHAT_LOADED']) eventSource.on(eventTypes[e], () => log.push(['${id}', e]));
    });`;

async function open(browser, later) {
    const context = await browser.newContext({ ...S22U });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/extensions/discover', async (route) => {
        const res = await route.fetch();
        const list = await res.json();
        await route.fulfill({ response: res, json: [...list, ...Object.keys(FAKE).map((n) => ({ type: 'local', name: `third-party/${n}` }))] });
    });
    await page.route('**/scripts/extensions/third-party/zz-*/**', async (route) => {
        const [, id, file] = new URL(route.request().url()).pathname.match(/third-party\/(zz-[^/]+)\/(.+)$/);
        if (file === 'manifest.json') return route.fulfill({ json: { author: 't', version: '1', ...FAKE[id] } });
        if (file.endsWith('.css')) return route.fulfill({ contentType: 'text/css', body: ':root { --zz: 1; }' });
        if (id === 'zz-slow') await new Promise((r) => setTimeout(r, 2500));
        if (id === 'zz-broken') return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ contentType: 'text/javascript', body: script(id) });
    });
    await page.route('**/api/settings/get', async (route) => {
        const res = await route.fetch();
        const json = await res.json();
        const s = JSON.parse(json.settings);
        s.extension_settings.MyStTheme ??= {};
        s.extension_settings.MyStTheme.later = later;
        json.settings = JSON.stringify(s);
        await route.fulfill({ response: res, json });
    });
    await page.route('**/api/settings/save', (route) => route.fulfill({ json: { result: 'ok' } }));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().eventSource.autoFireLastArgs?.has('app_ready'), null, { timeout: 90000 });
    return { context, page, errors };
}
const names = (...l) => l.map((n) => `third-party/${n}`);
const marks = (page) => page.evaluate(async () => {
    const b = await import('/scripts/extensions/third-party/MyStTheme/core/boot-mark.js');
    const l = await import('/scripts/extensions/third-party/MyStTheme/core/ext-later.js');
    return { ready: b.bootMarks.appReady, runs: l.laterRuns, zz: window.zz, own: Object.hasOwn(document.body, 'appendChild') && document.body.appendChild !== Node.prototype.appendChild };
});
const of = (m, id) => m.zz.filter((x) => x[0] === id).map((x) => x[1]);

async function plain(browser) {
    console.log('nothing chosen');
    const { context, page } = await open(browser, []);
    await page.waitForTimeout(1500);
    const m = await marks(page);
    check('every extension starts before the first screen', ['zz-slow', 'zz-next', 'zz-prompt', 'zz-hook'].every((id) => m.zz.some((x) => x[0] === id && x[1] === 'run' && x[2])), JSON.stringify(m.zz.filter((x) => x[1] === 'run')));
    check('nothing is wrapped or put off', !m.own && !m.runs.length);
    await context.close();
    return m;
}

async function chosen(browser, base) {
    console.log('chosen');
    const { context, page, errors } = await open(browser, names('zz-slow', 'zz-prompt', 'zz-hook', 'zz-broken', 'MyStTheme'));
    for (let i = 0; i < 100; i++) { const r = (await marks(page)).runs; if (r.length === 2 && r.every((x) => x.end)) break; await page.waitForTimeout(200); }
    await page.waitForTimeout(800);
    let m = await marks(page);
    check('the slow one no longer holds the start', m.runs[0].name.endsWith('zz-slow') && m.runs[0].start > m.ready, `ready ${Math.round(m.ready)}ms, before ${Math.round(base.ready)}ms`);
    check('it runs once, after the first screen', of(m, 'zz-slow').filter((x) => x === 'run').length === 1 && m.zz.find((x) => x[0] === 'zz-slow')[2] === false);
    check('it hears APP_READY once', of(m, 'zz-slow').filter((x) => x === 'APP_READY').length === 1);
    check('it hears the start events it missed, once each', ['SETTINGS_LOADED', 'EXTENSION_SETTINGS_LOADED'].every((e) => of(m, 'zz-slow').filter((x) => x === e).length === 1), of(m, 'zz-slow').join(','));
    check('the others hear them once, as before', JSON.stringify(of(m, 'zz-next')) === JSON.stringify(of(base, 'zz-next')), `${of(m, 'zz-next')} / ${of(base, 'zz-next')}`);
    check('no chat open: no chat event is made up', !m.zz.some((x) => x[0] === 'zz-slow' && x[1].startsWith('CHAT')) || base.zz.some((x) => x[1].startsWith('CHAT')));
    check('extensions that change prompts or have a start hook are never put off', ['zz-prompt', 'zz-hook'].every((id) => m.zz.find((x) => x[0] === id && x[1] === 'run')?.[2]) && of(m, 'zz-hook').filter((x) => x === 'hook').length === 1);
    check('a broken one does not stop the rest', m.runs[1].name.endsWith('zz-broken') && m.runs[1].failed);
    check('its style sheet is there', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--zz').trim() === '1'));
    check('the wraps are gone afterwards', !m.own);
    // a chat opened later is heard normally
    await page.evaluate(() => SillyTavern.getContext().eventSource.emit('chat_id_changed', 'x'));
    m = await marks(page);
    check('later chats are heard once', of(m, 'zz-slow').filter((x) => x === 'CHAT_CHANGED').length === of(m, 'zz-next').filter((x) => x === 'CHAT_CHANGED').length - of(base, 'zz-next').filter((x) => x === 'CHAT_CHANGED').length);

    console.log('the list in the tools tab');
    await page.evaluate(() => { document.querySelector('#mst-entry [data-action="open"]').click(); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { document.querySelector('.mst-tab[data-tab="tools"]')?.click(); const d = document.querySelector('[data-role="later-box"]'); d.open = true; });
    await page.waitForSelector('.mst-later-row');
    const row = (n) => page.locator(`[data-later="third-party/${n}"]`);
    check('chosen ones are ticked', await row('zz-slow').isChecked() && !(await row('zz-next').isChecked()));
    check('ones that cannot wait are locked and say why', await row('zz-prompt').isDisabled() && await row('zz-hook').isDisabled() && /못 미뤄요/.test(await page.locator('.mst-later-row[data-off]').first().innerText()));
    check('MST itself is not in the list', await row('MyStTheme').count() === 0);
    await row('zz-next').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOT_DIR}/later1.png` });
    await row('zz-next').tap();
    await row('zz-slow').tap();
    const saved = await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.later);
    check('ticking changes the setting', saved.includes('third-party/zz-next') && !saved.includes('third-party/zz-slow'), saved.join());
    const over = await page.evaluate(() => { const b = document.querySelector('[data-role="later"]'); return b.scrollWidth - b.clientWidth; });
    check('the list fits the phone', over <= 0, String(over));
    await page.evaluate(() => document.querySelector('[data-action="boot-time"]').click());
    await page.waitForFunction(() => /화면이 뜬 뒤에 켠 확장/.test(document.querySelector('[data-role="speed"]').value), null, { timeout: 10000 }).then(() => check('the start report lists them', true)).catch(async () => check('the start report lists them', false, (await page.evaluate(() => document.querySelector('[data-role="speed"]').value)).slice(0, 1500)));
    check('no page errors', !errors.length, errors.join(' | ').slice(0, 300));
    await context.close();
}

async function safeMode(browser) {
    console.log('safe mode');
    const context = await browser.newContext({ ...S22U });
    const page = await context.newPage();
    await page.goto(`${ST_URL}?mst-safe`);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().eventSource.autoFireLastArgs?.has('app_ready'), null, { timeout: 90000 });
    check('nothing is put off in safe mode', await page.evaluate(async () => !(await import('/scripts/extensions/third-party/MyStTheme/core/ext-later.js')).laterRuns.length && !Object.hasOwn(document.body, 'appendChild')));
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    try {
        const base = await plain(browser);
        await chosen(browser, base);
        await safeMode(browser);
    } catch (e) { failed++; console.log('FAIL', e.message); }
    await browser.close();
    console.log(failed ? `${failed} failed` : 'all passed');
    process.exit(failed ? 1 : 0);
})();
