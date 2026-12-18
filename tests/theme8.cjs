// Dreamcore theme stage 5 part 2: the other MST windows in the theme look, on a phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme8.cjs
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

const FILE = 'mst-theme8';
const BOOK = 'MST 시험 책 8';

const openChat = (page) => page.evaluate(async (FILE) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const stamp = { model: 'gpt-test', api: 'openai', preset: 'Default', profile: '시험 프로필', at: now, via: 'mst' };
    const wi = [{ w: '시험 책', u: 1, t: '숲의 집', c: true }, { w: '시험 책', u: 2, t: '약초', c: false }];
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
        { name: ch.name, is_user: false, send_date: now, mes: 'Hello there.\n\nThe forest is quiet tonight.' },
        { name: 'User', is_user: true, send_date: now, mes: 'Hi!' },
        { name: ch.name, is_user: false, send_date: now, mes: 'How are you?\n\nI made some tea.', extra: { preset_stamp: stamp, mst_wi: wi } }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, FILE);

const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };

const winLook = (page, sel) => page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { r: el.getBoundingClientRect().toJSON(), radius: parseFloat(cs.borderTopLeftRadius), bg: cs.backgroundColor, color: cs.color, shown: !!el.getClientRects().length };
}, sel);

const THEME_BG = 'rgb(250, 249, 252)';
const PILL = (w) => w && w.radius >= 14;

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
    await page.evaluate(async (BOOK) => {
        const c = SillyTavern.getContext();
        const data = { entries: { 0: { uid: 0, key: ['forest'], keysecondary: [], comment: '숲', content: 'The forest is old.', constant: false, selective: true, order: 100, position: 0, disable: false, displayIndex: 0 } } };
        await fetch('/api/worldinfo/edit', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: BOOK, data }) });
        await c.updateWorldInfoList();
    }, BOOK);
    await openChat(page);
    await page.waitForTimeout(600);
    const clWas = await page.evaluate(() => {
        const o = SillyTavern.getContext().extensionSettings.MyStTheme.modules['connection-list'].options;
        const was = o.button;
        o.button = true;
        return was;
    });
    const mods = { 'dream-theme': true, 'connection-list': true, 'wand-drawer': true, 'para-regen': true, 'preset-stamp': true, 'wi-replace': true, 'wi-fired': true, 'edit-helper': true };
    const st = await setModules(page, mods);
    check('modules on', st.every((x) => x === 'on'), st.join(','));
    await page.waitForTimeout(600);
    const ONLY = process.env.ONLY || '';
    const want = (k) => !ONLY || ONLY.split(',').includes(k);
    const looks = {};

    if (want('cl')) {
        await page.evaluate(() => document.getElementById('mst-cl-button')?.click());
        await page.waitForTimeout(500);
        await shot(page, 't8-cl');
        looks.cl = await winLook(page, '.mst-cl-pop');
        looks.clRow = await winLook(page, '.mst-cl-row.mst-cl-on') ?? await winLook(page, '.mst-cl-row');
        await page.keyboard.press('Escape');
        await page.mouse.click(300, 60);
        await page.waitForTimeout(300);
    }
    if (want('wd')) {
        await page.evaluate(() => document.getElementById('extensionsMenuButton')?.click());
        await page.waitForTimeout(600);
        await shot(page, 't8-wd');
        looks.wd = await winLook(page, '.mst-wd');
        await page.keyboard.press('Escape');
        await page.mouse.click(300, 60);
        await page.waitForTimeout(400);
    }
    if (want('pr')) {
        await page.evaluate(() => document.querySelector('#chat .mes.last_mes .mst-pr-btn')?.click());
        await page.waitForTimeout(700);
        await shot(page, 't8-pr');
        looks.pr = await winLook(page, '.mst-pr');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
    }
    if (want('stamp')) {
        await page.evaluate(() => document.querySelector('#chat .mes.last_mes .mst-stamp-btn')?.click());
        await page.waitForTimeout(500);
        await shot(page, 't8-stamp');
        looks.stamp = await winLook(page, '.mst-stamp-panel');
        await page.keyboard.press('Escape');
        await page.mouse.click(300, 60);
        await page.waitForTimeout(300);
    }
    if (want('wi')) {
        await page.evaluate(() => document.querySelector('#chat .mes.last_mes .mst-wi-chip')?.click());
        await page.waitForTimeout(400);
        await shot(page, 't8-wi');
        looks.wi = await winLook(page, '.mst-wi-pop');
        looks.wiChip = await winLook(page, '#chat .mst-wi-chip');
        await page.mouse.click(300, 60);
        await page.waitForTimeout(300);
    }
    if (want('edit')) {
        await page.evaluate(() => document.querySelector('#chat .mes.last_mes .mes_edit')?.click());
        await page.waitForTimeout(700);
        await shot(page, 't8-edit');
        looks.edit = await winLook(page, '#chat .mst-eh-buttons .menu_button');
        looks.editDone = await page.evaluate(() => { const b = document.querySelector('#chat .mst-eh-buttons .mst-eh-done'); return b ? getComputedStyle(b).backgroundImage : null; });
        await page.evaluate(() => document.querySelector('#chat .mes .mes_edit_cancel')?.click());
        await page.waitForTimeout(400);
    }
    if (want('wr')) {
        await page.evaluate(async (BOOK) => {
            const t = document.querySelector('#WI-SP-button > .drawer-toggle');
            if (!document.querySelector('#WI-SP-button > .drawer-content.openDrawer')) t?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            await new Promise((r) => setTimeout(r, 600));
            const idx = SillyTavern.getContext().getWorldInfoNames().indexOf(BOOK);
            $('#world_editor_select').val(String(idx)).trigger('change');
        }, BOOK);
        await page.waitForSelector('#world_popup_entries_list .world_entry', { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(500);
        await page.evaluate(() => document.querySelector('.mst-wr-bar')?.click());
        await page.waitForTimeout(300);
        await page.evaluate(() => document.querySelector('.mst-wr')?.scrollIntoView());
        await page.waitForTimeout(200);
        await shot(page, 't8-wr');
        looks.wr = await winLook(page, '.mst-wr');
        await page.evaluate(() => document.querySelector('#WI-SP-button > .drawer-toggle')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
        await page.waitForTimeout(500);
    }
    if (want('set')) {
        await page.evaluate(async () => {
            document.querySelector('#extensions-settings-button > .drawer-toggle')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            await new Promise((r) => setTimeout(r, 600));
            const head = document.querySelector('#mst-settings .inline-drawer-toggle');
            if (!document.querySelector('#mst-settings .inline-drawer-content')?.offsetParent) head?.click();
            await new Promise((r) => setTimeout(r, 300));
            document.querySelector('#mst-settings')?.scrollIntoView();
        });
        await page.waitForTimeout(400);
        await shot(page, 't8-set');
        looks.setCard = await winLook(page, '#mst-settings .mst-module');
        await page.evaluate(() => document.querySelector('#extensions-settings-button > .drawer-toggle')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
        await page.waitForTimeout(400);
    }
    const L = looks;
    const sum = (v) => JSON.stringify(v && { radius: v.radius, bg: v.bg, shown: v.shown });
    const exp = [
        ['cl', 'connection list pop-up: 20px, theme background', L.cl?.radius === 20 && L.cl.bg === THEME_BG],
        ['cl', 'connection list: current row lilac', L.clRow?.radius === 14],
        ['wd', 'wand drawer: 26px, theme background', L.wd?.radius === 26 && L.wd.bg === THEME_BG],
        ['pr', 'paragraph regenerate: theme window', L.pr?.radius === 26 && L.pr.bg === THEME_BG],
        ['stamp', 'reply info panel: 20px, theme background', L.stamp?.radius === 20 && L.stamp.bg === THEME_BG],
        ['wi', 'world info list: 20px, theme background', L.wi?.radius === 20 && L.wi.bg === THEME_BG],
        ['wi', 'world info chip: soft pill', L.wiChip?.radius === 10 && L.wiChip.bg === 'rgb(242, 238, 247)'],
        ['edit', 'Cancel / Confirm: pills', PILL(L.edit) && L.edit.radius === 18],
        ['wr', 'find & replace: white card', L.wr?.radius === 18 && L.wr.bg === 'rgb(255, 255, 255)'],
    ];
    for (const [k, label, ok] of exp) if (want(k)) check(label, ok, sum(L[k === 'cl' && label.includes('row') ? 'clRow' : k === 'wi' && label.includes('chip') ? 'wiChip' : k]));
    if (want('edit')) check('Confirm in the theme gradient', !!L.editDone && L.editDone.includes('gradient'), L.editDone);
    if (want('set')) check('MST settings: module cards white, 18px', L.setCard?.radius === 18 && L.setCard.bg === 'rgb(255, 255, 255)', sum(L.setCard));

    await page.evaluate(async ({ FILE, BOOK }) => {
        const c = SillyTavern.getContext();
        await fetch('/api/worldinfo/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: BOOK }) });
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: 'default_Seraphina.png' }) });
    }, { FILE, BOOK });
    await page.evaluate((was) => { SillyTavern.getContext().extensionSettings.MyStTheme.modules['connection-list'].options.button = was; }, clWas);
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
