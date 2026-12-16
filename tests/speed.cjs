// Speed module checks (long-chat, frame-pause, lazy-media, search-ime).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/speed.cjs
// Needs the default character Seraphina. Creates a 300-message chat "mst-longtest" for her.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1440, height: 900 } } },
    { name: 'iphone', context: devices['iPhone 13'] },
    { name: 'ipad', context: devices['iPad Pro 11'] },
];
const SPEED = ['long-chat', 'frame-pause', 'lazy-media', 'search-ime'];

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

async function makeChat(page) {
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        const para = 'Korean 한국어 문장입니다. English sentence here. 日本語の文です。';
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
        for (let i = 0; i < 300; i++) {
            const user = i % 2 === 0;
            const n = user ? 1 : (i % 7 === 1 ? 25 : 1 + (i % 4));
            chat.push({
                name: user ? 'User' : ch.name, is_user: user, send_date: Date.now(),
                mes: Array.from({ length: n }, () => `[${i}] ${para.repeat(3)}`).join('\n\n'),
            });
        }
        const r = await fetch('/api/chats/save', {
            method: 'POST', headers: c.getRequestHeaders(),
            body: JSON.stringify({ ch_name: ch.name, file_name: 'mst-longtest', chat, avatar_url: ch.avatar, force: true }),
        });
        if (!r.ok) throw new Error(`save failed ${r.status}`);
    });
}

