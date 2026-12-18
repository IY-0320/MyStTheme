// Dreamcore theme stage 2-2: left side panel on a phone.
// Picture (card, expression image from {{img::…}}, gallery image / clip),
// 바꾸기 window, close / open (remembered), shortcuts, switching off.
// Usage: ST_URL=http://127.0.0.1:8000/ ST_DATA=<SillyTavern>/data/default-user SHOT_DIR=... node tests/theme3.cjs
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const ST_DATA = process.env.ST_DATA || '/tmp/claude-0/s/561588287205/scratchpad/st/SillyTavern/data/default-user';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';
const FILE = 'mst-theme3';
const CHAR = 'Seraphina';

// 1x1 pictures
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const spriteDir = path.join(ST_DATA, 'characters', CHAR);
const galleryDir = path.join(ST_DATA, 'user', 'images', CHAR);
const made = [];
function put(dir, name, buf) {
    fs.mkdirSync(dir, { recursive: true });
    const p = path.join(dir, name);
    if (!fs.existsSync(p)) made.push(p);
    fs.writeFileSync(p, buf);
}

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

const openChat = (page, last) => page.evaluate(async ({ FILE, last }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
    chat.push({ name: ch.name, is_user: false, send_date: now, mes: 'Hello there.' });
    chat.push({ name: 'User', is_user: true, send_date: now, mes: 'Hi!' });
    chat.push({ name: ch.name, is_user: false, send_date: now, mes: last });
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE, last });

const look = (page) => page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const box = (el) => el?.getBoundingClientRect().toJSON();
    const media = q('#mst-side .mst-side-photo :is(img, video)');
    return {
        side: getComputedStyle(q('#mst-side')).display,
        sideBox: box(q('#mst-side')),
        tab: getComputedStyle(q('#mst-side-tab')).display,
        pad: getComputedStyle(q('#sheld')).paddingLeft,
        firstMes: box(q('#chat > .mes')),
        form: box(q('#send_form')),
        name: q('#mst-side .mst-side-name')?.textContent,
        tag: media?.tagName,
        src: media?.getAttribute('src') || '',
        shorts: [...document.querySelectorAll('#mst-side .mst-side-short > button')].map((b) => b.textContent.trim()),
        closeBox: box(q('#mst-side .mst-side-close')),
        vh: window.innerHeight,
    };
});

const waitSrc = (page, re) => page.waitForFunction((re) => new RegExp(re).test(document.querySelector('#mst-side .mst-side-photo :is(img, video)')?.getAttribute('src') || ''), re, { timeout: 5000 }).catch(() => {});

