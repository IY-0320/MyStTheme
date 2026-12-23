// 확장 업데이트 확인 미루기 (core/update-later.js), with short waits put in by the test and made-up answers.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/later2.cjs
const { chromium } = require('playwright');
const { S22U } = require('./device.cjs');
const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const SHOT_DIR = process.env.SHOT_DIR || '.';
let failed = 0;
const check = (label, ok, extra = '') => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`); if (!ok) failed++; };
const COUNT = 7;

const MODULES = require('fs').readdirSync(require('path').join(__dirname, '..', 'modules'));

async function open(browser, { on = true, first = 2000, modules = false } = {}) {
    const context = await browser.newContext({ ...S22U });
    const page = await context.newPage();
    const s = { page, context, asks: [], ready: 0, now: 0, most: 0, errors: [] };
    page.on('pageerror', (e) => s.errors.push(e.message));
    await page.route('**/core/update-later.js*', async (r) => {
        const res = await r.fetch();
        await r.fulfill({ response: res, body: (await res.text()).replace('FIRST_MS = 60000', `FIRST_MS = ${first}`).replace('GAP_MS = 3000', 'GAP_MS = 300').replace('LAST_MS = 10000', 'LAST_MS = 2000') });
    });
    await page.route('**/api/extensions/discover', async (r) => {
        const res = await r.fetch();
        const more = Array.from({ length: COUNT }, (_, i) => ({ type: 'local', name: `third-party/zz-${i}` }));
        await r.fulfill({ response: res, json: [...(await res.json()).filter((x) => !x.name.startsWith('third-party/') || x.name.endsWith('/MyStTheme')), ...more] });
    });
    await page.route('**/third-party/zz-*/manifest.json', (r) => r.fulfill({ json: { display_name: r.request().url().match(/zz-\d/)[0], loading_order: 900, author: 't', version: '1', auto_update: true } }));
    await page.route('**/api/extensions/version', async (r) => {
        s.asks.push({ t: Date.now(), name: r.request().postDataJSON().extensionName });
        s.now++; s.most = Math.max(s.most, s.now);
        await new Promise((x) => setTimeout(x, 200));
        s.now--;
        await r.fulfill({ json: { isUpToDate: !r.request().postData().includes('zz-3'), currentBranchName: 'main', currentCommitHash: 'abcdefg', remoteUrl: '' } }).catch(() => {});
    });
    await page.route('**/api/extensions/update', (r) => r.fulfill({ json: { isUpToDate: true, shortCommitHash: 'abcdefg' } }));
    await page.route('**/api/settings/get', async (r) => {
        const res = await r.fetch(); const json = await res.json(); const d = JSON.parse(json.settings);
        d.extension_settings.notifyUpdates = true;
        (d.extension_settings.MyStTheme ??= {}).updateLater = on;
        if (modules) d.extension_settings.MyStTheme.modules = Object.fromEntries(MODULES.map((id) => [id, { enabled: true }]));
        if (d.accountStorage) delete d.accountStorage.extension_update_nag;
        json.settings = JSON.stringify(d);
        await r.fulfill({ response: res, json });
    });
    await page.route('**/api/settings/save', (r) => r.fulfill({ json: { result: 'ok' } }));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().eventSource.autoFireLastArgs?.has('app_ready'), null, { timeout: 90000 });
    s.ready = Date.now();
    return s;
}
const until = async (page, fn, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await fn()) return true; await page.waitForTimeout(100); } return false; };
const zz = (s) => new Set(s.asks.map((a) => a.name).filter((n) => n.includes('zz-'))).size;

(async () => {
    const browser = await chromium.launch();
    try {
        await Promise.all([
            (async () => {
                const s = await open(browser, { on: false });
                const ok = await until(s.page, () => zz(s) === COUNT);
                check('off: SillyTavern checks right away, several at once', ok && s.asks[0].t < s.ready + 1000 && s.most > 1, `${s.asks[0]?.t - s.ready}ms, ${s.most} at once`);
                await s.context.close();
            })(),
            (async () => {
                const s = await open(browser);
                await s.page.waitForTimeout(1200);
                check('on: nothing is asked while starting', s.asks.length === 0, String(s.asks.length));
                await until(s.page, () => s.asks.length >= 2);
                await s.page.evaluate(() => { document.body.dataset.generating = 'true'; });
                await s.page.waitForTimeout(700);
                const n = s.asks.length;
                await s.page.waitForTimeout(2000);
                check('it waits while an answer is coming in', s.asks.length === n, `${n} → ${s.asks.length}`);
                await s.page.evaluate(() => { delete document.body.dataset.generating; });
                check('then every extension is asked once', await until(s.page, () => zz(s) === COUNT) && new Set(s.asks.map((a) => a.name)).size === s.asks.length, String(s.asks.length));
                check('one at a time', s.most === 1, String(s.most));
                check('SillyTavern still tells about the new version', await until(s.page, () => s.page.evaluate(() => /zz-3/.test(document.querySelector('#toast-container')?.textContent || ''))));
                check('no page errors', !s.errors.length, s.errors.join(' | '));
                await s.context.close();
            })(),
            (async () => {
                const s = await open(browser, { first: 60000 });
                check('held before the manager opens', s.asks.length === 0);
                await s.page.evaluate(() => document.querySelector('#extensions_details').click());
                check('opening the extension manager checks at once', await until(s.page, () => zz(s) === COUNT, 8000), String(zz(s)));
                await s.context.close();
            })(),
        ]);
        {
            const s = await open(browser, { modules: true });
            // MST's modules come on after SillyTavern is ready, without holding it up
            await until(s.page, () => s.page.evaluate(async () => { const { getModuleState } = await import('/scripts/extensions/third-party/MyStTheme/core/loader.js'); const { MODULES } = await import('/scripts/extensions/third-party/MyStTheme/core/registry.js'); return MODULES.every((m) => getModuleState(m.id).status !== 'loading') && !!document.querySelector('#mst-entry'); }));
            const m = await s.page.evaluate(async () => { const l = await import('/scripts/extensions/third-party/MyStTheme/core/loader.js'); const p = await import('/scripts/extensions/third-party/MyStTheme/core/patch.js'); return { on: performance.getEntriesByType('resource').filter((e) => /MyStTheme\/modules\/[^/]+\/index\.js/.test(e.name)).length, wraps: p.listPatches().filter((x) => x.label === 'window.fetch').length, l: !!l }; });
            await s.page.waitForTimeout(800);
            check('with every MST module on nothing is asked while starting either', s.asks.length === 0 && m.on > 20, `${s.asks.length} asked, ${m.on} modules, ${m.wraps} wraps on fetch`);
            check('and every extension is asked afterwards, one at a time', await until(s.page, () => zz(s) === COUNT) && s.most === 1, `${zz(s)}, ${s.most} at once`);
            await s.context.close();
        }
        const s = await open(browser, { first: 60000 });
        await s.page.waitForSelector('#mst-entry [data-action="open"]', { state: 'attached', timeout: 20000 });
        await s.page.evaluate(() => { document.querySelector('#mst-entry [data-action="open"]').click(); document.querySelector('.mst-tab[data-tab="tools"]').click(); document.querySelector('[data-role="later-box"]').open = true; });
        await s.page.waitForSelector('[data-later], [data-role="later"] .mst-hint');
        const box = s.page.locator('[data-role="update-later"]');
        await box.scrollIntoViewIfNeeded();
        const cover = () => s.page.evaluate(() => [...document.querySelectorAll('#preloader, #loader, #mst-loading, dialog[open], .splash-screen')].filter((e) => e.checkVisibility()).map((e) => `${e.tagName}#${e.id}.${e.className}: ${e.textContent.trim().replace(/\s+/g, ' ').slice(0, 80)}`).join(' | '));
        check('no cover is left on the screen', await until(s.page, async () => !(await cover()), 10000), await cover());
        await box.scrollIntoViewIfNeeded();
        await s.page.screenshot({ path: `${SHOT_DIR}/later2.png` });
        check('its text fits', await s.page.evaluate(() => { const n = document.querySelector('[data-role="update-later"]').closest('label'); const e = n.querySelector('small'); return e.getBoundingClientRect().right <= n.getBoundingClientRect().right + 1 && e.scrollWidth <= e.clientWidth + 1; }));
        const was = await box.isChecked();
        await box.tap();
        check('the tick in the tools tab changes the setting', was && await s.page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.updateLater === false));
        await s.context.close();
    } catch (e) { failed++; console.log('FAIL', e.message); }
    await browser.close();
    console.log(failed ? `${failed} failed` : 'all passed');
    process.exit(failed ? 1 : 0);
})();
