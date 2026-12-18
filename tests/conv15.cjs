// Floor manager part 1 (floor-manager): window, list, hide, delete-from, screenshot, settings.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv15.cjs
// Makes a test chat for Seraphina and deletes it at the end.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';
const FILE = 'mst-floormgr';
const N = 70;
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 }, acceptDownloads: true } },
    { name: 'phone', context: { ...require('./device.cjs').S22U, acceptDownloads: true } },
];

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

const openChat = (page) => page.evaluate(async ({ FILE, N }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
    for (let i = 0; i < N; i++) {
        const user = i % 2 === 1;
        const m = { name: user ? 'User' : ch.name, is_user: user, send_date: Date.now(), mes: `Message number ${i}. ${i === 20 ? '고죠 사토루가 웃었다.' : 'Plain words.'}` };
        if (i === 10) {
            m.mes = '<think>secret plan</think>The visible reply ten.';
            m.extra = { display_text: '<think>비밀</think>번역된 열 번째 답' };
        }
        chat.push(m);
    }
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE, N });

const cards = (page) => page.$$eval('.mst-fm-card', (l) => l.map((e) => Number(e.dataset.floor)));

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const phone = cs.name === 'phone';
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 3).join(' / ')));
    const press = (loc) => (phone ? loc.tap() : loc.click());
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
    await setModules(page, {});
    await openChat(page);
    await page.waitForTimeout(1200);

    // BaiBai phrases to import on first use
    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        c.extensionSettings.baibai_pen = { phrases: [{ id: 1, name: '말버릇', instruction: '같은 말버릇 되풀이 금지', favorite: false }, { id: 2, name: '고정할 것', instruction: '이건 즐겨찾기', favorite: true }] };
        delete c.extensionSettings.MyStTheme.modules['floor-manager'].data;
    });
    const st = await setModules(page, { 'floor-manager': true });
    check('module on', st[0] === 'on', st[0]);
    check('wand menu row', (await page.$('#extensionsMenu #mst_fm_wand')) !== null);

    // open from the wand menu
    await press(page.locator('#extensionsMenuButton'));
    await page.waitForTimeout(400);
    await press(page.locator('#mst_fm_wand'));
    await page.waitForTimeout(500);
    check('window open', await page.$eval('.mst-fm', (e) => !e.hidden));
    check('phone sheet / pc window', await page.$eval('.mst-fm', (e) => e.classList.contains('mst-fm-sheet')) === phone);
    const box = await page.$eval('.mst-fm', (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]; });
    check('window inside the screen', box[0] >= -1 && box[1] >= -1 && box[2] <= box[4] + 1 && box[3] <= box[5] + 1, box.map(Math.round).join(','));

    // list paging and order
    let list = await cards(page);
    check('first page 50, newest first', list.length === 50 && list[0] === N - 1, `${list.length} first ${list[0]}`);
    await press(page.locator('.mst-fm-more'));
    await page.waitForTimeout(200);
    list = await cards(page);
    check('more shows all', list.length === N, String(list.length));
    await press(page.locator('[data-act="order"]'));
    await page.waitForTimeout(200);
    check('order: oldest first', (await cards(page))[0] === 0);
    await press(page.locator('[data-act="order"]'));

    // preview: translation, no thinking
    const pre10 = await page.$eval('.mst-fm-card[data-floor="10"] .mst-fm-pre', (e) => e.textContent).catch(() => '');
    check('preview uses translation, no think block', pre10 === '번역된 열 번째 답', pre10);

    // filters
    await press(page.locator('[data-filter="user"]'));
    await page.waitForTimeout(200);
    list = await cards(page);
    check('user filter', list.length === N / 2 && list.every((n) => n % 2 === 1), String(list.length));
    await press(page.locator('[data-filter="char"]'));
    await page.waitForTimeout(200);
    check('char filter', (await cards(page)).every((n) => n % 2 === 0));
    await press(page.locator('[data-filter="all"]'));
    await page.waitForTimeout(200);

    // search
    await page.fill('.mst-fm [data-field="query"]', '#12');
    await page.waitForTimeout(400);
    check('search by number', JSON.stringify(await cards(page)) === '[12]');
    await page.fill('.mst-fm [data-field="query"]', 'ㄱㅈ ㅅㅌㄹ');
    await page.waitForTimeout(400);
    check('search by initials', JSON.stringify(await cards(page)) === '[20]', JSON.stringify(await cards(page)));
    check('search box keeps focus', await page.evaluate(() => document.activeElement?.dataset?.field === 'query'));
    await page.fill('.mst-fm [data-field="query"]', '');
    await page.waitForTimeout(400);
    await press(page.locator('.mst-fm-more'));
    await page.waitForTimeout(200);

    // hide / unhide
    await press(page.locator('.mst-fm-card[data-floor="5"] [data-act="hide"]'));
    await page.waitForTimeout(600);
    check('hide: message hidden', await page.evaluate(() => SillyTavern.getContext().chat[5].is_system === true));
    check('hide: chat block marked', await page.$eval('#chat .mes[mesid="5"]', (e) => e.getAttribute('is_system')) === 'true');
    await press(page.locator('[data-filter="hidden"]'));
    await page.waitForTimeout(200);
    check('hidden filter', JSON.stringify(await cards(page)) === '[5]');
    await press(page.locator('.mst-fm-card[data-floor="5"] [data-act="hide"]'));
    await page.waitForTimeout(600);
    check('unhide', await page.evaluate(() => SillyTavern.getContext().chat[5].is_system === false));
    await press(page.locator('[data-filter="all"]'));
    await page.waitForTimeout(200);

    // screenshot of a shown floor and of one not on the page
    let dl = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
    await press(page.locator(`.mst-fm-card[data-floor="${N - 1}"] [data-act="shot"]`));
    let d = await dl;
    const size1 = d ? (await d.createReadStream().then((s) => new Promise((r) => { let n = 0; s.on('data', (b) => { n += b.length; }); s.on('end', () => r(n)); }))) : 0;
    check('screenshot downloads a png', !!d && /#69 .*\.png$/.test(d.suggestedFilename()) && size1 > 2000, d ? `${d.suggestedFilename()} ${size1}B` : 'none');
    if (SHOTS && d) await d.saveAs(`${SHOTS}/fm-${cs.name}-shot.png`);
    await page.waitForTimeout(400);
    await page.evaluate(() => { document.querySelector('#chat .mes[mesid="3"]').style.display = 'none'; });
    await page.fill('.mst-fm [data-field="query"]', '#3');
    await page.waitForTimeout(400);
    dl = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
    await press(page.locator('.mst-fm-card[data-floor="3"] [data-act="shot"]'));
    d = await dl;
    check('screenshot of a floor not on the page', !!d && /#3 /.test(d.suggestedFilename()));
    check('temporary copy removed', await page.$$eval('#chat .mes[mesid="3"]', (l) => l.length) === 1);
    await page.evaluate(() => { document.querySelector('#chat .mes[mesid="3"]').style.display = ''; });
    await page.waitForTimeout(400);

    // card opens the edit tab
    await page.fill('.mst-fm [data-field="query"]', '#10');
    await page.waitForTimeout(400);
    await press(page.locator('.mst-fm-card[data-floor="10"] .mst-fm-pre'));
    await page.waitForTimeout(300);
    check('card opens edit tab', await page.$eval('.mst-fm-tabs [data-tab="edit"]', (e) => e.classList.contains('on')));
    check('edit shows floor text, think hidden', (await page.$eval('.mst-fm-para[data-para="1"] .mst-fm-ptxt', (e) => e.textContent)) === 'The visible reply ten.번역된 열 번째 답');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fm-${cs.name}-edit.png` });
    await press(page.locator('.mst-fm-tabs [data-tab="list"]'));
    await page.waitForTimeout(300);
    await page.fill('.mst-fm [data-field="query"]', '');
    await page.waitForTimeout(400);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fm-${cs.name}-list.png` });

    // delete from a floor to the end (cancel first)
    await press(page.locator(`.mst-fm-card[data-floor="${N - 5}"] [data-act="cut"]`));
    await page.waitForSelector('dialog[open] .popup-button-cancel', { timeout: 5000 });
    await page.locator('dialog[open] .popup-button-cancel').click();
    await page.waitForTimeout(400);
    check('cancel keeps all', await page.evaluate(() => SillyTavern.getContext().chat.length) === N);
    await press(page.locator(`.mst-fm-card[data-floor="${N - 5}"] [data-act="cut"]`));
    await page.waitForSelector('dialog[open] .popup-button-ok', { timeout: 5000 });
    await page.locator('dialog[open] .popup-button-ok').click();
    await page.waitForTimeout(1200);
    check('cut from floor to end', await page.evaluate(() => SillyTavern.getContext().chat.length) === N - 5);
    check('chat blocks removed', await page.$$eval('#chat .mes', (l) => l.length) === N - 5);
    list = await cards(page);
    check('list updated', list[0] === N - 6, String(list[0]));

    // settings: imported phrases, add, pin, edit, delete
    await press(page.locator('.mst-fm-tabs [data-tab="settings"]'));
    await page.waitForTimeout(300);
    let names = await page.$$eval('.mst-fm-phrase .mst-fm-ptext b', (l) => l.map((e) => e.textContent));
    check('BaiBai phrases imported, pinned first', JSON.stringify(names) === JSON.stringify(['고정할 것', '말버릇']), JSON.stringify(names));
    await press(page.locator('[data-act="padd"]'));
    await page.fill('.mst-fm [data-pf="name"]', '새 문구');
    await page.fill('.mst-fm [data-pf="text"]', '새 요구');
    await press(page.locator('[data-act="psave"]'));
    await page.waitForTimeout(200);
    const pid = await page.$eval('.mst-fm-phrase:last-child', (e) => e.dataset.pid);
    await press(page.locator(`.mst-fm-phrase[data-pid="${pid}"] [data-act="ppin"]`));
    await page.waitForTimeout(200);
    names = await page.$$eval('.mst-fm-phrase .mst-fm-ptext b', (l) => l.map((e) => e.textContent));
    check('add and pin', JSON.stringify(names) === JSON.stringify(['고정할 것', '새 문구', '말버릇']), JSON.stringify(names));
    await press(page.locator(`.mst-fm-phrase[data-pid="${pid}"] [data-act="pedit"]`));
    await page.fill('.mst-fm [data-pf="name"]', '고친 문구');
    await press(page.locator('[data-act="psave"]'));
    await page.waitForTimeout(200);
    check('edit phrase', (await page.$$eval('.mst-fm-phrase .mst-fm-ptext b', (l) => l.map((e) => e.textContent))).includes('고친 문구'));
    await press(page.locator(`.mst-fm-phrase[data-pid="${pid}"] [data-act="pedit"]`));
    await press(page.locator('[data-act="pdel"]'));
    await page.waitForTimeout(200);
    check('delete phrase', (await page.$$('.mst-fm-phrase')).length === 2);
    await page.fill('.mst-fm [data-field="phraseQuery"]', 'ㅁㅂㄹ');
    await page.waitForTimeout(200);
    check('phrase search', (await page.$$('.mst-fm-phrase')).length === 1);
    await page.fill('.mst-fm [data-field="phraseQuery"]', '');
    await page.fill('.mst-fm [data-set="myPrompt"]', '문체를 지켜 줘');
    await page.waitForTimeout(800);
    const data = await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['floor-manager'].data);
    check('saved: phrases and my prompt', data.phrases.length === 2 && data.myPrompt === '문체를 지켜 줘' && data.imported.phrases === true);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fm-${cs.name}-settings.png` });

    // floating button
    await page.locator('.mst-fm [data-set="orb.on"]').check();
    await page.waitForTimeout(300);
    check('orb shown', (await page.$('.mst-fm-orb')) !== null);
    const ob = await page.$eval('.mst-fm-orb', (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]; });
    check('orb inside the screen', ob[0] >= 0 && ob[1] >= 0 && ob[2] <= ob[4] && ob[3] <= ob[5], ob.map(Math.round).join(','));
    if (phone) await page.locator('.mst-fm [data-act="close"]').tap();
    await press(page.locator('.mst-fm-orb'));
    await page.waitForTimeout(300);
    check('orb toggles window', await page.$eval('.mst-fm', (e) => e.hidden) === !phone);

    // Escape closes (pc)
    if (!phone) {
        await press(page.locator('.mst-fm-orb'));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        check('Escape closes', await page.$eval('.mst-fm', (e) => e.hidden));
    }

    await setModules(page, { 'floor-manager': false });
    check('off removes window, orb, wand row', (await page.$('.mst-fm')) === null && (await page.$('.mst-fm-orb')) === null && (await page.$('#mst_fm_wand')) === null);

    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        delete c.extensionSettings.baibai_pen;
        delete c.extensionSettings.MyStTheme.modules['floor-manager'].data;
        c.saveSettingsDebounced();
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: ch.avatar }) });
    }, FILE);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})();
