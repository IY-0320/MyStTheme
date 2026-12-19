// Dreamcore theme 0.1.38: side moon = AI response drawer (half moon's 프리셋 keeps the panel), drawer shortcuts in 꺼내기,
// edit buttons and input icons in the theme look, lobby corner (kaomoji, bubble, 나). Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme11.cjs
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
    // 0.1.78: the bottom bar fades until touched and the first tap only shows it; these checks press it directly
    if (mods['dream-theme']) { mods['dream-theme'].options ??= {}; mods['dream-theme'].options.tapHide = false; }
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, BASE });

const FILE = 'mst-theme11';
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
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await setModules(page, { 'dream-theme': true });
    await page.evaluate(() => { const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].data; if (d.side) { d.side.shorts = ['menu', 'quick', 'preset', 'char']; d.side.open = true; } });
    await openChat(page);
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.documentElement.classList.contains('mst-side-open') || document.querySelector('#mst-side-tab')?.click());
    await page.waitForTimeout(300);
    const aiOpen = () => page.evaluate(() => document.querySelector('#left-nav-panel').classList.contains('openDrawer'));
    const panelOpen = () => page.evaluate(() => !document.querySelector('#mst-preset').hidden);

    /* ---------- 1. side moon opens the AI response drawer, half moon's 프리셋 the panel ---------- */
    await page.click('#mst-side [data-short="preset"]');
    await page.waitForTimeout(800);
    check('side moon 프리셋 opens AI response (세부 값) drawer', await aiOpen() && !(await panelOpen()));
    await shot(page, 't11-moon');
    await page.evaluate(() => document.querySelector('#left-nav-panel .mst-dx-b')?.click());
    await page.waitForTimeout(600);
    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(600);
    await page.click('#mst-dial .mst-dial-b[data-act="preset"]');
    await page.waitForTimeout(800);
    const btns = await page.evaluate(() => [...document.querySelectorAll('#mst-preset .mst-pr-btns button')].map((b) => b.textContent.trim()));
    check('half moon 프리셋 still opens the preset panel with its four buttons', await panelOpen() && btns.join() === '로어북,서식,연결,세부 값', btns.join());
    await page.click('#mst-preset [data-act="close"]');
    await page.waitForTimeout(300);

    /* ---------- 2. 꺼내기: 로어북·서식·연결·세부 값 in 바로가기 ---------- */
    await page.click('#mst-side [data-short="more"]');
    await page.waitForTimeout(700);
    const rows = await page.evaluate(() => {
        const sub = [...document.querySelectorAll('#mst-side-pick .mst-side-pick-sub')].find((e) => e.textContent.trim() === '바로가기');
        const out = [];
        for (let n = sub?.nextElementSibling; n && !n.classList.contains('mst-side-pick-sub'); n = n.nextElementSibling) out.push(n.textContent.trim());
        return out;
    });
    check('바로가기 lists the four drawer shortcuts', ['로어북', '서식', '연결', '세부 값'].every((x) => rows.includes(x)), rows.join(' | '));
    await shot(page, 't11-shorts');
    await page.click('#mst-side-pick .mst-side-srow[data-key="lore"]');
    await page.waitForTimeout(300);
    await page.click('#mst-side-pick .mst-side-back');
    await page.waitForTimeout(400);
    await page.click('#mst-side [data-short="lore"]');
    await page.waitForTimeout(800);
    const wi = await page.evaluate(() => document.querySelector('#WI-SP-button > .drawer-content').classList.contains('openDrawer'));
    const icon = await page.evaluate(() => !!document.querySelector('#mst-side [data-short="lore"] svg path'));
    check('로어북 shortcut on the side panel (line icon) opens the lorebook drawer', wi && icon);
    await page.evaluate(() => document.querySelector('#WI-SP-button .mst-dx-b')?.click());
    await page.waitForTimeout(500);

    /* ---------- 3. edit buttons and input icons ---------- */
    await page.evaluate(() => document.querySelector('#chat > .mes[mesid="0"] .mes_edit')?.click());
    await page.waitForTimeout(800);
    const ed = await page.evaluate(() => {
        const st = (s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return { r: parseFloat(c.borderTopLeftRadius), bg: c.backgroundColor, img: c.backgroundImage, w: e.getBoundingClientRect().width }; };
        const bubble = document.querySelector('#chat > .mes[mesid="0"]').getBoundingClientRect();
        const btns = [...document.querySelectorAll('#chat > .mes[mesid="0"] .mes_edit_buttons .menu_button')].filter((b) => b.getClientRects().length);
        const inside = btns.every((b) => { const r = b.getBoundingClientRect(); return r.left >= bubble.left && r.right <= bubble.right; });
        return { done: st('#chat .mes_edit_buttons .mes_edit_done'), copy: st('#chat .mes_edit_buttons .mes_edit_copy'), inside, n: btns.length };
    });
    await shot(page, 't11-edit');
    check('edit buttons stay inside the bubble (side panel open)', ed.inside && ed.n >= 6, JSON.stringify({ inside: ed.inside, n: ed.n }));
    check('edit buttons: round white, ✓ in the gradient', ed.done && ed.done.w > 20 && ed.done.r === 15 && ed.done.img.includes('gradient') && ed.copy && ed.copy.bg === 'rgba(255, 255, 255, 0.95)', JSON.stringify(ed));
    await page.evaluate(() => document.querySelector('#chat .mes_edit_buttons .mes_edit_cancel')?.click());
    await page.waitForTimeout(400);
    const ink = await page.evaluate(() => [...document.querySelectorAll('#leftSendForm > *, #rightSendForm > *')].filter((e) => e.getClientRects().length && e.id !== 'send_but' && !e.classList.contains('mes_stop')).map((e) => getComputedStyle(e).color));
    check('input icons in the theme ink', ink.every((c) => c === 'rgb(91, 102, 129)'), ink.join(' '));

    /* ---------- 4. lobby corner ---------- */
    await page.evaluate(() => document.querySelector('#option_close_chat')?.click());
    await page.waitForTimeout(1500);
    const lb = await page.evaluate(() => {
        const el = document.querySelector('#mst-lobby');
        const r = (s) => el.querySelector(s)?.getBoundingClientRect().toJSON();
        return { lobby: document.documentElement.classList.contains('mst-lobby'), shown: getComputedStyle(el).display, kao: el.querySelector('.mst-lb-kao').textContent, kaoR: r('.mst-lb-kao'), say: r('.mst-lb-say'), me: r('.mst-lb-me'), vw: innerWidth, sideOpen: document.documentElement.classList.contains('mst-side-open') };
    });
    await shot(page, 't11-lobby');
    check('lobby: kaomoji and bubble top left, 나 top right', lb.lobby && lb.shown === 'block' && lb.kao.includes('◜') && lb.kaoR.left < (lb.sideOpen ? 150 : 40) && lb.say.top > lb.kaoR.top && lb.me.right > lb.vw - 40 && lb.me.width === 48, JSON.stringify(lb));
    // 0.1.60: the lobby has the side panel too, showing me (the persona); the corner moves right of it
    await page.waitForTimeout(1500);
    const me = await page.evaluate(() => {
        const side = document.querySelector('#mst-side');
        const open = document.documentElement.classList.contains('mst-side-open');
        const shown = getComputedStyle(open ? side : document.querySelector('#mst-side-tab')).display !== 'none';
        return { shown, me: side.classList.contains('mst-side-me'), change: getComputedStyle(side.querySelector('.mst-side-change')).display, open, kao: document.querySelector('.mst-lb-kao').getBoundingClientRect().left };
    });
    check('lobby: side panel shows me, no character buttons, corner not under it', me.shown && me.me && me.change === 'none' && (!me.open || me.kao >= 104), JSON.stringify(me));
    await page.click('#mst-lobby .mst-lb-me');
    await page.waitForTimeout(800);
    check('나 opens the persona drawer', await page.evaluate(() => document.querySelector('#persona-management-button > .drawer-content').classList.contains('openDrawer')));
    await page.evaluate(() => document.querySelector('#persona-management-button .mst-dx-b')?.click());
    await page.waitForTimeout(500);
    await openChat(page);
    await page.waitForTimeout(1200);
    check('lobby corner hidden in a chat, side panel back', await page.evaluate(() => !document.documentElement.classList.contains('mst-lobby') && getComputedStyle(document.querySelector('#mst-lobby')).display === 'none' && getComputedStyle(document.querySelector('#mst-side')).display !== 'none'));

    await page.evaluate(() => { const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].data; d.side.shorts = ['menu', 'quick', 'preset', 'char']; });
    await setModules(page, {});
    await page.waitForTimeout(300);
    check('theme off: no lobby corner', await page.evaluate(() => !document.querySelector('#mst-lobby') && !document.documentElement.classList.contains('mst-lobby')));
    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: 'default_Seraphina.png' }) });
    }, FILE);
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
