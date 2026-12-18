// BaiBai parts 0.1.59: chat files window shows the kept list first and redraws when the server answer differs;
// the Translate extension's idle message update is skipped; the keyboard (height only) resize skips SillyTavern's
// resize handler. Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/bai1.cjs
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

(async () => {
    const browser = await chromium.launch();
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    let searches = 0;
    let slow = 0;
    await page.route('**/api/chats/search', async (route) => {
        searches++;
        if (slow) await new Promise((r) => setTimeout(r, slow));
        const res = await route.fetch();
        let body = await res.text();
        if (page.__fake) {
            const rows = JSON.parse(body);
            rows.push({ file_name: 'MST fake chat', file_size: '1 KB', message_count: 3, last_mes: Date.now(), preview_message: 'fake' });
            body = JSON.stringify(rows);
        }
        await route.fulfill({ response: res, body });
    });
    console.log('\n[phone]');
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2000);
    await page.evaluate(async (BASE) => {
        localStorage.removeItem('mst-chat-files-lite');
        const c = SillyTavern.getContext();
        const mods = c.extensionSettings.MyStTheme.modules;
        for (const rec of Object.values(mods)) rec.enabled = false;
        for (const id of ['chat-files-lite', 'request-diet', 'mobile-input']) { mods[id].enabled = true; mods[id].options = {}; }
        const l = await import(`${BASE}/core/loader.js`);
        await l.syncModules();
        await c.selectCharacterById(c.characters.findIndex((x) => x.avatar === 'default_Seraphina.png'));
    }, BASE);
    await page.waitForTimeout(2000);

    const open = async () => {
        await page.evaluate(() => { document.getElementById('option_select_chat').click(); });
    };
    const close = async () => {
        await page.evaluate(() => document.getElementById('select_chat_cross')?.click());
        await page.waitForTimeout(800);
    };
    const rows = () => page.evaluate(() => [...document.querySelectorAll('#select_chat_div .select_chat_block')].map((b) => b.getAttribute('file_name')));

    // first open: waits for the server as before, list kept afterwards
    await open();
    await page.waitForFunction(() => document.querySelectorAll('#select_chat_div .select_chat_block').length > 0, null, { timeout: 10000 });
    const first = await rows();
    await page.waitForTimeout(500);
    const kept = await page.evaluate(() => (JSON.parse(localStorage.getItem('mst-chat-files-lite') || '[]')[0] || {}).a);
    check('first open fills the list', first.length > 0, String(first.length));
    check('list kept on the device', kept === 'default_Seraphina.png', String(kept));
    await close();

    // second open with a slow server: kept list is there at once
    slow = 2500;
    page.__fake = true;
    const t0 = Date.now();
    await open();
    await page.waitForFunction(() => document.querySelectorAll('#select_chat_div .select_chat_block').length > 0, null, { timeout: 10000 });
    const fastMs = Date.now() - t0;
    check('second open shows the kept list without waiting for the server', fastMs < 1500, `${fastMs} ms`);
    const n0 = searches;
    await page.waitForFunction(() => !!document.querySelector('#select_chat_div .select_chat_block[file_name="MST fake chat"]'), null, { timeout: 12000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const after = await rows();
    check('the server answer differs, so the list is drawn again', after.includes('MST fake chat'), after.join(','));
    check('drawing again asks the server no second time', searches === n0, `${n0} -> ${searches}`);
    await close();
    page.__fake = false;
    slow = 0;

    // typed search is left alone
    await open();
    await page.waitForTimeout(1500);
    const before = searches;
    await page.fill('#select_chat_search', 'zzzz-nothing');
    await page.waitForTimeout(1500);
    const typed = await rows();
    check('typed search goes to the server as usual', searches > before && typed.length === 0, `${searches - before} asks, ${typed.length} rows`);
    await close();

    // translate guard
    const labels = () => page.evaluate(async (BASE) => (await import(`${BASE}/core/patch.js`)).listPatches().map((p) => p.label), BASE);
    const on = await labels();
    const tr = on.includes('Translate: MESSAGE_UPDATED');
    check('Translate update listener has the guard', tr);
    const skip = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        c.extensionSettings.translate.auto_mode = 'none';
        let saves = 0;
        const orig = window.fetch;
        window.fetch = function (input, init) { if (String(input).includes('/api/chats/save')) saves++; return orig.call(this, input, init); };
        const i = c.chat.length - 1;
        c.chat[i].is_system = true; // the case where SillyTavern would redraw and save for nothing
        await c.eventSource.emit(c.eventTypes.MESSAGE_UPDATED, i);
        await new Promise((r) => setTimeout(r, 800));
        c.chat[i].is_system = false;
        window.fetch = orig;
        return saves;
    });
    check('idle Translate update does not save the chat', skip === 0, String(skip));

    // resize guard
    const rz = on.includes('SillyTavern window resize');
    check('SillyTavern resize handler has the guard', rz);

    // preset fold
    const pos = () => page.evaluate(() => {
        const r = document.getElementById('range_block_openai');
        const pm = document.getElementById('completion_prompt_manager');
        return { inFold: !!r?.closest('#mst-preset-fold'), pmInFold: !!pm?.closest('#mst-preset-fold'), parent: r?.parentElement?.id || '' };
    });
    const origPos = await pos();
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        c.extensionSettings.MyStTheme.modules['preset-collapse'].enabled = true;
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, BASE);
    await page.waitForTimeout(500);
    const folded = await pos();
    const closed = await page.evaluate(() => getComputedStyle(document.querySelector('#mst-preset-fold > .inline-drawer-content')).display);
    check('preset blocks moved into the fold, prompt list left out', folded.inFold && !folded.pmInFold, JSON.stringify(folded));
    check('fold starts closed', closed === 'none', closed);
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        c.extensionSettings.MyStTheme.modules['preset-collapse'].enabled = false;
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, BASE);
    const back = await pos();
    check('off: blocks back where they were', !back.inFold && back.parent === origPos.parent && !(await page.$('#mst-preset-fold')), JSON.stringify(back));

    // off: wraps gone
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        const mods = c.extensionSettings.MyStTheme.modules;
        for (const id of ['chat-files-lite', 'request-diet', 'mobile-input']) mods[id].enabled = false;
        const l = await import(`${BASE}/core/loader.js`);
        await l.syncModules();
    }, BASE);
    const offL = await labels();
    const off = { tr: offL.includes('Translate: MESSAGE_UPDATED'), rz: offL.includes('SillyTavern window resize') };
    check('off: both guards removed', !off.tr && !off.rz, JSON.stringify(off));
    check('no page errors', errors.length === 0, errors.join(' | '));

    await browser.close();
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})();
