// Dreamcore theme stage 5 part 3: SillyTavern's own drawers in the theme look, on a phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme9.cjs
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

const FILE = 'mst-theme9';
const DRAWERS = [
    ['sys-settings-button', 'api'],
    ['ai-config-button', 'ai'],
    ['advanced-formatting-button', 'fmt'],
    ['WI-SP-button', 'wi'],
    ['persona-management-button', 'persona'],
    ['backgrounds-button', 'bg'],
    ['extensions-settings-button', 'ext'],
    ['user-settings-button', 'user'],
];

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

/** The open drawer, a card inside it, a button, a field and a checkbox, as the theme should paint them. */
const drawerLook = (page, holder) => page.evaluate((h) => {
    const holderEl = document.getElementById(h);
    const box = holderEl?.querySelector('.drawer-content.openDrawer') ?? holderEl?.querySelector('.drawer-content');
    const pick = (sel) => [...(box?.querySelectorAll(sel) ?? [])].find((e) => e.getClientRects().length);
    const st = (el) => {
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { radius: parseFloat(cs.borderTopLeftRadius), bg: cs.backgroundColor, img: cs.backgroundImage, color: cs.color, font: parseFloat(cs.fontSize), accent: cs.accentColor };
    };
    return {
        open: !!box?.classList.contains('openDrawer'),
        box: st(box),
        rect: box?.getBoundingClientRect().toJSON(),
        card: st(pick('.inline-drawer')),
        button: st(pick('.menu_button:not(.fa-solid)')) ?? st(pick('.menu_button')),
        field: st(pick('input.text_pole[type="text"], input.text_pole:not([type]), textarea.text_pole, select.text_pole, select')),
        check: st(pick('input[type="checkbox"]')),
    };
}, holder);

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
    const st = await setModules(page, { 'dream-theme': true });
    check('theme on', st[0] === 'on', st[0]);
    await page.waitForTimeout(500);
    const ONLY = process.env.ONLY || '';
    const looks = {};
    for (const [holder, key] of DRAWERS) {
        if (ONLY && !ONLY.split(',').includes(key)) continue;
        await toggle(page, holder);
        await page.waitForTimeout(700);
        await shot(page, `t9-${key}`);
        looks[key] = await drawerLook(page, holder);
        const L = looks[key];
        check(`${key}: floating card (8px from the edges, 24px, theme background)`, L.open && L.box.radius === 24 && Math.abs(L.rect.left - 8) < 1 && Math.abs(L.rect.top - 8) < 1 && L.box.bg === 'rgb(250, 249, 252)', JSON.stringify({ r: L.rect && [L.rect.left, L.rect.top], radius: L.box?.radius, bg: L.box?.bg }));
        if (L.button) check(`${key}: buttons are white pills`, L.button.radius === 16 && L.button.bg === 'rgb(255, 255, 255)', JSON.stringify(L.button));
        if (L.check) check(`${key}: checkboxes white / lilac`, L.check.radius === 6 && ['rgb(255, 255, 255)', 'rgb(169, 155, 200)'].includes(L.check.bg), JSON.stringify(L.check));
        await toggle(page, holder);
        await page.waitForTimeout(600);
    }
    /* ② character panel and editor, ③ popups */
    const W = (sel) => page.evaluate((sel) => {
        const el = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length);
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { radius: parseFloat(cs.borderTopLeftRadius), bg: cs.backgroundColor, img: cs.backgroundImage, color: cs.color, rect: el.getBoundingClientRect().toJSON() };
    }, sel);
    const B = {};
    if (!ONLY || ONLY.includes('char')) {
        await toggle(page, 'rightNavHolder');
        await page.waitForTimeout(600);
        await page.evaluate(() => $('#rm_button_characters').trigger('click'));
        await page.waitForTimeout(600);
        await shot(page, 't9-char');
        B.charRow = await W('#rm_print_characters_block .character_select');
        B.charSearch = await W('#character_search_bar');
        await page.evaluate(() => $('#rm_button_selected_ch').trigger('click'));
        await page.waitForTimeout(700);
        await shot(page, 't9-edit');
        B.editText = await W('#description_textarea');
        B.editTag = await W('#tagList .tag');
        await toggle(page, 'rightNavHolder');
        await page.waitForTimeout(500);
    }
    if (!ONLY || ONLY.includes('popup')) {
        await page.evaluate(() => { const c = SillyTavern.getContext(); window.__mstPop = c.callGenericPopup('이 대화를 지울까요?', c.POPUP_TYPE.CONFIRM); });
        await page.waitForTimeout(600);
        await shot(page, 't9-popup');
        B.popup = await W('dialog.popup[open]');
        B.popOk = await W('dialog.popup[open] .popup-button-ok');
        await page.evaluate(() => document.querySelector('dialog.popup[open] .popup-button-cancel')?.click());
        await page.waitForTimeout(500);
        await page.evaluate(() => { const c = SillyTavern.getContext(); c.callGenericPopup('새 이름', c.POPUP_TYPE.INPUT, '세라피나'); });
        await page.waitForTimeout(600);
        await shot(page, 't9-input');
        B.popInput = await W('dialog.popup[open] .popup-input');
        await page.evaluate(() => document.querySelector('dialog.popup[open] .popup-button-cancel')?.click());
        await page.waitForTimeout(500);
    }
    if (!ONLY || ONLY.includes('chats')) {
        await page.evaluate(() => $('#option_select_chat').trigger('click'));
        await page.waitForTimeout(900);
        await shot(page, 't9-chats');
        B.chats = await W('#select_chat_popup');
        B.chatRow = await W('#select_chat_popup .select_chat_block');
        B.newChat = await W('#newChatFromManageScreenButton');
        await page.evaluate(() => $('#select_chat_cross').trigger('click'));
        await page.waitForTimeout(500);
    }
    if (B.popOk) check('popup ok button is a gradient pill', B.popOk.radius === 16 && B.popOk.img.includes('gradient'), B.popOk);
    if (B.popup) check('popup is a 24px theme card', B.popup.radius === 24 && B.popup.bg === 'rgb(250, 249, 252)', B.popup);
    if (B.charRow) check('character row is rounded', B.charRow.radius === 18, B.charRow);
    if (B.editTag) check('tag is a pill', B.editTag.radius > 100, B.editTag);
    for (const [k, v] of Object.entries(B)) console.log(`  ${k} ${JSON.stringify(v && { radius: v.radius, bg: v.bg, img: v.img.slice(0, 40) })}`);

    // header cards in the extensions drawer
    if (!ONLY || ONLY.includes('ext')) {
        await toggle(page, 'extensions-settings-button');
        await page.waitForTimeout(600);
        const head = await page.evaluate(() => { const h = document.querySelector('#extensions_settings .inline-drawer-toggle.inline-drawer-header'); const cs = h && getComputedStyle(h); return cs && { radius: parseFloat(cs.borderTopLeftRadius), bg: cs.backgroundColor, img: cs.backgroundImage }; });
        check('extension sections: white cards, no dark gradient', head?.radius === 14 && head.bg === 'rgb(255, 255, 255)' && head.img === 'none', JSON.stringify(head));
        await toggle(page, 'extensions-settings-button');
        await page.waitForTimeout(500);
    }
    // top bar shown: drawers sit under it again
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        c.extensionSettings.MyStTheme.modules['dream-theme'].options.topBar = true;
        const loader = await import(`${BASE}/core/loader.js`);
        await loader.notifyOptionChange('dream-theme', 'topBar');
    }, BASE);
    await page.waitForTimeout(300);
    await toggle(page, 'user-settings-button');
    await page.waitForTimeout(700);
    const under = await page.evaluate(() => ({ top: document.querySelector('#user-settings-button > .drawer-content').getBoundingClientRect().top, bar: document.getElementById('top-bar').getBoundingClientRect().bottom }));
    check('top bar shown: the drawer opens under it', under.top >= under.bar - 1, JSON.stringify(under));
    await toggle(page, 'user-settings-button');
    await page.waitForTimeout(500);
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        c.extensionSettings.MyStTheme.modules['dream-theme'].options.topBar = false;
        const loader = await import(`${BASE}/core/loader.js`);
        await loader.notifyOptionChange('dream-theme', 'topBar');
    }, BASE);
    // theme off: SillyTavern's own drawers again
    await setModules(page, {});
    await page.waitForTimeout(400);
    await toggle(page, 'user-settings-button');
    await page.waitForTimeout(700);
    const off = await drawerLook(page, 'user-settings-button');
    check('theme off: SillyTavern\'s own drawer look', off.box.radius !== 24 && off.box.bg !== 'rgb(250, 249, 252)' && off.check?.radius !== 6, JSON.stringify({ radius: off.box.radius, bg: off.box.bg, check: off.check?.radius }));
    await toggle(page, 'user-settings-button');
    await page.waitForTimeout(500);

    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: 'default_Seraphina.png' }) });
    }, FILE);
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
