// Chat files must survive a save that lands while a chat is being opened (core/chat-save.js), and two
// presses of the status board's "again" must keep the newer job.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/saverace.cjs
const { chromium } = require('playwright');
const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
let failed = 0;
const check = (label, ok, extra = '') => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra !== '' ? ` (${extra})` : ''}`); if (!ok) failed++; };

(async () => {
    const browser = await chromium.launch();
    for (const [name, context] of [['phone', require('./device.cjs').S22U], ['desktop', { viewport: { width: 1200, height: 850 } }]]) {
        console.log(name);
        const page = await (await browser.newContext(context)).newPage();
        await page.goto(ST_URL);
        await page.waitForFunction(() => window.SillyTavern?.getContext?.()?.extensionSettings?.MyStTheme && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(3000);
        const r = await page.evaluate(async () => {
            const B = '/scripts/extensions/third-party/MyStTheme';
            const L = await import(`${B}/core/loader.js`);
            const S = await import(`${B}/core/settings.js`);
            const c = SillyTavern.getContext();
            const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
            const rec = S.getModuleRecord('status-board');
            const was = rec.enabled;
            rec.enabled = true;
            await L.syncModules();
            const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
            const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
            const one = (lang) => ({ persons: [{ name: 'A', values: { 날짜: '1일' } }], at: 1, ...(lang ? { tr: { lang: 'ko', persons: [{ name: 'A', values: { 날짜: '1일' } }], at: 1 } } : {}) });
            const mk = (file, n) => post('/api/chats/save', { ch_name: ch.name, file_name: file, avatar_url: ch.avatar, force: true,
                chat: [{ user_name: 'User', character_name: ch.name, chat_metadata: { integrity: `int-${file}` } },
                    ...Array.from({ length: n }, (_, i) => ({ name: i % 2 ? 'User' : ch.name, is_user: !!(i % 2), send_date: Date.now(), mes: `${file} ${i}`, extra: i === n - 1 ? { mst_status: one(true) } : {} }))] });
            const read = async (file) => (await (await post('/api/chats/get', { ch_name: ch.name, file_name: file, avatar_url: ch.avatar })).json());
            const slow = () => {
                const own = window.fetch;
                window.fetch = async function (u, i) { const res = await own.call(this, u, i); if (String(u.url || u).includes('/api/chats/get')) await wait(1500); return res; };
                return () => { window.fetch = own; };
            };
            const press = (what) => document.querySelector('#chat .mst-sb-slot')?.shadowRoot?.querySelector(`[data-sb="${what}"]`)?.click();
            const out = {};
            await mk('mst-raceA', 5);
            await mk('mst-raceB', 21);
            await c.selectCharacterById(c.characters.indexOf(ch));
            await c.openCharacterChat('mst-raceA');
            await wait(1000);

            // a delayed save still works
            press('tr');
            await wait(11500); // a mere view switch waits 10s for a save to go along with
            out.normal = (await read('mst-raceA')).at(-1).extra.mst_status.show;

            // 1. delayed save, then another chat is opened
            let undo = slow();
            press('tr');
            await c.openCharacterChat('mst-raceB');
            undo();
            out.open = (await read('mst-raceB')).length;

            // 2. any extension saving while the chat is being opened / reloaded
            undo = slow();
            let p = c.openCharacterChat('mst-raceB');
            await wait(700);
            await c.saveChat();
            await p;
            undo();
            out.foreignOpen = (await read('mst-raceB')).length;
            undo = slow();
            p = c.reloadCurrentChat();
            await wait(700);
            await c.saveChat();
            await p;
            undo();
            out.foreignReload = (await read('mst-raceB')).length;

            // 3. an ordinary save, and one of a chat the user emptied on purpose, still go through
            await wait(3500);
            c.chat[0].mes = 'edited';
            await c.saveChat();
            out.edited = (await read('mst-raceB'))[1].mes;
            await wait(3500);
            const kept = c.chat.splice(0, c.chat.length);
            await c.saveChat();
            out.emptied = (await read('mst-raceB')).length;
            await wait(3500);
            c.chat.push(...kept);
            await c.saveChat();

            // 4. "again" twice: the first request is given up, the second stays "busy" and is stored
            const M = await import(`${B}/modules/status-board/index.js`);
            const svc = c.ConnectionManagerRequestService;
            const sendWas = svc.sendRequest;
            const data = rec.data;
            const profileWas = data.profile;
            const cm = c.extensionSettings.connectionManager;
            cm.profiles.push({ id: 'mst-race', name: 'mst-race', api: 'openai' });
            data.profile = 'mst-race';
            let calls = 0;
            svc.sendRequest = (_p, _m, _t, o) => new Promise((ok, no) => {
                const n = ++calls;
                const t = setTimeout(() => ok({ content: `날짜: ${n}일\n장소: 역\n옷차림: 코트\n몸상태: 좋음\n속마음: 음` }), 700);
                o.signal?.addEventListener('abort', () => { clearTimeout(t); no(new DOMException('x', 'AbortError')); });
            });
            const id = c.chat.length - 1;
            M._test.make(id);
            await wait(100);
            const second = M._test.make(id);
            await wait(100);
            out.busy = M._test.state().jobs.get(id)?.state;
            await second;
            out.stored = c.chat[id].extra.mst_status.persons[0].values['날짜'];
            // 5. switched off meanwhile: the request is given up
            let aborted = false;
            svc.sendRequest = (_p, _m, _t, o) => new Promise((ok, no) => o.signal?.addEventListener('abort', () => { aborted = true; no(new DOMException('x', 'AbortError')); }));
            M._test.make(id);
            await wait(100);
            rec.enabled = false;
            await L.syncModules();
            out.aborted = aborted;
            svc.sendRequest = sendWas;
            data.profile = profileWas;
            cm.profiles.splice(cm.profiles.findIndex((x) => x.id === 'mst-race'), 1);
            rec.enabled = was;
            await L.syncModules();
            for (const f of ['mst-raceA', 'mst-raceB']) await post('/api/chats/delete', { chatfile: `${f}.jsonl`, avatar_url: ch.avatar });
            return out;
        });
        check('a delayed save is still written', r.normal === 'src', r.normal);
        check('opening another chat right after: its file is whole', r.open === 22, r.open);
        check('a save by others while opening does not empty it', r.foreignOpen === 22, r.foreignOpen);
        check('a save by others while reloading does not empty it', r.foreignReload === 22, r.foreignReload);
        check('ordinary save goes through', r.edited === 'edited', r.edited);
        check('a chat emptied on purpose is saved empty', r.emptied === 1, r.emptied);
        check('again twice: the newer one stays busy', r.busy === 'busy', r.busy);
        check('again twice: the newer answer is stored', r.stored === '2일', r.stored);
        check('switching off gives the request up', r.aborted, '');
        await page.close();
    }
    await browser.close();
    console.log(failed ? `${failed} failed` : 'all checks passed');
    process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
