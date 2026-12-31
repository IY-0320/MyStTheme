// The pill menu holds what the person chose (option skyMenu; user 2026-12-31): the pen above the pills opens the
// page in MST's settings, things go in, out and change places there, tools of extensions can be put in, and a
// broken or empty saved list never locks anyone out.
const { boot } = require('./sky-kit.cjs');

(async () => {
    const t = await boot('menu');
    const { page, check, shot } = t;
    await t.openChat();
    await page.waitForTimeout(1200);
    const open = async () => { await page.locator('#mst-sk-menu').tap(); await page.waitForTimeout(300); };
    const names = () => page.evaluate(() => [...document.querySelectorAll('#mst-sk-pills [data-go]')].map((b) => b.dataset.go).join());
    const saved = () => page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].options.skyMenu?.list?.map((x) => x.key ?? x).join() ?? null);
    const press = (sel) => page.evaluate((s) => document.querySelector(`#mst-settings ${s}`).click(), sel);
    const fits = () => page.evaluate(() => { const f = document.getElementById('send_form').getBoundingClientRect().top; const l = document.querySelector('#mst-sk-pills .mst-sk-list').getBoundingClientRect(); return l.top >= 0 && l.bottom <= f && l.left >= 0 && l.right <= innerWidth && [...document.querySelectorAll('#mst-sk-pills [data-go]')].every((b) => b.scrollWidth <= b.clientWidth + 1); });

    await open();
    const first = 'lobby,library,preset,quick,again,tools,settings,persona';
    check('at first the same eight as before', await names() === first, await names());
    await shot('first');
    await page.locator('#mst-sk-pills [data-choose]').tap();
    await page.waitForTimeout(1300);
    check('the pen opens the page for choosing', await page.evaluate(() => { const s = document.getElementById('mst-settings'); return !s.hidden && s.querySelector('.mst-sk-pick h3')?.textContent === '메뉴 버튼' && document.getElementById('mst-sk-pills').hidden; }));
    await shot('page');
    const low = await t.words('#mst-settings .mst-sk-pick');
    check('its words read well', !low.length, JSON.stringify(low));
    check('nothing is offered twice', await page.evaluate(() => { const n = [...document.querySelectorAll('#mst-settings .mst-sk-putadd')].map((b) => b.dataset.add); return new Set(n).size === n.length && !n.includes('st:option_close_chat') && !n.includes('drawer:persona-management-button') && n.includes('drawer:WI-SP-button') && n.some((x) => x.startsWith('wand:')); }));

    await press('[data-out="4"]');
    check('one goes out', await saved() === first.replace('again,', ''), await saved());
    await press('[data-down="0"]');
    check('one changes its place', (await saved()).startsWith('library,lobby'), await saved());
    await page.fill('#mst-settings .mst-sk-find input', '로어북');
    await page.waitForTimeout(200);
    await press('.mst-sk-putadd');
    await page.fill('#mst-settings .mst-sk-find input', '');
    const wand = await page.evaluate(() => { const b = document.querySelector('#mst-settings [data-add^="wand:"]'); b.click(); return b.dataset.add; });
    await press('[data-add="mst"]');
    check('others go in at the end', (await saved()).endsWith(`drawer:WI-SP-button,${wand},mst`), await saved());
    await page.evaluate(() => document.querySelector('#mst-settings [data-action="close"]').click());
    await page.waitForTimeout(500);

    await open();
    check('the menu shows the choice at once', await names() === await saved(), await names());
    check('it stays over the input and on the screen', await fits());
    await shot('own');
    await page.locator('#mst-sk-pills [data-go="drawer:WI-SP-button"]').tap();
    await page.waitForTimeout(1200);
    check('a window put in opens', await page.evaluate(() => !!document.querySelector('#WI-SP-button > .drawer-content.openDrawer')));
    await page.evaluate(() => document.querySelectorAll('.drawer-content.openDrawer .mst-dx-b').forEach((b) => b.click()));
    await page.waitForTimeout(700);
    await open();
    await page.locator('#mst-sk-pills [data-go="mst"]').tap();
    await page.waitForTimeout(700);
    check("MST's settings open", await page.evaluate(() => !document.getElementById('mst-settings').hidden));
    await page.evaluate(() => document.querySelector('#mst-settings [data-action="close"]').click());

    // long and unknown names, many of them, nothing at all, rubbish
    const long = { key: 'wand:not-there', label: '아주 아주 아주 길어서 한 줄에 다 안 들어가는 확장 기능 이름', fa: 'fa-solid fa-ghost' };
    await t.option('skyMenu', { list: [long, 'lobby'] });
    await open();
    check('a long name stays inside its pill', await fits());
    await shot('long');
    await page.locator('#mst-sk-pills [data-go="wand:not-there"]').tap();
    await page.waitForTimeout(500);
    check('something that is gone says so', await page.evaluate(() => /지금은 쓸 수 없는/.test(document.getElementById('toast-container')?.textContent ?? '') || [...document.querySelectorAll('.toast')].some((x) => /지금은 쓸 수 없는/.test(x.textContent))));
    await t.option('skyMenu', { list: [...first.split(','), 'album', 'mst', ...Array.from({ length: 8 }, (_, i) => ({ key: `wand:x${i}`, label: `기능 ${i}` }))] });
    await open();
    check('eighteen scroll instead of leaving the screen', await fits() && await page.evaluate(() => { const l = document.querySelector('#mst-sk-pills .mst-sk-list'); return l.scrollHeight > l.clientHeight; }));
    await page.locator('.mst-sk-close').tap();
    for (const [what, value, want] of [['an empty list', { list: [] }, ''], ['rubbish', { list: [5, null, 'nope', { label: 'x' }, 'lobby', 'lobby', 'constructor'] }, 'lobby'], ['a wrong kind', 'x', first]]) {
        await t.option('skyMenu', value);
        await open();
        check(`${what} does no harm`, await names() === want && await page.locator('#mst-sk-pills [data-choose]').isVisible(), await names());
        await page.locator('.mst-sk-close').tap();
        await page.waitForTimeout(150);
    }
    await t.option('skyMenu', { list: [{ key: 'wand:evil', label: '<img src=x onerror="window.hurt=1">', fa: '"><b>' }] });
    await open();
    check('a saved name is only words', await page.evaluate(() => !window.hurt && !document.querySelector('#mst-sk-pills [data-go] img, #mst-sk-pills [data-go] b')));
    await page.locator('#mst-sk-pills [data-choose]').tap();
    await page.waitForTimeout(900);
    await press('[data-reset]');
    check('back to the start', await saved() === null && await names() === first);
    await page.evaluate(() => document.querySelector('#mst-settings [data-action="close"]').click());
    await t.option('skyTime', 'night');
    await page.waitForTimeout(500);
    await open();
    await shot('night');
    const dark = await t.words('#mst-sk-pills .mst-sk-list');
    check('the menu reads well at night', !dark.length, JSON.stringify(dark));
    await page.locator('.mst-sk-close').tap();
    await t.finish();
})().catch((e) => { console.log('Error', e); process.exit(1); });
