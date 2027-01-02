// Shared by the sky*.cjs tests: start the page, switch the new design on, open a sample chat.
// Never put a real chat, name or key in here. ST_URL and SHOT_DIR as in the other tests.
const { chromium } = require('playwright');
const { S22U } = require('./device.cjs');
const path = require('path');
const URL_ = process.env.ST_URL || 'http://127.0.0.1:8000/';
const SHOTS = process.env.SHOT_DIR || '.';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const FILE = 'MST sky';

// PHONE=1: the user's own setup (their extensions and MST modules are on, see notes section 5). Nothing of it is
// switched off here. This is the run that counts; without it only the theme is on, for finding a cause.
const PHONE = !!process.env.PHONE;
const start = (page) => page.waitForFunction(() => { try { return !!SillyTavern.getContext().extensionSettings.MyStTheme && !document.getElementById('preloader'); } catch { return false; } }, null, { timeout: 120000 });
const setup = (page, opts) => page.evaluate(async ({ BASE, opts, PHONE }) => {
    const c = SillyTavern.getContext();
    const mods = c.extensionSettings.MyStTheme.modules;
    const l = await import(`${BASE}/core/loader.js`);
    if (PHONE) {
        const { laterRuns } = await import(`${BASE}/core/ext-later.js`);
        const all = c.extensionSettings.MyStTheme.later?.length ?? 0;
        for (let i = 0; i < 100 && (laterRuns.length < all || laterRuns.some((x) => !x.end)); i++) await new Promise((ok) => setTimeout(ok, 200));
        mods['dream-theme'].enabled = false;
        (await import('/script.js')).setOnlineStatus('Valid'); // the phone is connected: the send button takes its place
    } else for (const r of Object.values(mods)) r.enabled = false;
    await l.syncModules(); // it may be running with the other design
    mods['dream-theme'].enabled = opts !== null;
    Object.assign(mods['dream-theme'].options ??= {}, opts ?? {});
    c.saveSettingsDebounced();
    await l.syncModules();
    return l.getModuleState('dream-theme')?.status;
}, { BASE, opts, PHONE });
const option = (page, key, value) => page.evaluate(async ({ BASE, key, value }) => {
    SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].options[key] = value;
    (await import(`${BASE}/core/loader.js`)).notifyOptionChange('dream-theme', key);
}, { BASE, key, value });
const openChat = (page) => page.evaluate(async ({ FILE }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const a = '"왔어? 문은 열어 두고 와도 돼."\n\n창밖으로 구름이 천천히 흘러갔다. 복도 끝의 불은 꺼져 있었지만, 바닥에는 아직 오후의 빛이 길게 남아 있었다.\n\n*전에도 이 복도를 걸은 적이 있는 것 같은데.*\n\n> 조용한 게 아니라, 다들 자고 있는 거야.\n\n***\n\n그녀는 창틀에 기대어 손끝으로 유리를 두드렸다.';
    const think = '문을 열어 두라고 한 건 처음이 아니다. 지난번보다 조금 편하게 대해도 좋겠다.\n\n창밖을 먼저 보여 주고, 손짓은 하나만.';
    const extra = { reasoning: think, reasoning_duration: 4000 };
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
        { name: ch.name, is_user: false, send_date: now, mes: '"너도 곧 익숙해질걸."' },
        { name: 'User', is_user: true, send_date: now, mes: '여기 원래 이렇게 조용했어?' },
        { name: ch.name, is_user: false, send_date: now, mes: a, extra, swipes: [a, '다른 답'], swipe_id: 0, swipe_info: [{ send_date: now, extra }, { send_date: now, extra: {} }] }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE });


/** Every sky option at its default, so one test's leftovers never decide another's result. */
const PLAIN = {
    design: 'sky', skyColor: 'dawn', skyTime: 'day', skyThink: 'plate', skyBreak: 'star', skyLobby: 'window', skyQuick: 'pills', skyPreset: 'title', skyTools: 'orbit',
    skyShelf: 'photo', skyReply: 'bubble', skyPut: null, skyStMenu: false, skyMenu: null, skyInk: null, skyAsk: 'text', skyGauge: 'stars', tapHide: true, dcPlace: 'gap', dcPins: [], topBar: false, inputRows: 'double', sendBtn: true, swipes: true, kbStable: true,
};

