// Dreamcore theme stage 5 part 1: MST windows in the theme look (character list, chat files, floor manager, preset folders), on a phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme7.cjs
const { chromium, devices } = require('playwright');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';
const FILE = 'mst-theme7';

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

const setOption = (page, key, value) => page.evaluate(async ({ key, value, BASE }) => {
    const c = SillyTavern.getContext();
    c.extensionSettings.MyStTheme.modules['dream-theme'].options[key] = value;
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.notifyOptionChange('dream-theme', key);
}, { key, value, BASE });

const openChat = (page) => page.evaluate(async (FILE) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
        { name: ch.name, is_user: false, send_date: now, mes: 'Hello there.' },
        { name: 'User', is_user: true, send_date: now, mes: 'Hi!' },
        { name: ch.name, is_user: false, send_date: now, mes: 'How are you?' }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, FILE);

const drawerOpen = (page, holder) => page.evaluate((h) => !!document.querySelector(`#${h} > .drawer-content.openDrawer, #${h} .drawer-content.openDrawer`), holder);

const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
const press = (loc) => loc.tap();

/** What the theme should give a window: its box, corner, background and font. */
const winLook = (page, sel) => page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { r: el.getBoundingClientRect().toJSON(), radius: parseFloat(cs.borderTopLeftRadius), bg: cs.backgroundColor, font: cs.fontFamily, color: cs.color };
}, sel);

async function run(browser) {
    console.log('\n[phone]');
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
    await setModules(page, {});
    await openChat(page);
    await page.waitForTimeout(600);
    const mods = { 'dream-theme': true, 'char-shelf': true, 'chat-files': true, 'floor-manager': true, 'preset-folders': true };
    const st = await setModules(page, mods);
    check('modules on', st.every((x) => x === 'on'), st.join(','));
    await page.waitForTimeout(500);
    const ONLY = process.env.ONLY || '';

    /* character list */
    if (!ONLY || ONLY === 'cs') {
        await page.evaluate(() => window.dispatchEvent(new CustomEvent('mst:char-shelf-open', { detail: { handled: false } })));
        await page.waitForTimeout(800);
        if (await page.$eval('.mst-cs', (e) => e.dataset.mode) === 'editor') {
            await page.evaluate(() => document.querySelector('.mst-cs [data-act="back"]')?.click());
            await page.waitForTimeout(400);
        }
        await shot(page, 't7-cs');
        const W = await winLook(page, '.mst-cs');
        check('character list: theme window', W && W.radius === 26 && W.bg === 'rgb(250, 249, 252)', JSON.stringify(W));
        await page.evaluate(() => document.querySelector('.mst-cs [data-act="close"]')?.click());
        await page.waitForTimeout(500);
    }

    /* chat files */
    if (!ONLY || ONLY === 'cf') {
        await page.evaluate(() => $('#option_select_chat').trigger('click'));
        await page.waitForSelector('#mst-cf-bar', { timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(600);
        await shot(page, 't7-cf');
        const C = await winLook(page, '#select_chat_popup');
        const row = await winLook(page, '#select_chat_popup .select_chat_block');
        check('chat files: theme window, rows as cards', C?.radius === 26 && row?.radius === 18 && row.bg === 'rgb(255, 255, 255)', `${JSON.stringify(C)} ${JSON.stringify(row)}`);
        await page.evaluate(() => $('#select_chat_cross').trigger('click'));
        await page.waitForTimeout(500);
    }

    /* floor manager */
    if (!ONLY || ONLY === 'fm') {
        await page.evaluate(() => document.getElementById('mst_fm_wand')?.click());
        await page.waitForTimeout(700);
        await shot(page, 't7-fm');
        const F = await winLook(page, '.mst-fm');
        const fb = await page.$eval('.mst-fm', (e) => getComputedStyle(e).borderBottomLeftRadius);
        check('floor manager: phone sheet round on top only', F?.radius === 26 && fb === '0px', `${JSON.stringify(F)} ${fb}`);
        const chip = await winLook(page, '.mst-fm-tabs button.on');
        check('floor manager: chosen tab is a lilac pill', chip?.radius === 17 && chip.bg === 'rgb(228, 220, 238)', JSON.stringify(chip));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
    }

    /* preset folders */
    if (!ONLY || ONLY === 'pf') {
        await page.evaluate(async () => {
            $('#main_api').val('openai').trigger('change');
            await new Promise((r) => setTimeout(r, 600));
            document.querySelector('#ai-config-button .drawer-toggle')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
        await page.waitForTimeout(800);
        await shot(page, 't7-ai');
        const sel = page.locator('#settings_preset_openai');
        await sel.scrollIntoViewIfNeeded();
        await press(sel);
        await page.waitForSelector('.mst-pf-pop', { timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(400);
        await shot(page, 't7-pf');
        const PF = await winLook(page, '.mst-pf-pop');
        const cur = await winLook(page, '.mst-pf-row.mst-pf-cur');
        check('preset folders list: theme window, current row lilac', PF?.radius === 22 && cur?.bg === 'rgba(238, 228, 238, 0.62)', `${JSON.stringify(PF)} ${JSON.stringify(cur)}`);
        await page.evaluate(() => document.querySelector('.mst-pf-pop [data-act="detail"]')?.click());
        await page.waitForTimeout(800);
        await shot(page, 't7-pfw');
        const PW = await winLook(page, '.mst-pfw');
        check('preset folders detail: theme window', PW?.radius === 26 && PW.bg === 'rgb(250, 249, 252)', JSON.stringify(PW));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        await page.evaluate(async () => {
            $('#main_api').val('textgenerationwebui').trigger('change');
            await new Promise((r) => setTimeout(r, 400));
        });
    }

    // theme off: the windows go back to their own look
    await setModules(page, { 'char-shelf': true });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('mst:char-shelf-open', { detail: { handled: false } })));
    await page.evaluate(() => document.querySelector('#rightNavDrawerIcon')?.closest('.drawer-toggle')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await page.waitForTimeout(800);
    const off = await winLook(page, '.mst-cs');
    check('theme off: the window has its own look again', off && off.radius === 28 && off.bg !== 'rgb(250, 249, 252)', JSON.stringify(off));
    await page.evaluate(() => document.querySelector('.mst-cs [data-act="close"]')?.click());
    await setModules(page, {});
    check('no page errors', errors.length === 0, errors.join(' / '));
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    try {
        await run(browser);
    } finally {
        await browser.close();
    }
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})();
