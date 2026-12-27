// The new design on MST's own windows (floor manager, character list, preset folders).
const { boot, openChat, wordContrast } = require('./sky-kit.cjs');
const BASE = '/scripts/extensions/third-party/MyStTheme';
(async () => {
    const { page, check, shot, finish, option } = await boot('sky-mstwin');
    await page.evaluate(async (BASE) => {
        const mods = SillyTavern.getContext().extensionSettings.MyStTheme.modules;
        for (const id of ['char-shelf', 'chat-files', 'floor-manager', 'preset-folders', 'connection-list', 'para-regen']) mods[id].enabled = true;
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, BASE);
    await openChat(page);
    await page.waitForTimeout(800);
    /** The window's words can be read, and it does not stick out of the screen. */
    async function look(name, sel) {
        await page.waitForSelector(sel, { timeout: 5000 });
        await page.waitForTimeout(500);
        await shot(name);
        const r = await page.locator(sel).first().boundingBox();
        check(`${name}: inside the screen`, r.x >= -1 && r.x + r.width <= page.viewportSize().width + 1 && r.y >= -1, JSON.stringify(r));
        const low = (await wordContrast(page, sel)).filter((w) => w.ratio < (w.big ? 3 : 4.5));
        check(`${name}: contrast`, !low.length, JSON.stringify(low.slice(0, 6)));
    }
    for (const time of ['day', 'night']) {
        await page.evaluate(async ({ BASE, time }) => {
            SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].options.skyTime = time;
            (await import(`${BASE}/core/loader.js`)).notifyOptionChange('dream-theme', 'skyTime');
        }, { BASE, time });
        await page.evaluate(() => document.getElementById('mst_fm_wand')?.click());
        await look(`floors-${time}`, '.mst-fm');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        await page.evaluate(() => window.dispatchEvent(new CustomEvent('mst:char-shelf-open', { detail: { handled: false } })));
        await look(`chars-${time}`, '.mst-cs');
        await page.evaluate(() => document.querySelector('.mst-cs [data-act="close"]')?.click());
        await page.waitForTimeout(300);
    }
    // the preset list and its large window
    await page.evaluate(async () => {
        $('#main_api').val('openai').trigger('change');
        await new Promise((r) => setTimeout(r, 600));
        document.querySelector('#ai-config-button .drawer-toggle')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await page.waitForTimeout(700);
    const sel = page.locator('#settings_preset_openai');
    if (await sel.isVisible()) {
        await sel.scrollIntoViewIfNeeded();
        await sel.tap();
        await look('presets', '.mst-pf-pop');
        await page.evaluate(() => document.querySelector('.mst-pf-pop [data-act="detail"]')?.click());
        await look('preset-window', '.mst-pfw');
        await page.keyboard.press('Escape');
    } else check('the preset box can be seen', false);
    await finish();
})().catch((e) => { console.error('Error', e); process.exit(1); });