async function setLast(page, text) {
    await page.evaluate(async (text) => {
        const c = SillyTavern.getContext();
        const m = c.chat[c.chat.length - 1];
        m.mes = text;
        await c.eventSource.emit(c.eventTypes.MESSAGE_EDITED, c.chat.length - 1);
    }, text);
}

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
    await page.evaluate(() => {
        const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'];
        if (d.data) delete d.data.side;
    });
    await openChat(page, 'She smiles. {{img::happy.png}}');
    await page.waitForTimeout(600);

    const st = await setModules(page, { 'dream-theme': true });
    check('module on', st[0] === 'on', st[0]);
    await waitSrc(page, 'happy');
    let L = await look(page);
    check('side panel open at first', L.side === 'flex' && Math.round(L.sideBox.width) === 104 && L.tab === 'none', `${L.side} ${L.sideBox?.width} ${L.tab}`);
    check('chat moves right of the panel', L.pad === '104px' && L.firstMes.left >= 104 + 8 && L.form.left >= 104, `${L.pad} ${L.firstMes.left} ${L.form.left}`);
    check('name', L.name === 'Seraphina', L.name);
    check('four shortcuts + 꺼내기', JSON.stringify(L.shorts) === JSON.stringify(['메뉴', '빠른', '프리셋', '캐릭터', '＋ 꺼내기']), L.shorts.join(','));
    check('expression from {{img::happy.png}}', /\/characters\/Seraphina\/happy\.png/.test(L.src), L.src);
    check('close handle on screen', L.closeBox && L.closeBox.bottom < L.vh && L.closeBox.left >= 100, JSON.stringify(L.closeBox));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t3-side.png` });

    await setLast(page, 'Now {{img::Sad Face}} and nothing.');
    await waitSrc(page, 'sad');
    check('loose name {{img::Sad Face}} finds sad_face.png', /sad_face\.png/.test((await look(page)).src), (await look(page)).src);
    await setLast(page, 'Now {{img::joy}} or {{img::angry}}.');
    await waitSrc(page, 'angry');
    check('last tag wins, numbered file angry_1.png', /angry_1\.png/.test((await look(page)).src), (await look(page)).src);
    await setLast(page, 'No tag here. {{img::unknown.png}}');
    await waitSrc(page, 'default_Seraphina');
    check('unknown tag -> card picture', /\/characters\/default_Seraphina\.png/.test((await look(page)).src), (await look(page)).src);

    // 바꾸기 window
    await page.click('#mst-side .mst-side-change');
    await page.waitForSelector('#mst-side-pick .mst-side-gallery .mst-side-cell', { timeout: 5000 }).catch(() => {});
    const pick = await page.evaluate(() => ({
        cells: [...document.querySelectorAll('#mst-side-pick .mst-side-gallery .mst-side-cell')].map((c) => c.title),
        card: !!document.querySelector('#mst-side-pick .mst-side-cell[data-src="card"].on'),
        box: document.getElementById('mst-side-pick')?.getBoundingClientRect().toJSON(),
        videos: document.querySelectorAll('#mst-side-pick video').length,
    }));
    check('바꾸기 shows the card (chosen) and the gallery', pick.card && pick.cells.includes('mst-wave.gif') && pick.cells.includes('mst-still.png'), JSON.stringify(pick.cells));
    check('clip shown as video', pick.videos >= 1, String(pick.videos));
    check('window on screen', pick.box && pick.box.left >= 0 && pick.box.top >= 0 && pick.box.bottom <= 916, JSON.stringify(pick.box));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t3-pick.png` });
    await page.click('#mst-side-pick .mst-side-cell[title="mst-wave.gif"]');
    await waitSrc(page, 'mst-wave');
    L = await look(page);
    check('gallery GIF picked (no tag)', /user\/images\/Seraphina\/mst-wave\.gif/.test(L.src) && !(await page.$('#mst-side-pick')), L.src);
    await setLast(page, 'Smile {{img::happy}}');
    await waitSrc(page, 'happy');
    check('tag still comes first', /happy\.png/.test((await look(page)).src));
    await page.click('#mst-side .mst-side-change');
    await page.waitForSelector('#mst-side-pick .mst-side-tags input');
    await page.click('#mst-side-pick .mst-side-tags input');
    await page.waitForTimeout(100);
    await page.click('#mst-side-pick .mst-side-cell[title="mst-clip.mp4"]').catch(() => {});
    await waitSrc(page, 'mst-clip');
    L = await look(page);
    check('tags off + clip picked -> video', L.tag === 'VIDEO' && /mst-clip\.mp4/.test(L.src), `${L.tag} ${L.src}`);
    // back to the card for the next runs
    await page.click('#mst-side .mst-side-change');
    await page.click('#mst-side-pick .mst-side-cell[data-src="card"]');
    await page.click('#mst-side .mst-side-change');
    await page.click('#mst-side-pick .mst-side-tags input');
    await page.mouse.click(5, 5);
    await page.waitForTimeout(200);
    check('tap outside closes 바꾸기', !(await page.$('#mst-side-pick')));

    // ＋ 올리기: two files at once into the character's gallery
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await page.click('#mst-side .mst-side-change');
    await page.waitForSelector('#mst-side-pick .mst-side-gallery .mst-side-cell', { timeout: 5000 });
    await page.setInputFiles('#mst-side-pick .mst-side-file', [
        { name: 'mst-del1.png', mimeType: 'image/png', buffer: PNG },
        { name: 'mst-del2.png', mimeType: 'image/png', buffer: PNG },
    ]);
    const c1 = '#mst-side-pick .mst-side-cell[title="mst-del1.png"]';
    const c2 = '#mst-side-pick .mst-side-cell[title="mst-del2.png"]';
    await page.waitForSelector(c2, { timeout: 8000 }).catch(() => {});
    check('＋ 올리기 adds both files to the gallery', !!(await page.$(c1)) && !!(await page.$(c2)));
    await page.click(c1); // pick it, so deleting it falls back to the card
    await waitSrc(page, 'mst-del1');
    await page.click('#mst-side .mst-side-change');
    await page.waitForSelector(c1, { timeout: 5000 });

    // hold one: choosing mode, then tap another
    const cb = await page.locator(c1).boundingBox();
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await page.waitForTimeout(200);
    const chooseState = () => page.evaluate(() => ({
        choosing: document.getElementById('mst-side-pick')?.classList.contains('mst-side-choosing'),
        picked: [...document.querySelectorAll('#mst-side-pick .mst-side-cell.picked')].map((c) => c.title),
        bar: !document.querySelector('#mst-side-pick .mst-side-delbar').hidden,
        go: document.querySelector('#mst-side-pick .mst-side-delgo')?.textContent,
        popup: !!document.querySelector('.popup .popup-button-ok'),
    }));
    let C = await chooseState();
    check('holding a picture starts choosing (that one checked, no question yet)', C.choosing && C.picked.join() === 'mst-del1.png' && C.bar && !C.popup, JSON.stringify(C));
    await page.click(c2);
    await page.waitForTimeout(150);
    C = await chooseState();
    check('tapping another adds it; button counts 2', C.picked.length === 2 && /2개/.test(C.go), JSON.stringify(C));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t3-choose.png` });
    await page.click('#mst-side-pick .mst-side-delgo');
    await page.waitForSelector('.popup .popup-button-ok', { timeout: 3000 }).catch(() => {});
    check('지우기 asks once', !!(await page.$('.popup .popup-button-ok')));
    await page.click('.popup .popup-button-ok');
    await page.waitForTimeout(900);
    const after = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const r = await fetch('/api/images/list', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ folder: 'Seraphina', type: 7 }) });
        return {
            files: await r.json(),
            cells: [...document.querySelectorAll('#mst-side-pick .mst-side-gallery .mst-side-cell')].map((x) => x.title),
            card: !!document.querySelector('#mst-side-pick .mst-side-cell[data-src="card"].on'),
            choosing: document.getElementById('mst-side-pick')?.classList.contains('mst-side-choosing'),
        };
    });
    check('both deleted from the gallery and the window; card chosen again; back to normal', !after.files.some((f) => f.startsWith('mst-del')) && !after.cells.some((f) => f.startsWith('mst-del')) && after.card && !after.choosing, JSON.stringify(after));
    await page.waitForTimeout(600);
    check('side panel no longer shows the deleted picture', !/mst-del/.test((await look(page)).src), (await look(page)).src);

    // cancel leaves everything
    const still = '#mst-side-pick .mst-side-cell[title="mst-still.png"]';
    const sb = await page.locator(still).boundingBox();
    await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await page.click('#mst-side-pick .mst-side-delno');
    await page.waitForTimeout(150);
    C = await chooseState();
    check('취소 ends choosing, nothing deleted', !C.choosing && !C.bar && !!(await page.$(still)), JSON.stringify(C));
    await page.mouse.click(5, 5);
    await page.waitForTimeout(200);

    // shortcuts
    await page.click('#mst-side [data-short="preset"]');
    await page.waitForTimeout(700);
    check('프리셋 (moon) opens the AI response drawer, not the panel', await page.evaluate(() => document.getElementById('left-nav-panel').classList.contains('openDrawer') && document.getElementById('mst-preset').hidden));
    await page.evaluate(() => document.querySelector('#left-nav-panel .mst-dx-b')?.click());
    await page.waitForTimeout(600);
    check('✕ closes it again', await page.evaluate(() => !document.getElementById('left-nav-panel').classList.contains('openDrawer')));
    await page.click('#mst-side [data-short="char"]');
    await page.waitForTimeout(800);
    check('캐릭터 opens the character panel', await page.evaluate(() => document.getElementById('right-nav-panel').classList.contains('openDrawer')));
    await page.evaluate(() => document.getElementById('rightNavDrawerIcon').closest('.drawer-toggle').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await page.waitForTimeout(800);
    await page.click('#mst-side [data-short="menu"]');
    await page.waitForTimeout(500);
    check('메뉴 opens the toolbox', await page.evaluate(() => !document.getElementById('mst-dial').hidden && !document.querySelector('#mst-dial .mst-dial-tools').hidden));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.click('#mst-side [data-short="quick"]');
    await page.waitForTimeout(300);
    check('빠른 opens the quick reply panel', await page.evaluate(() => !document.getElementById('mst-qr').hidden));
    await page.click('#mst-side [data-short="quick"]');
    await page.waitForTimeout(200);

    // close / open, remembered
    await page.click('#mst-side .mst-side-close');
    await page.waitForTimeout(200);
    L = await look(page);
    check('‹ closes: tab shows, chat full width', L.side === 'none' && L.tab === 'flex' && L.pad !== '104px' && L.firstMes.left < 40, `${L.side} ${L.tab} ${L.pad} ${L.firstMes.left}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t3-closed.png` });
    await setModules(page, {});
    await setModules(page, { 'dream-theme': true });
    await page.waitForTimeout(300);
    check('closed state remembered', (await look(page)).tab === 'flex');
    await page.click('#mst-side-tab');
    await page.waitForTimeout(200);
    check('tab opens it again', (await look(page)).side === 'flex');

    // off
    await setModules(page, {});
    await page.waitForTimeout(300);
    const off = await page.evaluate(() => ({
        side: !!document.getElementById('mst-side'),
        tab: !!document.getElementById('mst-side-tab'),
        pad: getComputedStyle(document.getElementById('sheld')).paddingLeft,
        cls: document.documentElement.className,
    }));
    check('off: panel and tab removed, room given back', !off.side && !off.tab && off.pad !== '104px' && !/mst-side/.test(off.cls), JSON.stringify(off));
    check('no page errors', errors.length === 0, errors.join(' | '));

    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: ch.avatar }) });
    }, FILE);
    await page.waitForTimeout(1000);
    await context.close();
}

(async () => {
    put(spriteDir, 'happy.png', PNG);
    put(spriteDir, 'sad_face.png', PNG);
    put(spriteDir, 'angry_1.png', PNG);
    put(galleryDir, 'mst-still.png', PNG);
    put(galleryDir, 'mst-wave.gif', GIF);
    put(galleryDir, 'mst-clip.mp4', Buffer.from('not really a video'));
    const browser = await chromium.launch();
    try {
        await run(browser);
    } finally {
        await browser.close();
        for (const p of made) fs.rmSync(p, { force: true });
    }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
