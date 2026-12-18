// Character list window (char-shelf): the card text window, which reads and
// saves another character's card without opening its chat.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv12.cjs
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


const cardOf = (page, avatar) => page.evaluate(async (a) => {
    const c = SillyTavern.getContext();
    const res = await fetch('/api/characters/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ avatar_url: a }) });
    return res.json();
}, avatar);
const openAvatar = (page) => page.evaluate(() => {
    const c = SillyTavern.getContext();
    return c.characters[c.characterId]?.avatar ?? null;
});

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
    // talk to 가나다 시험
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        await c.selectCharacterById(String(c.characters.findIndex((x) => x.avatar === 'mst-cs-a.png')));
    });
    await page.waitForFunction(() => {
        const c = SillyTavern.getContext();
        return c.characters[c.characterId]?.avatar === 'mst-cs-a.png';
    }, null, { timeout: 15000 });
    await page.waitForTimeout(800);

    const toInfo = async (name) => {
        await press(btn);
        await page.waitForTimeout(500);
        if (await mode(page) === 'editor') await press(page.locator('.mst-cs [data-act="back"]'));
        await press(page.locator('.mst-cs [data-layout="list"]'));
        await press(page.locator('.mst-cs-line', { hasText: name }).locator('[data-act="info"]'));
        await page.waitForTimeout(800);
    };
    await toInfo('가나다 시험');
    check('no card button for the open chat', await page.locator('.mst-cs-info [data-act="card"]').count() === 0);
    await press(page.locator('.mst-cs [data-act="back"]'));
    await press(page.locator('.mst-cs-line', { hasText: '라마바 시험' }).locator('[data-act="info"]'));
    await page.waitForTimeout(800);
    check('card button for another character', await page.locator('.mst-cs-info [data-act="card"]').count() === 1);
    await press(page.locator('.mst-cs-info [data-act="card"]'));
    await page.waitForSelector('.mst-cs-cardsec', { timeout: 5000 }).catch(() => {});
    check('card screen', await mode(page) === 'card' && await page.locator('.mst-cs-cardsec').count() === 7);
    check('card text read from the file', (await page.textContent('[data-sec="description"] .mst-cs-cardread')).trim() === 'test'
        && (await page.textContent('[data-sec="first_mes"] .mst-cs-cardread')).includes('라마바 시험'));
    check('title and picker', (await page.textContent('.mst-cs-toptitle')) === '라마바 시험' && await page.inputValue('[data-field="cardpick"]') === 'mst-cs-b.png');
    check('chat stays the same', await openAvatar(page) === 'mst-cs-a.png');
    check('no save bar yet', !(await page.locator('.mst-cs-cardfoot').isVisible()));

    await press(page.locator('[data-sec="description"] .mst-cs-cardread'));
    check('pressing opens a text box', await page.locator('textarea[data-card="description"]').count() === 1);
    await page.locator('textarea[data-card="description"]').fill('새 설명\n둘째 줄');
    check('changed mark and save bar', await page.locator('[data-sec="description"].mst-cs-changed').count() === 1 && await page.locator('.mst-cs-cardfoot').isVisible()
        && (await page.textContent('.mst-cs-cardfoot small')).includes('1개'));

    // closing keeps the draft
    await press(page.locator('.mst-cs [data-act="close"]'));
    check('window closed', await page.locator('.mst-cs').count() === 0);
    await toInfo('라마바 시험');
    await press(page.locator('.mst-cs-info [data-act="card"]'));
    await page.waitForSelector('textarea[data-card="description"]', { timeout: 5000 }).catch(() => {});
    check('draft still there', await page.inputValue('textarea[data-card="description"]').catch(() => '') === '새 설명\n둘째 줄');

    await press(page.locator('[data-sec="depth_prompt"] .mst-cs-cardread'));
    await page.locator('textarea[data-card="depth_prompt"]').fill('노트 시험');
    await press(page.locator('[data-sec="creator_notes"] .mst-cs-cardread'));
    await page.locator('textarea[data-card="creator_notes"]').fill('메모 시험');
    check('three changed', (await page.textContent('.mst-cs-cardfoot small')).includes('3개'));
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/cs3-${cs.name}-card.png` });
    await press(page.locator('[data-act="cardsave"]'));
    await page.waitForTimeout(1200);
    const b = await cardOf(page, 'mst-cs-b.png');
    check('saved into the file', b.description === '새 설명\n둘째 줄' && b.data?.description === '새 설명\n둘째 줄', JSON.stringify(b.description));
    check('character note saved', b.data?.extensions?.depth_prompt?.prompt === '노트 시험');
    check('creator notes saved', b.data?.creator_notes === '메모 시험' && b.creatorcomment === '메모 시험');
    check('other text kept', (b.first_mes ?? '').includes('라마바 시험') && b.name === '라마바 시험');
    check('memory copy too', await page.evaluate(() => {
        const ch = SillyTavern.getContext().characters.find((x) => x.avatar === 'mst-cs-b.png');
        return ch.description === '새 설명\n둘째 줄' && ch.data.extensions.depth_prompt.prompt === '노트 시험';
    }));
    check('after save: read view, no bar', await page.locator('textarea[data-card]').count() === 0 && !(await page.locator('.mst-cs-cardfoot').isVisible()));
    check('the read view shows it', (await page.textContent('[data-sec="description"] .mst-cs-cardread')).includes('둘째 줄'));
    check('chat still the same', await openAvatar(page) === 'mst-cs-a.png');

    // undo a change
    await press(page.locator('[data-act="cardall"]'));
    check('all boxes open', await page.locator('textarea[data-card]').count() === 7);
    await page.locator('textarea[data-card="scenario"]').fill('버릴 글');
    await press(page.locator('[data-act="carddrop"]'));
    check('undo drops it', await page.locator('.mst-cs-changed').count() === 0 && (await page.textContent('[data-sec="scenario"] .mst-cs-cardread')).includes('비어'));

    // another character from the picker
    await page.selectOption('[data-field="cardpick"]', 'mst-cs-c.png');
    await page.waitForFunction(() => document.querySelector('.mst-cs-toptitle')?.textContent === 'Zeta Test' && document.querySelector('.mst-cs-cardsec'), null, { timeout: 5000 }).catch(() => {});
    check('picker switches the card', (await page.textContent('.mst-cs-toptitle')) === 'Zeta Test' && (await page.textContent('[data-sec="first_mes"] .mst-cs-cardread')).includes('Zeta Test'));
    // the open chat's card goes to the full editor
    await page.selectOption('[data-field="cardpick"]', 'mst-cs-a.png');
    await page.waitForFunction(() => document.querySelector('.mst-cs')?.dataset.mode === 'editor' && document.querySelector('.mst-cs-host #rm_ch_create_block'), null, { timeout: 8000 }).catch(() => {});
    check('the open chat: full editor', await mode(page) === 'editor');
    await press(page.locator('.mst-cs [data-act="back"]'));
    check('back to the card screen', await mode(page) === 'card' || await mode(page) === 'info' || await mode(page) === 'main');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    await setModules(page, {});
    check('module off', await page.locator('.mst-cs').count() === 0);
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
