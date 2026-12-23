// The start record (ui/speed-check.js bootTimeReport): what SillyTavern's own files are made of, how many
// files were asked for again, and how long ago the last start was.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/boottime1.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
let failed = 0;
const check = (label, ok, extra = '') => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra !== '' ? ` (${extra})` : ''}`); if (!ok) failed++; };
(async () => {
    const browser = await chromium.launch();
    const page = await (await browser.newContext(require('./device.cjs').S22U)).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // a web font in pieces from another site, as a theme's CSS would bring it
    const font = fs.readFileSync(path.join(__dirname, '..', 'modules', 'status-board', fs.readdirSync(path.join(__dirname, '..', 'modules', 'status-board')).find((f) => f.endsWith('.woff2'))));
    // (its own small server: page.route would switch the browser's cache off)
    const server = require('http').createServer((q, r) => { r.writeHead(200, { 'content-type': 'font/woff2', 'access-control-allow-origin': '*', 'timing-allow-origin': '*' }); r.end(font); });
    await new Promise((ok) => server.listen(8399, '127.0.0.1', ok));
    await page.addInitScript(() => { for (let i = 0; i < 5; i++) { const f = new FontFace(`t${i}`, `url(http://127.0.0.1:8399/npm/some-font/web/piece-${i}.woff2)`); f.load().catch(() => {}); } });
    const report = async () => {
        await page.waitForFunction(() => window.SillyTavern?.getContext?.().eventSource.autoFireLastArgs?.has('app_ready') && document.querySelector('#mst-entry'), null, { timeout: 90000 });
        await page.waitForTimeout(3000);
        return page.evaluate(async () => (await import('/scripts/extensions/third-party/MyStTheme/ui/speed-check.js')).bootTimeReport());
    };
    await page.goto(ST_URL);
    await report();
    await page.evaluate(() => { const h = JSON.parse(localStorage.getItem('mst-boot-history')); h.at(-1).at -= 20 * 60000; localStorage.setItem('mst-boot-history', JSON.stringify(h)); });
    await page.reload();
    const text = await report();
    console.log(text.split('\n').filter((l) => /지난번|나눠 보기|글꼴|많이 온|개, |모든 파일/.test(l)).join('\n'));
    check('minutes since the last start', /지난번 켠 뒤 20분 만에 켬/.test(text));
    check('fonts of another site are named', /글꼴 127\.0\.0\.1:8399\/npm\/some-font\/web: 5개/.test(text));
    const core = Number(/기본 파일: .*\((\d+)개/.exec(text)[1]);
    const part = text.split('실리태번 기본 파일 나눠 보기:')[1].split('많이 온 곳')[0];
    const sum = [...part.matchAll(/: (\d+)개/g)].reduce((a, m) => a + Number(m[1]), 0);
    check('the parts add up', sum === core, `${sum}/${core}`);
    const all = /모든 파일 (\d+)개: 물어봤더니 그대로 (\d+)개, 새로 받음 (\d+)개, 안 물어봄\(또는 모름\) (\d+)개/.exec(text)?.slice(1).map(Number);
    check('and so do all files', !!all && all[0] === all[1] + all[2] + all[3] && all[1] > 100, String(all));
    check('no page errors', !errors.length, errors.join(' | ').slice(0, 200));
    await browser.close();
    console.log(failed ? `${failed} failed` : 'all passed');
    process.exit(failed ? 1 : 0);
})();
