// Convenience modules, part 1 (edit-helper, reply-focus).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv1.cjs
// Needs Seraphina. Makes a chat "mst-edittest" (deleted messages only come from it).
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
    { name: 'phone', context: require('./device.cjs').S22U },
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

async function openTestChat(page) {
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
        for (let i = 0; i < 20; i++) {
            const user = i % 2 === 1;
            chat.push({ name: user ? 'User' : ch.name, is_user: user, send_date: Date.now(), mes: `[${i}] ` + 'Edit test paragraph. 한국어 문장. '.repeat(user ? 2 : 12) });
        }
        await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: 'mst-edittest', chat, avatar_url: ch.avatar, force: true }) });
        await c.selectCharacterById(c.characters.indexOf(ch));
        await c.openCharacterChat('mst-edittest');
    });
    await page.waitForTimeout(1500);
}

const editorOpen = (page) => page.evaluate(() => !!document.getElementById('curEditTextarea'));
const editorMesId = (page) => page.evaluate(() => document.getElementById('curEditTextarea')?.closest('.mes')?.getAttribute('mesid') ?? null);

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    const st = await setModules(page, { 'edit-helper': true, 'reply-focus': true });
    check('modules on', st.every((x) => x === 'on'), st.join(','));
    await openTestChat(page);

    // --- tap to edit (3 taps)
    const mes = page.locator('#chat > .mes[mesid="14"]');
    await mes.scrollIntoViewIfNeeded();
    const text = mes.locator('.mes_text');
    if (cs.name === 'phone') {
        for (let i = 0; i < 2; i++) await text.tap({ position: { x: 30, y: 10 } });
        check('two taps: editor still closed', !(await editorOpen(page)));
        await text.tap({ position: { x: 30, y: 10 } });
    } else {
        await text.click({ position: { x: 30, y: 10 }, clickCount: 2 });
        check('two clicks: editor still closed', !(await editorOpen(page)));
        await page.locator('#chat > .mes[mesid="14"] .mes_text').click({ position: { x: 30, y: 10 } });
        // the 2-click above + 1 = 3 quick clicks
    }
    await page.waitForTimeout(500);
    check('third tap opens the editor of that message', (await editorMesId(page)) === '14', String(await editorMesId(page)));

    // --- bottom buttons
    const bar = page.locator('#chat .mst-eh-buttons');
    check('confirm / cancel under the edit box', (await bar.count()) === 1);
    // a picture next to the edit box must not push the bar away; another extension's own bar must
    const beside = async (html) => {
        await page.evaluate((h) => {
            document.querySelector('#chat .mst-eh-buttons .mst-eh-cancel').click();
            const t = document.querySelector('#chat > .mes[mesid="14"] .mes_text');
            new MutationObserver((_, o) => { if (!t.querySelector('.edit_textarea')) return; o.disconnect(); t.insertAdjacentHTML('beforeend', h); }).observe(t, { childList: true });
            setTimeout(() => document.querySelector('#chat > .mes[mesid="14"] .mes_edit').click(), 300);
        }, html);
        await page.waitForTimeout(1800);
        return bar.count();
    };
    check('bar stays next to a picture', (await beside('<figure class="t-x"><img alt=""><button><i class="fa-solid fa-check"></i></button><button><i class="fa-solid fa-xmark"></i></button></figure>')) === 1);
    check('bar steps aside for another bar', (await beside('<div class="t-x"><i class="fa-solid fa-check"></i><i class="fa-solid fa-xmark"></i></div>')) === 0);
    await page.evaluate(() => { document.querySelectorAll('.t-x').forEach((x) => x.remove()); document.querySelector('#chat > .mes[mesid="14"] .mes_edit_cancel').click(); });
    await page.waitForTimeout(500);
    await page.evaluate(() => document.querySelector('#chat > .mes[mesid="14"] .mes_edit').click());
    await page.waitForTimeout(800);
    await bar.locator('.mst-eh-cancel').click();
    await page.waitForTimeout(500);
    check('bottom cancel closes the editor', !(await editorOpen(page)));
    check('no bottom bar left', (await page.locator('#chat .mst-eh-buttons').count()) === 0);

    // --- commit before send
    await page.locator('#chat > .mes[mesid="18"] .mes_edit').evaluate((el) => el.click());
    await page.waitForTimeout(500);
    await page.evaluate(() => {
        const box = document.getElementById('curEditTextarea');
        box.value = 'EDITED BEFORE SEND';
        box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.fill('#send_textarea', 'hello after edit');
    const before = await page.evaluate(() => SillyTavern.getContext().chat.length);
    // no AI is connected in the test, so SillyTavern hides the button; show it for the press
    await page.evaluate(() => {
        const b = document.getElementById('send_but');
        b.classList.remove('displayNone');
        window.__mstSendPresses = [];
        b.addEventListener('click', () => window.__mstSendPresses.push(!!document.getElementById('curEditTextarea')));
    });
    await page.locator('#send_but').click();
    await page.waitForTimeout(2500);
    const after = await page.evaluate(() => {
        const c = SillyTavern.getContext();
        return { mes18: c.chat[18]?.mes, len: c.chat.length, last: c.chat[c.chat.length - 1]?.mes, editor: !!document.getElementById('curEditTextarea') };
    });
    check('edit confirmed before sending', after.mes18 === 'EDITED BEFORE SEND', after.mes18?.slice(0, 30));
    check('editor closed', !after.editor);
    // SillyTavern sends nothing without an AI connection, so count the press that reached the button
    const presses = await page.evaluate(() => window.__mstSendPresses);
    check('then the send press went through once, after the edit closed', presses.length === 1 && presses[0] === false, JSON.stringify(presses));
    if (cs.name === 'desktop') {
        await page.locator('#chat > .mes[mesid="16"] .mes_edit').evaluate((el) => el.click());
        await page.waitForTimeout(500);
        await page.evaluate(() => { const box = document.getElementById('curEditTextarea'); box.value = 'EDITED BY ENTER'; box.dispatchEvent(new Event('input', { bubbles: true })); window.__mstSendPresses = []; });
        await page.fill('#send_textarea', 'enter text');
        await page.locator('#send_textarea').press('Enter');
        await page.waitForTimeout(2500);
        const r = await page.evaluate(() => ({ m: SillyTavern.getContext().chat[16]?.mes, p: window.__mstSendPresses }));
        check('Enter: edit confirmed first, then sent', r.m === 'EDITED BY ENTER' && r.p.length === 1 && r.p[0] === false, JSON.stringify(r.p));
    }
    await page.evaluate(() => { try { SillyTavern.getContext().stopGeneration(); } catch {} });
    await page.waitForTimeout(800);

    // --- delete, then edit right away
    await openTestChat(page);
    const len0 = await page.evaluate(() => SillyTavern.getContext().chat.length);
    await page.evaluate(() => document.getElementById('option_delete_mes')?.click());
    await page.waitForTimeout(400);
    await page.locator(`#chat > .mes[mesid="${len0 - 2}"]`).click();
    await page.waitForTimeout(300);
    // slow the save down a little so the pencil lands while it runs
    await page.route('**/api/chats/save', async (route) => { await new Promise((r) => setTimeout(r, 1200)); await route.continue(); });
    await page.locator('#dialogue_del_mes_ok').click();
    await page.waitForTimeout(150);
    const pencil = page.locator('#chat > .mes[mesid="6"] .mes_edit');
    await pencil.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const y0 = await page.locator('#chat > .mes[mesid="6"]').evaluate((m) => m.getBoundingClientRect().top);
    await pencil.evaluate((el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    // the dispatched click is not trusted: SillyTavern still handles it, our queue sees it
    await page.waitForTimeout(2500);
    await page.unroute('**/api/chats/save');
    const len1 = await page.evaluate(() => SillyTavern.getContext().chat.length);
    check('messages deleted', len1 === len0 - 2, `${len0} → ${len1}`);
    check('pencil pressed during the save opened the editor', (await editorMesId(page)) === '6', String(await editorMesId(page)));
    const y1 = await page.locator('#chat > .mes[mesid="6"]').evaluate((m) => m.getBoundingClientRect().top);
    check('message kept its place on screen', Math.abs(y1 - y0) < 30, `${Math.round(y0)} → ${Math.round(y1)}`);
    await page.evaluate(() => document.querySelector('#chat .mes_edit_cancel')?.click());
    await page.waitForTimeout(400);

    // --- reply focus (events emitted by hand: there is no AI in the test)
    await openTestChat(page);
    const res = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const chat = document.getElementById('chat');
        chat.scrollTop = chat.scrollHeight;
        await c.eventSource.emit(c.eventTypes.GENERATION_STARTED, 'normal', {}, false);
        const msg = { name: 'Seraphina', is_user: false, send_date: Date.now(), mes: 'NEW REPLY START. ' + 'Long reply line. '.repeat(400) };
        c.chat.push(msg);
        c.addOneMessage(msg);
        chat.scrollTop = chat.scrollHeight;
        await c.eventSource.emit(c.eventTypes.GENERATION_ENDED, c.chat.length);
        await new Promise((r) => setTimeout(r, 400));
        const last = chat.querySelector(':scope > .mes:last-of-type');
        const top = last.getBoundingClientRect().top - chat.getBoundingClientRect().top;
        return { top: Math.round(top), h: chat.clientHeight };
    });
    check('new reply start moved into view (middle)', res.top > res.h * 0.3 && res.top < res.h * 0.6, `top ${res.top} of ${res.h}`);

    const res2 = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const chat = document.getElementById('chat');
        await c.eventSource.emit(c.eventTypes.GENERATION_STARTED, 'normal', {}, false);
        // the person scrolls up while the reply comes in
        chat.dispatchEvent(new WheelEvent('wheel', { deltaY: -300, bubbles: true }));
        chat.scrollTop = 0;
        const msg = { name: 'Seraphina', is_user: false, send_date: Date.now(), mes: 'SECOND. ' + 'Long reply line. '.repeat(400) };
        c.chat.push(msg);
        c.addOneMessage(msg, { scroll: false });
        await c.eventSource.emit(c.eventTypes.GENERATION_ENDED, c.chat.length);
        await new Promise((r) => setTimeout(r, 400));
        return chat.scrollTop;
    });
    check('scrolled during the reply: left alone', res2 === 0, String(res2));

    await setModules(page, {});
    await page.waitForTimeout(2600);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
