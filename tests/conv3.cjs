// Real replies through a fake AI (tests/fake-ai.cjs, started here on port 5006):
// reply-focus, long-chat scroll while sending, edit-helper bar.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv3.cjs
// Leaves the API on Chat Completion → custom at the end; it is put back to
// text completion before closing.
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const AI_PORT = 5006;
const CASES = [
    { name: 'phone', context: require('./device.cjs').S22U },
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
];

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const setModules = (page, map, options = {}) => page.evaluate(async ({ map, options, BASE }) => {
    const c = SillyTavern.getContext();
    const mods = c.extensionSettings.MyStTheme.modules;
    for (const rec of Object.values(mods)) rec.enabled = false;
    for (const [id, on] of Object.entries(map)) mods[id].enabled = on;
    for (const [id, o] of Object.entries(options)) Object.assign(mods[id].options, o);
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, options, BASE });

async function connect(page, stream) {
    await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    await page.waitForTimeout(400);
    await page.evaluate(() => $('#chat_completion_source').val('custom').trigger('change'));
    await page.waitForTimeout(400);
    await page.evaluate(({ stream, port }) => {
        $('#custom_api_url_text').val(`http://127.0.0.1:${port}/v1`).trigger('input');
        $('#custom_model_id').val('fake-model').trigger('input');
        $('#stream_toggle').prop('checked', stream).trigger('change');
        $('#api_button_openai').trigger('click');
    }, { stream, port: AI_PORT });
    await page.waitForFunction(() => SillyTavern.getContext().onlineStatus === 'Valid', null, { timeout: 20000 });
}

async function openChat(page) {
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
        for (let i = 0; i < 12; i++) {
            const user = i % 2 === 1;
            chat.push({ name: user ? 'User' : ch.name, is_user: user, send_date: Date.now(), mes: `[${i}] ` + 'Earlier text in this chat. '.repeat(user ? 2 : 50) });
        }
        await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: 'mst-replytest', chat, avatar_url: ch.avatar, force: true }) });
        await c.selectCharacterById(c.characters.indexOf(ch));
        await c.openCharacterChat('mst-replytest');
    });
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
        const chat = document.getElementById('chat');
        chat.scrollTop = chat.scrollHeight;
        // record script scroll writes (to see jumps)
        window.__mstScrolls = [];
        const d = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
        Object.defineProperty(chat, 'scrollTop', {
            configurable: true,
            get() { return d.get.call(this); },
            set(v) { window.__mstScrolls.push({ v, from: new Error().stack.includes('long-chat') ? 'long-chat' : 'other' }); d.set.call(this, v); },
        });
    });
}

/** Send a message and wait for the reply to finish. */
async function send(page, text, during) {
    await page.fill('#send_textarea', text);
    await page.click('#send_but');
    await page.waitForFunction(() => document.body.dataset.generating === 'true', null, { timeout: 10000 }).catch(() => {});
    if (during) await during();
    await page.waitForFunction(() => !document.body.dataset.generating, null, { timeout: 60000 });
}

