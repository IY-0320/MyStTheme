// Dreamcore theme 0.1.78: the input and the round buttons fade out until touched (tuck.js). Android phone.
// (setup copied from theme13)
// Dreamcore theme 0.1.42: weirdcore decoration (glass bubbles with a holographic rim, color-split cloud photos,
// grainy holographic names, camcorder time, glowing speech, foggy thought, old system window code block,
// odd caption, vignette), on by default, the option to turn it off, and toolbox items that other extensions
// add to the ≡ menu with addEventListener. Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme13.cjs
const { chromium, devices } = require('playwright');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const setModules = (page, map) => page.evaluate(async ({ map, BASE }) => {
    const c = SillyTavern.getContext();
    const mods = c.extensionSettings.MyStTheme.modules;
    for (const rec of Object.values(mods)) rec.enabled = false;
    for (const [id, on] of Object.entries(map)) mods[id].enabled = on;
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, BASE });

const FILE = 'mst-theme18';
const MES = 'She tilts her head. "You heard it too?" *Maybe it was only the water.*\n\n> The pool was quiet that night.\n\n```\nmood: calm\nplace: pool\n```';

const openChat = (page) => page.evaluate(async ({ FILE, MES }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
        { name: ch.name, is_user: false, send_date: now, mes: 'Hello there.' },
        { name: 'User', is_user: true, send_date: now, mes: 'Hi.' },
        { name: ch.name, is_user: false, send_date: now, mes: MES },
        { name: ch.name, is_user: false, send_date: now, mes: 'One more.' }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE, MES });

const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };

const setOption = (page, key, value) => page.evaluate(async ({ key, value, BASE }) => {
    const c = SillyTavern.getContext();
    c.extensionSettings.MyStTheme.modules['dream-theme'].options[key] = value;
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.notifyOptionChange('dream-theme', key);
}, { key, value, BASE });


const state = (page) => page.evaluate(() => {
    const f = document.getElementById('form_sheld');
    const root = document.documentElement;
    return { fade: root.classList.contains('mst-fade'), show: root.classList.contains('mst-fade-show'), op: getComputedStyle(f).opacity,
        top: Math.round(f.getBoundingClientRect().top), dial: root.classList.contains('mst-dial-open'),
        focus: document.activeElement?.id || '' };
});

const wait = (page, ms) => page.waitForTimeout(ms);

async function run(browser) {
    console.log('\n[phone]');
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await page.evaluate(() => { const m = SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme']; m.options ??= {}; m.options.tapHide = true; });
    await setModules(page, { 'dream-theme': true });
    await openChat(page);
    await wait(page, 1500);
    // a desktop-like browser puts the cursor in the box when a chat opens; phones do not
    await page.evaluate(() => document.activeElement?.blur());
    await wait(page, 3400);

    const a = await state(page);
    await shot(page, 't18-hidden');
    check('the input and the round buttons are see-through at first, still in place', a.fade && !a.show && a.op === '0', JSON.stringify(a));

    await page.tap('#mst-dc-row .mst-dc-dial');
    await wait(page, 700);
    const b = await state(page);
    check('a tap on a button while hidden only brings the bar back (the dial does not open)', b.show && b.op === '1' && !b.dial && b.top === a.top, JSON.stringify(b));
    await shot(page, 't18-shown');

    await page.tap('#mst-dc-row .mst-dc-dial');
    await wait(page, 500);
    const c = await state(page);
    check('once shown, the same tap works', c.dial, JSON.stringify(c));
    await wait(page, 3000);
    check('the bar stays while the dial is open', (await state(page)).op === '1');
    await page.keyboard.press('Escape');
    await wait(page, 3400);
    const d = await state(page);
    check('after the dial closes, fades out a few seconds later', !d.dial && !d.show && d.op === '0', JSON.stringify(d));

    await page.tap('#send_textarea');
    await wait(page, 700);
    const e = await state(page);
    check('a tap on the text box focuses it and shows the bar', e.show && e.op === '1' && e.focus === 'send_textarea', JSON.stringify(e));
    await wait(page, 3500);
    check('stays while typing', (await state(page)).show);
    await page.evaluate(() => document.activeElement?.blur());
    await wait(page, 3400);
    const f = await state(page);
    check('fades out after the box loses focus', !f.show && f.op === '0', JSON.stringify(f));

    const qr = await page.evaluate(async () => { document.documentElement.classList.add('mst-qr-open'); await new Promise((r) => setTimeout(r, 700)); const op = getComputedStyle(document.getElementById('form_sheld')).opacity; document.documentElement.classList.remove('mst-qr-open'); return op; });
    check('while the quick replies panel (inside the input area) is open, it is shown', qr === '1', qr);

    await setOption(page, 'tapHide', false);
    await wait(page, 700);
    const g = await state(page);
    check('option off: always visible', !g.fade && g.op === '1', JSON.stringify(g));
    await page.tap('#mst-dc-row .mst-dc-dial');
    await wait(page, 400);
    check('option off: the first tap works right away', (await state(page)).dial);
    await setOption(page, 'tapHide', true);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: 'default_Seraphina.png' }) });
    }, FILE);
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    try { await run(browser); } finally { await browser.close(); }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
