// Dreamcore theme 0.1.39: two-row input (text on top, icons below), one-row option, gives way to the ST Tailor
// script's own layout, Interpres' input translate icon. Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme12.cjs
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

const FILE = 'mst-theme12';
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

const setOption = (page, key, value) => page.evaluate(async ({ key, value, BASE }) => {
    const c = SillyTavern.getContext();
    c.extensionSettings.MyStTheme.modules['dream-theme'].options[key] = value;
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.notifyOptionChange('dream-theme', key);
}, { key, value, BASE });

const layout = (page) => page.evaluate(() => {
    const r = (s) => document.querySelector(s)?.getBoundingClientRect();
    const ta = r('#send_textarea');
    const send = r('#send_but');
    const form = r('#send_form');
    const icons = [...document.querySelectorAll('#leftSendForm > *, #rightSendForm > *')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect());
    return {
        taTop: ta.top, taBottom: ta.bottom, taW: ta.width, formW: form.width, formLeft: form.left, formRight: form.right,
        sendTop: send.top, sendRight: send.right,
        iconsBelow: icons.every((b) => b.top >= ta.bottom - 2),
        lastRight: Math.max(...[...document.querySelectorAll('#rightSendForm > *')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().right)),
        iconsBeside: icons.some((b) => b.top < ta.bottom - 2),
    };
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
    await openChat(page);
    await page.waitForTimeout(1500);
    // what Interpres adds before the send button
    await page.evaluate(() => {
        const b = document.createElement('div');
        b.id = 'icb_input_translate';
        b.className = 'interactable';
        b.innerHTML = '<i class="fa-graphite fa-thin fa-language" aria-hidden="true"></i>';
        document.getElementById('send_but').before(b);
    });
    await page.waitForTimeout(300);

    const two = await layout(page);
    await shot(page, 't12-two');
    if (SHOTS) { const b = await page.locator('#send_form').boundingBox(); await page.screenshot({ path: path.join(SHOTS, 't12-icon.png'), clip: { x: b.x + b.width - 90, y: b.y + b.height - 50, width: 90, height: 50 } }); }
    check('two rows: text across the whole input on top', two.taW > two.formW - 40, JSON.stringify(two));
    check('two rows: all icons below the text, the right buttons at the right end', two.iconsBelow && two.formRight - two.lastRight < 16, JSON.stringify(two));
    const icon = await page.evaluate(() => {
        const i = document.querySelector('#icb_input_translate > i');
        const cs = getComputedStyle(i, '::before');
        return { mask: (cs.webkitMaskImage || cs.maskImage || '').slice(0, 30), content: cs.content, w: Math.round(parseFloat(cs.width)), color: getComputedStyle(i).color };
    });
    // 0.1.55: the thin line icons (icons.css, Lucide) draw it like every other input icon
    check('Interpres translate icon: thin line picture in the theme ink', icon.mask.startsWith('url("data:image/svg') && icon.w === 20 && icon.color === 'rgb(91, 102, 129)', JSON.stringify(icon));
    const others = await page.evaluate(() => {
        const f = document.getElementById('rightSendForm');
        const d = document.createElement('div'); d.innerHTML = '<i class="fa-solid fa-plug"></i>'; f.prepend(d);
        const cs = getComputedStyle(d.firstElementChild, '::before');
        const send = getComputedStyle(document.getElementById('send_but'), '::before');
        const v = [(cs.webkitMaskImage || cs.maskImage || '').includes('svg'), cs.content, (send.webkitMaskImage || send.maskImage || '').includes('svg')];
        d.remove(); return v;
    });
    check('other input icons (plug, send arrow) become thin line pictures', others[0] && others[1] === '""' && others[2], JSON.stringify(others));

    await setOption(page, 'inputRows', 'single');
    await page.waitForTimeout(400);
    const one = await layout(page);
    await shot(page, 't12-one');
    check('one-row option: icons beside the text', one.iconsBeside && one.taW < one.formW - 60, JSON.stringify(one));
    await setOption(page, 'inputRows', 'double');
    await page.waitForTimeout(300);

    // the ST Tailor script lays it out itself: ours gives way
    await page.evaluate(() => document.getElementById('nonQRFormItems').setAttribute('data-stt-input-layout', 'single'));
    await page.waitForTimeout(300);
    const tailor = await page.evaluate(() => ({ wrap: getComputedStyle(document.getElementById('nonQRFormItems')).flexWrap, order: getComputedStyle(document.getElementById('send_textarea')).order }));
    check('Tailor\'s own layout: the theme leaves the order and wrapping alone', tailor.wrap === 'nowrap' && tailor.order !== '-1', JSON.stringify(tailor));
    await page.evaluate(() => document.getElementById('nonQRFormItems').setAttribute('data-stt-input-layout', 'theme'));
    await page.waitForTimeout(300);
    check('Tailor "테마 그대로": two rows again', (await layout(page)).iconsBelow);
    await page.evaluate(() => { document.getElementById('nonQRFormItems').removeAttribute('data-stt-input-layout'); document.getElementById('icb_input_translate')?.remove(); });

    // typing a long text: the text grows on top, icons stay one row below
    await page.fill('#send_textarea', 'long line '.repeat(30));
    await page.waitForTimeout(400);
    const long = await layout(page);
    check('long text grows on top, icons still below', long.iconsBelow && long.taBottom - long.taTop > 50, JSON.stringify(long));
    await shot(page, 't12-long');
    await page.fill('#send_textarea', '');

    await setModules(page, {});
    await page.waitForTimeout(300);
    const off = await page.evaluate(() => getComputedStyle(document.getElementById('send_textarea')).order);
    check('theme off: SillyTavern\'s own input', off !== '-1', off);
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
