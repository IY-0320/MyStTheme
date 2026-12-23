// Things that must stay light (2026-12-23): a tap on the status window writes no settings and is remembered,
// the cursor on the card stops blinking, a long reply reaches the status request with its end, nothing is
// saved at the start by MST itself, and a temporary chat survives the home screen's late list.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/light2.cjs
const { chromium } = require('playwright');
const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const B = '/scripts/extensions/third-party/MyStTheme';
let failed = 0;
const check = (label, ok, extra = '') => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra !== '' ? ` (${extra})` : ''}`); if (!ok) failed++; };

(async () => {
    const browser = await chromium.launch();
    const page = await (await browser.newContext(require('./device.cjs').S22U)).newPage();
    const errors = []; const saves = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => { if (r.url().includes('/api/settings/save')) saves.push(Date.now()); });
    const allOn = () => page.evaluate(async (B) => { const { getModuleState } = await import(`${B}/core/loader.js`); const { MODULES } = await import(`${B}/core/registry.js`); return MODULES.every((m) => getModuleState(m.id).status !== 'loading'); }, B);
    const load = async () => {
        await page.goto(ST_URL);
        await page.waitForSelector('#mst-entry', { state: 'attached', timeout: 90000 });
        for (let i = 0; i < 80 && !(await allOn()); i++) await page.waitForTimeout(250);
    };
    const openChat = async () => {
        await page.evaluate(async () => {
            const c = SillyTavern.getContext();
            const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
            const status = { persons: [{ name: ch.name, values: { 날짜: '1일', 장소: '역', 속마음: '음' } }], weather: '비', at: 1 };
            const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }, ...Array.from({ length: 6 }, (_, i) => ({ name: i % 2 ? 'User' : ch.name, is_user: !!(i % 2), send_date: 1.7e12 + i, mes: `BEGIN${i} ${'x '.repeat(i === 4 ? 6000 : 50)}END${i}`, extra: i === 4 ? { mst_status: status } : {} }))];
            await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: 'mst-light2', chat, avatar_url: ch.avatar, force: true }) });
            await c.selectCharacterById(c.characters.indexOf(ch));
            await c.openCharacterChat('mst-light2');
        });
        await page.waitForSelector('.mst-sb-float', { timeout: 10000 });
        await page.waitForTimeout(3500); // SillyTavern's own save after opening a chat
    };
    await load();
    await page.evaluate(async (B) => {
        const mods = SillyTavern.getContext().extensionSettings.MyStTheme.modules;
        for (const id of ['status-board', 'floor-manager', 'light-ui', 'recent-direct']) mods[id].enabled = true;
        localStorage.removeItem('mst-sb-window');
        delete mods['status-board'].data?.float;
        await (await import(`${B}/core/loader.js`)).syncModules();
        await (await import('/script.js')).saveSettings();
    }, B);
    await load();
    // who asks for a settings save at the start: MST must not
    await page.waitForTimeout(3000);
    const own = await page.evaluate(async (B) => {
        const { getModuleRecord } = await import(`${B}/core/settings.js`);
        return { imported: getModuleRecord('floor-manager').data.imported, light: !!getModuleRecord('light-ui').data.saved };
    }, B);
    check('what the start saves were for is stored once', !!own.imported && own.light, JSON.stringify(own));

    await openChat();
    const win = () => page.evaluate(() => { const e = document.querySelector('.mst-sb-float'); return { folded: e.classList.contains('folded'), bare: e.classList.contains('bare'), stored: JSON.parse(localStorage.getItem('mst-sb-window') || 'null')?.float }; });
    const first = await win();
    saves.length = 0;
    await page.evaluate(() => document.querySelector('.mst-sb-float [data-f="fold"]').click());
    await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('.mst-sb-float .mst-sb-card').click());
    await page.waitForTimeout(2500);
    const now = await win();
    check('fold and tap work', first.folded && !now.folded && now.bare, JSON.stringify([first.folded, now.folded, now.bare]));
    check('and write no settings', saves.length === 0, saves.length);
    const running = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 2500)); let n = 0; let cursors = 0; document.querySelectorAll('.mst-sb-slot, .mst-sb-card').forEach((e) => { cursors += e.shadowRoot.querySelectorAll('.cursor').length; n += e.shadowRoot.getAnimations().filter((a) => a.playState === 'running').length; }); return [cursors, n]; });
    check('the cursor is there and has stopped blinking', running[0] >= 2 && running[1] === 0, running.join());
    const text = await page.evaluate(async (B) => {
        const R = await import(`${B}/modules/status-board/request.js`);
        return R.buildMessages({ id: 4, items: [{ label: '장소', desc: '', kind: 'row' }], weather: false, history: 6, descs: [], extra: '', lang: '', fixedLang: false, people: ['A'], mood: false })[1].content;
    }, B);
    check('a long reply is sent with its end', text.includes('END4') && !text.includes('BEGIN4') && text.includes('BEGIN2') && text.length < 12000, text.length);
    await load();
    await openChat();
    const after = await win();
    check('the window is as it was after a reload', !after.folded && after.bare, JSON.stringify([after.folded, after.bare]));

    // home screen: the stored list is shown, the server's differs and comes late, a temporary chat was started
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (/recent/i.test(k) && k.startsWith('mst')) localStorage.setItem(k, '[]'); });
    await page.route('**/api/chats/recent', async (r) => { await new Promise((ok) => setTimeout(ok, 5000)); await r.continue().catch(() => {}); });
    await load();
    const temp = await page.evaluate(async () => {
        const s = await import('/script.js');
        await s.newAssistantChat({ temporary: true });
        const c = SillyTavern.getContext();
        const m = { name: 'User', is_user: true, send_date: Date.now(), mes: 'keep me', extra: {} };
        c.chat.push(m); c.addOneMessage(m);
        await new Promise((r) => setTimeout(r, 7000));
        return SillyTavern.getContext().chat.map((x) => x.mes).includes('keep me');
    });
    check('a temporary chat is not wiped by the late list', temp);
    check('no page errors', !errors.length, errors.join(' | ').slice(0, 300));
    await browser.close();
    console.log(failed ? `${failed} failed` : 'all passed');
    process.exit(failed ? 1 : 0);
})();
