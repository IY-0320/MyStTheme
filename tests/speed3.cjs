// Speed module checks, part 3 (chat-files-lite, recent-direct, regex-lite, prompt-list-lite, worldinfo-lite).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/speed3.cjs
// Needs: Seraphina with at least two chats, one of them "mst-longtest" (made by tests/speed.cjs).
const { chromium } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const RX_ID = 'mst-test-rx';

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

async function boot(browser) {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 850 } })).newPage();
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    // Start from a clean state: every module off (earlier runs may have left some on).
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        for (const rec of Object.values(c.extensionSettings.MyStTheme.modules)) rec.enabled = false;
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, BASE);
    return page;
}

const setModules = (page, ids, on) => page.evaluate(async ({ ids, on, BASE }) => {
    const c = SillyTavern.getContext();
    for (const id of ids) c.extensionSettings.MyStTheme.modules[id].enabled = on;
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return ids.map((id) => loader.getModuleState(id)?.status);
}, { ids, on, BASE });

const chatLoads = (page) => {
    const loads = [];
    page.on('request', (r) => { if (r.url().endsWith('/api/chats/get')) loads.push(JSON.parse(r.postData() || '{}').file_name); });
    return loads;
};

const ALL = ['chat-files-lite', 'recent-direct', 'regex-lite', 'prompt-list-lite', 'worldinfo-lite'];

(async () => {
    const browser = await chromium.launch();

    console.log('\n[recent-direct, chat-files-lite]');
    let page = await boot(browser);
    const st = await setModules(page, ALL, true);
    check('all five modules on', st.every((x) => x === 'on'), st.join(','));
    await page.waitForSelector('#chat .recentChat', { timeout: 15000 });
    const last = await page.evaluate(() => SillyTavern.getContext().characters.find((x) => x.avatar === 'default_Seraphina.png').chat);
    const files = await page.evaluate(() => [...document.querySelectorAll('#chat .recentChat:not(.group)')].map((r) => r.getAttribute('data-file')));
    const target = files.find((f) => f !== last);
    const loads = chatLoads(page);
    await page.locator(`#chat .recentChat[data-file="${target}"]`).click();
    await page.waitForTimeout(3000);
    check('recent chat opened directly (one load)', loads.length === 1 && loads[0] === target, `${loads.join(' , ')}`);
    check('pressed chat is open', (await page.evaluate(() => SillyTavern.getContext().getCurrentChatId())) === target);

    await page.evaluate(() => document.getElementById('option_select_chat')?.click());
    await page.waitForTimeout(1500);
    const open = await page.evaluate(() => {
        const row = document.querySelector('#select_chat_div .select_chat_block_wrapper');
        return { n: document.querySelectorAll('#select_chat_div .select_chat_block_wrapper').length, cv: row && getComputedStyle(row).contentVisibility };
    });
    check('chat files window rows skippable', open.n > 0 && open.cv === 'auto', JSON.stringify(open));
    await page.evaluate(() => document.getElementById('select_chat_cross')?.click());
    await page.waitForTimeout(1200);
    check('rows removed when window closes', (await page.evaluate(() => document.getElementById('select_chat_div').childElementCount)) === 0);
    await page.evaluate(() => document.getElementById('option_select_chat')?.click());
    await page.waitForTimeout(1500);
    check('rows back when window opens again', (await page.evaluate(() => document.querySelectorAll('#select_chat_div .select_chat_block_wrapper').length)) === open.n);
    await page.evaluate(() => document.getElementById('select_chat_cross')?.click());

    // CSS modules: rules are in place
    const css = await page.evaluate(() => [...document.styleSheets].some((sh) => {
        try { return [...sh.cssRules].some((r) => r.selectorText?.includes('#world_popup_entries_list > .world_entry')); } catch { return false; }
    }) && [...document.styleSheets].some((sh) => {
        try { return [...sh.cssRules].some((r) => r.selectorText?.includes('#completion_prompt_manager_list > li.completion_prompt_manager_prompt')); } catch { return false; }
    }));
    check('prompt list and world info styles loaded', css);

    // Prepare a global regex script for the next part
    await page.evaluate((RX_ID) => {
        const c = SillyTavern.getContext();
        c.extensionSettings.regex = c.extensionSettings.regex || [];
        let rx = c.extensionSettings.regex.find((x) => x.id === RX_ID);
        if (!rx) {
            rx = { id: RX_ID, scriptName: 'MST test', findRegex: '/한국어/g', replaceString: 'KOREAN', placement: [2], disabled: false, markdownOnly: true, promptOnly: false, runOnEdit: true, trimStrings: [], substituteRegex: 0, minDepth: null, maxDepth: null };
            c.extensionSettings.regex.push(rx);
        }
        rx.disabled = false;
        c.saveSettingsDebounced();
    }, RX_ID);
    await page.waitForTimeout(2600);
    check('no page errors', page.errors.length === 0, page.errors.join(' | '));
    await page.context().close();

    console.log('\n[regex-lite]');
    page = await boot(browser);
    await setModules(page, ['regex-lite'], true);
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        await c.selectCharacterById(c.characters.findIndex((x) => x.avatar === 'default_Seraphina.png'));
        await c.openCharacterChat('mst-longtest');
    });
    await page.waitForTimeout(1500);
    await page.click('#extensions-settings-button .drawer-toggle');
    await page.waitForTimeout(500);
    await page.locator('.regex_settings .inline-drawer-toggle').first().click();
    await page.waitForTimeout(500);
    const rl = chatLoads(page);
    const row = page.locator(`#saved_regex_scripts #${RX_ID}`);
    for (let i = 0; i < 3; i++) {
        const onIcon = await row.locator('.regex-toggle-on').isVisible();
        await row.locator(onIcon ? '.regex-toggle-on' : '.regex-toggle-off').click();
        await page.waitForTimeout(400);
    }
    const disabled = await page.evaluate((RX_ID) => SillyTavern.getContext().extensionSettings.regex.find((x) => x.id === RX_ID).disabled, RX_ID);
    check('three presses: no chat reload yet', rl.length === 0, `${rl.length} loads`);
    check('switch state saved', disabled === true);
    check('row switch shows the state', await row.locator('.disable_regex').isChecked());
    await page.click('#extensions-settings-button .drawer-toggle');
    await page.waitForTimeout(1500);
    check('one reload when the panel closes', rl.length === 1, `${rl.length} loads`);
    await page.evaluate((RX_ID) => {
        const c = SillyTavern.getContext();
        c.extensionSettings.regex = c.extensionSettings.regex.filter((x) => x.id !== RX_ID);
        c.saveSettingsDebounced();
    }, RX_ID);

    await setModules(page, ALL, false);
    await page.waitForTimeout(2600);
    check('no page errors', page.errors.length === 0, page.errors.join(' | '));

    await browser.close();
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
