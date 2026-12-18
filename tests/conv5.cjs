// Connection profile list (connection-list).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv5.cjs
// Adds three test profiles (removed at the end) and fake breeze data.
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

const PROFILES = [
    { id: 'mst-t-a', name: 'MST Alpha', mode: 'cc', exclude: [] },
    { id: 'mst-t-b', name: 'MST Beta', mode: 'cc', exclude: [] },
    { id: 'mst-t-c', name: 'MST Gamma', mode: 'cc', exclude: [] },
];

async function setup(page) {
    await page.evaluate((PROFILES) => {
        const c = SillyTavern.getContext();
        const cm = c.extensionSettings.connectionManager;
        cm.profiles = cm.profiles.filter((p) => !p.id.startsWith('mst-t-'));
        cm.profiles.push(...structuredClone(PROFILES));
        cm.selectedProfile = null;
        const sel = document.getElementById('connection_profiles');
        for (const p of PROFILES) {
            if ([...sel.options].some((o) => o.value === p.id)) continue;
            const o = document.createElement('option');
            o.value = p.id;
            o.textContent = p.name;
            sel.appendChild(o);
        }
        sel.value = '';
        c.extensionSettings.breeze = c.extensionSettings.breeze || {};
        c.extensionSettings.breeze.options = c.extensionSettings.breeze.options || {};
        c.extensionSettings.breeze.options.connection_list = { order: [{ p: 'mst-t-b' }, { s: 'sep1', label: 'Group One' }, { p: 'mst-t-a' }], quick: true, icon: 'fa-bolt' };
        const rec = c.extensionSettings.MyStTheme.modules['connection-list'];
        delete rec.data;
        rec.options.icon = 'fa-plug';
    }, PROFILES);
}

const listText = (page) => page.$$eval('.mst-cl-pop [data-p], .mst-cl-pop [data-s]', (els) =>
    els.map((e) => (e.dataset.s ? `|${e.querySelector('.mst-cl-sep-label').textContent}` : e.querySelector('.mst-cl-name').textContent)).filter((t) => t.startsWith('|') || t.startsWith('MST') || t === '선택 안 함'));

