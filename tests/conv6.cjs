// Preset folders (preset-folders).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv6.cjs
// Saves test Chat Completion presets (copies of the current settings) and
// removes them at the end. Fakes breeze data to check the one-time copy.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
    { name: 'phone', context: require('./device.cjs').S22U },
];
const NAMES = [
    '[ Argon ] 🔖 책갈피 1.0 Beta', '[ Argon ] 🔖 책갈피 4.1',
    '[ Carbon ] 🔖 책갈피 5.5', '[ Carbon ] 🔖 책갈피 5.4', '[ Carbon ] 🔖 책갈피 5.3', '[ Carbon ] 🔖 책갈피 5.0', '[ Carbon ] 🔖 책갈피 4.9',
    'Lemona v6.9', 'Lemona v6.82', 'MST Loose One',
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

const savePresets = (page, del) => page.evaluate(async ({ NAMES, del }) => {
    const c = SillyTavern.getContext();
    const preset = structuredClone(c.chatCompletionSettings);
    for (const name of NAMES) {
        await fetch(`/api/presets/${del ? 'delete' : 'save'}`, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ apiId: 'openai', name, preset }) });
    }
}, { NAMES, del });

async function boot(page) {
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
}

const rowNames = (page, sel = '.mst-pf-pop .mst-pf-row') => page.$$eval(sel, (els) => els.map((e) => e.dataset.name));

async function openFromBox(page, touch) {
    await page.evaluate(() => {
        if (!document.querySelector('#left-nav-panel.openDrawer')) document.querySelector('#ai-config-button .drawer-toggle')?.click();
    });
    await page.waitForTimeout(700);
    const sel = page.locator('#settings_preset_openai');
    await sel.scrollIntoViewIfNeeded();
    if (touch) await sel.tap(); else await sel.click();
    await page.waitForSelector('.mst-pf-pop', { timeout: 2000 });
}

