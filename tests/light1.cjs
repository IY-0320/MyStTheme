// Light screen module 0.1.58 (former Performance Optimizer parts): style on/off per switch, SillyTavern fast UI and
// blur 0 set and put back, stable height variable, no clash with the dream theme. Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/light1.cjs
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

(async () => {
    const browser = await chromium.launch();
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    console.log('\n[phone]');
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2000);

    const set = (on, opts = {}, dream = false) => page.evaluate(async ({ BASE, on, opts, dream }) => {
        const c = SillyTavern.getContext();
        const mods = c.extensionSettings.MyStTheme.modules;
        for (const rec of Object.values(mods)) rec.enabled = false;
        mods['light-ui'].enabled = on;
        mods['dream-theme'].enabled = dream;
        Object.assign(mods['light-ui'].options ??= {}, opts);
        const l = await import(`${BASE}/core/loader.js`);
        await l.syncModules();
        for (const k of Object.keys(opts)) l.notifyOptionChange('light-ui', k);
    }, { BASE, on, opts, dream });
    const read = () => page.evaluate(() => {
        const c = SillyTavern.getContext();
        const st = document.getElementById('mst-light-ui');
        return {
            style: !!st, css: st?.textContent ?? '',
            fast: !!c.powerUserSettings.fast_ui_mode, blur: Number(c.powerUserSettings.blur_strength),
            h: document.documentElement.style.getPropertyValue('--mst-stable-h'),
            chatOver: getComputedStyle(document.getElementById('chat')).overscrollBehaviorY,
            btnTouch: getComputedStyle(document.getElementById('send_but')).touchAction,
        };
    });

    // a starting point the module has to change and then put back
    await set(false);
    await page.evaluate(() => {
        const f = document.getElementById('fast_ui_mode'); f.checked = false; f.dispatchEvent(new Event('change', { bubbles: true }));
        const b = document.getElementById('blur_strength'); b.value = '7'; b.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(300);
    const before = await read();
    check('start: fast UI off, blur 7', !before.fast && before.blur === 7, JSON.stringify({ f: before.fast, b: before.blur }));

    await set(true, { effects: true, settings: true, scroll: true, layout: true, touch: true, render: true });
    await page.waitForTimeout(400);
    const on = await read();
    check('style is added', on.style && on.css.length > 200);
    check('fast UI on and blur 0', on.fast && on.blur === 0, JSON.stringify({ f: on.fast, b: on.blur }));
    check('stable height measured', /^\d+px$/.test(on.h), on.h);
    check('chat list does not drag the page', on.chatOver === 'contain', on.chatOver);
    check('send button has no tap wait', on.btnTouch === 'manipulation', on.btnTouch);

    await set(true, { scroll: false, touch: false });
    await page.waitForTimeout(300);
    const part = await read();
    check('switching parts off removes their rules', !/overscroll-behavior: contain/.test(part.css) && !/touch-action: manipulation/.test(part.css) && /transition-duration: 0\.01s/.test(part.css));

    await set(true, { scroll: true, touch: true }, true);
    await page.waitForTimeout(1500);
    const dream = await page.evaluate(() => ({
        dream: document.documentElement.classList.contains('mst-dream'),
        sheldShadow: getComputedStyle(document.querySelector('#chat .mes') || document.body).boxShadow,
    }));
    check('dream theme stays on with it', dream.dream);

    await set(false);
    await page.waitForTimeout(400);
    const off = await read();
    check('off: style gone and height variable gone', !off.style && !off.h);
    check('off: fast UI and blur back to what they were', !off.fast && off.blur === 7, JSON.stringify({ f: off.fast, b: off.blur }));
    check('no page errors', errors.length === 0, errors.join(' | '));

    await browser.close();
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})();