async function dialogInput(page, text) {
    const input = page.locator('dialog[open] .popup-input');
    await input.waitFor({ timeout: 3000 });
    await input.fill(text);
    await page.locator('dialog[open] .popup-button-ok').click();
    await page.waitForTimeout(300);
}

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await setModules(page, {});
    await setup(page);
    const stt = await setModules(page, { 'connection-list': true });
    check('module on', stt[0] === 'on', stt[0]);

    const imp = await page.evaluate(() => {
        const r = SillyTavern.getContext().extensionSettings.MyStTheme.modules['connection-list'];
        return { order: r.data?.order?.length, icon: r.options.icon, btn: document.querySelector('#rightSendForm > #mst-cl-button')?.className ?? '' };
    });
    check('breeze order copied once', imp.order === 3, String(imp.order));
    check('breeze icon copied', imp.icon === 'fa-bolt', imp.icon);
    check('button by the message box', imp.btn.includes('fa-bolt'), imp.btn);

    // open from the message box button
    await page.locator('#mst-cl-button').click();
    await page.waitForSelector('.mst-cl-pop', { timeout: 2000 });
    const order = await listText(page);
    check('list in saved order, new ones at the end', JSON.stringify(order) === JSON.stringify(['선택 안 함', 'MST Beta', '|Group One', 'MST Alpha', 'MST Gamma']), order.join(', '));
    const box = await page.locator('.mst-cl-pop').boundingBox();
    const vp = page.viewportSize();
    check('list inside the screen', box && box.y >= 0 && box.y + box.height <= vp.height + 1 && box.x >= 0 && box.x + box.width <= vp.width + 1, JSON.stringify(box));

    // pick
    await page.locator('.mst-cl-pop .mst-cl-row[data-p="mst-t-a"]').click();
    await page.waitForTimeout(800);
    const picked = await page.evaluate(() => ({ sel: document.getElementById('connection_profiles').value, saved: SillyTavern.getContext().extensionSettings.connectionManager.selectedProfile, open: !!document.querySelector('.mst-cl-pop') }));
    check('pressing a row picks that profile', picked.sel === 'mst-t-a' && picked.saved === 'mst-t-a', JSON.stringify(picked));
    check('list closes after picking', !picked.open);

    // open from the profile box itself (drawer)
    await page.evaluate(() => { const d = document.querySelector('#sys-settings-button .drawer-toggle'); d?.click(); });
    await page.waitForTimeout(700);
    const sel = page.locator('#connection_profiles');
    await sel.scrollIntoViewIfNeeded();
    if (cs.context.hasTouch) await sel.tap(); else await sel.click();
    await page.waitForTimeout(400);
    const fromSel = await page.evaluate(() => ({ pop: !!document.querySelector('.mst-cl-pop'), drawer: document.querySelector('#rm_api_block')?.closest('.drawer-content')?.classList.contains('openDrawer') }));
    check('pressing the profile box opens the list', fromSel.pop, JSON.stringify(fromSel));
    check('drawer stays open', fromSel.drawer !== false, JSON.stringify(fromSel));
    const onMark = await page.locator('.mst-cl-pop .mst-cl-on').getAttribute('data-p').catch(() => null);
    check('current profile is marked', onMark === 'mst-t-a', String(onMark));
    // press inside the list must not close the drawer
    await page.locator('.mst-cl-pop .mst-cl-title').click();
    await page.waitForTimeout(300);
    const still = await page.evaluate(() => document.querySelector('#rm_api_block')?.closest('.drawer-content')?.classList.contains('openDrawer'));
    check('pressing inside the list keeps the drawer', still !== false);

    // edit mode
    await page.locator('.mst-cl-pop [data-act="edit"]').click();
    await page.waitForTimeout(200);
    check('edit mode shows tools', await page.locator('.mst-cl-pop .mst-cl-grip').count() >= 4);

    // rename
    await page.locator('.mst-cl-pop [data-p="mst-t-c"] [data-act="rename"]').click();
    await dialogInput(page, 'MST Gamma Two');
    const renamed = await page.evaluate(() => ({
        name: SillyTavern.getContext().extensionSettings.connectionManager.profiles.find((p) => p.id === 'mst-t-c')?.name,
        opt: [...document.getElementById('connection_profiles').options].find((o) => o.value === 'mst-t-c')?.textContent,
        open: !!document.querySelector('.mst-cl-pop.mst-cl-editing'),
    }));
    check('rename saved to the profile and the box', renamed.name === 'MST Gamma Two' && renamed.opt === 'MST Gamma Two', JSON.stringify(renamed));
    check('list stays open in edit mode after the dialog', renamed.open);

    // copy
    await page.locator('.mst-cl-pop [data-p="mst-t-b"] [data-act="copy"]').click();
    await page.waitForTimeout(400);
    const afterCopy = await listText(page);
    check('copy appears right under the original', afterCopy[0] === 'MST Beta' && afterCopy[1] === 'MST Beta 복사', afterCopy.join(', '));

    // separator add + rename
    await page.locator('.mst-cl-pop [data-act="add-sep"]').click();
    await dialogInput(page, 'Group Two');
    const afterSep = await listText(page);
    check('separator added at the end', afterSep[afterSep.length - 1] === '|Group Two', afterSep.join(', '));

    // drag: Alpha to the top
    const grip = page.locator('.mst-cl-pop [data-p="mst-t-a"] .mst-cl-grip');
    const top = page.locator('.mst-cl-pop [data-p], .mst-cl-pop [data-s]').first();
    const g = await grip.boundingBox();
    const t = await top.boundingBox();
    if (cs.context.hasTouch) {
        // finger drag through pointer events (touch-action: none on the grip)
        const cdp = await context.newCDPSession(page);
        const pt = (x, y) => [{ x, y }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(g.x + g.width / 2, g.y + g.height / 2) });
        for (let i = 1; i <= 8; i++) {
            const y = g.y + g.height / 2 + ((t.y + 4) - (g.y + g.height / 2)) * (i / 8);
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(g.x + g.width / 2, y) });
            await page.waitForTimeout(30);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
        await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
        await page.mouse.down();
        for (let i = 1; i <= 8; i++) await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + ((t.y + 4) - (g.y + g.height / 2)) * (i / 8));
        await page.mouse.up();
    }
    await page.waitForTimeout(300);
    const saved = await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['connection-list'].data.order.map((e) => e.p || `|${e.label}`));
    check('drag moves the row and saves the order', saved[0] === 'mst-t-a', saved.join(', '));

    // delete the copy
    const copyId = await page.evaluate(() => SillyTavern.getContext().extensionSettings.connectionManager.profiles.find((p) => p.name === 'MST Beta 복사')?.id);
    await page.locator(`.mst-cl-pop [data-p="${copyId}"] [data-act="delete"]`).click();
    await page.locator('dialog[open] .popup-button-ok').click();
    await page.waitForTimeout(400);
    const gone = await page.evaluate((id) => ({
        prof: SillyTavern.getContext().extensionSettings.connectionManager.profiles.some((p) => p.id === id),
        opt: [...document.getElementById('connection_profiles').options].some((o) => o.value === id),
    }), copyId);
    check('delete removes the profile and its box entry', !gone.prof && !gone.opt, JSON.stringify(gone));

    // close with a press outside
    await page.mouse.click(5, vp.height / 2);
    await page.waitForTimeout(300);
    check('press outside closes the list', !(await page.locator('.mst-cl-pop').count()));

    if (cs.name === 'phone') await page.screenshot({ path: `${process.env.SHOT_DIR || '/tmp'}/conv5-phone.png` }).catch(() => {});

    // option off: no button
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        c.extensionSettings.MyStTheme.modules['connection-list'].options.button = false;
        const loader = await import(`${BASE}/core/loader.js`);
        await loader.notifyOptionChange?.('connection-list', 'button');
    }, BASE);
    await page.waitForTimeout(200);
    check('button option off removes the button', !(await page.locator('#mst-cl-button').count()));

    // module off: box works as before, nothing left
    await setModules(page, {});
    const off = await page.evaluate(() => ({ btn: !!document.getElementById('mst-cl-button'), pop: !!document.querySelector('.mst-cl-pop') }));
    await sel.click().catch(() => {});
    await page.waitForTimeout(300);
    const off2 = await page.evaluate(() => !!document.querySelector('.mst-cl-pop'));
    check('module off: button gone, box opens no list', !off.btn && !off.pop && !off2);

    // clean up
    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        const cm = c.extensionSettings.connectionManager;
        cm.profiles = cm.profiles.filter((p) => !p.id.startsWith('mst-t-') && !p.name.startsWith('MST '));
        cm.selectedProfile = null;
        c.saveSettingsDebounced();
    });
    await page.waitForTimeout(1500);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
