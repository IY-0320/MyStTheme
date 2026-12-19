// Dream theme 0.1.95: the message ⋯ in the room between messages (option dcPlace, default 'gap') or inside the
// bubble ('inside'), buttons taken out of the ⋯ (option dcPins), and × for delete.
const { chromium } = require('playwright');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const setup = (page) => page.evaluate(async ({ BASE }) => {
    const c = SillyTavern.getContext();
    const mods = c.extensionSettings.MyStTheme.modules;
    for (const rec of Object.values(mods)) rec.enabled = false;
    mods['dream-theme'].enabled = true;
    mods['dream-theme'].options ??= {};
    Object.assign(mods['dream-theme'].options, { tapHide: false, dcPlace: 'gap', dcPins: [] });
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
}, { BASE });

const setOption = (page, key, value) => page.evaluate(async ({ key, value, BASE }) => {
    const c = SillyTavern.getContext();
    c.extensionSettings.MyStTheme.modules['dream-theme'].options[key] = value;
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.notifyOptionChange('dream-theme', key);
}, { key, value, BASE });

const FILE = 'mst-theme21';
const openChat = (page) => page.evaluate(async ({ FILE }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
        { name: ch.name, is_user: false, send_date: now, mes: 'Hello there. The pool is quiet tonight.' },
        { name: 'User', is_user: true, send_date: now, mes: 'Hi.' },
        { name: ch.name, is_user: false, send_date: now, mes: 'One more line, a little longer so it wraps around once or twice on a phone.' },
        { name: ch.name, is_user: false, send_date: now, mes: 'Last.' }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE });

const geo = (page, id) => page.evaluate((id) => {
    const m = document.querySelector(`#chat .mes[mesid="${id}"]`);
    const prev = document.querySelector(`#chat .mes[mesid="${id - 1}"]`);
    const more = m.querySelector(':scope > .mst-dc-more');
    const pins = m.querySelector(':scope > .mst-dc-pins');
    const r = (el) => el ? el.getBoundingClientRect() : null;
    const mr = r(m), pr = r(prev), or = r(more);
    return {
        gap: Math.round(mr.top - pr.bottom),
        moreAbove: Math.round(mr.top - or.bottom),
        moreRight: Math.round(mr.right - or.right),
        moreOpacity: getComputedStyle(more).opacity,
        pins: pins ? [...pins.children].map((p) => p.dataset.pin) : [],
        pinsOpacity: pins ? getComputedStyle(pins).opacity : '',
        pinsBelowLine: pins ? Math.round(r(pins).bottom - mr.top) : null,
    };
}, id);

async function run(browser) {
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await setup(page);
    await setOption(page, 'dcPlace', 'gap'); // an earlier test may have left 'inside' saved with the module already running
    await setOption(page, 'dcPins', []);
    await openChat(page);
    await page.waitForTimeout(1500);

    let g = await geo(page, 3);
    check('gap mode (default): more room between messages', g.gap >= 38, g.gap);
    check('gap mode: ⋯ sits in that room above the bubble, at the right, always shown', g.moreAbove >= 0 && g.moreRight >= 0 && g.moreRight < 20 && Number(g.moreOpacity) > 0.5, JSON.stringify(g));

    // × for delete in the menu
    await page.click('#chat .mes[mesid="3"] .mst-dc-more');
    await page.waitForTimeout(250);
    const del = await page.evaluate(() => [...document.querySelectorAll('#mst-dc-menu .mst-dc-danger i')].map((i) => i.className).join('|'));
    check('menu: delete shows ×', /fa-xmark/.test(del) && !/trash/.test(del), del);
    await page.evaluate(() => document.getElementById('mst-dc-menu-shade')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await page.waitForTimeout(200);

    // pins
    await setOption(page, 'dcPins', ['edit', 'hide', 'delete']);
    await page.waitForTimeout(300);
    g = await geo(page, 3);
    check('pins: chosen buttons beside the ⋯, in the same room, shown', g.pins.join() === 'edit,hide,delete' && Number(g.pinsOpacity) > 0.5 && g.pinsBelowLine <= 0, JSON.stringify(g));
    const xIcon = await page.evaluate(() => document.querySelector('#chat .mes[mesid="3"] .mst-dc-pin[data-pin="delete"]').className);
    check('pins: delete is ×', /fa-xmark/.test(xIcon), xIcon);
    if (SHOTS) { await page.evaluate(() => document.querySelector('#chat .mes[mesid="3"]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); const b = await page.locator('#chat .mes[mesid="3"]').boundingBox(); await page.screenshot({ path: path.join(SHOTS, 't21-gap.png'), clip: { x: 0, y: Math.max(0, b.y - 90), width: 412, height: b.height + 130 } }); }
    await page.click('#chat .mes[mesid="3"] .mst-dc-pin[data-pin="edit"]');
    await page.waitForTimeout(500);
    const editing = await page.evaluate(() => !!document.querySelector('#chat .mes[mesid="3"] #curEditTextarea'));
    check('pins: the edit pin opens the editor', editing);
    await page.evaluate(() => document.querySelector('#chat .mes[mesid="3"] .mes_edit_cancel')?.click());
    await page.waitForTimeout(400);
    await page.click('#chat .mes[mesid="3"] .mst-dc-pin[data-pin="hide"]');
    await page.waitForTimeout(600);
    const hidden = await page.evaluate(() => [document.querySelector('#chat .mes[mesid="3"]').getAttribute('is_system'), getComputedStyle(document.querySelector('#chat .mes[mesid="3"] .mst-dc-pin[data-pin="hide"]'), '::before').content]);
    check('pins: the eye leaves the message out of the prompt and shows crossed out', hidden[0] === 'true' && hidden[1] === '"\uf070"', JSON.stringify(hidden));
    await page.click('#chat .mes[mesid="3"] .mst-dc-pin[data-pin="hide"]');
    await page.waitForTimeout(600);

    // inside mode: the old way
    await setOption(page, 'dcPlace', 'inside');
    await page.evaluate(() => document.body.click()); // a tap outside the bubbles hides the ⋯
    await page.waitForTimeout(300);
    g = await geo(page, 3);
    check('inside mode: messages close up again, ⋯ hidden until a tap', g.gap < 30 && Number(g.moreOpacity) === 0 && Number(g.pinsOpacity) === 0, JSON.stringify(g));
    await page.click('#chat .mes[mesid="3"] .mes_text');
    await page.waitForTimeout(300);
    g = await geo(page, 3);
    check('inside mode: a tap shows ⋯ and pins inside the bubble', Number(g.moreOpacity) > 0.5 && Number(g.pinsOpacity) > 0.5 && g.moreAbove < 0, JSON.stringify(g));
    if (SHOTS) { const b = await page.locator('#chat .mes[mesid="3"]').boundingBox(); await page.screenshot({ path: path.join(SHOTS, 't21-inside.png'), clip: { x: 0, y: Math.max(0, b.y - 30), width: 412, height: b.height + 60 } }); }

    await setOption(page, 'dcPins', []);
    await setOption(page, 'dcPlace', 'gap');
    await page.waitForTimeout(300);
    check('pins off: no pin row left', await page.evaluate(() => !document.querySelector('#chat .mst-dc-pins')));
    check('no page errors', errors.length === 0, errors.join(' | '));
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
