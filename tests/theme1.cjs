// Dreamcore theme stage 1 (dream-theme) + shared tokens.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme1.cjs
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';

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

const setOption = (page, key, value) => page.evaluate(async ({ key, value, BASE }) => {
    const c = SillyTavern.getContext();
    c.extensionSettings.MyStTheme.modules['dream-theme'].options[key] = value;
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.notifyOptionChange('dream-theme', key);
}, { key, value, BASE });

const look = (page) => page.evaluate(() => {
    const css = (el, p) => (el ? getComputedStyle(el).getPropertyValue(p).trim() : null);
    const root = document.documentElement;
    return {
        cls: root.className,
        text: css(document.body, 'color'),
        token: getComputedStyle(root).getPropertyValue('--mst-text').trim(),
        stBody: getComputedStyle(root).getPropertyValue('--SmartThemeBodyColor').trim(),
        font: css(document.body, 'font-family'),
        bg1: css(document.getElementById('bg1'), 'background-image'),
        scene: !!document.getElementById('mst-dream-scene'),
        sceneBox: document.getElementById('mst-dream-scene')?.getBoundingClientRect().toJSON(),
        floorShown: css(document.querySelector('.mst-dream-floor'), 'display'),
        sendBlur: css(document.getElementById('send_form'), 'backdrop-filter'),
        sendBg: css(document.getElementById('send_form'), 'background-color'),
        fontLink: !!document.querySelector('link[data-mst-module="dream-theme"]'),
        touch: css(document.body, 'touch-action'),
    };
});

async function run(browser, kase) {
    console.log(`\n[${kase.name}]`);
    const context = await browser.newContext(kase.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);

    await setModules(page, {});
    const before = await look(page);
    check('off: no theme class', !before.cls.includes('mst-dream'));
    check('off: token follows SillyTavern body color', before.token !== '' && before.text !== 'rgb(58, 69, 96)', `${before.token} / ${before.text}`);
    if (SHOTS && kase.phone) await page.screenshot({ path: `${SHOTS}/t1-${kase.name}-off.png` });

    const st = await setModules(page, { 'dream-theme': true });
    if (!kase.phone) {
        check('pc / tablet: theme does not run by default', st[0] !== 'on', st[0]);
        await context.close();
        return;
    }
    check('phone: module on', st[0] === 'on', st[0]);
    await page.waitForTimeout(800);
    const on = await look(page);
    check('html class', on.cls.includes('mst-dream'));
    check('text color is the theme navy', on.text === 'rgb(58, 69, 96)', on.text);
    check('SillyTavern color variable switched', /3a4560/i.test(on.stBody), on.stBody);
    check('token follows the theme', /3a4560/i.test(on.token) || on.token.includes('SmartThemeBodyColor'), on.token);
    check('font Gowun Dodum first', /^"?Gowun Dodum/.test(on.font), on.font);
    check('font link added', on.fontLink);
    check('sky drawn on #bg1', on.bg1.includes('linear-gradient'), on.bg1.slice(0, 60));
    check('scene layer exists', on.scene);
    const vw = await page.evaluate(() => [innerWidth, innerHeight]);
    check('scene covers the screen', on.sceneBox && Math.abs(on.sceneBox.width - vw[0]) < 2 && Math.abs(on.sceneBox.height - vw[1]) < 2 && on.sceneBox.top === 0, JSON.stringify(on.sceneBox));
    check('no blur behind the input bar', on.sendBlur === 'none', on.sendBlur);
    check('touch: manipulation', on.touch === 'manipulation', on.touch);
    const covered = await page.evaluate(() => {
        const el = document.elementFromPoint(innerWidth / 2, innerHeight - 20);
        return el?.closest('#mst-dream-scene') ? 'scene' : el?.id || el?.className || 'none';
    });
    check('scene does not catch taps', covered !== 'scene', covered);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t1-${kase.name}-on.png` });

    // open a chat with the sample character to see messages on the background
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const i = c.characters.findIndex((x) => x.name === 'Seraphina');
        if (i >= 0) await c.selectCharacterById?.(i);
    });
    await page.waitForTimeout(1500);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t1-${kase.name}-chat.png` });

    // a drawer and a popup
    await page.locator('#ai-config-button .drawer-toggle').click().catch(() => {});
    await page.waitForTimeout(1500);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t1-${kase.name}-drawer.png` });
    await page.locator('#ai-config-button .drawer-toggle').click().catch(() => {});
    await page.waitForTimeout(500);
    await page.evaluate(() => { SillyTavern.getContext().callGenericPopup('드림코어 팝업 시험', 1); });
    await page.waitForTimeout(600);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t1-${kase.name}-popup.png` });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);

    // options
    await setOption(page, 'background', 'st');
    await page.waitForTimeout(300);
    let o = await look(page);
    check('option: SillyTavern background keeps its picture', o.cls.includes('mst-dream-stbg') && !o.bg1.includes('linear-gradient(180deg'), o.bg1.slice(0, 60));
    check('option: scene drawings hidden with ST background', o.floorShown === 'none', o.floorShown);
    await setOption(page, 'background', 'sky');
    await setOption(page, 'scene', false);
    await page.waitForTimeout(300);
    o = await look(page);
    check('option: scene off hides drawings', o.floorShown === 'none' && o.bg1.includes('linear-gradient'));
    await setOption(page, 'scene', true);
    await setOption(page, 'motionMode', 'gentle');
    o = await look(page);
    check('motion: "now and then"', o.cls.includes('mst-dream-gentle') && !o.cls.includes('mst-dream-still'));
    await setOption(page, 'motionMode', 'still');
    o = await look(page);
    check('option: still', o.cls.includes('mst-dream-still') && !o.cls.includes('mst-dream-gentle'));
    await setOption(page, 'motionMode', 'live');
    o = await look(page);
    check('option: always moving', !o.cls.includes('mst-dream-still') && !o.cls.includes('mst-dream-gentle'));
    await setOption(page, 'motionMode', 'gentle');

    // off again: everything back
    await setModules(page, {});
    await page.waitForTimeout(500);
    const after = await look(page);
    check('off again: class gone', !after.cls.includes('mst-dream'), after.cls);
    check('off again: scene gone', !after.scene);
    check('off again: font link gone', !after.fontLink);
    check('off again: colors back', after.text === before.text && after.stBody === before.stBody, `${after.text} ${after.stBody}`);
    check('off again: background back', after.bg1 === before.bg1);
    check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300));
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    await run(browser, { name: 'phone', phone: true, context: require('./device.cjs').S22U });
    await run(browser, { name: 'desktop', phone: false, context: { viewport: { width: 1300, height: 850 } } });
    await run(browser, { name: 'ipad', phone: false, context: devices['iPad Pro 11'] });
    await browser.close();
    console.log(failed ? `\n${failed} failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
