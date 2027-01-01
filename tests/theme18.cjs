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
    const f = document.getElementById('form_sheld').getBoundingClientRect();
    const row = getComputedStyle(document.getElementById('mst-dc-row'));
    return { tuck: document.documentElement.classList.contains('mst-tuck'), formTop: Math.round(f.top), vh: innerHeight, rowOp: row.opacity,
        chatBottom: Math.round(document.getElementById('chat').getBoundingClientRect().bottom) };
});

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
    await setOption(page, 'tapHide', true);
    await openChat(page);
    await page.waitForFunction(() => document.querySelector('#chat .last_mes')?.textContent.includes('One more.'), null, { timeout: 20000 });
    await page.waitForTimeout(2500);
    const a = await state(page);
    const aw = await page.evaluate(() => Math.round(document.querySelector('#chat .last_mes').getBoundingClientRect().width));
    // empty space: the chat's top-left padding area below the last message
    const empty = await page.evaluate(() => {
        const chat = document.getElementById('chat');
        const r = chat.getBoundingClientRect();
        for (let y = r.bottom - 30; y > r.top + 20; y -= 20) for (const x of [6, r.width / 2, r.width - 8]) {
            const el = document.elementFromPoint(x, y);
            if (el && (el === chat || chat.contains(el)) && !el.closest('.mes, button, a')) return { x, y };
        }
        return null;
    });
    check('found an empty spot in the chat', !!empty, JSON.stringify(empty));
    if (!empty) return;
    await page.mouse.click(empty.x, empty.y);
    await page.waitForTimeout(750);
    const b = await state(page);
    await shot(page, 't18-tucked');
    check('tap on empty space tucks the bottom away, leaving a thin handle', b.tuck && b.vh - b.formTop <= 20 && b.vh - b.formTop >= 8 && b.rowOp === '0', JSON.stringify([a, b]));
    check('the chat grows into the room', b.chatBottom > a.chatBottom + 40, JSON.stringify([a.chatBottom, b.chatBottom]));
    await page.mouse.click(206, b.vh - 8);
    await page.waitForTimeout(750);
    const c = await state(page);
    check('tapping the handle brings it back', !c.tuck && c.formTop === a.formTop && c.rowOp === '1', JSON.stringify(c));
    const mb = await page.locator('#chat .mes[mesid="2"] .mes_text').boundingBox();
    await page.mouse.click(mb.x + 20, mb.y + 10);
    await page.waitForTimeout(750);
    check('0.1.79: a tap on a message tucks too', (await state(page)).tuck);
    await page.mouse.click(mb.x + 20, mb.y + 10);
    await page.waitForTimeout(750);
    check('0.1.80: a second tap stays tucked (only the handle brings it back)', (await state(page)).tuck);
    const widths = await page.evaluate(() => { const s = document.getElementById('sheld'); return { w: Math.round(document.querySelector('#chat .last_mes').getBoundingClientRect().width), over: s.scrollHeight > s.clientHeight, ov: getComputedStyle(s).overflowY }; });
    check('0.1.80: tucked, the outer frame has no scrollbar and bubbles keep their width', widths.w === aw && widths.ov === 'hidden', JSON.stringify([aw, widths]));
    await page.click('#mst-tuck-handle');
    await page.waitForTimeout(750);
    check('the handle brings it back', !(await state(page)).tuck);
    const qrIn = await page.evaluate(() => { const p = document.querySelector('#form_sheld [class*="qr"], #form_sheld [id*="qr"]'); if (!p) return 'none'; p.dispatchEvent(new MouseEvent('click', { bubbles: true })); return p.id || p.className; });
    await page.waitForTimeout(300);
    check('a tap inside the input area (QR panel lives there) does not tuck', !(await state(page)).tuck, qrIn);
    await page.keyboard.press('Escape').catch(() => {});
    await page.mouse.click(empty.x, empty.y);
    await page.waitForTimeout(750);
    await page.click('#send_textarea', { force: true }).catch(() => {});
    await page.waitForTimeout(750);
    const d = await state(page);
    check('focusing the input brings it back', !d.tuck, JSON.stringify(d));
    await page.mouse.click(empty.x, empty.y);
    await page.waitForTimeout(750);
    check('a tap while the input has focus (no keyboard) still tucks', (await state(page)).tuck);
    await page.click('#mst-tuck-handle');
    await page.waitForTimeout(750);
    await page.evaluate(() => document.activeElement?.blur());
    await setOption(page, 'tapHide', false);
    await page.mouse.click(empty.x, empty.y);
    await page.waitForTimeout(750);
    check('option off: nothing tucks', !(await state(page)).tuck);
    await setOption(page, 'tapHide', true);
    // 0.1.83: a triple tap opens the editor; tucking must not happen under it, and the frame stays put.
    {
        const mb2 = await page.locator('#chat .last_mes .mes_text').boundingBox();
        await page.mouse.click(mb2.x + 30, mb2.y + 8);
        await page.waitForTimeout(120);
        await page.evaluate(() => { document.querySelector('#chat .last_mes .mes_edit')?.click(); });
        await page.waitForTimeout(900);
        const e1 = await page.evaluate(() => ({ editing: !!document.querySelector('#chat .edit_textarea'), tuck: document.documentElement.classList.contains('mst-tuck'), top: document.getElementById('sheld').scrollTop }));
        check('0.1.83: a tap that leads into the editor does not tuck', e1.editing && !e1.tuck && e1.top === 0, JSON.stringify(e1));
        await page.mouse.click(mb2.x + 30, mb2.y + 4);
        await page.waitForTimeout(750);
        check('0.1.83: no tucking while a message is being edited', !(await state(page)).tuck);
        await page.evaluate(() => { document.querySelector('#chat .last_mes .mes_edit_cancel')?.click(); document.activeElement?.blur(); });
        await page.waitForTimeout(400);
    }
    // 0.1.79: reasoning block, sample 1 night sky behind the curtain.
    const rs = await page.evaluate(() => {
        const t = document.querySelector('#message_template .mes_reasoning_details');
        const host = document.querySelector('#chat .last_mes .mes_text');
        if (!t || !host) return null;
        const d = t.cloneNode(true); d.open = true; d.id = 'mst-test-rs';
        d.querySelector('.mes_reasoning_header_title').textContent = '2분 동안 생각함';
        d.querySelector('.mes_reasoning').innerHTML = '<p><code>[CRITICAL INSTRUCTION]</code> 그녀는 방금 면접 이야기를 꺼냈다. 표정을 먼저 읽고, 묻기 전에 의자를 당겨 앉는 편이 자연스럽겠다…</p>';
        d.dataset.hasContent = 'true'; host.closest('.mes').classList.add('reasoning');
        host.before(d);
        const chat = document.getElementById('chat'); chat.scrollTop = chat.scrollHeight;
        const r = d.querySelector('.mes_reasoning');
        const sum = getComputedStyle(d.querySelector('.mes_reasoning_summary'));
        const btn = getComputedStyle(d.querySelector('.mes_reasoning_copy'));
        const open = { sum: sum.backgroundImage, sky: getComputedStyle(r, '::before').backgroundImage, pad: parseFloat(getComputedStyle(r).paddingTop), rim: getComputedStyle(r).borderTopWidth, mask: getComputedStyle(r).maskImage || getComputedStyle(r).webkitMaskImage, end: getComputedStyle(r, '::after').backgroundImage, btn: btn.backgroundImage + ' ' + btn.borderTopWidth };
        d.open = false;
        const s2 = getComputedStyle(d.querySelector('.mes_reasoning_summary'));
        const closed = { bar: s2.backgroundImage, h: parseFloat(s2.height), border: s2.borderBottomWidth, mask: s2.maskImage || s2.webkitMaskImage };
        d.open = true;
        return { open, closed, cap: getComputedStyle(d.querySelector('.mes_reasoning_header_title'), '::before').content };
    });
    await page.waitForTimeout(600);
    await shot(page, 't18-reasoning');
    check('reasoning: folded = rimless fading night strip; open = big moon sky, no box, edges fade, star-eye-star end, quiet buttons', !!rs && /rs-strip/.test(rs.closed.bar) && rs.closed.h < 60 && rs.closed.border === '0px' && /gradient/.test(rs.closed.mask) && rs.open.sum === 'none' && /rs-moonsky/.test(rs.open.sky) && rs.open.pad > 90 && rs.open.rim === '0px' && /gradient/.test(rs.open.mask) && /svg/.test(rs.open.end) && rs.open.btn === 'none 0px' && /DREAMING/.test(rs.cap), JSON.stringify(rs));
    await page.evaluate(() => { document.getElementById('mst-test-rs').open = false; });
    await page.waitForTimeout(300);
    await shot(page, 't18-reasoning-closed');
    const mark = await page.evaluate(async () => {
        const d = document.getElementById('mst-test-rs');
        const h = d.querySelector('.mes_reasoning_header');
        const t = d.querySelector('.mes_reasoning_header_title');
        const closed = getComputedStyle(h, '::before').transform;
        d.open = true;
        await new Promise((r) => setTimeout(r, 300));
        const open = getComputedStyle(h, '::before').transform;
        const panel = getComputedStyle(d.querySelector('.mes_reasoning')).boxShadow;
        d.open = false;
        return { tri: getComputedStyle(h, '::before').content, closed, open, words: getComputedStyle(t).fontSize, chevron: getComputedStyle(d.querySelector('.mes_reasoning_arrow')).display, panel };
    });
    check('0.1.84: the triangle is the fold mark (turns when open), no time words, no chevron', mark.tri === '"▶"' && mark.closed === 'none' && mark.open !== 'none' && mark.words === '0px' && mark.chevron === 'none', JSON.stringify(mark));
    check('0.1.84: the open panel has no pink/sky double outline', !/156, 200, 230|235, 160, 188/.test(mark.panel), mark.panel);
    // 0.1.84: coming back from the home screen, the height is held for a moment.
    const held = await page.evaluate(async () => {
        const root = document.documentElement;
        const before = root.style.getPropertyValue('--mst-app-h');
        let vis = 'hidden';
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis });
        document.dispatchEvent(new Event('visibilitychange'));
        vis = 'visible';
        document.dispatchEvent(new Event('visibilitychange'));
        return before;
    });
    await page.setViewportSize({ width: 384, height: 700 });
    await page.waitForTimeout(300);
    const during = await page.evaluate(() => document.documentElement.style.getPropertyValue('--mst-app-h'));
    await page.waitForTimeout(1200);
    const after = await page.evaluate(() => document.documentElement.style.getPropertyValue('--mst-app-h'));
    check('0.1.84: right after coming back the screen height holds, then is measured once', during === held && after === '700px', JSON.stringify([held, during, after]));
    await page.setViewportSize({ width: 384, height: 790 });
    await page.waitForTimeout(400);
    const bars = await page.evaluate(() => {
        const els = [document.getElementById('chat'), document.getElementById('sheld'), document.querySelector('#extensions_settings'), document.querySelector('.drawer-content')].filter(Boolean);
        return els.map((e) => getComputedStyle(e).scrollbarWidth);
    });
    check('0.1.86: no scrollbars in the chat or the windows', bars.length > 0 && bars.every((b) => b === 'none'), JSON.stringify(bars));
    check('no page errors', errors.length === 0, errors.join(' | '));
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    try { await run(browser); } finally { await browser.close(); }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
