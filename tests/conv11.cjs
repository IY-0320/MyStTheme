// Character list window (char-shelf), part 2: info screen, lent card editor,
// tag menu, picking many, folder manager.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv11.cjs
// Makes three test characters, a group and two tags, and removes them (and copies) at the end.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
    { name: 'phone', context: require('./device.cjs').S22U },
];
const CHARS = [['mst-cs-a', '가나다 시험'], ['mst-cs-b', '라마바 시험'], ['mst-cs-c', 'Zeta Test']];
const NAMES = CHARS.map((x) => x[1]);
const NEW_TAGS = ['MST새태그', 'MST새폴더'];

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

const clean = (page) => page.evaluate(async ({ CHARS, NAMES, NEW_TAGS }) => {
    const c = SillyTavern.getContext();
    const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
    await c.getCharacters();
    const mine = c.characters.filter((x) => NAMES.includes(x.name) || CHARS.some(([f]) => x.avatar === `${f}.png`));
    for (const ch of mine) {
        await post('/api/characters/delete', { avatar_url: ch.avatar, delete_chats: true });
        delete c.tagMap[ch.avatar];
    }
    for (const g of c.groups.filter((x) => x.name === 'MST 시험 그룹')) await post('/api/groups/delete', { id: g.id });
    const drop = new Set(c.tags.filter((t) => t.id.startsWith('mst-cs-') || NEW_TAGS.includes(t.name) || /^MST태그/.test(t.name)).map((t) => t.id));
    c.tags.splice(0, c.tags.length, ...c.tags.filter((t) => !drop.has(t.id)));
    for (const k of Object.keys(c.tagMap)) c.tagMap[k] = (c.tagMap[k] ?? []).filter((t) => !drop.has(t));
    c.powerUserSettings.bogus_folders = false;
    const box = document.getElementById('bogus_folders');
    if (box) box.checked = false;
    delete c.extensionSettings.MyStTheme.modules['char-shelf'].data;
    c.saveSettingsDebounced();
    await c.getCharacters();
}, { CHARS, NAMES, NEW_TAGS });

const makeData = (page) => page.evaluate(async (CHARS) => {
    const c = SillyTavern.getContext();
    const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
    for (const [file, name] of CHARS) await post('/api/characters/create', { file_name: file, ch_name: name, description: 'test', first_mes: `안녕, 나는 ${name}` });
    await post('/api/groups/create', { name: 'MST 시험 그룹', members: ['mst-cs-a.png', 'mst-cs-b.png'], chat_id: 'mst cs group chat', chats: ['mst cs group chat'], fav: false });
    await c.getCharacters();
    c.tags.push({ id: 'mst-cs-tag', name: 'MST태그', color: '#cc5544', folder_type: 'NONE', sort_order: 900 });
    c.tags.push({ id: 'mst-cs-fold', name: 'MST폴더', color: '', folder_type: 'CLOSED', sort_order: 901 });
    c.tagMap['mst-cs-b.png'] = ['mst-cs-tag'];
    c.tagMap['mst-cs-c.png'] = ['mst-cs-fold'];
    return c.characters.filter((x) => x.avatar.startsWith('mst-cs-')).length;
}, CHARS);

const tagsOf = (page, avatar) => page.evaluate((a) => SillyTavern.getContext().tagMap[a] ?? [], avatar);
const tagNamed = (page, name) => page.evaluate((n) => SillyTavern.getContext().tags.find((t) => t.name === n) ?? null, name);
const mode = (page) => page.$eval('.mst-cs', (e) => e.dataset.mode).catch(() => null);
const okPopup = async (page) => {
    await page.waitForSelector('dialog[open] .popup-button-ok', { timeout: 5000 });
    await page.locator('dialog[open] .popup-button-ok').click();
    await page.waitForTimeout(600);
};

