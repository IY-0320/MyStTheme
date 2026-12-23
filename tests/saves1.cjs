// How often the whole chat is saved (core/chat-save.js) and that chat-files still keeps its copies.
// - a delayed save is dropped when another save carried the message, and kept when it did not
// - a save SillyTavern gave up without a word, or that was answered with an error, is handled
// - leaving the chat for a menu sends a waiting save at once
// - deleting messages still puts the old chat into the archive, whole
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/saves1.cjs
const { chromium } = require('playwright');
const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
let failed = 0;
const check = (label, ok, extra = '') => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra !== '' ? ` (${extra})` : ''}`); if (!ok) failed++; };

(async () => {
    const browser = await chromium.launch();
    const page = await (await browser.newContext(require('./device.cjs').S22U)).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.()?.extensionSettings?.MyStTheme && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
    await page.waitForTimeout(3000);
    const r = await page.evaluate(async () => {
        const B = '/scripts/extensions/third-party/MyStTheme';
        const c = SillyTavern.getContext();
        const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
        const mods = c.extensionSettings.MyStTheme.modules;
        for (const id of ['chat-files', 'chat-guard']) mods[id].enabled = true;
        await (await import(`${B}/core/loader.js`)).syncModules();
        const { createChatSaver } = await import(`${B}/core/chat-save.js`);
        const A = await import(`${B}/modules/chat-files/archive.js`);
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
        const mk = (file, n) => post('/api/chats/save', { ch_name: ch.name, file_name: file, avatar_url: ch.avatar, force: true,
            chat: [{ user_name: 'User', character_name: ch.name, chat_metadata: { integrity: `int-${file}` } },
                ...Array.from({ length: n }, (_, i) => ({ name: i % 2 ? 'User' : ch.name, is_user: !!(i % 2), send_date: new Date(1.7e12 + i * 6e4).toISOString(), mes: `${file} "${i}" \\ 비`, extra: {} }))] });
        const read = async (file) => (await (await post('/api/chats/get', { ch_name: ch.name, file_name: file, avatar_url: ch.avatar })).json());
        await mk('mst-savesA', 30);
        await c.selectCharacterById(c.characters.indexOf(ch));
        await c.openCharacterChat('mst-savesA');
        await wait(1500);
        // outermost: counts what really asks to be saved; `mode` plays a broken server
        let saves = 0; let mode = '';
        const own = window.fetch;
        window.fetch = async function (u, i) { if (String(u.url || u).includes('/api/chats/save')) saves++; return own.call(this, u, i); };
        const n = async (fn, ms) => { saves = 0; await fn(); await wait(ms); return saves; };
        const chat = () => SillyTavern.getContext().chat;
        const one = createChatSaver(500); const two = createChatSaver(500);
        const out = {};
        const stamp = (v) => { chat().at(-1).extra.stamp = v; };

        out.alone = [await n(() => { stamp(1); one(chat().at(-1)); two(chat().at(-1)); one(chat().at(-3)); }, 2500), (await read('mst-savesA')).at(-1).extra.stamp];
        out.carried = [await n(async () => { stamp(2); one(chat().at(-1)); await c.saveChat(); }, 2500), (await read('mst-savesA')).at(-1).extra.stamp];
        out.changedAfter = [await n(async () => { stamp(3); one(chat().at(-1)); await c.saveChat(); stamp(4); one(chat().at(-1)); }, 2500), (await read('mst-savesA')).at(-1).extra.stamp];
        // a save under another name does not count
        out.branch = [await n(async () => { stamp(5); one(chat().at(-1)); await mk('mst-savesB', 3); }, 2500), (await read('mst-savesA')).at(-1).extra.stamp];
        // a slow save holds SillyTavern's lock for longer than it waits: ours is given up silently
        const inner = window.fetch;
        window.fetch = async function (u, i) { const isSave = String(u.url || u).includes('/api/chats/save'); if (isSave && mode === 'slow') { mode = ''; const res = await inner.call(this, u, i); await wait(2500); return res; } if (isSave && mode === 'error') { mode = ''; saves++; return new Response('{"error":"x"}', { status: 500 }); } return inner.call(this, u, i); };
        mode = 'slow';
        out.givenUp = [await n(async () => { c.saveChat(); await wait(200); stamp(6); one(chat().at(-1)); }, 6500), (await read('mst-savesA')).at(-1).extra.stamp];
        window.fetch = inner;
        // waiting long, then a touch on a menu
        out.menu = [await n(async () => { stamp(7); one(chat().at(-1), 20000); document.querySelector('#top-settings-holder').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }, 1200), (await read('mst-savesA')).at(-1).extra.stamp];
        out.chatTouch = await n(async () => { stamp(8); one(chat().at(-1), 20000); document.querySelector('#chat .mes').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }, 1200);
        await c.saveChat();

        // archive: a deleted message, then most of the chat
        A.D().trash = []; A.D().lastCopy = {};
        const before = await read('mst-savesA');
        chat().splice(5, 1); await c.saveChat();
        const t = A.list()[0];
        const copy = t && await (await fetch(`/${String(t.path).replace(/^\/+/, '')}`)).json();
        out.shrink = [A.list().length, t?.why, t?.count, copy?.file, JSON.stringify(copy?.chat) === JSON.stringify(before), (await read('mst-savesA')).length];
        chat().at(-1).send_date = new Date().toISOString(); await c.saveChat(); // a swipe's new time is no loss
        out.noMore = A.list().length;
        A.D().lastCopy = {}; await c.openCharacterChat('mst-savesA'); await wait(800);
        chat().splice(3); await c.saveChat();
        out.lost = [A.list().length, A.list()[0]?.why, A.list()[0]?.count];
        // a normal save is not read through again
        const parse = JSON.parse; let big = 0;
        JSON.parse = function (x, ...a) { if (String(x).length > 300 && String(x).includes('"chat":[')) big++; return parse.call(this, x, ...a); };
        await c.saveChat(); JSON.parse = parse;
        out.big = big;
        window.fetch = own;
        return out;
    });
    const same = (label, got, want) => check(label, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
    same('three wishes become one save', r.alone, [1, 1]);
    same('none when another save carried it', r.carried, [1, 2]);
    same('one more when it changed after that save', r.changedAfter, [2, 4]);
    same('a save of another file does not count', r.branch, [2, 5]);
    check('a save SillyTavern gave up is tried again', r.givenUp[0] >= 2 && r.givenUp[1] === 6, JSON.stringify(r.givenUp));
    same('touching a menu sends it at once', r.menu, [1, 7]);
    same('touching the chat does not', r.chatTouch, 0);
    same('a deleted message: the old chat is kept whole', r.shrink, [1, 'shrink', 30, 'mst-savesA', true, 30]);
    same('a new swipe time keeps nothing', r.noMore, 1);
    same('most of the chat gone: kept', r.lost, [2, 'lost', 29]);
    same('a normal save is not read through', r.big, 0);
    check('no page errors', !errors.length, errors.join(' | ').slice(0, 300));
    await browser.close();
    console.log(failed ? `${failed} failed` : 'all passed');
    process.exit(failed ? 1 : 0);
})();