async function run(cs, first) {
    console.log(`\n[${cs.name}]`);
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    await boot(page);
    await setModules(page, {});
    await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    if (first) {
        await savePresets(page, false);
        await page.waitForTimeout(500);
        await boot(page);
        await setModules(page, {});
        await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    }
    const have = await page.$$eval('#settings_preset_openai option', (o) => o.map((x) => x.textContent));
    check('test presets in the box', NAMES.every((n) => have.includes(n)), `${have.length} presets`);

    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        c.extensionSettings.breeze = c.extensionSettings.breeze || {};
        c.extensionSettings.breeze.options = c.extensionSettings.breeze.options || {};
        c.extensionSettings.breeze.options.preset_folders = {
            view: 'mine', two: false, fold: true, noIcon: false, noColor: false, quick: true, icon: 'fa-book',
            folders: [{ id: 'f1', name: '📚 Books', parentId: '' }, { id: 'f2', name: 'Sub', parentId: 'f1' }],
            items: { f1: ['[ Carbon ] 🔖 책갈피 5.5', '[ Carbon ] 🔖 책갈피 5.4', '[ Carbon ] 🔖 책갈피 5.3', '[ Carbon ] 🔖 책갈피 5.0', '[ Carbon ] 🔖 책갈피 4.9'], f2: ['Lemona v6.82'] },
            favorites: ['Lemona v6.9'], notes: { 'Lemona v6.9': 'memo text' }, open: { mine: [], name: [] }, autoHues: { f2: '#ff0000' },
        };
        const rec = c.extensionSettings.MyStTheme.modules['preset-folders'];
        delete rec.data;
        rec.options.icon = 'fa-sliders';
        // start on a loose preset
        const sel = document.getElementById('settings_preset_openai');
        const o = [...sel.options].find((x) => x.textContent === 'MST Loose One');
        $(sel).val(o.value).trigger('change');
    });
    await page.waitForTimeout(800);
    const stt = await setModules(page, { 'preset-folders': true });
    check('module on', stt[0] === 'on', stt[0]);
    const imp = await page.evaluate(() => {
        const r = SillyTavern.getContext().extensionSettings.MyStTheme.modules['preset-folders'];
        return { folders: r.data?.folders?.length, fav: r.data?.favorites, icon: r.options.icon, btn: document.querySelector('#rightSendForm > #mst-pf-button')?.className ?? '' };
    });
    check('breeze folders copied', imp.folders === 2 && imp.fav?.[0] === 'Lemona v6.9', JSON.stringify(imp));
    check('breeze button icon copied', imp.icon === 'fa-book' && imp.btn.includes('fa-book'), imp.btn);

    // open from the preset box
    await openFromBox(page, cs.context.hasTouch);
    const heads = await page.$$eval('.mst-pf-pop .mst-pf-fhead', (els) => els.map((e) => `${e.querySelector('.mst-pf-fname').textContent}:${e.getAttribute('aria-expanded')}`));
    check('favorites, my folders, loose (current folder opened)', JSON.stringify(heads) === JSON.stringify(['즐겨찾기:false', '📚 Books:false', '폴더 밖:true']), heads.join(', '));
    const box = await page.locator('.mst-pf-pop').boundingBox();
    const vp = page.viewportSize();
    check('list inside the screen', box && box.y >= 0 && box.y + box.height <= vp.height + 1 && box.x >= 0 && box.x + box.width <= vp.width + 1, JSON.stringify(box));
    const cur = await page.$eval('.mst-pf-pop .mst-pf-cur', (e) => e.dataset.name).catch(() => '');
    check('current preset marked', cur === 'MST Loose One', cur);
    const color = await page.$eval('.mst-pf-pop [data-folder="f1"] .mst-pf-ficon', (e) => getComputedStyle(e).color);
    check('emoji folder gets a color', color && !/rgba?\(\s*2[0-9]{2},\s*2[0-9]{2},\s*2[0-9]{2}/.test(color), color);

    // open a folder: fold older versions
    await page.locator('.mst-pf-pop [data-folder="f1"]').click();
    await page.waitForTimeout(200);
    const inF1 = await rowNames(page);
    const older = await page.locator('.mst-pf-pop .mst-pf-older').textContent().catch(() => '');
    check('older versions folded under the newest', inF1.includes('[ Carbon ] 🔖 책갈피 5.5') && !inF1.includes('[ Carbon ] 🔖 책갈피 5.4') && older.includes('지난 버전 4개'), older);
    const sub = await page.locator('.mst-pf-pop [data-folder="f2"]').count();
    check('sub folder shown inside', sub === 1);
    await page.locator('.mst-pf-pop .mst-pf-older').click();
    await page.waitForTimeout(200);
    check('older row opens', (await rowNames(page)).includes('[ Carbon ] 🔖 책갈피 4.9'));
    const saved = await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['preset-folders'].data.open.mine);
    check('open folder remembered', saved.includes('f1'), saved.join(','));

    // pick
    await page.locator('.mst-pf-pop .mst-pf-row[data-name="[ Carbon ] 🔖 책갈피 5.3"]').click();
    await page.waitForTimeout(900);
    const picked = await page.evaluate(() => ({ text: document.getElementById('settings_preset_openai').selectedOptions[0]?.textContent, open: !!document.querySelector('.mst-pf-pop') }));
    check('pressing a row picks the preset', picked.text === '[ Carbon ] 🔖 책갈피 5.3' && !picked.open, JSON.stringify(picked));

    // search with Korean initials
    await openFromBox(page, cs.context.hasTouch);
    await page.locator('.mst-pf-pop .mst-pf-search input').fill('ㅊㄱㅍ');
    await page.waitForTimeout(200);
    const hits = await rowNames(page);
    const hint = await page.locator('.mst-pf-pop .mst-pf-row[data-name="[ Carbon ] 🔖 책갈피 5.5"] .mst-pf-hint').textContent().catch(() => '');
    check('initials search finds 책갈피 presets', hits.length === 7 && hits.every((n) => n.includes('책갈피')), `${hits.length} hits`);
    check('search shows the folder name', hint === '📚 Books', hint);
    await page.locator('.mst-pf-pop .mst-pf-search input').fill('');
    await page.waitForTimeout(150);

    // favorite star
    await page.locator('.mst-pf-pop .mst-pf-row[data-name="[ Carbon ] 🔖 책갈피 5.3"] .mst-pf-star').click({ force: true });
    await page.waitForTimeout(200);
    const favs = await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['preset-folders'].data.favorites);
    check('star adds to favorites', favs.includes('[ Carbon ] 🔖 책갈피 5.3'), favs.join(','));
    check('list stays open after the star', await page.locator('.mst-pf-pop').count() === 1);

    // name view
    await page.locator('.mst-pf-pop [data-view="name"]').click();
    await page.waitForTimeout(250);
    const nameHeads = await page.$$eval('.mst-pf-pop .mst-pf-fname', (els) => els.map((e) => e.textContent));
    check('name view groups by name', nameHeads.includes('책갈피') && nameHeads.includes('Lemona'), nameHeads.join(', '));
    await page.locator('.mst-pf-pop [data-view="mine"]').click();
    await page.waitForTimeout(200);

    // two columns (desktop list is wide enough)
    await page.locator('.mst-pf-pop [data-act="two"]').click();
    await page.waitForTimeout(200);
    const two = await page.evaluate(() => getComputedStyle(document.querySelector('.mst-pf-pop .mst-pf-body')).display);
    check('two columns', two === 'grid', two);
    await page.locator('.mst-pf-pop [data-act="two"]').click();
    await page.mouse.click(5, 5);
    await page.waitForTimeout(250);
    check('press outside closes', await page.locator('.mst-pf-pop').count() === 0);

    // message box button: short list
    await page.evaluate(() => { document.querySelector('#left-nav-panel.openDrawer') && document.querySelector('#ai-config-button .drawer-toggle')?.click(); });
    await page.waitForTimeout(600);
    await page.locator('#mst-pf-button').click();
    await page.waitForSelector('.mst-pf-pop', { timeout: 2000 });
    const compact = await page.evaluate(() => ({ chips: !!document.querySelector('.mst-pf-pop [data-view]'), search: !!document.querySelector('.mst-pf-pop .mst-pf-search'), c: document.querySelector('.mst-pf-pop').classList.contains('mst-pf-compact') }));
    check('button opens the short list (search + rows)', compact.c && !compact.chips && compact.search, JSON.stringify(compact));
    const bb = await page.locator('.mst-pf-pop').boundingBox();
    check('short list inside the screen', bb && bb.y >= 0 && bb.y + bb.height <= vp.height + 1, JSON.stringify(bb));
    if (cs.name === 'phone') await page.screenshot({ path: `${process.env.SHOT_DIR || '/tmp'}/conv6-phone.png` }).catch(() => {});
    await page.locator('#mst-pf-button').click();
    await page.waitForTimeout(200);
    check('pressing the button again closes', await page.locator('.mst-pf-pop').count() === 0);

    // off
    await setModules(page, {});
    const off = await page.evaluate(() => !!document.getElementById('mst-pf-button') || !!document.querySelector('.mst-pf-pop'));
    check('module off: nothing left', !off);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
}

(async () => {
    for (let i = 0; i < CASES.length; i++) await run(CASES[i], i === 0);
    // remove the test presets
    const browser = await chromium.launch();
    const page = await browser.newPage();
    await boot(page);
    await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    await page.evaluate(() => {
        const sel = document.getElementById('settings_preset_openai');
        const o = [...sel.options].find((x) => x.textContent === 'Default');
        if (o) $(sel).val(o.value).trigger('change');
        const c = SillyTavern.getContext();
        delete c.extensionSettings.MyStTheme.modules['preset-folders'].data;
        c.saveSettingsDebounced();
    });
    await page.waitForTimeout(800);
    await savePresets(page, true);
    await page.evaluate(() => $('#main_api').val('textgenerationwebui').trigger('change'));
    await page.waitForTimeout(1500);
    await browser.close();
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
