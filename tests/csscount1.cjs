// 0.1.65: the settings button that counts heavy CSS rules (body/html/:root:has in the first part of a selector),
// rules breeze already rewrote, and lighter :has rules, with where they came from. Phone (S22 Ultra).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/csscount1.cjs
const { chromium } = require('playwright');
const { S22U } = require('./device.cjs');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

(async () => {
    const browser = await chromium.launch();
    const context = await browser.newContext(S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForSelector('[data-action="css-count"]', { state: 'attached', timeout: 30000 });
    await page.waitForTimeout(1500);

    const base = await page.evaluate(async () => {
        document.querySelector('[data-action="css-count"]').click();
        await new Promise((r) => setTimeout(r, 500));
        return document.querySelector('[data-role="css-count"]').value;
    });
    console.log(base.split('\n').slice(0, 4).map((x) => '    ' + x).join('\n'));
    check('clean test SillyTavern: only SillyTavern\'s own', /^테마·확장에서 온 무거운 규칙이 없어요/.test(base) && /본체에 원래 있는 것: 1개/.test(base), base.split('\n')[0]);

    await page.evaluate(() => {
        const st = document.createElement('style');
        st.id = 'mst-test-heavy';
        st.textContent = `
            body:has(.mst-x) .mst-y { color: red; }
            @media (min-width: 1px) { html:has(#mst-a) #mst-b, .mst-c { color: blue; } }
            :root:not(.q):has(.mst-z) .w { color: green; }
            .mst-d, body.mst-e:has(> .mst-f) { color: pink; }
            body:where(.breeze-has-3):not(.breeze-pad) .mst-g { color: teal; }
            .mst-h:has(.mst-i) { color: gray; }
            .mst-j { & body:has(.k) { color: gold; } }
            body .mst-l:has(.m) { color: navy; }`;
        document.head.append(st);
    });
    const out = await page.evaluate(async () => {
        document.querySelector('[data-action="css-count"]').click();
        await new Promise((r) => setTimeout(r, 500));
        return { text: document.querySelector('[data-role="css-count"]').value, copy: !document.querySelector('[data-action="css-copy"]').hidden };
    });
    console.log(out.text.split('\n').map((x) => '    ' + x).join('\n'));
    check('heavy rules counted (body, html in @media, :root, list item)', /무거운 규칙: 5개/.test(out.text));
    check('breeze-rewritten counted', /이미 가볍게 바꿔 둔 규칙: 1개/.test(out.text));
    check('lighter :has counted (nested & body counts as not first part)', /가벼운 :has 규칙: \d+개/.test(out.text));
    check('source named', out.text.includes('스타일 #mst-test-heavy: 무거운 4 / breeze가 바꾼 1'));
    check('verdict: 5 from extensions/theme', out.text.startsWith('테마·확장에서 온 무거운 규칙이 5개') && /테마·확장·사용자 CSS에서 온 것: 5개/.test(out.text));
    check('copy button shown', out.copy);
    check('no page errors', errors.length === 0, errors.slice(0, 2).join(' / '));
    await browser.close();
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
