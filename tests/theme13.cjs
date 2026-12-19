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
    // 0.1.78: the bottom bar fades until touched and the first tap only shows it; these checks press it directly
    if (mods['dream-theme']) { mods['dream-theme'].options ??= {}; mods['dream-theme'].options.tapHide = false; }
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
    const after = (id) => st(document.querySelector(`#chat .mes[mesid="${id}"]`), '::after').backgroundImage;
    const name = st(m.querySelector('.name_text'));
    const time = m.querySelector('.timestamp');
    const pre = m.querySelector('.mes_text pre');
    const scene = (sel) => { const el = document.querySelector(`#mst-dream-scene ${sel}`); return el && el.getClientRects().length > 0; };
    return {
        bg: st(m).backgroundColor,
        rim: st(m, '::before').borderTopWidth + '|' + st(m, '::before').filter.slice(0, 11),
        over: ['#mst-wc-over .mst-wc-static', '#mst-wc-over .mst-wc-haze', '#mst-dream-scene .mst-wc-band'].map((x) => { const el = document.querySelector(x); return el ? getComputedStyle(el).display : 'missing'; }).join(',') + (document.querySelector('#mst-wc-over .mst-wc-band') ? ',band-over-chat' : ''),
        timeSize: st(time).fontSize + '|' + st(time).color,
        wave: !!document.querySelector('#mst-wc-defs #mst-wc-wave') && /mst-wc-wave/.test(st(document.querySelector('.mst-dream-arch')).filter),
        stickers: [0, 1, 2, 3].map(after),
        stickerOn: [0, 1, 2, 3].map((id) => st(document.querySelector(`#chat .mes[mesid="${id}"]`), '::after').content),
        band: (() => { const b = st(m, '::before'); return [b.backgroundColor, b.borderTopWidth, b.borderBottomWidth, b.borderLeftWidth, b.borderTopLeftRadius, b.left].join('|'); })(),
        nameClip: name.webkitBackgroundClip || name.backgroundClip, nameBg: name.backgroundImage.slice(0, 30), nameFilter: name.filter,
        timeFont: st(time).fontFamily, timeCut: time.scrollWidth > time.clientWidth + 1,
        q: st(m.querySelector('.mes_text q')).textShadow, em: st(m.querySelector('.mes_text em')).textShadow,
        win: st(pre, '::before').content + '|' + st(pre, '::after').content,
        codeBg: st(pre.querySelector('code')).backgroundColor,
        preImg: st(pre).backgroundImage,
        caption: scene('.mst-wc-cap') ? document.querySelector('#mst-dream-scene .mst-wc-cap').textContent : '',
        clouds: !!document.querySelector('#mst-dream-scene .mst-wc-cloud'), vignette: scene('.mst-wc-vignette'),
        rec: (() => { const ph = document.querySelector('#mst-side .mst-side-photo'); if (!ph) return 'no photo'; const a = st(ph, '::after'); return a.content + '|' + (a.backgroundImage.match(/linear-gradient/g) || []).length; })(),
        sideName: (() => { const n = document.querySelector('#mst-side .mst-side-name'); return n ? (st(n).webkitBackgroundClip || st(n).backgroundClip) + '|' + st(n).filter.slice(0, 11) : 'none'; })(),
        input: st(document.getElementById('send_form')).boxShadow,
        winBtns: /memo-x/.test(st(pre, '::after').backgroundImage) && /st-cat/.test(st(pre, '::after').backgroundImage),
        pieces: document.querySelectorAll('#mst-dream-scene .mst-wc-piece, #mst-dream-scene .mst-wc-moon').length,
        meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
        haze: (() => { const h = document.querySelector('#mst-wc-over .mst-wc-haze'); return h ? st(h).boxShadow : ''; })(),
        overflowX: document.getElementById('chat').scrollWidth - document.getElementById('chat').clientWidth,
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

    const on = await look(page);
    await page.evaluate(() => document.querySelector('#chat .mes[mesid="2"]').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    await shot(page, 't13-deco');
    if (SHOTS) { const b = await page.locator('#chat .mes[mesid="2"]').boundingBox(); await page.screenshot({ path: path.join(SHOTS, 't13-mes.png'), clip: { x: 0, y: Math.max(0, b.y - 16), width: 412, height: Math.min(b.height + 30, 700) } }); }
    check('0.1.87: no box; a see-through band with ruled lines above and below, across the chat, no glitch', on.bg === 'rgba(0, 0, 0, 0)' && /^rgba\(255, 255, 255, 0\.55\)\|1(\.5)?px\|1(\.5)?px\|0px\|0px\|-12px$/.test(on.band) && /\|none/.test(on.rim), JSON.stringify([on.bg, on.band, on.rim]));
    check('static and haze over the chat, scan band only in the background; arch wobbles', on.over === 'block,block,block' && on.wave, JSON.stringify([on.over, on.wave]));
    check('0.1.87: no stickers on the bubbles (no balloon, star or corner cloud)', on.stickerOn.every((c) => c === 'none'), JSON.stringify(on.stickerOn));
    check('no photo pieces in the chat scene', on.pieces === 0, String(on.pieces));
    check('name: violet letters with grain, not seen double (0.1.77)', on.nameClip.includes('text') && on.nameBg.startsWith('url("data:image/svg') && on.nameFilter === 'none', JSON.stringify([on.nameClip, on.nameBg, on.nameFilter]));
    check('time: camcorder letters, not cut off', /VT323/.test(on.timeFont) && !on.timeCut, JSON.stringify([on.timeFont, on.timeCut]));
    check('time: small, in the theme lavender', on.timeSize === '12px|rgb(167, 157, 198)', on.timeSize);
    check('"speech" has no glow (user: hurts the eyes), *thought* is foggy', on.q === 'none' && on.em !== 'none', JSON.stringify([on.q, on.em]));
    check('code block: memo window (memo.txt, cut-out x and cat on top, scan lines), no gradient fill', on.win === '"memo.txt"|""' && on.winBtns && on.codeBg === 'rgba(0, 0, 0, 0)' && on.preImg === 'none', JSON.stringify([on.win, on.winBtns, on.codeBg, on.preImg]));
    check('status bar color matches the sky', on.meta === '#E8E8EE', on.meta);
    // the user's Android web view app colors the phone's bars from #top-settings-holder
    const holder = await page.evaluate(() => getComputedStyle(document.getElementById('top-settings-holder')).backgroundColor);
    check('phone app bar color: hidden top bar holder carries the page color', holder === 'rgb(232, 232, 238)', holder);
    // phones ran hot (0.1.55): no moving SVG ripple, no animated filters, the band without blur or blend
    const heat = await page.evaluate(() => {
        const band = document.querySelector('#mst-dream-scene .mst-wc-band');
        const bcs = band ? getComputedStyle(band) : null;
        const sheets = [...document.styleSheets].flatMap((sh) => { try { return [...sh.cssRules]; } catch { return []; } });
        const flat = (rules) => rules.flatMap((r) => r.cssRules ? [r, ...flat([...r.cssRules])] : [r]);
        const kf = flat(sheets).filter((r) => r.type === CSSRule.KEYFRAMES_RULE && r.name.startsWith('mst-wc-'));
        const filterKf = kf.filter((r) => [...r.cssRules].some((k) => k.style.filter)).map((r) => r.name);
        return { animate: document.querySelectorAll('#mst-wc-defs animate').length, band: bcs ? [bcs.filter, bcs.mixBlendMode] : null, filterKf };
    });
    check('no moving SVG ripple, no keyframes that animate a filter, band without blur or blend', heat.animate === 0 && heat.filterKf.length === 0 && (!heat.band || (heat.band[0] === 'none' && heat.band[1] === 'normal')), JSON.stringify(heat));
    // 0.1.56: "now and then" mode: nothing runs between moments; a moment class plays one short animation
    const gentle = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        c.extensionSettings.MyStTheme.modules['dream-theme'].options.motionMode = 'gentle';
        const l = await import('/scripts/extensions/third-party/MyStTheme/core/loader.js');
        await l.notifyOptionChange('dream-theme', 'motionMode');
        await new Promise((r) => setTimeout(r, 400));
        const root = document.documentElement;
        for (const k of [...root.classList]) if (k.startsWith('mst-wc-b-')) root.classList.remove(k);
        document.querySelectorAll('.mst-wc-bx, .mst-wc-bn, .mst-wc-bq').forEach((e) => e.classList.remove('mst-wc-bx', 'mst-wc-bn', 'mst-wc-bq'));
        await new Promise((r) => setTimeout(r, 300));
        const idle = document.getAnimations().filter((a) => a.playState === 'running' && a.animationName).map((a) => a.animationName);
        root.classList.add('mst-wc-b-band');
        await new Promise((r) => setTimeout(r, 100));
        const band = document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName);
        root.classList.remove('mst-wc-b-band');
        const mes = [...document.querySelectorAll('#chat > .mes')].find((m) => m.querySelector('.mes_text pre')); mes?.classList.add('mst-wc-bq');
        await new Promise((r) => setTimeout(r, 100));
        const glitch = document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName);
        mes?.classList.remove('mst-wc-bq');
        return { cls: root.classList.contains('mst-dream-gentle'), idle, band: band.includes('mst-wc-b-band'), glitch: glitch.includes('mst-wc-b-glitch') && !glitch.includes('mst-wc-b-double'), still: (() => { const st = getComputedStyle(document.querySelector('#chat > .mes')); return st.animationName; })() };
    });
    check('"now and then": nothing moves between moments', gentle.cls && gentle.idle.length === 0, JSON.stringify(gentle.idle));
    check('"now and then": a moment plays (band, memo window glitch; the bubble itself stays still)', gentle.band && gentle.glitch && gentle.still === 'none', JSON.stringify(gentle));
    const metaAfterSt = await page.evaluate(async () => { document.querySelector('meta[name="theme-color"]').setAttribute('content', 'rgba(255, 255, 255, 1)'); await new Promise((r) => setTimeout(r, 50)); return document.querySelector('meta[name="theme-color"]').getAttribute('content'); });
    check('status bar color stays when SillyTavern rewrites it', metaAfterSt === '#E8E8EE', metaAfterSt);
    check('haze only on the sides (no white bands at top and bottom)', /inset/.test(on.haze) && !/0px 0px 28px/.test(on.haze), on.haze);
    check('scene: odd caption, vignette, no clouds (0.1.92)', on.caption.length > 3 && !on.clouds && on.vignette, JSON.stringify([on.caption, on.clouds, on.vignette]));
    check('nothing sticks out sideways', on.overflowX <= 0, String(on.overflowX));
    check('side picture: camcorder viewfinder (REC + 8 corner lines + scan lines)', on.rec === '"● REC"|9', on.rec);
    check('side name: noisy holographic letters, still seen double (user keeps this glitch)', on.sideName.includes('text') && on.sideName.includes('drop-shadow'), on.sideName);
    check('input: tape color split on the edge', /90, 205, 215/.test(on.input) && /235, 120, 190/.test(on.input), on.input);

    const sendShown = await page.evaluate(() => getComputedStyle(document.getElementById('send_but')).display);
    await setOption(page, 'sendBtn', false);
    await page.waitForTimeout(200);
    const sendHidden = await page.evaluate(() => getComputedStyle(document.getElementById('send_but')).display);
    check('send button option: off hides ↑', sendHidden === 'none', sendHidden);
    await setOption(page, 'sendBtn', true);
    await page.waitForTimeout(200);
    const sendBack = await page.evaluate(() => getComputedStyle(document.getElementById('send_but')).display);
    check('send button option: on shows it again', sendBack === sendShown, JSON.stringify([sendShown, sendBack]));

    await setOption(page, 'weirdDeco', false);
    await page.waitForTimeout(300);
    const plain = await look(page);
    check('decoration option off: no clouds, plain name, no caption', plain.stickers[0] === 'none' && plain.nameBg === 'none' && !plain.caption && plain.rim.startsWith('0px'), JSON.stringify([plain.stickers[0], plain.nameBg, plain.caption, plain.rim]));
    await setOption(page, 'weirdDeco', true);
    await page.waitForTimeout(300);

    // 마법봉 as a side panel shortcut: it opens the wand menu as a list
    await page.click('#mst-side .mst-side-more');
    await page.waitForTimeout(300);
    const before = await page.evaluate(() => [document.querySelector('#mst-side-pick .mst-side-count')?.textContent, !!document.querySelector('#mst-side-pick .mst-side-srow[data-key="wand"]'), document.querySelector('#mst-side-pick .mst-side-srow[data-key="wand"]')?.classList.contains('on')]);
    console.log('    picker before:', JSON.stringify(before));
    // make room: five is the most
    if (before[0] === '5/5' && !before[2]) await page.click('#mst-side-pick .mst-side-srow.on >> nth=-1');
    if (!before[2]) await page.click('#mst-side-pick .mst-side-srow[data-key="wand"]');
    await page.click('#mst-side-pick .mst-side-back');
    await page.waitForTimeout(300);
    const wandBtn = page.locator('#mst-side .mst-side-short button[data-short="wand"]');
    check('꺼내기 offers 마법봉 and puts it on the side panel', await wandBtn.count() === 1);
    if (await wandBtn.count()) await wandBtn.click();
    await page.waitForTimeout(300);
    const wand = await page.evaluate(() => {
        const box = document.querySelector('#mst-side-pick.mst-side-wand');
        const menu = [...document.querySelectorAll('#extensionsMenu .list-group-item, #extensionsMenu > div')].filter((e) => e.textContent.trim()).length;
        return { open: !!box, rows: box ? box.querySelectorAll('.mst-side-srow').length : -1, menu };
    });
    check('마법봉 shortcut opens the wand list', wand.open && wand.rows > 0, JSON.stringify(wand));
    await page.evaluate(() => document.querySelector('#mst-side-pick .mst-side-back')?.click());
    await page.waitForTimeout(200);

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
    check('theme off: no clouds', off === 'none', off);
    const metaOff = await page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute('content'));
    check('theme off: status bar color back to SillyTavern\'s', !!metaOff && metaOff !== '#E8E8EE', metaOff);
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
