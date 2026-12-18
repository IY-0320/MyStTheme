// Character list window (char-shelf), part 1.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv10.cjs
// Makes three test characters, a group and two tags, and removes them at the end.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
    { name: 'phone', context: require('./device.cjs').S22U },
];
const CHARS = [['mst-cs-a', '가나다 시험'], ['mst-cs-b', '라마바 시험'], ['mst-cs-c', 'Zeta Test']];

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const setModules = (page, map) => page.evaluate(async ({ map, BASE }) => {
    const c = SillyTavern.getContext();
    for (const rec of Object.values(c.extensionSettings.MyStTheme.modules)) rec.enabled = false;
    for (const [id, on] of Object.entries(map)) c.extensionSettings.MyStTheme.modules[id].enabled = on;
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, BASE });

async function boot(page) {
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
}

/** Remove what an earlier run may have left, then make the test characters, group and tags. */
const makeData = (page) => page.evaluate(async (CHARS) => {
    const c = SillyTavern.getContext();
    const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
    for (const [file] of CHARS) await post('/api/characters/delete', { avatar_url: `${file}.png`, delete_chats: true });
    for (const g of c.groups.filter((x) => x.name === 'MST 시험 그룹')) await post('/api/groups/delete', { id: g.id });
    for (const [file, name] of CHARS) await post('/api/characters/create', { file_name: file, ch_name: name, description: 'test', first_mes: `안녕, 나는 ${name}` });
    await post('/api/groups/create', { name: 'MST 시험 그룹', members: ['mst-cs-a.png', 'mst-cs-b.png'], chat_id: 'mst cs group chat', chats: ['mst cs group chat'], fav: false });
    await c.getCharacters();
    c.tags.splice(0, c.tags.length, ...c.tags.filter((t) => !t.id.startsWith('mst-cs-')));
    for (const k of Object.keys(c.tagMap)) c.tagMap[k] = (c.tagMap[k] ?? []).filter((t) => !String(t).startsWith('mst-cs-'));
    c.tags.push({ id: 'mst-cs-tag', name: 'MST태그', color: '#cc5544', folder_type: 'NONE', sort_order: 900 });
    c.tags.push({ id: 'mst-cs-fold', name: 'MST폴더', color: '', folder_type: 'CLOSED', sort_order: 901 });
    c.tagMap['mst-cs-b.png'] = ['mst-cs-tag'];
    c.tagMap['mst-cs-c.png'] = ['mst-cs-fold'];
    c.powerUserSettings.bogus_folders = false;
    return c.characters.filter((x) => x.avatar.startsWith('mst-cs-')).length;
}, CHARS);

const cleanData = (page) => page.evaluate(async (CHARS) => {
    const c = SillyTavern.getContext();
    const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
    for (const [file] of CHARS) {
        await post('/api/characters/delete', { avatar_url: `${file}.png`, delete_chats: true });
        delete c.tagMap[`${file}.png`];
    }
    for (const g of c.groups.filter((x) => x.name === 'MST 시험 그룹')) await post('/api/groups/delete', { id: g.id });
    c.tags.splice(0, c.tags.length, ...c.tags.filter((t) => !t.id.startsWith('mst-cs-')));
    c.powerUserSettings.bogus_folders = false;
    delete c.extensionSettings.MyStTheme.modules['char-shelf'].data;
    delete c.extensionSettings.breeze?.options?.character_shelf;
    c.saveSettingsDebounced();
}, CHARS);