/** Smallest contrast of the visible words in a box, measured on the pixels behind them. Slow: use on one box at a time. */
const wordContrast = async (page, selector) => {
    const box = page.locator(selector).first();
    const words = await box.evaluate((root) => {
        const out = [];
        const w = document.createTreeWalker(root, 4);
        while (w.nextNode()) {
            const t = w.currentNode, e = t.parentElement;
            if (!t.data.trim()) continue;
            const g = document.createRange(); g.selectNodeContents(t);
            for (const q of g.getClientRects()) {
                if (q.width < 4 || q.top < 0 || q.bottom > innerHeight || q.left < 0 || q.right > innerWidth) continue;
                const hit = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2);
                if (!hit || !(hit === e || e.contains(hit) || hit.contains(e))) continue;
                const cs = getComputedStyle(e);
                let o = 1; for (let n = e; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
                out.push({ text: t.data.trim().slice(0, 20), x: q.x, y: q.y, w: q.width, h: q.height, color: cs.color, o, big: parseFloat(cs.fontSize) >= 24 });
            }
        }
        return out;
    });
    const css = await page.addStyleTag({ content: `${selector} *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}` });
    const png = (await page.screenshot({ scale: 'css' })).toString('base64');
    await css.evaluate((x) => x.remove());
    return page.evaluate(async ({ words, png }) => {
        const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
        const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
        const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
        const one = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const lum = (c) => { const [r, gg, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * gg + 0.0722 * b; };
        const res = words.map((w) => {
            const d = g.getImageData(Math.max(0, w.x), Math.max(0, w.y), Math.max(1, w.w), Math.max(1, w.h)).data;
            let r = 0, gg = 0, b = 0; const n = d.length / 4;
            for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
            const back = [r / n, gg / n, b / n];
            one.clearRect(0, 0, 1, 1); one.fillStyle = `rgb(${back.join(' ')})`; one.fillRect(0, 0, 1, 1); one.globalAlpha = w.o; one.fillStyle = w.color; one.fillRect(0, 0, 1, 1); one.globalAlpha = 1;
            const f = [...one.getImageData(0, 0, 1, 1).data].slice(0, 3);
            const a = lum(f), c = lum(back);
            return { text: w.text, big: w.big, ratio: +((Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05)).toFixed(2) };
        });
        return res.filter((x) => x.ratio < (x.big ? 3 : 4.5)).sort((p, q) => p.ratio - q.ratio).slice(0, 8);
    }, { words, png });
};

/**
 * The phone never switches the theme on by hand: it starts with the page, before SillyTavern is ready. Switched on
 * later, things are made in another order, which hid a fault from every test (0.1.169). So: saved, loaded again.
 */
async function restart(page) {
    await page.evaluate(() => SillyTavern.getContext().saveSettings?.());
    await page.waitForTimeout(1500);
    await page.reload({ timeout: 120000 });
    await start(page);
    const on = await page.evaluate(async ({ BASE }) => {
        const c = SillyTavern.getContext();
        const { laterRuns } = await import(`${BASE}/core/ext-later.js`);
        const all = c.extensionSettings.MyStTheme.later?.length ?? 0;
        for (let i = 0; i < 100 && (laterRuns.length < all || laterRuns.some((x) => !x.end)); i++) await new Promise((ok) => setTimeout(ok, 200));
        (await import('/script.js')).setOnlineStatus('Valid');
        return (await import(`${BASE}/core/loader.js`)).getModuleState('dream-theme')?.status;
    }, { BASE });
    await page.waitForTimeout(1200);
    return on;
}

/** Open a page with the design on. Returns the page, a check function and finish(). */
async function boot(name, opts = {}) {
    const browser = await chromium.launch();
    const page = await (await browser.newContext(S22U)).newPage();
    page.setDefaultTimeout(8000);
    let bad = 0;
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const check = (label, ok, more = '') => { console.log(`${ok ? '  ok ' : '  FAIL'} ${label}${ok ? '' : `  ${more}`}`); if (!ok) bad++; };
    const shot = (n, sel) => (sel ? page.locator(sel).first() : page).screenshot({ path: path.join(SHOTS, `${name}-${n}.png`) });
    await page.goto(URL_, { timeout: 120000 });
    await start(page);
    check('starts', await setup(page, { ...PLAIN, ...opts }) === 'on');
    await page.waitForTimeout(1200);
    if (PHONE) check('starts by itself after a reload', await restart(page) === 'on');
    const finish = async () => {
        check('no page errors', !errors.length, errors.join(' | ').slice(0, 400));
        await setup(page, null);
        await page.waitForTimeout(1500);
        await browser.close();
        console.log(bad ? `${bad} FAILED` : 'all passed');
        process.exitCode = bad ? 1 : 0;
    };
    return { page, check, shot, finish, errors, option: (k, v) => option(page, k, v), openChat: () => openChat(page), words: (sel) => wordContrast(page, sel) };
}

module.exports = { boot, start, restart, setup, option, openChat, wordContrast, PLAIN, SHOTS, URL_, BASE, FILE };
