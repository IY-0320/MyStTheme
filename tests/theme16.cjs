// Dreamcore theme 0.1.54: the lobby keeps only SillyTavern's recent chats, as little memo windows.
// The logo, help links, temporary chat, the assistant's welcome message and the shortcut buttons are hidden
// while the theme is on and come back when it is off. Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme16.cjs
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

const look = (page) => page.evaluate(() => {
    const shown = (sel) => { const el = document.querySelector(sel); return !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0; };
    const card = document.querySelector('#chat .recentChat:not(.hidden)');
    const cs = card ? getComputedStyle(card) : null;
    const name = card?.querySelector('.chatNameContainer')?.getBoundingClientRect();
    const r = card?.getBoundingClientRect();
    const mes = [...document.querySelectorAll('#chat > .mes')].filter((m) => getComputedStyle(m).display !== 'none').length;
    return {
        logo: shown('.welcomeHeaderTitle'), links: shown('.welcomeShortcuts'), title: shown('.recentChatsTitle'), mes,
        cards: document.querySelectorAll('#chat .recentChat:not(.hidden)').length,
        border: cs?.borderTopWidth, radius: cs?.borderTopLeftRadius, bar: cs?.boxShadow.includes('238, 214, 226'),
        nameInBar: name && r ? Math.round(name.top - r.top) : null,
        stats: shown('#chat .recentChat .chatStats'),
        heading: getComputedStyle(document.querySelector('.welcomeRecent'), '::before').content,
    };
});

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

    await setModules(page, {});
    await page.waitForTimeout(500);
    const off = await look(page);
    check('theme off: SillyTavern start screen as usual', off.logo && off.links && off.title && off.mes >= 1, JSON.stringify(off));

    await setModules(page, { 'dream-theme': true });
    await page.waitForTimeout(1200);
    const on = await look(page);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't16-lobby.png') });
    check('logo, links, temporary chat, recent chats title hidden', !on.logo && !on.links && !on.title, JSON.stringify(on));
    check('welcome message and shortcut buttons hidden', on.mes === 0, String(on.mes));
    check('recent chats still listed', on.cards >= 1, String(on.cards));
    check('"최근 꿈" heading', on.heading === '"최근 꿈"', on.heading);
    check('memo window: 2px border, square, pink title bar', on.border === '2px' && on.radius === '0px' && on.bar, JSON.stringify([on.border, on.radius, on.bar]));
    check('name and date sit in the title bar', on.nameInBar !== null && on.nameInBar < 6, String(on.nameInBar));
    check('message count and file size hidden', !on.stats);

    // pinned chat: sky blue bar
    const pinned = await page.evaluate(() => {
        const card = document.querySelector('#chat .recentChat:not(.hidden)');
        const pin = document.createElement('div'); pin.className = 'recentChatPinned'; card.prepend(pin);
        const v = getComputedStyle(card).boxShadow.includes('207, 224, 242');
        pin.remove(); return v;
    });
    check('pinned chat gets the sky blue bar', pinned);

    // SillyTavern's "hide recent chats" state does not hide the list here
    const hiddenState = await page.evaluate(() => {
        const p = document.querySelector('.welcomePanel'); p.classList.add('recentHidden');
        const v = getComputedStyle(p.querySelector('.welcomeRecent')).display; p.classList.remove('recentHidden'); return v;
    });
    check('list shows even if SillyTavern had it hidden', hiddenState !== 'none', hiddenState);

    // buttons stay usable
    const btn = await page.evaluate(() => { const b = document.querySelector('#chat .recentChat .chatActions .renameChat'); const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return [Math.round(r.width), b.contains(hit)]; });
    check('rename button visible and tappable', btn[0] >= 15 && btn[1], JSON.stringify(btn));

    await setModules(page, {});
    await page.waitForTimeout(500);
    const back = await look(page);
    check('theme off again: everything back', back.logo && back.links && back.title && back.mes >= 1 && back.stats, JSON.stringify(back));
    check('no page errors', errors.length === 0, errors.join(' / '));
    await browser.close();
    console.log(failed ? `${failed} failed` : 'all passed');
    process.exit(failed ? 1 : 0);
})();
