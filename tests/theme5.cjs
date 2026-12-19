// Dreamcore theme stage 3: the dial's half moon, the toolbox and the hidden top bar, on a phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme5.cjs
const { chromium, devices } = require('playwright');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';
const FILE = 'mst-theme5';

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

const setOption = (page, key, value) => page.evaluate(async ({ key, value, BASE }) => {
    const c = SillyTavern.getContext();
    c.extensionSettings.MyStTheme.modules['dream-theme'].options[key] = value;
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.notifyOptionChange('dream-theme', key);
}, { key, value, BASE });

const openChat = (page) => page.evaluate(async (FILE) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
        { name: ch.name, is_user: false, send_date: now, mes: 'Hello there.' },
        { name: 'User', is_user: true, send_date: now, mes: 'Hi!' },
        { name: ch.name, is_user: false, send_date: now, mes: 'How are you?' }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, FILE);

const look = (page) => page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const box = (el) => (el ? el.getBoundingClientRect().toJSON() : null);
    const dial = q('#mst-dial');
    return {
        vw: window.innerWidth,
        vh: window.innerHeight,
        topBar: q('#top-bar') ? getComputedStyle(q('#top-bar')).display : 'none',
        icon: q('#leftNavDrawerIcon') ? q('#leftNavDrawerIcon').getClientRects().length : 0,
        sheldTop: box(q('#sheld'))?.top,
        dialOpen: !!dial && !dial.hidden && getComputedStyle(dial).display !== 'none',
        dialBox: box(dial),
        buttons: [...document.querySelectorAll('#mst-dial .mst-dial-b')].map((b) => ({ act: b.dataset.act, label: b.textContent.trim(), r: box(b) })),
        write: box(q('#mst-dial .mst-dial-write')),
        tools: !!q('#mst-dial .mst-dial-tools') && !q('#mst-dial .mst-dial-tools').hidden,
        toolsBox: box(q('#mst-dial .mst-dial-tools')),
        groups: [...document.querySelectorAll('#mst-dial .mst-dial-group:not([hidden])')].map((g) => g.querySelector('.mst-dial-gname').textContent + ':' + [...g.querySelectorAll('.mst-dial-chip:not([hidden])')].map((c) => c.textContent.trim()).join(',')),
        wand: q('#extensionsMenuButton') ? getComputedStyle(q('#extensionsMenuButton')).display : 'none',
        cls: document.documentElement.className,
    };
});

