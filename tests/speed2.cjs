// Speed module checks, part 2 (bg-shrink, mobile-input, chat-guard, request-diet).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/speed2.cjs
// Needs: Seraphina, the chat made by tests/speed.cjs ("mst-longtest"),
// and a large background data/default-user/backgrounds/mst-big.png (e.g. 4000x2500).
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1440, height: 900 } } },
    { name: 'iphone', context: devices['iPhone 13'] },
];

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const setModule = (page, id, on, options) => page.evaluate(async ({ id, on, options, BASE }) => {
    const c = SillyTavern.getContext();
    const rec = c.extensionSettings.MyStTheme.modules[id];
    rec.enabled = on;
    if (options) Object.assign(rec.options, options);
    c.saveSettingsDebounced();
    await (await import(`${BASE}/core/loader.js`)).syncModules();
    return (await import(`${BASE}/core/loader.js`)).getModuleState(id);
}, { id, on, options, BASE });

const openLongChat = (page) => page.evaluate(async () => {
    const c = SillyTavern.getContext();
    await c.selectCharacterById(c.characters.findIndex((x) => x.avatar === 'default_Seraphina.png'));
    await c.openCharacterChat('mst-longtest');
});

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const browser = await chromium.launch();
    const ctx = await browser.newContext(cs.context);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    // Start from a clean state: every module off (earlier runs may have left some on).
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        for (const rec of Object.values(c.extensionSettings.MyStTheme.modules)) rec.enabled = false;
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, BASE);

    // --- bg-shrink
    const st = await setModule(page, 'bg-shrink', true);
    check('bg-shrink on', st?.status === 'on', st?.status);
    await page.evaluate(() => $('#bg1').css('background-image', 'url("backgrounds/mst-big.png")'));
    await page.waitForFunction(() => document.getElementById('bg1').style.backgroundImage.includes('blob:'), null, { timeout: 10000 }).catch(() => {});
    const bg = await page.evaluate(async () => {
        const v = document.getElementById('bg1').style.backgroundImage;
        const m = /url\("?(.*?)"?\)/.exec(v);
        if (!m || !m[1].startsWith('blob:')) return { v };
        const img = new Image();
        img.src = m[1];
        await img.decode();
        return { v, w: img.naturalWidth, h: img.naturalHeight };
    });
    check('big background replaced by a smaller copy', bg.w && bg.w < 4000, `${bg.w}x${bg.h}`);
    await setModule(page, 'bg-shrink', false);
    check('original background back when off', (await page.evaluate(() => document.getElementById('bg1').style.backgroundImage)).includes('mst-big.png'));

    // --- chat-guard
    await openLongChat(page);
    await page.waitForTimeout(1500);
    await setModule(page, 'chat-guard', true);
    await page.route('**/api/chats/get', (route) => route.fulfill({ status: 500, body: 'boom' }));
    await page.evaluate(() => SillyTavern.getContext().reloadCurrentChat());
    await page.waitForTimeout(1500);
    const kept = await page.evaluate(() => SillyTavern.getContext().chat.length);
    check('failed reload keeps the chat', kept === 300, `${kept} messages`);
    await page.unroute('**/api/chats/get');
    await page.evaluate(() => SillyTavern.getContext().reloadCurrentChat());
    await page.waitForTimeout(1500);
    check('normal reload still works', (await page.evaluate(() => SillyTavern.getContext().chat.length)) === 300);
    await setModule(page, 'chat-guard', false);

    // --- request-diet
    await setModule(page, 'request-diet', true, { gzipLocal: true });
    const seen = [];
    const onReq = (r) => { if (r.url().includes('/img/') || r.url().includes('/api/chats/save')) seen.push(r); };
    page.on('request', onReq);
    const same = await page.evaluate(async () => {
        const [a, b] = await Promise.all([fetch('/img/ai4.png'), fetch('/img/ai4.png')]);
        return [(await a.blob()).size, (await b.blob()).size];
    });
    const imgReqs = seen.filter((r) => r.url().includes('/img/ai4.png')).length;
    check('two same downloads → one request', imgReqs === 1 && same[0] === same[1] && same[0] > 0, `${imgReqs} requests, ${same}`);
    await page.evaluate(() => SillyTavern.getContext().saveChat());
    await page.waitForTimeout(1500);
    const save = seen.find((r) => r.url().includes('/api/chats/save'));
    const enc = save ? (await save.allHeaders())['content-encoding'] : null;
    const resp = save ? await save.response() : null;
    check('chat save sent gzip', enc === 'gzip', String(enc));
    check('server accepted gzip save', resp?.status() === 200, String(resp?.status()));
    page.off('request', onReq);
    await page.evaluate(() => SillyTavern.getContext().reloadCurrentChat());
    await page.waitForTimeout(1500);
    check('chat intact after gzip save', (await page.evaluate(() => SillyTavern.getContext().chat.length)) === 300);
    await setModule(page, 'request-diet', false, { gzipLocal: false });

    // --- mobile-input (touch only)
    if (cs.name === 'iphone') {
        await setModule(page, 'mobile-input', true);
        // The input may still hold focus from earlier steps (module was off then).
        await page.evaluate(() => document.activeElement?.blur());
        await page.evaluate(() => SillyTavern.getContext().reloadCurrentChat());
        await page.waitForTimeout(2500); // SillyTavern focuses the input a moment after the chat is drawn
        check('chat open: keyboard not opened by itself', (await page.evaluate(() => document.activeElement?.id)) !== 'send_textarea');
        await page.tap('#send_textarea');
        await page.waitForTimeout(200);
        check('tapping the input still focuses it', (await page.evaluate(() => document.activeElement?.id)) === 'send_textarea');
        await page.evaluate(() => document.activeElement.blur());

        const mes = page.locator('#chat > .mes').nth(-3);
        await mes.scrollIntoViewIfNeeded();
        await mes.locator('.extraMesButtonsHint').tap().catch(() => {});
        await page.waitForTimeout(200);
        const pencil = mes.locator('.mes_edit');
        const before = await mes.evaluate((m) => m.getBoundingClientRect().top);
        await pencil.tap();
        await page.waitForTimeout(800);
        const after = await page.evaluate(() => ({
            focused: document.activeElement?.classList.contains('edit_textarea') ?? false,
            editing: !!document.querySelector('#chat .edit_textarea'),
        }));
        const top = await mes.evaluate((m) => m.getBoundingClientRect().top);
        check('pencil opens editor', after.editing);
        check('pencil: keyboard not opened by itself', !after.focused);
        check('edited message stays in place', Math.abs(top - before) < 40, `${Math.round(before)} → ${Math.round(top)}`);
        await page.tap('#chat .edit_textarea');
        await page.waitForTimeout(200);
        check('tapping the edit box focuses it', await page.evaluate(() => document.activeElement?.classList.contains('edit_textarea')));
        await page.evaluate(() => document.querySelector('#chat .mes_edit_cancel')?.click());
        await setModule(page, 'mobile-input', false);
    }

    await page.waitForTimeout(2500);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
