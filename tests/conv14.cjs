// World info find and replace (wi-replace).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv14.cjs
// Makes a test world info book and deletes it at the end.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';
const BOOK = 'mst-wr-test';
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

// 120 entries so some are past the editor's first page. Entry 115 is on a later page.
function bookData() {
    const entries = {};
    for (let i = 0; i < 120; i++) {
        const special = i === 3 || i === 115;
        entries[i] = {
            uid: i, key: [`key${i}`], keysecondary: [], comment: i === 7 ? '유지 노트 Yuji' : `항목 ${String(i).padStart(2, '0')}`,
            content: special ? `유지는 웃었다. YUJI and yuji. 유지가 돌아봤다.` : `평범한 내용 ${i}`,
            constant: false, selective: true, order: 500 - i, position: 0, disable: false, displayIndex: i,
        };
    }
    return { entries };
}

const fileEntries = (page) => page.evaluate(async (BOOK) => {
    const c = SillyTavern.getContext();
    const r = await fetch('/api/worldinfo/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: BOOK }), cache: 'no-cache' });
    return (await r.json()).entries;
}, BOOK);

async function okPopup(page) {
    await page.waitForSelector('dialog[open] .popup-button-ok', { timeout: 5000 });
    await page.locator('dialog[open] .popup-button-ok').click();
    await page.waitForTimeout(800);
}

async function run(browser, kase) {
    console.log(`\n[${kase.name}]`);
    const context = await browser.newContext(kase.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);

    await page.evaluate(async ({ BOOK, data }) => {
        const c = SillyTavern.getContext();
        await fetch('/api/worldinfo/edit', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: BOOK, data }) });
        await c.updateWorldInfoList();
        delete c.extensionSettings.MyStTheme.modules['wi-replace'].data;
    }, { BOOK, data: bookData() });

    const st = await setModules(page, { 'wi-replace': true });
    check('module on', st[0] === 'on', st[0]);

    // Open the world info drawer and pick the book.
    await page.locator('#WIDrawerIcon').click();
    await page.waitForTimeout(600);
    check('bar hidden with no book picked', await page.$eval('.mst-wr', (e) => e.hidden).catch(() => null) === true);
    await page.evaluate((BOOK) => {
        const sel = document.getElementById('world_editor_select');
        const idx = SillyTavern.getContext().getWorldInfoNames().indexOf(BOOK);
        $(sel).val(String(idx)).trigger('change');
    }, BOOK);
    await page.waitForSelector('#world_popup_entries_list .world_entry', { timeout: 10000 });
    await page.waitForTimeout(1500);
    check('bar above entry list', await page.evaluate(() => {
        const b = document.querySelector('.mst-wr');
        return !!b && !b.hidden && b.nextElementSibling?.id === 'world_popup_entries_list';
    }));

    await page.locator('.mst-wr-bar').click();
    await page.waitForTimeout(300);
    check('bar opens', await page.$eval('.mst-wr', (e) => e.classList.contains('open')), await page.$eval('.mst-wr', (e) => e.className));

    // Count, case-insensitive: entries 3 and 35, "유지" x2 each... count "yuji".
    await page.fill('.mst-wr [data-f="find"]', 'yuji');
    await page.locator('.mst-wr [data-act="count"]').click();
    await page.waitForSelector('.mst-wr-hit', { timeout: 4000 }).catch(() => {}); // the first count reads the file
    const hits = await page.$$eval('.mst-wr-hit', (l) => l.map((e) => [e.dataset.uid, e.querySelector('b').textContent]));
    check('count ignores case: 2 entries x 2', JSON.stringify(hits) === JSON.stringify([['3', '2'], ['115', '2']]), JSON.stringify(hits));

    await page.locator('.mst-wr [data-f="case"]').check();
    await page.locator('.mst-wr [data-act="count"]').click();
    await page.waitForTimeout(400);
    const hits2 = await page.$$eval('.mst-wr-hit', (l) => l.map((e) => [e.dataset.uid, e.querySelector('b').textContent]));
    check('case sensitive: 1 each', JSON.stringify(hits2) === JSON.stringify([['3', '1'], ['115', '1']]), JSON.stringify(hits2));
    await page.locator('.mst-wr [data-f="case"]').uncheck();

    // Korean word, with names.
    await page.fill('.mst-wr [data-f="find"]', '유지');
    await page.locator('.mst-wr [data-f="names"]').check();
    await page.locator('.mst-wr [data-act="count"]').click();
    await page.waitForTimeout(400);
    const hits3 = await page.$$eval('.mst-wr-hit', (l) => l.map((e) => e.dataset.uid));
    check('names included: entry 7 counted', JSON.stringify(hits3) === JSON.stringify(['3', '7', '115']), JSON.stringify(hits3));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/wr-${kase.name}-count.png` });

    // Open a hit on a later page.
    const onPage = await page.$('#world_popup_entries_list .world_entry[uid="115"]');
    await page.locator('.mst-wr-hit[data-uid="115"]').click();
    await page.waitForSelector('#world_popup_entries_list .world_entry[uid="115"]', { timeout: 5000 }).catch(() => null);
    await page.waitForTimeout(800);
    check('hit opens entry 115', await page.evaluate(() => {
        const el = document.querySelector('#world_popup_entries_list .world_entry[uid="115"]');
        const body = el?.querySelector('.inline-drawer-content');
        return !!body && getComputedStyle(body).display !== 'none';
    }), onPage ? 'was on page' : 'was on another page');

    // Replace all.
    await page.fill('.mst-wr [data-f="repl"]', '이타도리');
    await page.locator('.mst-wr [data-act="replace"]').click();
    await okPopup(page);
    let f = await fileEntries(page);
    check('file: content replaced', f[3].content === '이타도리는 웃었다. YUJI and yuji. 이타도리가 돌아봤다.', f[3].content);
    check('file: name replaced', f[7].comment === '이타도리 노트 Yuji', f[7].comment);
    check('file: others untouched', f[4].content === '평범한 내용 4' && f[8].comment === '항목 08');
    check('the list is not left empty', await page.$$eval('#world_popup_entries_list .world_entry', (l) => l.length) > 1);
    await page.evaluate(() => { const b = document.getElementById('world_info_search'); b.value = '이타도리'; b.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.querySelector('#world_popup_entries_list .world_entry[uid="115"] .inline-drawer-toggle').click()); // its boxes are made when it opens
    await page.waitForTimeout(700);
    check('screen: open entry text updated', await page.$eval('#world_popup_entries_list .world_entry[uid="115"] textarea[name="content"]', (e) => e.value).catch(() => '') === f[115].content);
    await page.evaluate(() => { const b = document.getElementById('world_info_search'); b.value = ''; b.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(800);
    check('undo button shown', await page.$eval('.mst-wr [data-act="undo"]', (e) => !e.hidden));

    // Undo.
    await page.locator('.mst-wr [data-act="undo"]').click();
    await page.waitForTimeout(800);
    f = await fileEntries(page);
    check('undo: back to original', f[3].content === '유지는 웃었다. YUJI and yuji. 유지가 돌아봤다.' && f[7].comment === '유지 노트 Yuji');
    check('undo button gone', await page.$eval('.mst-wr [data-act="undo"]', (e) => e.hidden));

    // Cancel keeps the file.
    await page.locator('.mst-wr [data-act="replace"]').click();
    await page.waitForSelector('dialog[open] .popup-button-cancel', { timeout: 5000 });
    await page.locator('dialog[open] .popup-button-cancel').click();
    await page.waitForTimeout(600);
    f = await fileEntries(page);
    check('cancel changes nothing', f[3].content.startsWith('유지는'));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/wr-${kase.name}-after.png` });

    // Off removes the bar.
    await setModules(page, { 'wi-replace': false });
    check('off removes bar', (await page.$('.mst-wr')) === null);

    await page.evaluate(async (BOOK) => {
        const c = SillyTavern.getContext();
        $('#world_editor_select').val('').trigger('change');
        await fetch('/api/worldinfo/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: BOOK }) });
        await c.updateWorldInfoList();
        delete c.extensionSettings.MyStTheme.modules['wi-replace'].data;
        c.saveSettingsDebounced();
    }, BOOK);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    for (const k of CASES) await run(browser, k);
    await browser.close();
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})();
