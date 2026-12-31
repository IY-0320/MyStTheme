// The new design's MST settings screen: tabs, one feature's page, choosing a shape, search, and giving the panel back.
const { boot, option } = require('./sky-kit.cjs');
(async () => {
    const { page, check, shot, finish, words } = await boot('sky-settings');
    const rows = () => page.evaluate(() => [...document.querySelectorAll('#mst-settings .mst-module')].filter((m) => m.getClientRects().length).map((m) => m.dataset.moduleRow));
    const opt = (k) => page.evaluate((k) => SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].options[k], k);
    const has = (c) => page.evaluate((c) => document.getElementById('mst-settings').classList.contains(c), c);
    await page.waitForSelector('#mst-settings.mst-sk-set', { state: 'attached' });
    await page.evaluate(() => document.querySelector('#mst-entry .mst-entry-head').click());
    const box = await page.evaluate(() => { const r = document.getElementById('mst-settings').getBoundingClientRect(); return [r.left, r.top, r.width - innerWidth, r.height - innerHeight].map(Math.round); });
    check('fills the screen', box.every((v) => v === 0), box.join());
    const conv = await rows();
    check('convenience rows show', conv.length > 5);
    await shot('conv');
    const w1 = await words('#mst-settings'); check('contrast by day', !w1.length, JSON.stringify(w1));

    // the name opens the page, without switching the feature
    const was = await page.locator('[data-module-row="reply-focus"] [data-role="enabled"]').isChecked();
    await page.click('[data-module-row="reply-focus"] .mst-module-name span');
    check('the name opens one feature', (await rows()).join() === 'reply-focus' && await has('mst-sk-one-open'));
    check('and does not switch it', await page.locator('[data-module-row="reply-focus"] [data-role="enabled"]').isChecked() === was);
    await shot('one');
    await page.keyboard.press('Escape');
    check('Escape goes back one step', !(await has('mst-sk-one-open')) && !(await page.evaluate(() => document.getElementById('mst-settings').hidden)));
    check('all rows are back', (await rows()).join() === conv.join());
    const sw = page.locator('[data-module-row="reply-focus"] [data-role="enabled"]');
    await sw.click();
    check('the switch switches', await sw.isChecked() !== was && !(await has('mst-sk-one-open')));
    await sw.click();
    await page.click('[data-module-row="preset-stamp"] .mst-module-short');
    check('a click on the line under the name opens it too', (await rows()).join() === 'preset-stamp');
    await shot('stamp');
    await page.click('.mst-sk-set-back');

    await page.click('.mst-tab[data-tab="look"]');
    await page.waitForTimeout(100);
    // Check every choice, including those not visible until a picker opens.
    const previews = await page.evaluate(async () => {
        const menu = document.getElementById('mst-settings');
        const keys = [...menu.querySelectorAll('[data-shape]')].map(el => el.dataset.shape).filter(k => k.startsWith('sky') && k !== 'skyBreak');
        const cover = menu.querySelector('.mst-sk-look .mst-sk-pv');
        const url = cover.style.getPropertyValue('--pv').match(/url\(["']?([^"')]+)/)[1];
        const files = keys.flatMap(key => [...menu.querySelector(`select[data-key="${key}"][data-module="dream-theme"]`).options]
            .map(o => key + '-' + o.value + '.webp'));
        const missing = [];
        await Promise.all(files.map(async file => {
            const image = new Image();
            image.src = new URL(file, url).href;
            try { await image.decode(); } catch { missing.push(file); }
        }));
        return { count: new Set(files).size, missing };
    });
    check('all shape previews load', previews.count === 27 && !previews.missing.length, JSON.stringify(previews));
    await shot('look');
    await page.click('[data-page="date"]');
    await page.waitForSelector('.mst-sk-date-now');
    await shot('date');
    const w3 = await words('#mst-settings'); check('the date page is readable', !w3.length, JSON.stringify(w3));
    await page.click('[data-date-key="skyDate"][data-v="words"]');
    await page.click('[data-date-key="skyClock"][data-v="full"]');
    check('the way of the date and the time are saved', await opt('skyDate') === 'words' && await opt('skyClock') === 'full' && await page.locator('[data-date-key][aria-checked="true"]').count() === 2);
    await page.click('[data-date-key="skyDate"][data-v="dots"]');
    await page.click('[data-date-key="skyClock"][data-v="half"]');
    await page.click('.mst-sk-set-back');
    check('the list shows the choice', (await page.textContent('[data-page="date"] em')) === '2026.12.31', await page.textContent('[data-page="date"] em'));
    await page.click('[data-color="mist"]');
    await page.click('[data-time="night"]');
    await page.waitForTimeout(400);
    check('colour and time are saved', await opt('skyColor') === 'mist' && await opt('skyTime') === 'night');
    await shot('look-night');
    check('the chosen time stands out', await page.evaluate(() => { const [a, b] = ['day', 'night'].map((t) => getComputedStyle(document.querySelector(`[data-time="${t}"]`)).backgroundColor); return a !== b; }));
    const w2 = await words('#mst-settings'); check('contrast by night', !w2.length, JSON.stringify(w2));
    await page.click('[data-shape="skyQuick"]');
    await page.waitForTimeout(400);
    await shot('pick');
    await page.click('.mst-sk-names [data-pick="cards"]');
    await page.waitForTimeout(900);
    check('a name picks a shape', await opt('skyQuick') === 'cards');
    await page.evaluate(() => { const s = document.querySelector('.mst-sk-shots'); s.scrollTo({ left: 0 }); });
    await page.waitForTimeout(700);
    check('sliding picks a shape', await opt('skyQuick') === 'pills', await opt('skyQuick'));
    await page.click('.mst-sk-set-back');
    await page.click('[data-shape="skyBreak"]');
    await shot('breaks');
    check('the chosen divider stands out', await page.evaluate(() => { const [a, b] = ['true', 'false'].map((t) => getComputedStyle(document.querySelector(`.mst-sk-breaks [aria-checked="${t}"]`)).backgroundColor); return a !== b; }));
    await page.click('[data-pick="vine"]');
    check('a divider can be picked', await opt('skyBreak') === 'vine');
    await page.click('.mst-sk-set-back');
    check('the list shows the new choice', (await page.textContent('[data-shape="skyBreak"] em')) === '덩굴');
    await page.click('[data-shape="more"]');
    await shot('more');
    check('the rest of the theme is reachable', await page.locator('[data-module="dream-theme"][data-key="tapHide"]').first().isVisible());
    await page.click('.mst-sk-set-back');

    await page.click('.mst-tab[data-tab="tools"]');
    await page.click('.mst-tools summary >> nth=0');
    await shot('tools');
    check('tools open', await page.locator('[data-action="export-copy"]').isVisible());
    await page.click('.mst-sk-set-find');
    await page.fill('[data-role="search"]', '번역');
    await page.waitForTimeout(150);
    check('search looks everywhere', (await rows()).includes('dream-theme'));
    await shot('search');
    await page.click('.mst-sk-set-find');
    check('closing the search clears it', !(await has('mst-searching')));

    await page.click('[data-action="close"]');
    await option(page, 'design', 'classic');
    await page.waitForTimeout(1500);
    check('the classic design gets the panel back', await page.evaluate(() => { const r = document.getElementById('mst-settings'); return !r.querySelector('.mst-sk-look, .mst-sk-pick, .mst-sk-set-back') && ![...r.classList].some((c) => c.startsWith('mst-sk')) && r.querySelector('.mst-tab[data-tab="look"] span').textContent.includes('β'); }));
    await finish();
})().catch((e) => { console.error('Error', e); process.exit(1); });
