// Chat files window, tidier (chat-files) and its archive.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv8.cjs
// Needs Seraphina. Makes chats "mst-cf-*" and archive files, removes them at the end.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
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

async function boot(page) {
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
}

const A = (page, fn, arg) => page.evaluate(async ({ src, arg, BASE }) => {
    const m = await import(`${BASE}/modules/chat-files/archive.js`);
    // eslint-disable-next-line no-new-func
    return new Function('A', 'arg', `return (${src})(A, arg)`)(m, arg);
}, { src: fn.toString(), arg, BASE });

/** Make test chats: name -> message count. Distinct times, oldest first. */
const makeChats = (page, chats) => page.evaluate(async (chats) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    let t = Date.now() - 86400000 * 20;
    for (const [name, n] of Object.entries(chats)) {
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
        for (let i = 0; i < n; i++) {
            t += 60000;
            const user = i % 2 === 1;
            chat.push({ name: user ? 'User' : ch.name, is_user: user, send_date: t, mes: `${name} message ${i}. ` + '한국어 문장. '.repeat(user ? 1 : 6) });
        }
        await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: name, chat, avatar_url: ch.avatar, force: true }) });
    }
}, chats);

const delChats = (page, names) => page.evaluate(async (names) => {
    const c = SillyTavern.getContext();
    for (const n of names) {
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${n}.jsonl`, avatar_url: 'default_Seraphina.png' }) });
    }
}, names);

async function openWindow(page) {
    await page.evaluate(() => {
        if (document.getElementById('select_chat_popup')?.getClientRects().length) return;
        $('#option_select_chat').trigger('click');
    });
    await page.waitForSelector('#select_chat_div .select_chat_block_wrapper', { timeout: 5000 });
    await page.waitForSelector('#mst-cf-bar', { timeout: 3000 });
    await page.waitForTimeout(400);
}
async function closeWindow(page) {
    await page.evaluate(() => $('#select_chat_cross').trigger('click'));
    await page.waitForTimeout(500);
}
const rowsOf = (page) => page.$$eval('#select_chat_div > .select_chat_block_wrapper', (els) => els.map((e) => e.dataset.mstFile));

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const touch = cs.name === 'phone';
    const P = `mst-cf-${cs.name}`;
    const NAMES = [`${P}-small`, `${P}-big`, `${P}-mid`, `${P}-open`];
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    const press = (loc) => (touch ? loc.tap() : loc.click());
    await boot(page);
    await setModules(page, {});
    // leftovers from a stopped run
    await delChats(page, [...NAMES, `${P}-small (되돌림)`, `${P}-bz`]);
    await page.evaluate(() => {
        const rec = SillyTavern.getContext().extensionSettings.MyStTheme.modules['chat-files'];
        if (rec) delete rec.data;
    });
    await makeChats(page, { [NAMES[0]]: 3, [NAMES[1]]: 40, [NAMES[2]]: 12, [NAMES[3]]: 20 });

    // a breeze archive entry to copy over
    await page.evaluate(async (P) => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }, { name: ch.name, is_user: false, send_date: 5, mes: 'from breeze' }];
        const store = `breeze-trash-${P}-0.json`;
        const data = btoa(unescape(encodeURIComponent(JSON.stringify({ scope: { avatar: ch.avatar, name: ch.name }, file: `${P}-bz`, chat }))));
        await fetch('/api/files/upload', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: store, data }) });
        c.extensionSettings.breeze ??= {};
        c.extensionSettings.breeze.options ??= {};
        c.extensionSettings.breeze.options.chat_file_list = { trash: [{ id: 1, at: Date.now() - 3600000, until: Date.now() + 86400000 * 3, scope: { avatar: ch.avatar, name: ch.name }, items: [{ file: `${P}-bz`, store, count: 1, why: 'shrink' }] }] };
        await c.selectCharacterById(c.characters.indexOf(ch));
        await c.openCharacterChat(`${P}-open`);
    }, P);
    await page.waitForTimeout(1500);
    const st = await setModules(page, { 'chat-files': true });
    check('module loads', st[0] === 'on', st[0]);
    const imported = await A(page, (A, P) => A.list().filter((t) => t.from === 'breeze' && t.file === `${P}-bz`).length, P);
    check('breeze archive copied once', imported === 1);

    // the window
    await openWindow(page);
    const rows = await rowsOf(page);
    check('test chats listed', NAMES.every((n) => rows.includes(n)), rows.join(', '));
    const info = await page.$eval(`[data-mst-file="${NAMES[1]}"] .mst-cf-info`, (e) => e.textContent);
    check('row shows count and time', /메시지 40개/.test(info) && /(전|월)/.test(info), info);
    const nowMark = await page.$eval(`[data-mst-file="${NAMES[3]}"] .mst-cf-info`, (e) => e.textContent);
    check('open chat marked', nowMark.includes('지금'), nowMark);
    check('SillyTavern row buttons hidden', await page.$eval(`[data-mst-file="${NAMES[1]}"] .select_chat_actions`, (e) => getComputedStyle(e).display === 'none'));
    const inside = await page.evaluate(() => {
        const r = document.getElementById('mst-cf-bar').getBoundingClientRect();
        return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1;
    });
    check('bar inside the screen', inside);

    // peek
    await press(page.locator(`[data-mst-file="${NAMES[1]}"] .mst-cf-peek-btn`));
    await page.waitForSelector(`[data-mst-file="${NAMES[1]}"] .mst-cf-line`, { timeout: 4000 }).catch(() => {});
    const lines = await page.$$eval(`[data-mst-file="${NAMES[1]}"] .mst-cf-line`, (els) => els.map((e) => e.textContent));
    check('peek shows first two and last two', lines.length === 4 && lines[0].includes('message 0') && lines[3].includes('message 39'), lines.map((l) => l.slice(0, 30)).join(' | '));
    check('peek shows the gap', (await page.$eval(`[data-mst-file="${NAMES[1]}"] .mst-cf-gap`, (e) => e.textContent).catch(() => '')).includes('36'));
    check('peek did not open the chat', await page.evaluate(() => !!document.getElementById('select_chat_popup')?.getClientRects().length));
    const span = await page.$eval(`[data-mst-file="${NAMES[1]}"] .mst-cf-info`, (e) => e.textContent);
    check('days the chat ran shown after peek', /일 동안/.test(span), span);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/cf-${cs.name}-peek.png` });

    // sort
    await page.selectOption('.mst-cf-sort', 'count');
    await page.waitForTimeout(300);
    const byCount = (await rowsOf(page)).filter((n) => NAMES.includes(n));
    check('sort by message count', byCount.join() === [NAMES[1], NAMES[3], NAMES[2], NAMES[0]].join(), byCount.join(', '));
    await page.selectOption('.mst-cf-sort', 'name');
    await page.waitForTimeout(300);
    const byName = (await rowsOf(page)).filter((n) => NAMES.includes(n));
    check('sort by name', byName.join() === [...NAMES].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true })).join(), byName.join(', '));

    // select many: export zip, delete two
    await press(page.locator('.mst-cf-bar [data-cf="select"]'));
    await press(page.locator(`[data-mst-file="${NAMES[0]}"] .select_chat_block_filename`));
    await press(page.locator(`[data-mst-file="${NAMES[2]}"] .select_chat_block_filename`));
    await page.waitForTimeout(200);
    check('rows picked, chat not opened', (await page.locator('.mst-cf-picked').count()) === 2 && await page.evaluate(() => !!document.getElementById('select_chat_popup')?.getClientRects().length));
    const dl = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
    await press(page.locator('.mst-cf-bar [data-cf="zip"]'));
    const d = await dl;
    // headless Chromium names non-ASCII downloads "download", so look inside instead
    let zipOk = false;
    if (d) {
        const buf = require('fs').readFileSync(await d.path());
        zipOk = buf.slice(0, 2).toString() === 'PK' && buf.includes(Buffer.from(`${NAMES[0]}.jsonl`)) && buf.includes(Buffer.from(`${NAMES[2]}.jsonl`));
    }
    check('zip downloaded with both chats', zipOk, d?.suggestedFilename());
    await press(page.locator('.mst-cf-bar [data-cf="delmany"]'));
    await page.waitForSelector('dialog[open] .popup-button-ok', { timeout: 3000 });
    await press(page.locator('dialog[open] .popup-button-ok'));
    await page.waitForTimeout(1500);
    const after = await rowsOf(page);
    check('two chats deleted', !after.includes(NAMES[0]) && !after.includes(NAMES[2]) && after.includes(NAMES[1]), after.join(', '));
    const kept = await A(page, (A, names) => A.list().filter((t) => names.includes(t.file) && t.why === 'delete').length, [NAMES[0], NAMES[2]]);
    check('both kept in the archive', kept === 2);

    // archive view: restore one, purge the other
    await press(page.locator('.mst-cf-bar [data-cf="trash"]'));
    await page.waitForSelector('#mst-cf-trash .mst-cf-titem', { timeout: 3000 });
    check('list hidden in archive view', await page.$eval('#select_chat_div', (e) => getComputedStyle(e).display === 'none'));
    const items = await page.$$eval('#mst-cf-trash .mst-cf-titem', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ')));
    check('archive lists entries with days left', items.some((t) => t.includes(NAMES[0]) && /7일/.test(t)) && items.some((t) => t.includes('덮어쓰기 전')), items.length);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/cf-${cs.name}-trash.png` });
    const idOf = (file) => A(page, (A, f) => A.list().find((t) => t.file === f)?.id, file);
    const id0 = await idOf(NAMES[0]);
    await press(page.locator(`[data-cf-restore="${id0}"]`));
    await page.waitForTimeout(1500);
    const back = await page.evaluate(async (n) => {
        const c = SillyTavern.getContext();
        const r = await fetch('/api/chats/search', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ query: '', avatar_url: 'default_Seraphina.png' }) });
        return (await r.json()).some((x) => x.file_name.replace(/\.jsonl$/, '') === n);
    }, NAMES[0]);
    check('restore puts the chat back', back);
    check('restored entry left the archive', !(await A(page, (A, id) => A.list().some((t) => t.id === id), id0)));
    const id2 = await idOf(NAMES[2]);
    const path2 = await A(page, (A, id) => A.list().find((t) => t.id === id)?.path, id2);
    await press(page.locator(`[data-cf-ask="${id2}"]`));
    await press(page.locator(`[data-cf-purge="${id2}"]`));
    await page.waitForTimeout(600);
    const gone = await page.evaluate(async (p) => (await fetch(`/${String(p).replace(/^\/+/, '')}`)).status !== 200, path2);
    check('purge removes entry and file', gone && !(await A(page, (A, id) => A.list().some((t) => t.id === id), id2)));
    // the breeze entry restores too
    const idB = await A(page, (A, P) => A.list().find((t) => t.file === `${P}-bz`)?.id, P);
    await press(page.locator(`[data-cf-restore="${idB}"]`));
    await page.waitForTimeout(1200);
    check('breeze entry restores', !(await A(page, (A, id) => A.list().some((t) => t.id === id), idB)));
    await press(page.locator('.mst-cf-bar [data-cf="trash"]'));
    await closeWindow(page);

    // a save that drops messages keeps a copy first, then not again for 10 minutes
    const before = await A(page, (A, f) => A.list().filter((t) => t.file === f).length, NAMES[3]);
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        await c.deleteLastMessage();
        await c.saveChat();
    });
    await page.waitForTimeout(1500);
    const one = await A(page, (A, f) => A.list().filter((t) => t.file === f && t.why === 'shrink'), NAMES[3]);
    check('message delete keeps a copy before the save', one.length === 1 && one[0].count === 20 && before === 0, JSON.stringify(one.map((t) => t.count)));
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        await c.deleteLastMessage();
        await c.saveChat();
    });
    await page.waitForTimeout(1500);
    const two = await A(page, (A, f) => A.list().filter((t) => t.file === f).length, NAMES[3]);
    check('no second copy within 10 minutes', two === 1, two);
    // a save that adds a message keeps nothing
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        c.chat.push({ name: 'User', is_user: true, send_date: Date.now(), mes: 'added' });
        await c.saveChat();
    });
    await page.waitForTimeout(800);
    check('adding keeps nothing', await A(page, (A, f) => A.list().filter((t) => t.file === f).length, NAMES[3]) === 1);

    // deleting through the row's own button (SillyTavern's confirm) is kept too
    await openWindow(page);
    await press(page.locator(`[data-mst-file="${NAMES[1]}"] .mst-cf-peek-btn`));
    await page.waitForSelector(`[data-mst-file="${NAMES[1]}"] .mst-cf-peek [data-cf="delete"]`, { timeout: 4000 });
    await press(page.locator(`[data-mst-file="${NAMES[1]}"] .mst-cf-peek [data-cf="delete"]`));
    await page.waitForSelector('dialog[open] .popup-button-ok', { timeout: 3000 });
    await press(page.locator('dialog[open] .popup-button-ok'));
    await page.waitForTimeout(2500);
    check('row delete is kept in the archive', await A(page, (A, f) => A.list().some((t) => t.file === f && t.why === 'delete'), NAMES[1]));

    // a copy that cannot be made stops the delete
    await page.evaluate(() => {
        const orig = window.fetch;
        window.__mstOrigFetch = orig;
    });
    await page.route('**/api/files/upload', (r) => r.fulfill({ status: 500, body: 'no' }));
    const blocked = await page.evaluate(async (n) => {
        const c = SillyTavern.getContext();
        const r = await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${n}.jsonl`, avatar_url: 'default_Seraphina.png' }) });
        const s = await fetch('/api/chats/search', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ query: '', avatar_url: 'default_Seraphina.png' }) });
        return { status: r.status, still: (await s.json()).some((x) => x.file_name.replace(/\.jsonl$/, '') === n) };
    }, NAMES[0]);
    await page.unroute('**/api/files/upload');
    check('no copy, no delete', blocked.status === 500 && blocked.still, JSON.stringify(blocked));

    // module off
    await page.evaluate(() => $('#select_chat_cross').trigger('click'));
    await A(page, (A) => A.purge(null));
    await setModules(page, {});
    await page.waitForTimeout(300);
    check('module off: nothing left', await page.locator('#mst-cf-bar, .mst-cf-info, .mst-cf-peek-btn, .mst-cf-on').count() === 0);
    check('no page errors', errors.length === 0, errors.join(' | '));

    // cleanup
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        delete c.extensionSettings.MyStTheme.modules['chat-files'].data;
        delete c.extensionSettings.breeze?.options?.chat_file_list;
        c.saveSettingsDebounced();
    });
    await page.waitForTimeout(800);
    await delChats(page, [...NAMES, `${P}-small (되돌림)`, `${P}-bz`]);
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
