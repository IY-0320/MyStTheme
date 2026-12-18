// Wand drawer (wand-drawer).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv9.cjs
// Adds two test rows to the wand menu (gone on reload) and fakes breeze's drawer data.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
    { name: 'phone', context: require('./device.cjs').S22U },
];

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

const D = (page, fn, arg) => page.evaluate(async ({ src, arg, BASE }) => {
    const m = await import(`${BASE}/modules/wand-drawer/model.js`);
    const menu = await import(`${BASE}/modules/wand-drawer/menu.js`);
    // eslint-disable-next-line no-new-func
    return new Function('M', 'menu', 'arg', `return (${src})(M, menu, arg)`)(m, menu, arg);
}, { src: fn.toString(), arg, BASE });

async function boot(page) {
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
}

const labels = (page) => page.$$eval('.mst-wd-grid > .mst-wd-app', (els) => els.map((e) => e.querySelector('.mst-wd-label').textContent));
const keys = (page) => page.$$eval('.mst-wd-grid > .mst-wd-app', (els) => els.map((e) => e.dataset.key));

async function drag(page, cs, context, from, to, fx = 0.5) {
    const a = await from.boundingBox();
    const b = await to.boundingBox();
    const p = { x: a.x + a.width / 2, y: a.y + Math.min(30, a.height / 3) };
    const q = { x: b.x + b.width * fx, y: b.y + Math.min(30, b.height / 3) };
    if (cs.name === 'phone') {
        const client = await context.newCDPSession(page);
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
        await page.waitForTimeout(400);
        for (let i = 1; i <= 8; i++) {
            await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x + (q.x - p.x) * i / 8, y: p.y + (q.y - p.y) * i / 8 }] });
            await page.waitForTimeout(30);
        }
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        for (let i = 1; i <= 10; i++) await page.mouse.move(p.x + (q.x - p.x) * i / 10, p.y + (q.y - p.y) * i / 10);
        await page.mouse.up();
    }
    await page.waitForTimeout(300);
}

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const touch = cs.name === 'phone';
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    const press = (loc) => (touch ? loc.tap() : loc.click());
    await boot(page);
    await setModules(page, {});
    // two rows of our own, counted when pressed
    await page.evaluate(() => {
        const menu = document.getElementById('extensionsMenu');
        window.__mstPressed = [];
        for (const [id, name, icon] of [['mst_test_a', 'MST 시험 A', 'flask'], ['mst_test_b', 'MST 시험 B', 'dice']]) {
            const row = document.createElement('div');
            row.id = id;
            row.className = 'list-group-item flex-container flexGap5';
            row.innerHTML = `<div class="fa-solid fa-${icon} extensionsMenuExtensionButton"></div><span>${name}</span>`;
            row.addEventListener('click', () => window.__mstPressed.push(id));
            menu.appendChild(row);
        }
        document.getElementById('extensionsMenuButton').style.display = 'flex';
    });
    const all = await D(page, (M, menu) => menu.readMenu().map((i) => i.key));
    check('menu rows read', all.includes('mst_test_a') && all.includes('mst_test_b') && all.length >= 3, all.join(', '));
    const others = all.filter((k) => !k.startsWith('mst_test'));
    // breeze's drawer data: B first, a folder with A and one more, a renamed row, a hidden row
    await page.evaluate(({ others }) => {
        const c = SillyTavern.getContext();
        const rec = c.extensionSettings.MyStTheme.modules['wand-drawer'];
        if (rec) delete rec.data;
        c.extensionSettings.breeze ??= {};
        c.extensionSettings.breeze.options ??= {};
        c.extensionSettings.breeze.options.wand_window = {
            look: 'a', tone: 'c3', clear: null, blur: 4, icon: 48, font: 10.5, pinned: false,
            order: ['mst_test_b', 'folder:f1', ...others.slice(1)],
            folders: [{ id: 'f1', name: '시험 폴더', items: ['mst_test_a', others[0]] }],
            names: { mst_test_b: '이름 바꾼 B' }, hidden: others.slice(1, 2), icons: {}, dock: { on: false, items: [], meta: {} },
        };
    }, { others });
    const st = await setModules(page, { 'wand-drawer': true });
    check('module loads', st[0] === 'on', st[0]);

    // open
    await press(page.locator('#extensionsMenuButton'));
    await page.waitForSelector('.mst-wd.mst-wd-show', { timeout: 3000 });
    await page.waitForTimeout(200);
    check('SillyTavern list stays hidden', await page.$eval('#extensionsMenu', (e) => getComputedStyle(e).display === 'none'));
    const box = await page.evaluate(() => {
        const r = document.querySelector('.mst-wd').getBoundingClientRect();
        return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight };
    });
    check('window inside the screen', box.l >= -1 && box.t >= -1 && box.r <= box.vw + 1 && box.b <= box.vh + 1, JSON.stringify(box));
    const ks = await keys(page);
    const ls = await labels(page);
    check('breeze order copied', ks[0] === 'mst_test_b' && ks[1] === 'folder:f1', ks.slice(0, 3).join(', '));
    check('breeze name copied', ls[0] === '이름 바꾼 B', ls[0]);
    check('breeze hidden copied', !ks.includes(others[1]));
    check('folder tile with minis', (await page.locator('.mst-wd-folder .mst-wd-mini').count()) === 2);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/wd-${cs.name}-open.png` });

    // press an icon: the row is clicked and the window closes
    await press(page.locator('.mst-wd-app[data-key="mst_test_b"]'));
    await page.waitForTimeout(300);
    check('icon presses the row', (await page.evaluate(() => window.__mstPressed)).join() === 'mst_test_b');
    check('window closes after a press', await page.locator('.mst-wd').count() === 0);

    // folder
    await press(page.locator('#extensionsMenuButton'));
    await page.waitForSelector('.mst-wd.mst-wd-show');
    await press(page.locator('.mst-wd-folder'));
    await page.waitForTimeout(200);
    check('folder opens', (await keys(page)).includes('mst_test_a') && await page.locator('.mst-wd-fbar').count() === 1);
    await press(page.locator('.mst-wd-app[data-key="mst_test_a"]'));
    await page.waitForTimeout(300);
    check('icon in a folder presses its row', (await page.evaluate(() => window.__mstPressed)).at(-1) === 'mst_test_a');

    // pin: stays open after a press and an outside press
    await press(page.locator('#extensionsMenuButton'));
    await page.waitForSelector('.mst-wd.mst-wd-show');
    await press(page.locator('.mst-wd [data-act="pin"]'));
    await press(page.locator('.mst-wd-app[data-key="mst_test_b"]'));
    await page.waitForTimeout(200);
    await page.mouse.click(5, 300);
    await page.waitForTimeout(200);
    check('pinned window stays open', await page.locator('.mst-wd').count() === 1);
    await press(page.locator('.mst-wd [data-act="pin"]'));
    await page.mouse.click(box.vw - 20, 300);
    await page.waitForTimeout(200);
    check('outside press closes it', await page.locator('.mst-wd').count() === 0);

    // editing
    await press(page.locator('#extensionsMenuButton'));
    await page.waitForSelector('.mst-wd.mst-wd-show');
    await press(page.locator('.mst-wd [data-act="edit"]'));
    await page.waitForSelector('.mst-wd-editing .mst-wd-panel .mst-wd-tabs', { timeout: 3000 });
    check('edit mode with panel', await page.locator('.mst-wd-editing .mst-wd-x >> visible=true').count() > 0);
    const boxE = await page.evaluate(() => {
        const r = document.querySelector('.mst-wd').getBoundingClientRect();
        return r.top >= -1 && r.bottom <= innerHeight + 1;
    });
    check('edit window inside the screen', boxE);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/wd-${cs.name}-edit.png` });
    // look: multi colors, a slider
    await press(page.locator('.mst-wd [data-field="tone"][data-val="multi"]'));
    check('multi color', await page.locator('.mst-wd.mst-wd-multi').count() === 1);
    await press(page.locator('.mst-wd [data-act="tab"][data-val="size"]'));
    await page.locator('.mst-wd [data-range="icon"]').fill('60');
    await page.waitForTimeout(100);
    check('icon size slider', (await page.$eval('.mst-wd', (e) => e.style.getPropertyValue('--wd-icon'))) === '60px' && await D(page, (M) => M.D().icon) === 60);
    // hide and unhide
    await press(page.locator('.mst-wd-app[data-key="mst_test_b"] [data-x]'));
    await page.waitForTimeout(150);
    check('hide with −', !(await keys(page)).includes('mst_test_b') && await D(page, (M) => M.D().hidden.includes('mst_test_b')));
    await press(page.locator('.mst-wd [data-act="tab"][data-val="hidden"]'));
    await press(page.locator('.mst-wd [data-act="unhide"][data-key="mst_test_b"]'));
    await page.waitForTimeout(150);
    check('unhide from the list', (await keys(page)).includes('mst_test_b'));
    // rename and icon
    await press(page.locator('.mst-wd-app[data-key="mst_test_b"]'));
    await page.waitForSelector('.mst-wd-editor');
    await page.fill('.mst-wd [data-field="name"]', '새 이름');
    await page.waitForTimeout(150);
    check('rename', (await page.$eval('.mst-wd-app[data-key="mst_test_b"] .mst-wd-label', (e) => e.textContent)) === '새 이름' && await D(page, (M) => M.D().names.mst_test_b) === '새 이름');
    await press(page.locator('.mst-wd [data-act="fa"][data-val="heart"]'));
    await page.waitForTimeout(150);
    check('pick an icon', await page.locator('.mst-wd-app[data-key="mst_test_b"] .fa-heart').count() === 1);
    // dock
    await page.locator('.mst-wd [data-check="indock"]').check();
    await page.waitForTimeout(200);
    check('dock shows the icon', await page.locator('#mst-wd-dock .mst-wd-dapp[data-key="mst_test_b"]').count() === 1);

    // drag: reorder, then make a folder
    const firstOther = (await keys(page)).find((k) => !k.startsWith('mst_test') && !k.startsWith('folder:'));
    const before = await keys(page);
    await drag(page, cs, context, page.locator('.mst-wd-app[data-key="mst_test_b"]'), page.locator(`.mst-wd-app[data-key="${firstOther}"]`), 0.9);
    const after = await keys(page);
    check(touch ? 'hold and drag to reorder' : 'drag to reorder', after.indexOf('mst_test_b') === after.indexOf(firstOther) + 1 && before.join() !== after.join(), after.slice(0, 5).join(', '));
    await drag(page, cs, context, page.locator('.mst-wd-app[data-key="mst_test_b"]'), page.locator(`.mst-wd-app[data-key="${firstOther}"]`), 0.5);
    const folders = await D(page, (M) => M.D().folders.map((f) => f.items.join('+')));
    check('drop on an icon makes a folder', folders.some((f) => f.includes('mst_test_b') && f.includes(firstOther)), folders.join(' | '));
    check('no ghost left', await page.locator('.mst-wd-ghost').count() === 0);

    // done, then the dock presses the row
    await press(page.locator('.mst-wd [data-act="edit"]'));
    check('done leaves edit mode', await page.locator('.mst-wd-editing').count() === 0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    check('Escape closes', await page.locator('.mst-wd').count() === 0);
    await press(page.locator('#mst-wd-dock .mst-wd-dapp[data-key="mst_test_b"]'));
    await page.waitForTimeout(200);
    check('dock icon presses the row', (await page.evaluate(() => window.__mstPressed)).at(-1) === 'mst_test_b');
    const dockIn = await page.evaluate(() => {
        const r = document.getElementById('mst-wd-dock').getBoundingClientRect();
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
    });
    check('dock inside the screen', dockIn);

    // module off: SillyTavern's own list again
    await setModules(page, {});
    await page.waitForTimeout(300);
    check('module off: nothing left', await page.locator('.mst-wd, #mst-wd-dock').count() === 0 && !(await page.evaluate(() => document.documentElement.classList.contains('mst-wd-on'))));
    await press(page.locator('#extensionsMenuButton'));
    await page.waitForTimeout(600);
    check('wand list opens again', await page.$eval('#extensionsMenu', (e) => getComputedStyle(e).display !== 'none'));
    check('no page errors', errors.length === 0, errors.join(' | '));

    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        delete c.extensionSettings.MyStTheme.modules['wand-drawer'].data;
        delete c.extensionSettings.breeze?.options?.wand_window;
        c.saveSettingsDebounced();
    });
    await page.waitForTimeout(800);
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
