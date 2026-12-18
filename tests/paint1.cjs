// paint-first 0.1.64: message signals wait for one drawn frame before their listeners, break between slow
// listeners, keep order and arguments, survive a throwing listener, and leave other signals alone.
// Phone (S22 Ultra), slowed CPU. Usage: ST_URL=http://127.0.0.1:8000/ node tests/paint1.cjs
const { chromium } = require('playwright');
const { S22U, phoneCpu } = require('./device.cjs');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

async function run(page, on) {
    return page.evaluate(async ({ BASE, on }) => {
        const c = SillyTavern.getContext();
        c.extensionSettings.MyStTheme.modules['paint-first'].enabled = on;
        const l = await import(`${BASE}/core/loader.js`);
        await l.syncModules();
        let frames = 0;
        let counting = true;
        const tick = () => { frames++; if (counting) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        await new Promise((r) => setTimeout(r, 100));
        const ev = c.eventTypes.CHARACTER_MESSAGE_RENDERED;
        const seen = [];
        const busy = (ms) => { const t = performance.now(); while (performance.now() - t < ms) { /* busy */ } };
        // eventSource.on adds at the end: listeners run d, c, b, a
        const d = (id) => { seen.push('d' + id + '@' + frames); busy(20); };
        const cc = () => { seen.push('c@' + frames); throw new Error('test listener error'); };
        const b = (id) => { seen.push('b' + id + '@' + frames); busy(20); };
        const a = (id, type) => { seen.push('a' + id + type + '@' + frames); };
        for (const f of [d, cc, b, a]) c.eventSource.on(ev, f);
        const before = frames;
        await c.eventSource.emit(ev, 7, 'x');
        for (const f of [a, b, cc, d]) c.eventSource.removeListener(ev, f);
        // another signal: no wait
        const other = [];
        const o = () => other.push(frames);
        c.eventSource.on('mst_test_signal', o);
        const b2 = frames;
        await c.eventSource.emit('mst_test_signal');
        c.eventSource.removeListener('mst_test_signal', o);
        counting = false;
        const pf = on ? (await import(`${BASE}/modules/paint-first/index.js`)).paintStats() : null;
        const patches = (await import(`${BASE}/core/patch.js`)).listPatches().map((p) => p.label);
        return { before, seen, other: other.map((f) => f - b2), stats: pf, patched: patches.some((x) => x.includes('eventSource.emit')) };
    }, { BASE, on });
}

(async () => {
    const browser = await chromium.launch();
    const context = await browser.newContext(S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await phoneCpu(page, 4);

    const on = await run(page, true);
    console.log('  on :', JSON.stringify(on));
    const at = (k) => Number(on.seen.find((x) => x.startsWith(k))?.split('@')[1]);
    check('wrapped while on', on.patched);
    check('order and arguments kept (same as off)', on.seen.map((x) => x.split('@')[0]).join(',') === 'd7,c,b7,a7x', on.seen.join(','));
    check('a frame is drawn before the first listener', at('d') > on.before, `${on.before} -> ${at('d')}`);
    check('break after a slow listener', at('c') > at('d') && at('a') > at('b') && on.stats?.breaks >= 2, JSON.stringify(on.stats));
    check('a throwing listener does not stop the rest', on.seen.some((x) => x.startsWith('d')));
    check('other signals are not delayed', on.other.length === 1 && on.other[0] === 0, JSON.stringify(on.other));

    const off = await run(page, false);
    console.log('  off:', JSON.stringify(off));
    check('off: not wrapped', !off.patched);
    check('off: listeners run at once (same frame)', off.seen.every((x) => Number(x.split('@')[1]) === off.before), off.seen.join(','));

    // put it back on (the default)
    await page.evaluate(async (BASE) => { SillyTavern.getContext().extensionSettings.MyStTheme.modules['paint-first'].enabled = true; await (await import(`${BASE}/core/loader.js`)).syncModules(); }, BASE);
    check('no page errors', errors.length === 0, errors.slice(0, 2).join(' / '));
    await browser.close();
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
