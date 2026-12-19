// Dreamcore theme 0.1.51: photos from the user's moodboard (original colors) as photo strips on window heads
// (preset window, character list, MST settings) and on SillyTavern's drawers;
// nothing on the lobby or the chat screen. Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme14.cjs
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

const FILE = 'mst-theme14';
const openChat = (page) => page.evaluate(async (FILE) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
        { name: ch.name, is_user: false, send_date: now, mes: 'Hello there.' }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, FILE);

const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
const toggle = (page, holder) => page.evaluate((h) => document.querySelector(`#${h} > .drawer-toggle`)?.dispatchEvent(new MouseEvent('click', { bubbles: true })), holder);
const bgOf = (page, sel, pseudo) => page.evaluate(({ sel, pseudo }) => { const el = document.querySelector(sel); return el ? getComputedStyle(el, pseudo || null).backgroundImage : 'missing'; }, { sel, pseudo });

async function run(browser) {
    console.log('\n[phone]');
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await setModules(page, { 'dream-theme': true });
    await page.waitForTimeout(1500);

    // lobby: no chat open yet
    const lobby = await page.evaluate(() => document.documentElement.classList.contains('mst-lobby'));
    const lobbyBg = await bgOf(page, '#mst-dream-scene');
    await shot(page, 't14-lobby');
    check('lobby: same background as the chat (no photo)', lobby && !lobbyBg.includes('img/ph-'), JSON.stringify([lobby, lobbyBg.slice(-30)]));

    await openChat(page);
    await page.waitForTimeout(1500);
    const chatBg = await page.evaluate(() => [getComputedStyle(document.getElementById('mst-dream-scene')).backgroundImage,
        ...[...document.querySelectorAll('#chat .mes')].map((m) => getComputedStyle(m, '::after').backgroundImage)].join(' '));
    check('chat screen: no moodboard photos', !/ph-/.test(chatBg), chatBg.slice(0, 120));

    // drawers
    for (const [holder, want, name] of [['sys-settings-button', 'ph-pinkhouse', 'api'], ['ai-config-button', 'ph-pinkhouse', 'ai'], ['advanced-formatting-button', 'ph-balloons', 'fmt']]) {
        await toggle(page, holder);
        await page.waitForTimeout(700);
        const r = await page.evaluate((h) => { const box = document.querySelector(`#${h} .drawer-content.openDrawer`) || document.querySelector('#left-nav-panel.openDrawer'); if (!box) return 'closed';
            const b = getComputedStyle(box, '::before'); return b.backgroundImage.slice(-24) + '|' + b.height; }, holder);
        await shot(page, `t14-drawer-${name}`);
        check(`drawer ${name}: photo strip on top`, r.includes(want) && r.endsWith('|64px'), r);
        const x = await page.evaluate((h) => { const box = document.querySelector(`#${h} .drawer-content.openDrawer`) || document.querySelector('#left-nav-panel.openDrawer'); const b = box?.querySelector(':scope > .mst-dx .mst-dx-b'); if (!b) return 'none';
            const br = box.getBoundingClientRect(), xr = b.getBoundingClientRect(); return Math.round(xr.top - br.top); }, holder);
        check(`drawer ${name}: ✕ sits on the photo strip`, typeof x === 'number' && x >= 0 && x < 40, String(x));
        await toggle(page, holder);
        await page.waitForTimeout(500);
    }

    // MST settings head (in the extensions drawer)
    const setBg = await bgOf(page, '#mst-settings > .inline-drawer > .inline-drawer-header');
    check('MST settings head: the moon strip (0.1.89)', setBg.includes('img/rs-strip'), setBg.slice(-30));
    await toggle(page, 'extensions-settings-button');
    await page.waitForTimeout(700);
    await page.evaluate(() => document.getElementById('mst-settings')?.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(300);
    await shot(page, 't14-settings');
    await toggle(page, 'extensions-settings-button');
    await page.waitForTimeout(500);

    // preset window
    await page.evaluate(() => { document.getElementById('mst-preset').hidden = false; });
    await page.waitForTimeout(400);
    const pr = await page.evaluate(() => { const h = document.querySelector('#mst-preset .mst-pr-head'); const s = getComputedStyle(h); return s.backgroundImage.slice(-24) + '|' + h.getBoundingClientRect().height; });
    await shot(page, 't14-preset');
    check('preset window head: the pink office', pr.includes('ph-office') && parseFloat(pr.split('|')[1]) >= 70, pr);
    await page.evaluate(() => { document.getElementById('mst-preset').hidden = true; });

    // character list head (made on the spot: the module is not needed for the look)
    const cs = await page.evaluate(() => { const w = document.createElement('div'); w.className = 'mst-cs'; w.innerHTML = '<div class="mst-cs-top"><strong class="mst-cs-toptitle">캐릭터</strong></div>'; document.body.append(w);
        const v = getComputedStyle(w.firstChild).backgroundImage; w.remove(); return v; });
    check('character list head: the chairs by the window', cs.includes('ph-chairs'), cs.slice(-30));

    // decoration off: no photos
    await page.evaluate(async (BASE) => { const c = SillyTavern.getContext(); c.extensionSettings.MyStTheme.modules['dream-theme'].options.weirdDeco = false; const l = await import(`${BASE}/core/loader.js`); await l.notifyOptionChange('dream-theme', 'weirdDeco'); }, BASE);
    await page.waitForTimeout(500);
    const offBg = await bgOf(page, '#mst-settings > .inline-drawer > .inline-drawer-header');
    check('decoration off: no photo strips', !offBg.includes('ph-'), offBg.slice(-30));
    await page.evaluate(async (BASE) => { const c = SillyTavern.getContext(); c.extensionSettings.MyStTheme.modules['dream-theme'].options.weirdDeco = true; const l = await import(`${BASE}/core/loader.js`); await l.notifyOptionChange('dream-theme', 'weirdDeco'); }, BASE);

    await setModules(page, {});
    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: 'default_Seraphina.png' }) });
    }, FILE);
    check('no page errors', errors.length === 0, errors.join(' / '));
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    try { await run(browser); } finally { await browser.close(); }
    console.log(failed ? `${failed} failed` : 'all passed');
    process.exit(failed ? 1 : 0);
})();