const names = (page, sel) => page.$$eval(sel, (els) => els.map((e) => e.querySelector('.mst-cs-name').textContent.trim()));
const ours = (n) => n.filter((x) => /시험|Zeta/.test(x));

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const touch = cs.name === 'phone';
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    const press = (loc) => (touch ? loc.tap() : loc.click());
    const openList = async () => {
        await press(page.locator('#rightNavDrawerIcon'));
        await page.waitForTimeout(500);
        if (await page.$eval('.mst-cs', (e) => e.dataset.mode) === 'editor') {
            await press(page.locator('.mst-cs [data-act="back"]'));
            await page.waitForTimeout(200);
        }
    };
    await boot(page);
    await setModules(page, {});
    check('test data made', await makeData(page) === 3);
    // breeze's last view comes over once
    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        c.extensionSettings.breeze = c.extensionSettings.breeze ?? {};
        c.extensionSettings.breeze.options = c.extensionSettings.breeze.options ?? {};
        c.extensionSettings.breeze.options.character_shelf = { layout: 'grid', place: {} };
        delete c.extensionSettings.MyStTheme.modules['char-shelf'].data;
    });
    check('module loads', (await setModules(page, { 'char-shelf': true }))[0] === 'on');
    check('breeze view copied', await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['char-shelf'].data.layout) === 'grid');

    // the character button opens ours, not the drawer
    const btn = page.locator('#rightNavDrawerIcon');
    await press(btn);
    await page.waitForTimeout(300);
    check('window opens', await page.locator('.mst-cs').count() === 1);
    check('drawer stays closed', !(await page.$eval('#right-nav-panel', (e) => e.classList.contains('openDrawer'))));
    const inside = await page.$eval('.mst-cs', (e) => {
        const r = e.getBoundingClientRect();
        return { ok: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) };
    });
    check('window inside the screen', inside.ok, JSON.stringify(inside));
    check('grid look first', await page.$eval('.mst-cs', (e) => e.dataset.look) === 'grid' && await page.locator('.mst-cs-grid .mst-cs-card').count() >= 4);

    // shelf
    await press(page.locator('.mst-cs [data-layout="shelf"]'));
    check('shelf rows', await page.locator('.mst-cs-sec').count() >= 1);
    const card = page.locator('.mst-cs-sec .mst-cs-card', { hasText: '라마바 시험' }).first();
    await press(card.locator('[data-act="fav"]'));
    await page.waitForTimeout(500);
    check('star stays in the window', await page.locator('.mst-cs').count() === 1);
    check('favorite face row', (await names(page, '.mst-cs-faces .mst-cs-face')).includes('라마바 시험'));
    const favSaved = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        await c.getCharacters();
        return !!c.characters.find((x) => x.avatar === 'mst-cs-b.png')?.fav;
    });
    check('favorite saved on the server', favSaved);

    // list, search, sort
    await press(page.locator('.mst-cs [data-layout="list"]'));
    check('list look', await page.locator('.mst-cs-lines .mst-cs-line').count() >= 4);
    let n = ours(await names(page, '.mst-cs-line'));
    check('sorted by name', JSON.stringify(n) === JSON.stringify(['가나다 시험', '라마바 시험', 'MST 시험 그룹', 'Zeta Test'].filter((x) => n.includes(x))) && n.length === 4, n.join(','));
    await press(page.locator('.mst-cs [data-act="sort"]'));
    await press(page.locator('.mst-cs-menu [data-sort="name-desc"]'));
    n = ours(await names(page, '.mst-cs-line'));
    check('sort turned around', n[0] === 'Zeta Test', n.join(','));
    await page.locator('.mst-cs [data-field="query"]').fill('ㄱㄴㄷ');
    await page.waitForTimeout(400);
    n = await names(page, '.mst-cs-line');
    check('initials search', n.length === 1 && n[0] === '가나다 시험', n.join(','));
    check('search box keeps focus', await page.evaluate(() => document.activeElement?.dataset?.field === 'query'));
    await page.locator('.mst-cs [data-field="query"]').fill('');
    await page.waitForTimeout(400);

    // filters
    await press(page.locator('.mst-cs [data-act="onlyfav"]'));
    n = await names(page, '.mst-cs-line');
    check('favorites only', n.includes('라마바 시험') && !n.includes('가나다 시험'), n.join(','));
    await press(page.locator('.mst-cs [data-act="onlyfav"]'));
    await press(page.locator('.mst-cs [data-act="groups"]'));
    n = await names(page, '.mst-cs-line');
    check('groups only', n.length >= 1 && n.every((x) => x !== '가나다 시험') && n.includes('MST 시험 그룹'), n.join(','));
    await press(page.locator('.mst-cs [data-act="groups"]'));
    const tagChip = page.locator('.mst-cs [data-tag="mst-cs-tag"]');
    await tagChip.scrollIntoViewIfNeeded();
    await press(tagChip);
    n = await names(page, '.mst-cs-line');
    check('tag only', n.length === 1 && n[0] === '라마바 시험', n.join(','));
    await press(tagChip);
    n = await names(page, '.mst-cs-line');
    check('tag left out', !n.includes('라마바 시험') && n.includes('가나다 시험'), n.join(','));
    await press(tagChip);

    // tag folders (SillyTavern's "tags as folders")
    await page.evaluate(() => { SillyTavern.getContext().powerUserSettings.bogus_folders = true; });
    await press(page.locator('.mst-cs [data-layout="grid"]'));
    await press(page.locator('.mst-cs [data-layout="list"]'));
    n = await names(page, '.mst-cs-line');
    check('closed folder hides its member', n.includes('MST폴더') && !n.includes('Zeta Test'), n.join(','));
    await press(page.locator('.mst-cs [data-folder="mst-cs-fold"]'));
    n = await names(page, '.mst-cs-line');
    check('folder opens', n.length === 1 && n[0] === 'Zeta Test', n.join(','));
    await press(page.locator('.mst-cs [data-act="back"]'));
    check('back to the list', (await names(page, '.mst-cs-line')).includes('MST폴더'));
    await page.evaluate(() => { SillyTavern.getContext().powerUserSettings.bogus_folders = false; });

    // open a chat
    await press(page.locator('.mst-cs-line', { hasText: '가나다 시험' }));
    await page.waitForFunction(() => {
        const c = SillyTavern.getContext();
        return c.characters[c.characterId]?.avatar === 'mst-cs-a.png';
    }, null, { timeout: 15000 }).catch(() => {});
    check('opens the chat', await page.evaluate(() => {
        const c = SillyTavern.getContext();
        return c.characters[c.characterId]?.avatar === 'mst-cs-a.png';
    }));
    check('window closes after opening', await page.locator('.mst-cs').count() === 0);
    await press(btn);
    await page.waitForTimeout(600);
    const ed = await page.evaluate(() => ({ mode: document.querySelector('.mst-cs')?.dataset.mode, lent: !!document.querySelector('.mst-cs-host #rm_ch_create_block'), name: document.getElementById('character_name_pole')?.value }));
    check('with a chat open, its card editor first', ed.mode === 'editor' && ed.lent && ed.name === '가나다 시험', JSON.stringify(ed));
    await press(page.locator('.mst-cs [data-act="back"]'));
    await page.waitForTimeout(200);
    check('back gives the editor back', await page.locator('#right-nav-panel #rm_ch_create_block').count() === 1);
    check('current chat marked', await page.locator('.mst-cs-line.mst-cs-cur', { hasText: '가나다 시험' }).count() === 1);
    await press(page.locator('.mst-cs-line', { hasText: 'MST 시험 그룹' }));
    await page.waitForFunction(() => {
        const c = SillyTavern.getContext();
        return c.groups.find((g) => g.id === c.groupId)?.name === 'MST 시험 그룹';
    }, null, { timeout: 15000 }).catch(() => {});
    check('opens the group', await page.evaluate(() => {
        const c = SillyTavern.getContext();
        return c.groups.find((g) => g.id === c.groupId)?.name === 'MST 시험 그룹';
    }));

    // + menu presses SillyTavern's own button
    await page.waitForTimeout(500);
    await openList();
    await press(page.locator('.mst-cs [data-act="add"]'));
    check('+ menu', await page.locator('.mst-cs-menu [data-add]').count() === 4);
    await press(page.locator('.mst-cs-menu [data-add="create"]'));
    await page.waitForTimeout(900);
    check('new character form in the drawer', await page.$eval('#right-nav-panel', (e) => e.classList.contains('openDrawer')) && await page.locator('#rm_ch_create_block').isVisible());
    // the button closes SillyTavern's drawer like before
    await press(btn);
    await page.waitForTimeout(700);
    check('button closes the open drawer', !(await page.$eval('#right-nav-panel', (e) => e.classList.contains('openDrawer'))) && await page.locator('.mst-cs').count() === 0);

    // card button opens SillyTavern's drawer
    await openList();
    await press(page.locator('.mst-cs [data-act="st"]'));
    await page.waitForTimeout(700);
    check('card button opens the drawer', await page.$eval('#right-nav-panel', (e) => e.classList.contains('openDrawer')) && await page.locator('.mst-cs').count() === 0);
    await press(btn);
    await page.waitForTimeout(700);

    // a script click goes to SillyTavern
    await page.evaluate(() => $('#rightNavDrawerIcon').trigger('click'));
    await page.waitForTimeout(700);
    check('script click opens the drawer', await page.$eval('#right-nav-panel', (e) => e.classList.contains('openDrawer')) && await page.locator('.mst-cs').count() === 0);
    await page.evaluate(() => $('#rightNavDrawerIcon').trigger('click'));
    await page.waitForTimeout(700);

    // Escape, outside
    await openList();
    await page.keyboard.press('Escape');
    check('Escape closes', await page.locator('.mst-cs').count() === 0);
    await openList();
    const ta = await page.locator('#send_textarea').boundingBox();
    if (touch) await page.touchscreen.tap(ta.x + ta.width / 2, ta.y + ta.height / 2);
    else await page.mouse.click(ta.x + ta.width / 2, ta.y + ta.height / 2);
    await page.waitForTimeout(200);
    check('outside press closes', await page.locator('.mst-cs').count() === 0);

    // moving is remembered (PC)
    if (!touch) {
        await openList();
        const top = await page.locator('.mst-cs-top').boundingBox();
        await page.mouse.move(top.x + 30, top.y + 12);
        await page.mouse.down();
        await page.mouse.move(top.x + 80, top.y + 52, { steps: 6 });
        await page.mouse.up();
        const a = await page.locator('.mst-cs').boundingBox();
        await page.keyboard.press('Escape');
        await openList();
        const b = await page.locator('.mst-cs').boundingBox();
        check('place remembered', Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2, `${Math.round(a.x)},${Math.round(a.y)} / ${Math.round(b.x)},${Math.round(b.y)}`);
        await page.keyboard.press('Escape');
    }

    await openList();
    await press(page.locator('.mst-cs [data-layout="shelf"]'));
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/cs-${cs.name}-shelf.png` });
    await press(page.locator('.mst-cs [data-layout="list"]'));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/cs-${cs.name}-list.png` });
    await page.keyboard.press('Escape');

    // module off: SillyTavern's drawer again
    await setModules(page, {});
    await page.waitForTimeout(300);
    check('module off: nothing left', await page.locator('.mst-cs').count() === 0);
    await press(btn);
    await page.waitForTimeout(700);
    check('drawer opens again', await page.$eval('#right-nav-panel', (e) => e.classList.contains('openDrawer')));
    check('no page errors', errors.length === 0, errors.join(' | '));

    await cleanData(page);
    await page.waitForTimeout(800);
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
