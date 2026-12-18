// Speed measurements on the user's phone (S22 Ultra profile, CPU slowed 4x), MST as the user runs it vs
// all MST modules off. Not pass/fail: prints numbers to compare before/after a change.
// Needs the 240-message test chat "mst-speed-long" for default_Seraphina.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/speed1.cjs [mst|off|both]
const { chromium } = require('playwright');
const { S22U, phoneCpu } = require('./device.cjs');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const WHICH = process.argv[2] || 'both';
// what the user has on (defaults + the ones they were asked to turn on)
const USER_ON = ['dream-theme', 'light-ui', 'chat-files-lite', 'request-diet', 'mobile-input', 'preset-collapse', 'css-editor', 'wi-phone'];

const ready = (page) => page.waitForFunction(() => { try { return !!window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme && !document.getElementById('preloader'); } catch { return false; } }, null, { timeout: 120000, polling: 50 });

/** Run fn in the page while counting frames; returns frame stats. */
const FRAMES = `
window.mstFrames = async (fn) => {
    const gaps = []; let last = performance.now(); let run = true; let long = 0;
    const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) long += e.duration; });
    try { po.observe({ type: 'longtask', buffered: false }); } catch {}
    const f = (now) => { gaps.push(now - last); last = now; if (run) requestAnimationFrame(f); };
    requestAnimationFrame(f);
    const t0 = performance.now();
    await fn();
    const took = performance.now() - t0;
    run = false; await new Promise((r) => setTimeout(r, 50)); po.disconnect();
    gaps.sort((a, b) => a - b);
    const p = (q) => Math.round(gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * q))] || 0);
    return { took: Math.round(took), frames: gaps.length, p50: p(0.5), p95: p(0.95), worst: p(1), janky: gaps.filter((g) => g > 50).length, longTasks: Math.round(long) };
};`;

async function measure(browser, label, mstOn) {
    const context = await browser.newContext(S22U);
    const page = await context.newPage();
    await page.addInitScript(FRAMES);
    await page.goto(ST_URL);
    await ready(page);
    await page.evaluate(async ({ BASE, mstOn, USER_ON }) => {
        const c = SillyTavern.getContext();
        const mods = c.extensionSettings.MyStTheme.modules;
        const { MODULES } = await import(`${BASE}/core/registry.js`);
        for (const m of MODULES) mods[m.id].enabled = mstOn && (m.enabled || USER_ON.includes(m.id)) && m.category !== 'test';
        c.saveSettingsDebounced();
    }, { BASE, mstOn, USER_ON });
    await page.waitForTimeout(2500);
    await phoneCpu(page, 4);
    const t0 = Date.now();
    await page.reload();
    await ready(page);
    const start = Date.now() - t0;
    await page.waitForTimeout(5000); // idle work after start (font warm-up etc.)

    const res = { label, start };
    res.openChat = await page.evaluate(async () => mstFrames(async () => {
        const c = SillyTavern.getContext();
        await c.selectCharacterById(c.characters.findIndex((x) => x.avatar === 'default_Seraphina.png'));
        await c.openCharacterChat('mst-speed-long');
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }));
    res.shown = await page.evaluate(() => document.querySelectorAll('#chat .mes').length);
    await page.waitForTimeout(2000);
    res.scroll = await page.evaluate(async () => mstFrames(async () => {
        const chat = document.getElementById('chat');
        for (let i = 0; i < 60; i++) { chat.scrollBy(0, -220); await new Promise((r) => requestAnimationFrame(r)); }
        for (let i = 0; i < 60; i++) { chat.scrollBy(0, 220); await new Promise((r) => requestAnimationFrame(r)); }
    }));
    res.stream = await page.evaluate(async () => mstFrames(async () => {
        const c = SillyTavern.getContext();
        const msg = { name: 'Seraphina', is_user: false, is_system: false, send_date: new Date().toISOString(), mes: '...', extra: {} };
        c.chat.push(msg);
        c.addOneMessage(msg);
        const el = document.querySelector('#chat .mes:last-child .mes_text');
        let text = '';
        const words = '*She smiles and leans closer.* "Well then," she whispers, 그리고 잠깐 웃는다. 「ふふ」 '.split(' ');
        for (let i = 0; i < 150; i++) {
            text += words[i % words.length] + ' ';
            el.innerHTML = c.messageFormatting(text, 'Seraphina', false, false, c.chat.length - 1);
            await new Promise((r) => setTimeout(r, 33));
        }
        msg.mes = text;
        await c.eventSource.emit(c.eventTypes.CHARACTER_MESSAGE_RENDERED, c.chat.length - 1, 'normal');
    }));
    await page.evaluate(() => { const c = SillyTavern.getContext(); c.chat.pop(); document.querySelector('#chat .mes:last-child')?.remove(); });
    res.drawer = await page.evaluate(async () => mstFrames(async () => {
        document.querySelector('#extensions-settings-button .drawer-toggle').click();
        await new Promise((r) => setTimeout(r, 1200));
    }));
    await page.evaluate(() => document.querySelector('#extensions-settings-button .drawer-toggle').click());
    await context.close();
    return res;
}

(async () => {
    const browser = await chromium.launch();
    const rows = [];
    if (WHICH !== 'off') rows.push(await measure(browser, 'MST (user setup)', true));
    if (WHICH !== 'mst') rows.push(await measure(browser, 'MST all off', false));
    // put the user setup back for the other tests
    await browser.close();
    const fmt = (x) => `${x.took}ms, frames p50 ${x.p50} / p95 ${x.p95} / worst ${x.worst}ms, janky ${x.janky}, long tasks ${x.longTasks}ms`;
    for (const r of rows) {
        console.log(`\n[${r.label}]`);
        console.log(`  start (reload → ready):  ${r.start}ms`);
        console.log(`  open 240-message chat:   ${fmt(r.openChat)} (${r.shown} shown)`);
        console.log(`  scroll up/down 120 steps: ${fmt(r.scroll)}`);
        console.log(`  stream 150 words:        ${fmt(r.stream)}`);
        console.log(`  open extensions drawer:  ${fmt(r.drawer)}`);
    }
})();
