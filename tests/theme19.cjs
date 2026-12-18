// Preset panel: toggles follow a preset change at once (read from the preset's data),
// and prompt-list-lite draws SillyTavern's own list without the one-second wait.
// Needs the presets "MST 큰 프리셋 A" and "MST 큰 프리셋 B" (rows named "A 토글 000…", "B 토글 000…").
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme19.cjs
const { chromium } = require('playwright');
const path = require('path');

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
    const mods = c.extensionSettings.MyStTheme.modules;
    for (const rec of Object.values(mods)) rec.enabled = false;
    for (const [id, on] of Object.entries(map)) mods[id].enabled = on;
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, BASE });

const setPllOption = (page, key, value) => page.evaluate(async ({ key, value, BASE }) => {
    const c = SillyTavern.getContext();
    c.extensionSettings.MyStTheme.modules['prompt-list-lite'].options[key] = value;
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.notifyOptionChange('prompt-list-lite', key);
}, { key, value, BASE });

// Switch preset with SillyTavern's own select; time until `sel` contains `mark`.
const switchAndTime = (page, name, sel, mark) => page.evaluate(async ({ name, sel, mark }) => {
    const s = document.getElementById('settings_preset_openai');
    const opt = [...s.options].find((o) => o.textContent.trim() === name);
    if (!opt) return -2;
    const t0 = performance.now();
    s.value = opt.value;
    $(s).trigger('change');
    for (;;) {
        await new Promise((r) => requestAnimationFrame(r));
        if (document.querySelector(sel)?.textContent.includes(mark)) return Math.round(performance.now() - t0);
        if (performance.now() - t0 > 5000) return -1;
    }
}, { name, sel, mark });

const rowsOf = (page) => page.evaluate(() => [...document.querySelectorAll('#mst-preset .mst-pr-row')].map((r) => ({ id: r.dataset.pm, name: r.textContent.trim(), on: r.classList.contains('on') })));
const dataOn = (page, id) => page.evaluate((id) => {
    const s = SillyTavern.getContext().chatCompletionSettings;
    return s.prompt_order.find((l) => String(l.character_id) === '100001')?.order.find((e) => e.identifier === id)?.enabled;
}, id);

async function run(browser) {
    console.log('\n[phone]');
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
    await page.evaluate(async () => {
        $('#main_api').val('openai').trigger('change');
        await new Promise((r) => setTimeout(r, 800));
    });
    // start from A, drawn by SillyTavern as usual (modules off)
    await setModules(page, {});
    await switchAndTime(page, 'MST 큰 프리셋 A', '#completion_prompt_manager_list', 'zzz-never');
    const st = await setModules(page, { 'dream-theme': true, 'prompt-list-lite': true });
    check('modules on', st.every((x) => x === 'on'), st.join(','));
    await page.waitForTimeout(800);

    // open the preset panel from the half moon
    await page.evaluate(() => { document.getElementById('mst-preset').hidden = false; document.documentElement.classList.add('mst-preset-open'); });
    // a render happens on the next preset event; switch to B and time the panel
    const tPanel = await switchAndTime(page, 'MST 큰 프리셋 B', '#mst-preset .mst-pr-prompts', 'B 토글 000');
    check('panel shows the new preset\'s toggles right away (list closed)', tPanel >= 0 && tPanel < 1000, `${tPanel} ms`);
    let rows = await rowsOf(page);
    check('panel rows are B\'s rows', rows.length > 100 && rows.every((r) => !r.name.startsWith('A 토글')), `${rows.length}`);
    const stStale = await page.evaluate(() => document.querySelector('#completion_prompt_manager_list')?.textContent.includes('B 토글 000'));
    check('SillyTavern\'s hidden list is still put off (lazy render)', !stStale);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't19-panel.png') });

    // flip a B row while SillyTavern's list still shows A
    const target = rows.find((r) => r.name.startsWith('B 토글 001'));
    const was = await dataOn(page, target.id);
    await page.click(`#mst-preset .mst-pr-row[data-pm="${target.id}"]`);
    await page.waitForTimeout(300);
    rows = await rowsOf(page);
    check('switch changes the preset\'s data', (await dataOn(page, target.id)) === !was && rows.find((r) => r.id === target.id).on === !was, `${was} -> ${await dataOn(page, target.id)}`);

    // open the list: SillyTavern draws B with the same state
    await page.evaluate(() => { const d = document.getElementById('left-nav-panel'); d.classList.remove('closedDrawer'); d.classList.add('openDrawer'); });
    await page.waitForTimeout(1500);
    const stOn = await page.evaluate((id) => document.querySelector(`#completion_prompt_manager_list li[data-pm-identifier="${id}"] .prompt-manager-toggle-action`)?.classList.contains('fa-toggle-on'), target.id);
    check('SillyTavern\'s list shows the same switch when opened', stOn === !was, String(stOn));

    // list up to date: the panel presses SillyTavern's own switch (the forced-open drawer covers the panel here)
    await page.evaluate((id) => document.querySelector(`#mst-preset .mst-pr-row[data-pm="${id}"]`).click(), target.id);
    await page.waitForTimeout(400);
    const stOn2 = await page.evaluate((id) => document.querySelector(`#completion_prompt_manager_list li[data-pm-identifier="${id}"] .prompt-manager-toggle-action`)?.classList.contains('fa-toggle-on'), target.id);
    check('with the list drawn, the switch goes through SillyTavern', stOn2 === was && (await dataOn(page, target.id)) === was, String(stOn2));

    // the open list is drawn without the one-second wait (first let quickToggle's late redraw pass)
    await page.waitForTimeout(1800);
    const tFast = await switchAndTime(page, 'MST 큰 프리셋 A', '#completion_prompt_manager_list', 'A 토글 000');
    check('open list: new preset drawn fast', tFast >= 0 && tFast < 1000, `${tFast} ms`);
    await setPllOption(page, 'fastPreset', false);
    await page.waitForTimeout(1800);
    const tSlow = await switchAndTime(page, 'MST 큰 프리셋 B', '#completion_prompt_manager_list', 'B 토글 000');
    check('option off: SillyTavern\'s usual wait', tSlow >= 1000, `${tSlow} ms`);
    await setPllOption(page, 'fastPreset', true);

    await switchAndTime(page, 'Default', '#completion_prompt_manager_list', 'zzz-never');
    await page.waitForTimeout(1000);
    check('no page errors', errors.length === 0, errors.join(' / '));
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    try {
        await run(browser);
    } finally {
        await browser.close();
    }
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})();
