// Checks the fast chat read (request-diet fastChat + MST server plugin 0.1.8 /chat-get) and the
// per-extension "chat changed" times in the chat open report.
// Usage: ST_URL=http://127.0.0.1:8000/ ST_DATA=<SillyTavern>/data node tests/chatget1.cjs
// Needs Seraphina and the plugin installed in the test SillyTavern.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const ST_DATA = process.env.ST_DATA;
const BASE = '/scripts/extensions/third-party/MyStTheme';
const USER = path.join(ST_DATA || '', 'default-user');
const CHATS = path.join(USER, 'chats', 'default_Seraphina');
const GROUPS = path.join(USER, 'group chats');

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

(async () => {
    if (!ST_DATA) throw new Error('ST_DATA is needed');
    // a chat with a broken line, and a group chat file
    const header = JSON.stringify({ user_name: 'User', character_name: 'Seraphina', create_date: '2026-12-20', chat_metadata: {} });
    const msg = (i) => JSON.stringify({ name: 'Seraphina', is_user: false, mes: `line ${i} "quoted" \\ 한글`, send_date: 'x' });
    fs.writeFileSync(path.join(CHATS, 'mst-broken.jsonl'), [header, msg(1), '{"broken": ', msg(2)].join('\n'));
    fs.writeFileSync(path.join(CHATS, 'mst-crlf.jsonl'), [header, msg(1), msg(2)].join('\r\n') + '\r\n\r\n');
    fs.mkdirSync(GROUPS, { recursive: true });
    fs.writeFileSync(path.join(GROUPS, 'mst-group-test.jsonl'), [header, msg(1), msg(2), msg(3)].join('\n'));

    const browser = await chromium.launch();
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForFunction(() => SillyTavern.getContext().eventSource && document.querySelector('#chat'), null, { timeout: 60000 });
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        const rec = c.extensionSettings.MyStTheme.modules['request-diet'];
        rec.enabled = true;
        rec.options.fastChat = true;
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, BASE);

    console.log('\n[same answer as SillyTavern]');
    const files = fs.readdirSync(CHATS).filter((f) => f.endsWith('.jsonl')).map((f) => f.replace(/\.jsonl$/, ''));
    const res = await page.evaluate(async (files) => {
        const c = SillyTavern.getContext();
        const out = [];
        for (const file_name of files) {
            const body = JSON.stringify({ ch_name: 'Seraphina', file_name, avatar_url: 'default_Seraphina.png' });
            const real = await (await fetch('/api/chats/get?plain=1', { method: 'POST', headers: c.getRequestHeaders(), body })).json();
            const plug = await fetch('/api/plugins/mst/chat-get', { method: 'POST', headers: c.getRequestHeaders(), body });
            const used = await (await fetch('/api/chats/get', { method: 'POST', headers: c.getRequestHeaders(), body })).json();
            out.push({ file_name, plugStatus: plug.status, same: JSON.stringify(real) === JSON.stringify(used), n: real.length });
        }
        return out;
    }, files);
    for (const r of res) {
        const expectFallback = r.file_name === 'mst-broken';
        check(`${r.file_name}: same (${r.n} lines)`, r.same, `plugin ${r.plugStatus}`);
        if (!expectFallback && r.n > 0) check(`${r.file_name}: plugin answered`, r.plugStatus === 200, `plugin ${r.plugStatus}`);
    }

    console.log('\n[odd requests fall back]');
    const odd = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const ask = async (b, route = 'chat-get') => (await fetch(`/api/plugins/mst/${route}`, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(b) })).status;
        return {
            dots: await ask({ avatar_url: '..', file_name: 'x' }),
            slash: await ask({ avatar_url: 'default_Seraphina.png', file_name: '../../settings' }),
            missing: await ask({ avatar_url: 'default_Seraphina.png', file_name: 'no-such-chat' }),
            noDir: await ask({ avatar_url: 'nobody.png', file_name: 'x' }),
            obj: await ask({ avatar_url: { a: 1 }, file_name: 'x' }),
            groupDots: await ask({ id: '../x' }, 'group-chat-get'),
            group: await ask({ id: 'mst-group-test' }, 'group-chat-get'),
        };
    });
    for (const k of ['dots', 'slash', 'missing', 'noDir', 'obj', 'groupDots']) check(`${k} → 409`, odd[k] === 409, String(odd[k]));
    check('group chat answered', odd.group === 200, String(odd.group));
    const grp = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const body = JSON.stringify({ id: 'mst-group-test' });
        const real = await (await fetch('/api/chats/group/get?plain=1', { method: 'POST', headers: c.getRequestHeaders(), body })).json();
        const used = await (await fetch('/api/chats/group/get', { method: 'POST', headers: c.getRequestHeaders(), body })).json();
        return JSON.stringify(real) === JSON.stringify(used) && real.length === 4;
    });
    check('group chat same as SillyTavern', grp);

    console.log('\n[opening a chat, report with handler names]');
    const rep = await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        await c.selectCharacterById(c.characters.findIndex((x) => x.avatar === 'default_Seraphina.png'));
        await new Promise((r) => setTimeout(r, 800));
        await c.openCharacterChat('longtest');
        await new Promise((r) => setTimeout(r, 1500));
        const len = c.chat.length;
        // removing a listener still works after a timed chat change
        let hits = 0;
        const fn = () => { hits++; };
        c.eventSource.on(c.eventTypes.CHAT_CHANGED, fn);
        await c.eventSource.emit(c.eventTypes.CHAT_CHANGED, 'x');
        c.eventSource.removeListener(c.eventTypes.CHAT_CHANGED, fn);
        await c.eventSource.emit(c.eventTypes.CHAT_CHANGED, 'x');
        const { chatOpenReport } = await import(`${BASE}/ui/speed-check.js`);
        return { len, hits, text: await chatOpenReport() };
    }, BASE);
    console.log(rep.text.split('\n').slice(0, 18).map((l) => '    ' + l).join('\n'));
    check('longtest opened (301 entries)', rep.len >= 300, String(rep.len));
    check('listener removed normally', rep.hits === 1, String(rep.hits));
    check('report names handlers', /채팅 바뀜/.test(rep.text) && /\n {6}\S/.test(rep.text) || /0\.02초 안쪽/.test(rep.text));
    check('no page errors', !errors.length, errors.slice(0, 2).join(' | '));

    for (const f of ['mst-broken', 'mst-crlf']) fs.rmSync(path.join(CHATS, `${f}.jsonl`), { force: true });
    fs.rmSync(path.join(GROUPS, 'mst-group-test.jsonl'), { force: true });
    await browser.close();
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
