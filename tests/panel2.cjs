// 0.1.96: MST settings open in their own window from a strip in the extensions drawer: tabs 편의 / 최적화 /
// 테마 / 도구, a search over every module, closing with ×, the shade or Escape.
const { chromium } = require('playwright');
const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};
const visibleRows = (page) => page.evaluate(() => [...document.querySelectorAll('#mst-settings .mst-module')].filter((m) => m.getClientRects().length).map((m) => m.dataset.moduleRow));

(async () => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext(require('./device.cjs').S22U);
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e)));
        await page.goto(ST_URL);
        await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
        await page.waitForTimeout(2000);

        const where = await page.evaluate(() => ({
            entryInDrawer: !!document.querySelector('#extensions_settings2 #mst-entry, #extensions_settings #mst-entry'),
            winOnBody: document.getElementById('mst-settings')?.parentElement === document.body,
            hidden: document.getElementById('mst-settings').hidden,
            listInDrawer: !!document.querySelector('#mst-entry .mst-module'),
        }));
        check('drawer holds only the strip; the window waits on <body>, closed', where.entryInDrawer && where.winOnBody && where.hidden && !where.listInDrawer, JSON.stringify(where));

        await page.evaluate(() => {
            const t = document.querySelector('#extensions-settings-button .drawer-toggle');
            if (t && !document.querySelector('#rm_extensions_block')?.classList.contains('openDrawer')) t.click();
        });
        await page.waitForTimeout(600);
        await page.locator('#mst-entry .mst-entry-head').click();
        await page.waitForTimeout(300);
        const box = await page.evaluate(() => { const r = document.getElementById('mst-settings').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight].map(Math.round); });
        check('the strip opens the window, inside the screen', box[0] >= 0 && box[1] >= 0 && box[2] <= box[4] && box[3] <= box[5] && box[3] - box[1] > 300, JSON.stringify(box));

        const conv = await visibleRows(page);
        await page.click('#mst-settings .mst-tab[data-tab="speed"]');
        const speed = await visibleRows(page);
        await page.click('#mst-settings .mst-tab[data-tab="look"]');
        const look = await visibleRows(page);
        await page.click('#mst-settings .mst-tab[data-tab="tools"]');
        const tools = await visibleRows(page);
        const toolsBox = await page.evaluate(() => !!document.querySelector('#mst-settings .mst-tools-tab').getClientRects().length);
        check('tabs: one group at a time', conv.length > 3 && speed.length > 3 && look.join() === 'dream-theme' && tools.join() === 'device-badge' && !conv.includes('dream-theme') && toolsBox, JSON.stringify([conv.length, speed.length, look, tools, toolsBox]));

        await page.fill('#mst-settings [data-role="search"]', '번역');
        await page.waitForTimeout(150);
        const found = await visibleRows(page);
        check('search: matches from every tab', found.includes('dream-theme') && found.length >= 2 && found.length < conv.length, JSON.stringify(found));
        await page.fill('#mst-settings [data-role="search"]', 'zzzz없는말');
        await page.waitForTimeout(150);
        const none = await page.evaluate(() => [document.querySelector('#mst-settings [data-role="search-empty"]').hidden, [...document.querySelectorAll('#mst-settings .mst-module')].filter((m) => m.getClientRects().length).length]);
        check('search: nothing found says so', none[0] === false && none[1] === 0, JSON.stringify(none));
        await page.fill('#mst-settings [data-role="search"]', '');
        await page.waitForTimeout(150);
        check('search cleared: back to the tab', (await visibleRows(page)).join() === 'device-badge');

        check('pressing in the window leaves the extensions drawer open', await page.evaluate(() => document.querySelector('#rm_extensions_block').classList.contains('openDrawer')));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
        check('Escape closes', await page.evaluate(() => document.getElementById('mst-settings').hidden && document.getElementById('mst-win-shade').hidden));
        await page.locator('#mst-entry .mst-entry-head').click();
        await page.waitForTimeout(200);
        await page.click('#mst-settings [data-action="close"]');
        check('× closes', await page.evaluate(() => document.getElementById('mst-settings').hidden));
        await page.locator('#mst-entry .mst-entry-head').click();
        await page.waitForTimeout(200);
        await page.mouse.click(3, 3);
        await page.waitForTimeout(150);
        check('a tap outside closes', await page.evaluate(() => document.getElementById('mst-settings').hidden));
        check('no page errors', errors.length === 0, errors.join(' | '));
        await ctx.close();
    } finally {
        await browser.close();
    }
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})();
