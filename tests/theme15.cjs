// Dreamcore theme 0.1.53: loading screens from the user's designs. "Dream pool" while SillyTavern starts,
// "dream town" when another chat takes a while to open; a tap closes them; the option turns them off.
// Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme15.cjs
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
}, { map, BASE });
const setOption = (page, key, value) => page.evaluate(async ({ key, value, BASE }) => {
    const c = SillyTavern.getContext();
    c.extensionSettings.MyStTheme.modules['dream-theme'].options[key] = value;
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.notifyOptionChange('dream-theme', key);
}, { key, value, BASE });

const FILE = 'mst-theme15';
const openChat = (page) => page.evaluate(async (FILE) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }, { name: ch.name, is_user: false, send_date: Date.now(), mes: 'Hello there.' }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, FILE);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
const state = (page) => page.evaluate(() => { const el = document.getElementById('mst-loading'); return el ? (el.hidden ? 'hidden' : el.dataset.scene) : 'missing'; });
// a tap on a recent chat that is not open (the chat itself never loads in the test)
const tapOther = (page) => page.evaluate(() => { const d = document.createElement('div'); d.className = 'recentChat'; d.dataset.file = 'not-this-one'; d.id = 'mst-test-rc'; document.body.append(d); d.click(); d.remove(); });

async function run(browser) {
    console.log('\n[phone]');
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2500);

    // turning the theme on after start shows no loading screen
    await setModules(page, { 'dream-theme': true });
    await page.waitForTimeout(600);
    check('theme turned on later: no start screen', (await state(page)) === 'hidden', await state(page));
    await page.waitForTimeout(2000); // settings saved

    // start: reload with the theme on
    const seen = [];
    await page.exposeFunction('mstSeen', (v) => seen.push(v));
    await page.addInitScript(() => {
        const poll = setInterval(() => { const el = document.getElementById('mst-loading'); if (el && !el.hidden) { window.mstSeen?.(el.dataset.scene + '|' + !!el.querySelector('.mst-ld-arch') + '|' + el.querySelector('.mst-ld-title')?.textContent); clearInterval(poll); } }, 30);
    });
    await page.reload();
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(400);
    await shot(page, 't15-pool');
    await page.waitForTimeout(3500);
    check('start: the extension draws no late start pool (the server plugin does it)', seen.length === 0, JSON.stringify(seen));
    check('start: gone once SillyTavern is ready', (await state(page)) === 'hidden', await state(page));

    await openChat(page);
    await page.waitForTimeout(1200);

    // another chat that takes a while: town after 300 ms, gone when the chat changes
    await tapOther(page);
    await page.waitForTimeout(150);
    check('a fast open shows nothing (before 300 ms)', (await state(page)) === 'hidden', await state(page));
    await page.waitForTimeout(350);
    check('a slow open shows the dream town', (await state(page)) === 'town', await state(page));
    await shot(page, 't15-town');
    await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.openCharacterChat('mst-theme15'); });
    await page.waitForTimeout(1500);
    check('town gone when the chat has opened', (await state(page)) === 'hidden', await state(page));

    // the open chat itself: nothing
    await page.evaluate(() => { const c = SillyTavern.getContext(); const d = document.createElement('div'); d.className = 'recentChat'; d.dataset.file = c.getCurrentChatId(); document.body.append(d); d.click(); d.remove(); });
    await page.waitForTimeout(500);
    check('tapping the chat that is already open: nothing', (await state(page)) === 'hidden', await state(page));

    // a tap closes it
    await tapOther(page);
    await page.waitForTimeout(500);
    await page.click('#mst-loading');
    await page.waitForTimeout(200);
    check('a tap closes the loading screen', (await state(page)) === 'hidden', await state(page));

    // option off
    await setOption(page, 'loading', false);
    await tapOther(page);
    await page.waitForTimeout(500);
    check('option off: no loading screen', (await state(page)) === 'hidden', await state(page));
    await setOption(page, 'loading', true);

    await setModules(page, {});
    await page.waitForTimeout(300);
    check('theme off: loading screen removed', (await state(page)) === 'missing', await state(page));
    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: 'default_Seraphina.png' }) });
    }, FILE);
    await page.waitForTimeout(2000);
    check('no page errors', errors.length === 0, errors.join(' / '));
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    try { await run(browser); } finally { await browser.close(); }
    console.log(failed ? `${failed} failed` : 'all passed');
    process.exit(failed ? 1 : 0);
})();