async function dragGrip(page, cs, context, from, to) {
    const a = await from.boundingBox();
    const b = await to.boundingBox();
    const p = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
    const q = { x: p.x, y: b.y + 4 };
    if (cs.name === 'phone') {
        const client = await context.newCDPSession(page);
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
        for (let i = 1; i <= 8; i++) {
            await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: p.y + (q.y - p.y) * i / 8 }] });
            await page.waitForTimeout(30);
        }
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        for (let i = 1; i <= 10; i++) await page.mouse.move(p.x, p.y + (q.y - p.y) * i / 10);
        await page.mouse.up();
    }
    await page.waitForTimeout(300);
}

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const touch = cs.name === 'phone';
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    const press = (loc) => (touch ? loc.tap() : loc.click());
    const btn = page.locator('#rightNavDrawerIcon');
    await boot(page);
    await setModules(page, {});
    await clean(page);
    check('test data made', await makeData(page) === 3);
    check('module loads', (await setModules(page, { 'char-shelf': true }))[0] === 'on');
    // start without a chat open
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        if (c.characterId !== undefined || c.groupId) await c.executeSlashCommandsWithOptions('/closechat');
    });
    await page.waitForTimeout(500);
    await press(btn);
    await page.waitForTimeout(400);
    check('no chat: the list', await mode(page) === 'main');
    await press(page.locator('.mst-cs [data-layout="list"]'));

    // info screen
    await press(page.locator('.mst-cs-line', { hasText: '라마바 시험' }).locator('[data-act="info"]'));
    await page.waitForTimeout(800);
    check('info screen', await mode(page) === 'info' && (await page.textContent('.mst-cs-info h3')).includes('라마바 시험'));
    check('chat count loads', /\d+개/.test(await page.textContent('.mst-cs-facts')));
    check('tag chip shown', await page.locator('.mst-cs-tagchip2', { hasText: 'MST태그' }).count() === 1);
    await press(page.locator('.mst-cs-tagchip2 [data-untag="mst-cs-tag"]'));
    check('tag taken off', !(await tagsOf(page, 'mst-cs-b.png')).includes('mst-cs-tag') && await page.locator('.mst-cs-tagchip2').count() === 0);
    await press(page.locator('.mst-cs-info [data-act="tags"]'));
    check('tag menu', await page.locator('.mst-cs-tagmenu [data-tagpick]').count() >= 2);
    await press(page.locator('.mst-cs-tagmenu [data-tagpick="mst-cs-tag"]'));
    check('tag put on from the menu', (await tagsOf(page, 'mst-cs-b.png')).includes('mst-cs-tag') && await page.locator('.mst-cs-tagchip2', { hasText: 'MST태그' }).count() === 1);
    check('menu stays open', await page.locator('.mst-cs-tagmenu').count() === 1);
    await page.locator('.mst-cs-tagmenu [data-field="newtag"]').fill('MST새태그');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    const nt = await tagNamed(page, 'MST새태그');
    check('new tag made and put on', !!nt && (await tagsOf(page, 'mst-cs-b.png')).includes(nt.id));
    await page.keyboard.press('Escape');
    check('Escape closes the menu first', await page.locator('.mst-cs-tagmenu').count() === 0 && await mode(page) === 'info');

    // card editor for a character whose chat is not open: opens the chat first
    await press(page.locator('.mst-cs-info [data-act="edit"]'));
    await page.waitForFunction(() => document.querySelector('.mst-cs')?.dataset.mode === 'editor' && document.querySelector('.mst-cs-host #rm_ch_create_block'), null, { timeout: 15000 }).catch(() => {});
    check('editor inside the window', await page.locator('.mst-cs-host #rm_ch_create_block').count() === 1);
    check('the chat opened', await page.evaluate(() => {
        const c = SillyTavern.getContext();
        return c.characters[c.characterId]?.avatar === 'mst-cs-b.png';
    }));
    check('editor filled for it', await page.inputValue('#character_name_pole') === '라마바 시험');
    check('drawer stays closed', !(await page.$eval('#right-nav-panel', (e) => e.classList.contains('openDrawer'))));
    await page.locator('#description_textarea').fill('고친 설명');
    await page.waitForTimeout(2500);
    const saved = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const res = await fetch('/api/characters/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ avatar_url: 'mst-cs-b.png' }) });
        return (await res.json()).description;
    });
    check('typing in it saves the card', saved === '고친 설명', saved);
    await press(page.locator('.mst-cs [data-act="back"]'));
    await page.waitForTimeout(300);
    check('back to the info screen', await mode(page) === 'info');
    check('editor back in the drawer', await page.locator('#right-nav-panel #rm_ch_create_block').count() === 1);
    await press(page.locator('.mst-cs [data-act="back"]'));
    check('back to the list', await mode(page) === 'main');
    await page.keyboard.press('Escape');
    await press(btn);
    await page.waitForTimeout(600);
    check('reopened with the chat open: editor', await mode(page) === 'editor' && await page.locator('.mst-cs-host #rm_ch_create_block').count() === 1);
    await press(page.locator('.mst-cs [data-act="close"]'));
    check('closing gives it back', await page.locator('.mst-cs').count() === 0 && await page.locator('#right-nav-panel #rm_ch_create_block').count() === 1);

    // tag button on a line
    await press(btn);
    await page.waitForTimeout(400);
    await press(page.locator('.mst-cs [data-act="back"]'));
    await press(page.locator('.mst-cs-line', { hasText: '가나다 시험' }).locator('[data-act="tags"]'));
    await press(page.locator('.mst-cs-tagmenu [data-tagpick="mst-cs-tag"]'));
    check('line tag button', (await tagsOf(page, 'mst-cs-a.png')).includes('mst-cs-tag'));
    await page.keyboard.press('Escape');

    // picking many
    await press(page.locator('.mst-cs [data-act="pick"]'));
    check('pick mode', await page.locator('.mst-cs-pickbar').count() === 1);
    await press(page.locator('.mst-cs-line', { hasText: '가나다 시험' }));
    await press(page.locator('.mst-cs-line', { hasText: 'Zeta Test' }));
    check('two picked', (await page.textContent('.mst-cs-pickhead b')) === '2' && await page.locator('.mst-cs').count() === 1);
    await press(page.locator('[data-bulk="fav"]'));
    await page.waitForTimeout(800);
    check('favorite for both', await page.evaluate(() => {
        const c = SillyTavern.getContext();
        return ['mst-cs-a.png', 'mst-cs-c.png'].every((a) => c.characters.find((x) => x.avatar === a)?.fav);
    }));
    await press(page.locator('[data-bulk="tags"]'));
    await press(page.locator('.mst-cs-tagmenu [data-tagpick="mst-cs-fold"]'));
    check('tag for both', (await tagsOf(page, 'mst-cs-a.png')).includes('mst-cs-fold') && (await tagsOf(page, 'mst-cs-c.png')).includes('mst-cs-fold'));
    await page.keyboard.press('Escape');
    const before = await page.evaluate(() => SillyTavern.getContext().characters.length);
    await press(page.locator('[data-bulk="dupe"]'));
    await page.waitForTimeout(1500);
    const copies = await page.evaluate(() => SillyTavern.getContext().characters.filter((x) => ['가나다 시험', 'Zeta Test'].includes(x.name) && !['mst-cs-a.png', 'mst-cs-c.png'].includes(x.avatar)).map((x) => x.avatar));
    check('copies made', copies.length === 2 && await page.evaluate(() => SillyTavern.getContext().characters.length) === before + 2, copies.join(','));
    for (const a of copies) await press(page.locator(`.mst-cs-line[data-key="c:${a}"]`));
    // the open chat's character is left out of deleting
    await press(page.locator('.mst-cs-line', { hasText: '라마바 시험' }));
    check('three picked', (await page.textContent('.mst-cs-pickhead b')) === '3');
    await press(page.locator('[data-bulk="delete"]'));
    await okPopup(page);
    await page.waitForTimeout(800);
    const left = await page.evaluate((copies) => {
        const c = SillyTavern.getContext();
        return { copies: c.characters.filter((x) => copies.includes(x.avatar)).length, open: !!c.characters.find((x) => x.avatar === 'mst-cs-b.png') };
    }, copies);
    check('copies deleted, open chat kept', left.copies === 0 && left.open, JSON.stringify(left));
    await press(page.locator('.mst-cs [data-act="pick"]'));
    check('pick mode ends', await page.locator('.mst-cs-pickbar').count() === 0);

    // folder manager
    await press(page.locator('.mst-cs [data-act="manage"]'));
    check('manager', await mode(page) === 'manage' && await page.locator('[data-tagrow="mst-cs-tag"]').count() === 1);
    await press(page.locator('[data-tagrow="mst-cs-tag"] button[data-act="texpand"]'));
    await page.locator('[data-tagrow="mst-cs-tag"] [data-field="tname"]').fill('MST태그2');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    check('rename', (await page.evaluate(() => SillyTavern.getContext().tags.find((t) => t.id === 'mst-cs-tag')?.name)) === 'MST태그2');
    await press(page.locator('[data-tagrow="mst-cs-tag"] [data-color="#3d85c6"]'));
    await press(page.locator('[data-tagrow="mst-cs-tag"] [data-ttype="OPEN"]'));
    const tg = await page.evaluate(() => SillyTavern.getContext().tags.find((t) => t.id === 'mst-cs-tag'));
    check('color and kind', tg.color === '#3d85c6' && tg.folder_type === 'OPEN', JSON.stringify(tg));
    await press(page.locator('[data-tagrow="mst-cs-tag"] button[data-act="texpand"]'));
    const order = () => page.$$eval('[data-tagrow]', (els) => els.map((e) => e.dataset.tagrow));
    const o1 = await order();
    const fi = o1.indexOf('mst-cs-fold');
    const target = o1[fi - 1];
    await dragGrip(page, cs, context, page.locator('[data-tagrow="mst-cs-fold"] [data-grip]'), page.locator(`[data-tagrow="${target}"]`));
    const o2 = await order();
    const so = await page.evaluate(([a, b]) => {
        const c = SillyTavern.getContext();
        return [c.tags.find((t) => t.id === a).sort_order, c.tags.find((t) => t.id === b).sort_order];
    }, ['mst-cs-fold', target]);
    check('drag to reorder', o2.indexOf('mst-cs-fold') === fi - 1 && so[0] < so[1], `${o1.join(',')} -> ${o2.join(',')}`);
    await press(page.locator('.mst-cs [data-act="newfolder"]'));
    await page.waitForSelector('dialog[open] .popup-input', { timeout: 5000 });
    await page.locator('dialog[open] .popup-input').fill('MST새폴더');
    await okPopup(page);
    const nf = await tagNamed(page, 'MST새폴더');
    check('new folder', !!nf && nf.folder_type === 'OPEN' && await page.locator(`[data-tagrow="${nf?.id}"]`).count() === 1);
    await press(page.locator(`[data-tagrow="${nf.id}"] [data-act="tdelete"]`));
    await okPopup(page);
    check('tag deleted', !(await tagNamed(page, 'MST새폴더')) && await page.locator(`[data-tagrow="${nf.id}"]`).count() === 0);
    await press(page.locator('.mst-cs-switchrow'));
    await page.waitForTimeout(300);
    check('tags as folders on', await page.evaluate(() => SillyTavern.getContext().powerUserSettings.bogus_folders === true && document.getElementById('bogus_folders').checked));
    await press(page.locator('.mst-cs-switchrow'));
    await page.waitForTimeout(300);
    check('and off', await page.evaluate(() => SillyTavern.getContext().powerUserSettings.bogus_folders === false));
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/cs2-${cs.name}-manage.png` });
    await page.keyboard.press('Escape');
    check('Escape back to the list', await mode(page) === 'main');
    await press(page.locator('.mst-cs-line', { hasText: '가나다 시험' }).locator('[data-act="info"]'));
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/cs2-${cs.name}-info.png` });
    await press(page.locator('.mst-cs-info [data-act="edit"]'));
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/cs2-${cs.name}-editor.png` });
    await press(page.locator('.mst-cs [data-act="close"]'));

    await setModules(page, {});
    check('module off: editor in the drawer', await page.locator('.mst-cs').count() === 0 && await page.locator('#right-nav-panel #rm_ch_create_block').count() === 1);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await page.evaluate(async () => SillyTavern.getContext().executeSlashCommandsWithOptions('/closechat'));
    await page.waitForTimeout(500);
    await clean(page);
    await page.waitForTimeout(800);
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
