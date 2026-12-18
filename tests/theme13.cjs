// Dreamcore theme 0.1.41: decoration step 1 (bubble fringe, corner stickers, ticket names, speech highlighter,
// thought glass, wave quote, dream diary code block), the decoration option, and toolbox items that other
// extensions add to the ≡ menu with addEventListener. Android phone.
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

const FILE = 'mst-theme13';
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

const look = (page) => page.evaluate(() => {
    const m = document.querySelector('#chat .mes[mesid="2"]');
    const st = (el, pseudo) => el ? getComputedStyle(el, pseudo) : null;
    const after = (id) => { const cs = st(document.querySelector(`#chat .mes[mesid="${id}"]`), '::after'); return cs ? cs.backgroundImage.slice(0, 400) + '|' + cs.content : null; };
    const name = st(m.querySelector('.name_text'));
    const q = st(m.querySelector('.mes_text q'));
    const em = st(m.querySelector('.mes_text em'));
    const bq = st(m.querySelector('.mes_text blockquote'));
    const pre = m.querySelector('.mes_text pre');
    const tape = st(pre, '::before');
    const rect = m.getBoundingClientRect();
    return {
        shadow: st(m).boxShadow,
        stickers: [0, 1, 2, 3].map(after),
        nameBg: name.backgroundColor, nameMask: (name.webkitMaskImage || name.maskImage || '').slice(0, 15),
        qBg: q.backgroundImage.slice(0, 20), emBg: em.backgroundColor, bqBg: bq.backgroundImage.slice(0, 20), bqBorder: bq.borderLeftWidth,
        preBg: st(pre).backgroundImage.slice(0, 20), tape: tape.content + '|' + tape.width,
        codeBg: st(pre.querySelector('code')).backgroundColor,
        width: rect.width, overflowX: document.getElementById('chat').scrollWidth - document.getElementById('chat').clientWidth,
    };
});

async function run(browser) {
    console.log('\n[phone]');
    const context = await browser.newContext(devices['Pixel 7']);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await setModules(page, { 'dream-theme': true });
    await openChat(page);
    await page.waitForTimeout(1500);

    await setOption(page, 'deco', true);
    await page.waitForTimeout(300);
    const on = await look(page);
    await page.evaluate(() => document.querySelector('#chat .mes[mesid="2"]').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    await shot(page, 't13-deco');
    if (SHOTS) { const b = await page.locator('#chat .mes[mesid="2"]').boundingBox(); await page.screenshot({ path: path.join(SHOTS, 't13-mes.png'), clip: { x: 0, y: Math.max(0, b.y - 16), width: 412, height: Math.min(b.height + 30, 700) } }); }
    check('bubble edge: green / pink fringe', /176, 210, 188/.test(on.shadow) && /226, 184, 204/.test(on.shadow), on.shadow);
    check('character bubbles get a sticker, the user bubble none', on.stickers[0].startsWith('url("data:image/svg') && on.stickers[2].startsWith('url("data:image/svg') && on.stickers[3].startsWith('url("data:image/svg') && !on.stickers[1].startsWith('url'), JSON.stringify(on.stickers));
    check('stickers take turns (cloud, shard, sparkle)', on.stickers[0] !== on.stickers[2] && on.stickers[2] !== on.stickers[3]);
    check('name as a ticket', on.nameBg === 'rgb(223, 233, 244)' && on.nameMask.startsWith('radial'), JSON.stringify([on.nameBg, on.nameMask]));
    check('"speech" highlighter, *thought* glass', on.qBg.startsWith('linear-gradient') && on.emBg !== 'rgba(0, 0, 0, 0)', JSON.stringify([on.qBg, on.emBg]));
    check('quote: wave line, no straight bar', on.bqBg.startsWith('url(') && on.bqBorder === '0px', JSON.stringify([on.bqBg, on.bqBorder]));
    check('code block: diary grid with tape', on.preBg.startsWith('linear-gradient') && on.tape.startsWith('""') && on.codeBg === 'rgba(0, 0, 0, 0)', JSON.stringify([on.preBg, on.tape, on.codeBg]));
    check('nothing sticks out sideways', on.overflowX <= 0, String(on.overflowX));

    await setOption(page, 'deco', false);
    await page.waitForTimeout(300);
    const plain = await look(page);
    check('decoration option off: no stickers, plain name and text', !plain.stickers[0].startsWith('url') && plain.nameBg === 'rgba(0, 0, 0, 0)' && !plain.preBg.startsWith('linear'), JSON.stringify([plain.stickers[0], plain.nameBg, plain.preBg]));
    await setOption(page, 'deco', true);
    await page.waitForTimeout(300);

    // an extension's ≡ menu row that only listens with addEventListener (like 확장 장바구니)
    await page.evaluate(() => {
        const a = document.createElement('a');
        a.id = 'mst_test_cart';
        a.className = 'interactable';
        a.innerHTML = '<i class="fa-lg fa-solid fa-cart-shopping"></i><span>시험 장바구니</span>';
        a.addEventListener('click', () => { window.mstCartOpened = (window.mstCartOpened || 0) + 1; });
        document.querySelector('#options .options-content').append(a);
    });
    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(400);
    await page.click('#mst-dial .mst-dial-b[data-act="tools"]');
    await page.waitForTimeout(400);
    const chip = page.locator('#mst-dial .mst-dial-chip', { hasText: '시험 장바구니' });
    check('toolbox shows the extension\'s ≡ row', await chip.count() === 1);
    if (await chip.count()) await chip.click();
    await page.waitForTimeout(400);
    check('pressing it in the toolbox runs the extension (once)', await page.evaluate(() => window.mstCartOpened) === 1, String(await page.evaluate(() => window.mstCartOpened)));
    await page.evaluate(() => document.getElementById('mst_test_cart')?.remove());

    await setModules(page, {});
    await page.waitForTimeout(300);
    const off = await page.evaluate(() => getComputedStyle(document.querySelector('#chat .mes[mesid="0"]'), '::after').backgroundImage);
    check('theme off: no stickers', !off.startsWith('url'), off);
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
