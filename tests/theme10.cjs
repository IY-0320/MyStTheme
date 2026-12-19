// Dreamcore theme fixes from the user's phone (0.1.36): side tabs at one height, NAI size in the frame's shape,
// picture position editor, preset panel scroll, ✕ on SillyTavern drawers. Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme10.cjs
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

const FILE = 'mst-theme10';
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
    await openChat(page);
    await page.waitForTimeout(1500);

    /* ---------- 1. both side tabs at one height, just above the bottom row ---------- */
    const tabs = async () => page.evaluate(() => {
        const r = (s) => { const e = document.querySelector(s); const b = e?.getBoundingClientRect(); return b && b.height ? { top: b.top, bottom: b.bottom, mid: (b.top + b.bottom) / 2 } : null; };
        return { tab: r('#mst-side-tab'), close: r('#mst-side .mst-side-close'), row: r('#mst-dc-row .mst-dc-round') };
    });
    await page.evaluate(() => document.documentElement.classList.contains('mst-side-open') || document.querySelector('#mst-side-tab')?.click());
    await page.waitForTimeout(400);
    const open = await tabs();
    await page.click('#mst-side .mst-side-close');
    await page.waitForTimeout(400);
    const closed = await tabs();
    await shot(page, 't10-tab-closed');
    await page.click('#mst-side-tab');
    await page.waitForTimeout(400);
    await shot(page, 't10-tab-open');
    check('open ‹ and closed tab share one height', open.close && closed.tab && Math.abs(open.close.mid - closed.tab.mid) < 3, JSON.stringify({ open: open.close, closed: closed.tab }));
    check('tabs sit just above the ↻ row', closed.tab && closed.row && closed.tab.bottom <= closed.row.top && closed.row.top - closed.tab.bottom < 30, JSON.stringify({ tab: closed.tab, row: closed.row }));

    /* ---------- 2. NAI picture size follows the frame, inside Opus free limits ---------- */
    const size = await page.evaluate(async (BASE) => {
        const m = await import(`${BASE}/modules/dream-theme/nai.js`);
        const f = document.querySelector('#mst-side .mst-side-photo').getBoundingClientRect();
        return { ...m.pictureSize(), ratio: f.width / f.height };
    }, BASE);
    check('NAI size in the frame shape, sides ×64, ≤ 1024×1024 pixels', size.width % 64 === 0 && size.height % 64 === 0 && size.width * size.height <= 1024 * 1024 && size.height > size.width * 2, JSON.stringify(size));

    /* ---------- 3. picker: tag line reads as one sentence, position editor ---------- */
    await page.click('#mst-side .mst-side-change');
    await page.waitForTimeout(800);
    const label = await page.evaluate(() => {
        const l = document.querySelector('#mst-side-pick .mst-side-tags');
        return { kids: l?.children.length, text: l?.lastElementChild?.getBoundingClientRect().width };
    });
    check('tag checkbox line is the box plus one text block', label.kids === 2 && label.text > 150, JSON.stringify(label));
    await shot(page, 't10-picker');
    await page.click('#mst-side-pick .mst-side-fitbtn');
    await page.waitForTimeout(800);
    await shot(page, 't10-fit-before');
    const fb = await page.evaluate(() => document.querySelector('#mst-side-pick .mst-side-fitbox').getBoundingClientRect().toJSON());
    await page.evaluate(() => { const z = document.querySelector('#mst-side-pick .mst-side-zoom input'); z.value = '1.6'; z.dispatchEvent(new Event('input')); });
    await page.mouse.move(fb.x + fb.width / 2, fb.y + fb.height / 2);
    await page.mouse.down();
    await page.mouse.move(fb.x + fb.width / 2 + 40, fb.y + fb.height / 2 + 60, { steps: 6 });
    await page.mouse.up();
    await shot(page, 't10-fit-after');
    const moved = await page.evaluate(() => document.querySelector('#mst-side-pick .mst-side-fitbox :is(img,video)').style.objectPosition);
    await page.click('#mst-side-pick .mst-side-fitsave');
    await page.waitForTimeout(400);
    const saved = await page.evaluate(() => {
        const c = SillyTavern.getContext();
        const fit = c.extensionSettings.MyStTheme.modules['dream-theme'].data.side.fit;
        const img = document.querySelector('#mst-side .mst-side-photo :is(img,video)');
        const url = document.querySelector('#mst-side .mst-side-photo').dataset.src;
        return { fit: fit[url], pos: img?.style.objectPosition, tf: img?.style.transform };
    });
    check('dragging moves the picture in the editor', moved && moved !== '50% 15%', moved);
    check('saved position and zoom show in the side frame', saved.fit && saved.fit.z === 1.6 && saved.pos === `${saved.fit.x}% ${saved.fit.y}%` && saved.tf === 'scale(1.6)', JSON.stringify(saved));
    await shot(page, 't10-side-fitted');
    // put it back
    await page.evaluate(() => { const c = SillyTavern.getContext(); c.extensionSettings.MyStTheme.modules['dream-theme'].data.side.fit = {}; });

    /* ---------- 4. preset panel: a redraw that changes nothing leaves the buttons alone; finger scroll ---------- */
    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(500);
    await page.click('#mst-dial .mst-dial-b[data-act="preset"]');
    await page.waitForTimeout(800);
    const same = await page.evaluate(async () => {
        const first = document.querySelector('#mst-preset .mst-pr-item, #mst-preset .mst-pr-note');
        const c = SillyTavern.getContext();
        await c.eventSource.emit(c.eventTypes.SETTINGS_UPDATED);
        await new Promise((r) => setTimeout(r, 200));
        return first === document.querySelector('#mst-preset .mst-pr-item, #mst-preset .mst-pr-note');
    });
    check('redraw with nothing changed keeps the same buttons', same);
    await page.evaluate(() => { const s = document.querySelector('#mst-preset .mst-pr-scroll'); const d = document.createElement('div'); d.style.height = '2000px'; s.append(d); });
    const sb = await page.evaluate(() => { const r = document.querySelector('#mst-preset .mst-pr-scroll').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; });
    const cdp = await context.newCDPSession(page);
    // while the finger moves, SillyTavern changes its settings: the panel must not swap the buttons
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sb.x, y: sb.y }] });
    for (let i = 1; i <= 12; i++) {
        if (i === 4) await page.evaluate(() => { const c = SillyTavern.getContext(); c.eventSource.emit(c.eventTypes.SETTINGS_UPDATED); });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sb.x, y: sb.y - i * 20 }] });
        await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(500);
    const top = await page.evaluate(() => document.querySelector('#mst-preset .mst-pr-scroll').scrollTop);
    check('finger scroll moves the preset list', top > 100, `scrollTop ${top}`);
    await page.click('#mst-preset [data-act="close"]');
    await page.waitForTimeout(300);

    /* ---------- 5. ✕ on SillyTavern drawers ---------- */
    for (const [holder, name] of [['user-settings-button', 'user'], ['ai-config-button', 'ai'], ['rightNavHolder', 'char'], ['extensions-settings-button', 'ext']]) {
        await toggle(page, holder);
        await page.waitForTimeout(700);
        const x = await page.evaluate((h) => {
            const box = document.querySelector(`#${h} > .drawer-content`);
            const b = box?.querySelector(':scope > .mst-dx .mst-dx-b');
            const r = b?.getBoundingClientRect();
            const br = box?.getBoundingClientRect();
            return { open: box?.classList.contains('openDrawer'), seen: !!r && r.width > 20 && r.right <= br.right + 1 && r.top >= br.top - 1, top: r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b };
        }, holder);
        if (name === 'user') await shot(page, 't10-drawer-x');
        await page.evaluate((h) => document.querySelector(`#${h} > .drawer-content .mst-dx-b`)?.click(), holder);
        await page.waitForTimeout(700);
        const shut = await page.evaluate((h) => !document.querySelector(`#${h} > .drawer-content`).classList.contains('openDrawer'), holder);
        check(`${name}: ✕ shows on the drawer and closes it`, x.open && x.seen && x.top && shut, JSON.stringify({ ...x, shut }));
    }
    // still reachable after scrolling the drawer
    await toggle(page, 'user-settings-button');
    await page.waitForTimeout(700);
    const stuck = await page.evaluate(() => {
        const box = document.querySelector('#user-settings-button > .drawer-content');
        box.scrollTop = 600;
        const b = box.querySelector('.mst-dx-b').getBoundingClientRect();
        const br = box.getBoundingClientRect();
        return { scrolled: box.scrollTop, gap: b.top - br.top };
    });
    check('✕ stays at the top while the drawer scrolls', stuck.scrolled > 0 && stuck.gap >= 0 && stuck.gap < 40, JSON.stringify(stuck));
    await toggle(page, 'user-settings-button');
    await page.waitForTimeout(500);

    await setModules(page, {});
    await page.waitForTimeout(300);
    check('theme off: no ✕ left on drawers', await page.evaluate(() => !document.querySelector('.mst-dx')));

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