const drawerOpen = (page, holder) => page.evaluate((h) => !!document.querySelector(`#${h} > .drawer-content.openDrawer, #${h} .drawer-content.openDrawer`), holder);
const closeDrawers = (page) => page.evaluate(() => { $('.openDrawer').not('.pinnedOpen').toggleClass('closedDrawer openDrawer'); });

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
    await openChat(page);
    await page.waitForTimeout(600);
    const st = await setModules(page, { 'dream-theme': true });
    check('module on', st[0] === 'on', st[0]);
    await page.waitForTimeout(500);

    let L = await look(page);
    check('top bar hidden, icons hidden, chat starts at the top', L.topBar === 'none' && L.icon === 0 && Math.abs(L.sheldTop) < 2, `${L.topBar} ${L.icon} ${L.sheldTop}`);
    check('wand button moved out of the input', L.wand === 'none', L.wand);
    check('dial closed at first', !L.dialOpen);

    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(300);
    L = await look(page);
    check('dial opens the half moon over the whole screen', L.dialOpen && Math.abs(L.dialBox.top) < 1 && Math.abs(L.dialBox.height - L.vh) < 2 && Math.abs(L.dialBox.width - L.vw) < 2, JSON.stringify(L.dialBox));
    check('seven buttons in design order', L.buttons.map((b) => b.label).join(',') === '로비,서재,프리셋,퀵리플,다시,도구판,설정', L.buttons.map((b) => b.label).join(','));
    const inside = L.buttons.every((b) => b.r.left >= -12 && b.r.right <= L.vw + 12 && b.r.bottom <= L.vh + 1 && b.r.top > L.vh * 0.55);
    check('buttons sit on the arc at the bottom, on screen', inside, JSON.stringify(L.buttons.map((b) => [Math.round(b.r.left), Math.round(b.r.top)])));
    const mid = L.buttons.find((b) => b.act === 'quick').r;
    const edge = L.buttons.find((b) => b.act === 'lobby').r;
    check('arc: middle higher than the ends', mid.top < edge.top - 100, `${mid.top} vs ${edge.top}`);
    check('쓰기 in the middle at the bottom', L.write && Math.abs((L.write.left + L.write.right) / 2 - L.vw / 2) < 2 && Math.abs(L.write.bottom - L.vh) < 2, JSON.stringify(L.write));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't5-moon.png') });

    // toolbox
    await page.click('#mst-dial [data-act="tools"]');
    await page.waitForTimeout(200);
    L = await look(page);
    check('toolbox opens above the moon', L.tools && L.toolsBox.top >= 30 && L.toolsBox.bottom < mid.top, JSON.stringify(L.toolsBox));
    const g = L.groups.join(' | ');
    check('this reply group', /이 답변:.*대신 쓰기.*이어서.*지우기/.test(g), g);
    check('this chat group (only what applies: no "원래 대화로")', /이 대화:.*새 대화.*대화 기록.*책갈피/.test(g) && !g.includes('원래 대화로'), g);
    check('settings group: drawers of the top bar', /설정:연결,AI 응답,서식,로어북,페르소나,배경,확장,사용자 설정,캐릭터/.test(g), g);
    const wandItems = await page.evaluate(() => [...document.querySelectorAll('#extensionsMenu .list-group-item')].filter((e) => getComputedStyle(e).display !== 'none').length);
    check('wand group follows the wand menu', wandItems === 0 ? !g.includes('마법봉') : g.includes('마법봉:'), `${wandItems} rows; ${g}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't5-tools.png') });
    await page.fill('#mst-dial .mst-dial-find', '로어');
    await page.waitForTimeout(100);
    L = await look(page);
    check('search keeps only matches', L.groups.length === 1 && L.groups[0] === '설정:로어북', L.groups.join(' | '));
    await page.fill('#mst-dial .mst-dial-find', '');
    await page.click('#mst-dial .mst-dial-chip:has-text("사용자 설정")');
    await page.waitForTimeout(600);
    L = await look(page);
    check('chip opens its drawer, moon closes', !L.dialOpen && await drawerOpen(page, 'user-settings-button'));
    await closeDrawers(page);
    await page.waitForTimeout(400);

    // moon buttons
    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(200);
    L = await look(page);
    check('toolbox closed again on next open', L.dialOpen && !L.tools);
    await page.click('#mst-dial [data-act="settings"]');
    await page.waitForTimeout(600);
    check('설정 = SillyTavern user settings', await drawerOpen(page, 'user-settings-button'));
    await closeDrawers(page);
    await page.waitForTimeout(400);

    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(200);
    await page.click('#mst-dial [data-act="preset"]');
    await page.waitForTimeout(600);
    check('프리셋 = the preset panel', await page.evaluate(() => !document.querySelector('#mst-preset').hidden));
    await page.click('#mst-preset [data-act="close"]');
    await page.waitForTimeout(400);

    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(200);
    await page.click('#mst-dial [data-act="library"]');
    await page.waitForTimeout(700);
    const lib = await page.evaluate(() => ({ drawer: !!document.querySelector('#right-nav-panel.openDrawer'), list: getComputedStyle(document.getElementById('rm_characters_block')).display }));
    check('서재 (character list window off) = character list drawer', lib.drawer && lib.list !== 'none', JSON.stringify(lib));
    await closeDrawers(page);
    await page.waitForTimeout(400);

    const again = await page.evaluate(() => { window.__mstAgain = 0; $('#option_regenerate').on('click.mstt5', () => { window.__mstAgain++; return false; }); return true; });
    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(200);
    await page.click('#mst-dial [data-act="again"]');
    await page.waitForTimeout(300);
    const n = await page.evaluate(() => { $('#option_regenerate').off('click.mstt5'); return window.__mstAgain; });
    check('다시 presses regenerate', again && n === 1, String(n));

    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(200);
    await page.click('#mst-dial [data-act="write"]');
    await page.waitForTimeout(200);
    L = await look(page);
    const focused = await page.evaluate(() => document.activeElement?.id);
    check('쓰기 closes and goes to the input', !L.dialOpen && focused === 'send_textarea', focused);
    await page.evaluate(() => document.activeElement?.blur());

    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(200);
    await page.mouse.click(L.vw / 2, 120);
    await page.waitForTimeout(200);
    check('tap on the shade closes', !(await look(page)).dialOpen);

    // character list window on: 서재 opens it
    await setModules(page, { 'dream-theme': true, 'char-shelf': true });
    await page.waitForTimeout(500);
    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(200);
    await page.click('#mst-dial [data-act="library"]');
    await page.waitForTimeout(800);
    check('서재 (character list window on) = that window', await page.evaluate(() => !!document.querySelector('.mst-cs')));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await setModules(page, { 'dream-theme': true });
    await page.waitForTimeout(400);

    // top bar option
    await setOption(page, 'topBar', true);
    await page.waitForTimeout(300);
    L = await look(page);
    check('option on: top bar back', L.topBar !== 'none' && L.icon > 0 && L.sheldTop > 20, `${L.topBar} ${L.sheldTop}`);
    await setOption(page, 'topBar', false);
    await page.waitForTimeout(300);

    // lobby last: closes the chat
    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(200);
    await page.click('#mst-dial [data-act="lobby"]');
    await page.waitForTimeout(1200);
    const closed = await page.evaluate(() => SillyTavern.getContext().characterId === undefined);
    check('로비 closes the chat', closed);

    await setModules(page, {});
    await page.waitForTimeout(400);
    const off = await page.evaluate(() => ({ layer: !!document.getElementById('mst-dial'), cls: document.documentElement.className, top: getComputedStyle(document.getElementById('top-bar')).display }));
    check('off: layer gone, top bar back', !off.layer && !/mst-dream|mst-dial/.test(off.cls) && off.top !== 'none', JSON.stringify(off));
    check('no page errors', errors.length === 0, errors.join(' | '));

    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: 'default_Seraphina.png' }) });
    }, FILE);
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    try {
        await run(browser);
    } finally {
        await browser.close();
    }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
