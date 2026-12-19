// Start-up check (user 2026-12-19: "처음 들어갈 때 2번 정도 깜빡거려"): records the screen while
// SillyTavern starts with the MST server plugin's start screen on, and counts the big changes.
// Expected: the pool is whole from its first light frame (pictures come inside splash.css), then one
// soft fade into the finished first screen (the cover is held until the chat is drawn).
const { chromium } = require('playwright');
const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${info ? ` (${info})` : ''}`); if (!ok) fails++; };
(async () => {
    const css = await (await fetch(new URL('/api/plugins/mst/splash.css', ST_URL))).text();
    if (/start screen: off/.test(css) || !css.includes('#preloader')) { console.log('  skip: plugin start screen is off or not installed'); return; }
    check('start screen pictures come inside splash.css', (css.match(/data:image\/webp;base64/g) || []).length >= 2);
    const b = await chromium.launch();
    const c = await b.newContext({ viewport: { width: 412, height: 870 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await c.newPage();
    const cdp = await c.newCDPSession(page);
    const frames = [];
    cdp.on('Page.screencastFrame', (f) => { frames.push({ t: Date.now(), data: f.data }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 50 });
    await page.goto(ST_URL, { waitUntil: 'commit' });
    await page.waitForFunction(() => !document.getElementById('preloader') && document.querySelector('#chat .mes'), null, { timeout: 30000 });
    await page.waitForTimeout(1200);
    await cdp.send('Page.stopScreencast');
    // per frame: mean brightness of a small grey copy, drawn in the page
    const stats = await page.evaluate(async (list) => {
        const cv = document.createElement('canvas'); cv.width = 40; cv.height = 80;
        const g = cv.getContext('2d', { willReadFrequently: true });
        const out = [];
        for (const d of list) {
            const img = new Image(); img.src = `data:image/jpeg;base64,${d}`; await img.decode();
            g.drawImage(img, 0, 0, 40, 80);
            const px = g.getImageData(0, 0, 40, 80).data; const grey = [];
            for (let i = 0; i < px.length; i += 4) grey.push((px[i] + px[i + 1] + px[i + 2]) / 3);
            out.push(grey);
        }
        return out;
    }, frames.map((f) => f.data));
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    // skip the empty white page before anything is drawn
    const first = stats.findIndex((g) => mean(g) > 150 && mean(g) < 245);
    const jumps = [];
    for (let i = first + 1; i < stats.length; i++) {
        const d = mean(stats[i].map((v, k) => Math.abs(v - stats[i - 1][k])));
        if (d > 12) jumps.push(Math.round(d));
    }
    check('no dark frame after the light start screen', stats.slice(first).every((g) => mean(g) > 150), stats.slice(first).map((g) => Math.round(mean(g))).filter((m) => m <= 150).join(','));
    check('no sudden change between frames (only the soft fade)', jumps.length === 0, jumps.join(','));
    await b.close();
    console.log(fails ? `${fails} check(s) failed` : 'all checks passed');
    process.exitCode = fails ? 1 : 0;
})();