async function setSpeed(page, on) {
    await page.evaluate(async ({ on, SPEED, BASE }) => {
        const c = SillyTavern.getContext();
        for (const id of SPEED) c.extensionSettings.MyStTheme.modules[id].enabled = on;
        c.saveSettingsDebounced();
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, { on, SPEED, BASE });
}

const info = (page) => page.evaluate(() => {
    const m = [...document.querySelectorAll('#chat > .mes')];
    const c = document.getElementById('chat');
    return {
        count: m.length,
        skip: m.filter((x) => x.classList.contains('mst-lc-skip')).length,
        collapsed: m.filter((x) => x.classList.contains('mst-lc-collapsed')).length,
        scrollH: c.scrollHeight,
    };
});

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const browser = await chromium.launch();
    const ctx = await browser.newContext(cs.context);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    // Start from a clean state: every module off (earlier runs may have left some on).
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        for (const rec of Object.values(c.extensionSettings.MyStTheme.modules)) rec.enabled = false;
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, BASE);
    await makeChat(page);

    const before = await page.evaluate(() => SillyTavern.getContext().powerUserSettings.chat_truncation);
    await setSpeed(page, true);
    const capped = await page.evaluate(() => SillyTavern.getContext().powerUserSettings.chat_truncation);
    check('messages to load capped to 10', capped === 10, `was ${before}`);

    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        await c.selectCharacterById(c.characters.findIndex((x) => x.avatar === 'default_Seraphina.png'));
        await c.openCharacterChat('mst-longtest');
    });
    await page.waitForTimeout(2000);
    check('only 10 messages loaded first', (await info(page)).count === 10);

    for (let k = 0; k < 12; k++) {
        await page.evaluate(() => document.getElementById('show_more_messages')?.click());
        await page.waitForTimeout(250);
    }
    await page.waitForTimeout(800);
    const loaded = await info(page);
    check('far messages skipped', loaded.skip > loaded.count / 2, `${loaded.skip}/${loaded.count}`);
    check('skipped messages keep their height', loaded.scrollH > loaded.count * 150, `scrollHeight ${loaded.scrollH}`);

    // Scroll up from the bottom: the message on screen must not jump.
    await page.evaluate(() => { const c = document.getElementById('chat'); c.scrollTop = c.scrollHeight; });
    await page.waitForTimeout(400);
    const jumps = [];
    for (let k = 0; k < 15; k++) {
        jumps.push(await page.evaluate(async () => {
            const c = document.getElementById('chat');
            c.scrollTop -= 400;
            await new Promise((r) => setTimeout(r, 60));
            const top = c.getBoundingClientRect().top;
            const a = [...c.children].find((m) => m.classList.contains('mes') && m.getBoundingClientRect().bottom > top + 50);
            const y0 = a.getBoundingClientRect().top;
            await new Promise((r) => setTimeout(r, 250));
            return Math.round(a.getBoundingClientRect().top - y0);
        }));
    }
    check('no jumps while scrolling up', jumps.every((j) => Math.abs(j) <= 2), jumps.join(','));

    const mid = await info(page);
    check('long messages collapsed', mid.collapsed > 0, `${mid.collapsed}`);
    const toggle = page.locator('.mst-lc-toggle').first();
    if (await toggle.count()) {
        await toggle.scrollIntoViewIfNeeded();
        const t0 = await toggle.textContent();
        await toggle.click();
        const t1 = await toggle.textContent();
        await toggle.click();
        check('expand / collapse button', t0 === '펼치기' && t1 === '접기' && (await toggle.textContent()) === '펼치기', `${t0} → ${t1}`);
    }

    const edit = await page.evaluate(async () => {
        const c = document.getElementById('chat');
        const list = [...c.querySelectorAll(':scope > .mes')];
        const m = list[list.length - 8];
        m.scrollIntoView();
        await new Promise((r) => setTimeout(r, 400));
        m.querySelector('.mes_edit').click();
        await new Promise((r) => setTimeout(r, 400));
        const editing = !!m.querySelector('.edit_textarea');
        c.scrollTop = 0;
        await new Promise((r) => setTimeout(r, 800));
        const res = { editing, skipped: m.classList.contains('mst-lc-skip'), newestCollapsed: list[list.length - 1].classList.contains('mst-lc-collapsed') };
        m.querySelector('.mes_edit_cancel')?.click();
        return res;
    });
    check('message being edited is never skipped', edit.editing && !edit.skipped);
    check('newest message never collapsed', !edit.newestCollapsed);

    const fp = await page.evaluate(async () => {
        const c = document.getElementById('chat');
        c.scrollTop = c.scrollHeight;
        await new Promise((r) => setTimeout(r, 300));
        const mes = [...c.querySelectorAll(':scope > .mes')].find((m) => m.getBoundingClientRect().bottom < c.getBoundingClientRect().top - 2000) || c.querySelector('.mes');
        const f = document.createElement('iframe');
        f.srcdoc = '<div style="width:40px;height:40px;background:red;animation:s 1s linear infinite"></div><style>@keyframes s{to{transform:rotate(1turn)}}</style>';
        mes.querySelector('.mes_text').appendChild(f);
        await new Promise((r) => setTimeout(r, 800));
        const paused = !!f.contentDocument?.getElementById('mst-frame-pause');
        mes.scrollIntoView();
        await new Promise((r) => setTimeout(r, 800));
        const resumed = !f.contentDocument?.getElementById('mst-frame-pause');
        return { paused, resumed };
    });
    check('off-screen frame paused', fp.paused);
    check('frame resumed on screen', fp.resumed);

    check('avatar template lazy', (await page.evaluate(() => document.querySelector('#character_template img')?.getAttribute('loading'))) === 'lazy');

    const seen = await page.evaluate(async () => {
        const el = document.getElementById('character_search_bar');
        let n = 0;
        $(el).on('input.msttest', () => n++);
        el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
        el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
        el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 50));
        $(el).off('input.msttest');
        return n;
    });
    check('search waits for IME composition end', seen === 1, `${seen} input events`);

    await setSpeed(page, false);
    await page.waitForTimeout(300);
    const off = await info(page);
    check('off: classes removed', off.skip === 0 && off.collapsed === 0 && (await page.locator('.mst-lc-toggle').count()) === 0);
    check('off: messages to load restored', (await page.evaluate(() => SillyTavern.getContext().powerUserSettings.chat_truncation)) === before);
    check('off: template hint removed', (await page.evaluate(() => document.querySelector('#character_template img')?.getAttribute('loading'))) === null);

    await page.waitForTimeout(2500); // let settings save
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