const lastTop = (page) => page.evaluate(() => {
    const chat = document.getElementById('chat');
    const last = [...chat.querySelectorAll(':scope > .mes')].pop();
    const top = last.getBoundingClientRect().top - chat.getBoundingClientRect().top;
    return { top: Math.round(top), h: chat.clientHeight, ratio: top / chat.clientHeight, user: last.getAttribute('is_user'), bottomGap: Math.round(chat.scrollHeight - chat.scrollTop - chat.clientHeight) };
});

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    const stt = await setModules(page, { 'reply-focus': true, 'long-chat': true, 'edit-helper': true }, { 'reply-focus': { position: 'middle' } });
    check('modules on', stt.every((x) => x === 'on'), stt.join(','));
    await connect(page, true);
    await openChat(page);

    // 1. streaming reply: start in the middle
    await send(page, 'first');
    await page.waitForTimeout(400);
    let r = await lastTop(page);
    check('streamed reply: its start is in the middle', r.user === 'false' && r.ratio > 0.3 && r.ratio < 0.6, `top ${r.top} of ${r.h}`);
    const jumps = await page.evaluate(() => window.__mstScrolls.filter((x) => x.from === 'long-chat').length);
    check('long-chat did not move the view itself (browser keeps it)', jumps === 0, String(jumps));

    // 2. something else scrolls to the bottom a moment after the reply
    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        window.__mstLate = () => setTimeout(() => { const ch = document.getElementById('chat'); ch.scrollTop = ch.scrollHeight; }, 1200);
        c.eventSource.on(c.eventTypes.MESSAGE_RECEIVED, window.__mstLate);
    });
    await send(page, 'second');
    await page.waitForTimeout(2200);
    r = await lastTop(page);
    check('late scroll to the bottom by someone else is undone', r.ratio > 0.3 && r.ratio < 0.6, `top ${r.top} of ${r.h}`);
    await page.evaluate(() => { const c = SillyTavern.getContext(); c.eventSource.removeListener(c.eventTypes.MESSAGE_RECEIVED, window.__mstLate); });
    await page.waitForTimeout(3200);

    // 3. the person scrolls during the reply: left alone
    await send(page, 'third', async () => {
        await page.waitForTimeout(500);
        const box = await page.locator('#chat').boundingBox();
        const x = box.x + box.width / 2, y = box.y + box.height / 3;
        if (cs.name === 'phone') {
            await page.touchscreen.tap(x, y);
        } else {
            await page.mouse.move(x, y);
            await page.mouse.wheel(0, -400);
        }
        await page.evaluate(() => { document.getElementById('chat').scrollTop -= 400; });
    });
    await page.waitForTimeout(600);
    r = await lastTop(page);
    check('scrolled during the reply: not moved to the start', !(r.ratio > 0.3 && r.ratio < 0.6), `top ${r.top} of ${r.h}, gap ${r.bottomGap}`);

    // 4. "top" option, non-streaming
    await setModules(page, { 'reply-focus': true, 'long-chat': true, 'edit-helper': true }, { 'reply-focus': { position: 'top' } });
    await connect(page, false);
    await page.evaluate(() => { const ch = document.getElementById('chat'); ch.scrollTop = ch.scrollHeight; });
    await send(page, 'fourth');
    await page.waitForTimeout(600);
    r = await lastTop(page);
    check('non-streamed reply, "top": start at the top', r.top >= 0 && r.top < 40, `top ${r.top}`);

    // 5. edit bar: only one bar, steps aside for another one
    const last = await page.evaluate(() => SillyTavern.getContext().chat.length - 1);
    await page.locator(`#chat > .mes[mesid="${last}"] .mes_edit`).evaluate((el) => el.click());
    await page.waitForTimeout(500);
    const bars = await page.evaluate(() => {
        const box = document.getElementById('curEditTextarea');
        return { ours: document.querySelectorAll('#chat .mst-eh-buttons').length, sticky: getComputedStyle(document.querySelector('#chat .mst-eh-buttons')).position, order: [...document.querySelectorAll('#chat .mst-eh-buttons .menu_button')].map((b) => b.textContent.trim()).join(','), box: !!box };
    });
    check('one MST bar, sticky, "취소, 확인"', bars.ours === 1 && bars.sticky === 'sticky' && bars.order === '취소,확인', JSON.stringify(bars));
    await page.evaluate(() => document.querySelector('#chat .mes_edit_cancel').click());
    await page.waitForTimeout(400);
    await page.evaluate(() => {
        // another extension adding its own bar right after the edit box
        new MutationObserver((list, obs) => {
            const box = document.getElementById('curEditTextarea');
            if (box && !document.querySelector('.other-ext-bar')) {
                const bar = document.createElement('div');
                bar.className = 'other-ext-bar';
                box.after(bar);
                obs.disconnect();
            }
        }).observe(document.getElementById('chat'), { childList: true, subtree: true });
    });
    await page.locator(`#chat > .mes[mesid="${last}"] .mes_edit`).evaluate((el) => el.click());
    await page.waitForTimeout(600);
    const n = await page.evaluate(() => document.querySelectorAll('#chat .mst-eh-buttons').length);
    check('another extension\'s bar there: MST bar steps aside', n === 0, String(n));
    await page.evaluate(() => document.querySelector('#chat .mes_edit_cancel')?.click());
    await page.waitForTimeout(300);

    await setModules(page, {}, { 'reply-focus': { position: 'middle' } });
    await page.evaluate(() => $('#main_api').val('textgenerationwebui').trigger('change'));
    await page.waitForTimeout(1500);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
}

(async () => {
    const ai = spawn(process.execPath, [path.join(__dirname, 'fake-ai.cjs')], { env: { ...process.env, PORT: String(AI_PORT) }, stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 500));
    try {
        for (const cs of CASES) await run(cs);
    } finally {
        ai.kill();
    }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
