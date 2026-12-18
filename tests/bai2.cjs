// BaiBai parts 0.1.59: Custom CSS editor (CodeMirror) with the text kept out of the #customCSS box. Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/bai2.cjs
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOT_DIR = process.env.SHOT_DIR || '.';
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
    console.log('\n[phone]');
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2000);
    const START = '/* mst test */\n.mst-css-probe { color: rgb(1, 2, 3); }\n';
    const orig = await page.evaluate(async ({ BASE, START }) => {
        const c = SillyTavern.getContext();
        const before = c.powerUserSettings.custom_css;
        jQuery('#customCSS').val(START).trigger('input');
        const mods = c.extensionSettings.MyStTheme.modules;
        for (const rec of Object.values(mods)) rec.enabled = false;
        mods['css-editor'].enabled = true;
        mods['css-editor'].options = {};
        await (await import(`${BASE}/core/loader.js`)).syncModules();
        return before;
    }, { BASE, START });

    const st = await page.evaluate(() => ({
        native: Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').get.call(document.getElementById('customCSS')),
        val: jQuery('#customCSS').val(),
        cm: !!document.querySelector('.mst-css-cm .cm-editor'),
    }));
    check('the box itself holds no text', st.native === '', String(st.native.length));
    check('SillyTavern still reads the text', st.val.includes('mst-css-probe'));
    check('editor waits until the block is seen', !st.cm);

    // open User Settings and bring the block into view
    await page.evaluate(() => document.querySelector('#user-settings-button .drawer-toggle')?.click());
    await page.waitForTimeout(800);
    await page.evaluate(() => document.getElementById('customCSS')?.scrollIntoView({ block: 'center' }));
    await page.waitForSelector('.mst-css-cm .cm-editor', { timeout: 10000 }).catch(() => {});
    const shown = await page.evaluate(() => ({
        cm: !!document.querySelector('.mst-css-cm .cm-editor'),
        text: document.querySelector('.mst-css-cm .cm-content')?.textContent || '',
        boxHidden: getComputedStyle(document.getElementById('customCSS')).display === 'none',
        lines: document.querySelectorAll('.mst-css-cm .cm-gutterElement').length,
    }));
    check('editor shows with the text and line numbers', shown.cm && shown.text.includes('mst-css-probe') && shown.lines > 1, JSON.stringify(shown).slice(0, 120));
    check('plain box hidden', shown.boxHidden);
    await page.screenshot({ path: `${SHOT_DIR}/bai2-editor.png` });

    // typing does not apply until the editor is left
    await page.click('.mst-css-cm .cm-content');
    await page.keyboard.press('Control+End');
    await page.keyboard.type('.mst-css-probe2 { color: rgb(4, 5, 6); }');
    await page.waitForTimeout(400);
    const mid = await page.evaluate(() => document.getElementById('custom-style')?.innerHTML.includes('mst-css-probe2'));
    check('not applied while typing', !mid);
    await page.evaluate(() => document.activeElement?.blur());
    await page.waitForTimeout(400);
    const applied = await page.evaluate(() => ({
        style: document.getElementById('custom-style')?.innerHTML.includes('mst-css-probe2'),
        saved: SillyTavern.getContext().powerUserSettings.custom_css.includes('mst-css-probe2'),
    }));
    check('applied and saved when the editor is left', applied.style && applied.saved, JSON.stringify(applied));

    // a theme switch writes the box: the editor follows
    await page.evaluate(() => jQuery('#customCSS').val('.mst-theme-x { color: red; }'));
    const follow = await page.evaluate(() => document.querySelector('.mst-css-cm .cm-content')?.textContent || '');
    check('editor follows a theme switch', follow.includes('mst-theme-x'), follow.slice(0, 60));

    // the big editor button still works
    await page.evaluate(() => jQuery('#customCSS').val(SillyTavern.getContext().powerUserSettings.custom_css));

    // off: text back in the box
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        c.extensionSettings.MyStTheme.modules['css-editor'].enabled = false;
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, BASE);
    const off = await page.evaluate(() => {
        const b = document.getElementById('customCSS');
        return { own: Object.prototype.hasOwnProperty.call(b, 'value'), text: b.value, shown: getComputedStyle(b).display !== 'none', cm: !!document.querySelector('.mst-css-cm') };
    });
    check('off: box has the text again and is shown', !off.own && off.text.includes('mst-css-probe2') && off.shown && !off.cm, JSON.stringify({ ...off, text: off.text.length }));

    await page.evaluate((orig) => jQuery('#customCSS').val(orig).trigger('input'), orig);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})();
