// The floating status window stands over the chat and under every menu and window; it can be used again afterwards.
const { boot } = require('./sky-kit.cjs');
(async () => {
    const t = await boot('float', { skyTime: 'night' });
    const { page, check, shot, finish } = t;
    await t.openChat();
    await page.evaluate(async () => {
        if (document.querySelector('.mst-sb-float') || SillyTavern.getContext().extensionSettings.MyStStatus) return;
        const l = await import('/scripts/extensions/third-party/MyStTheme/core/loader.js');
        SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].enabled = true;
        await l.syncModules();
    });
    await page.waitForSelector('.mst-sb-float');
    await page.waitForTimeout(1200);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const drag = async (toY) => {
        const h = await page.locator('.mst-sb-float .mst-sb-name').boundingBox();
        const x = h.x + 20; const y = h.y + h.height / 2;
        await touch('touchStart', x, y);
        for (let i = 1; i <= 10; i++) { await touch('touchMove', x, y + (toY - y) * i / 10); await page.waitForTimeout(16); }
        await touch('touchEnd'); await page.waitForTimeout(300);
    };
    const onTop = () => page.evaluate(() => {
        const r = document.querySelector('.mst-sb-head').getBoundingClientRect(); const out = [];
        for (const x of [0.15, 0.4, 0.95]) out.push(!!document.elementFromPoint(r.left + r.width * x, r.top + r.height / 2)?.closest('.mst-sb-float'));
        return out;
    });
    const all = (l) => l.every(Boolean); const none = (l) => !l.some(Boolean);
    const gone = async (what) => { await page.waitForTimeout(500); check(`${what} shut: it can be touched again`, all(await onTop()), (await onTop()).join()); };
    const js = (code) => page.evaluate(code);

    // messages of other extensions may lie over the top for a moment
    await page.evaluate(() => toastr.clear()); await page.waitForTimeout(900);
    await drag(6);
    check('it can be taken to the top and still be held', all(await onTop()));
    await shot('top');
    for (const y of [330, 560]) {
        await drag(y);
        check(`over the chat it is in front (${y})`, all(await onTop()));
        const place = [
            ['the menu', () => page.locator('#mst-sk-menu').tap(), () => js(() => document.querySelector('#mst-sk-pills .mst-sk-close').click())],
            ['quick replies', () => page.locator('#mst-in-quick').tap(), () => page.keyboard.press('Escape')],
            ['past chats', () => js(() => document.querySelector('#option_select_chat').click()), () => js(() => $('#select_chat_cross').trigger('click'))],
            ['the settings drawer', () => js(() => document.querySelector('#ai-config-button .drawer-toggle, #sys-settings-button .drawer-toggle').click()), () => js(() => document.querySelector('#ai-config-button .drawer-toggle, #sys-settings-button .drawer-toggle').click())],
            ['the MST screen', () => js(() => document.querySelector('#mst-entry .mst-entry-head').click()), () => js(() => document.querySelector('#mst-settings [data-action="close"]').click())],
        ];
        for (const [name, open, shut] of place) {
            await page.waitForTimeout(400); await open(); await page.waitForTimeout(1300);
            check(`${name} lies over it (${y})`, none(await onTop()), (await onTop()).join());
            if (y === 330) await shot(name.replace(/ /g, '-'));
            await shut(); await gone(name);
        }
    }
    await t.option('skyStMenu', true); await page.waitForTimeout(300);
    // SillyTavern's own small menus: where they meet, the menu is in front
    await drag(420);
    for (const [name, button, menu] of [['the ≡ menu', '#options_button', '#options'], ['the wand menu', '#extensionsMenuButton', '#extensionsMenu']]) {
        await page.locator(button).tap(); await page.waitForTimeout(900);
        const met = await page.evaluate((menu) => {
            const a = document.querySelector('.mst-sb-head').getBoundingClientRect(); const m = document.querySelector(menu); const b = m.getBoundingClientRect();
            const x = (Math.max(a.left, b.left) + Math.min(a.right, b.right)) / 2; const y = a.top + a.height / 2;
            return b.top < y && b.bottom > y ? !!document.elementFromPoint(x, y)?.closest(menu) : null;
        }, menu);
        check(`${name} is in front where they meet`, met !== false, String(met)); console.log('   met:', met);
        await shot(menu.slice(1));
        await page.evaluate((menu) => $(menu).fadeOut(0), menu); await page.waitForTimeout(500);
    }
    await finish();
})().catch((e) => { console.log('Error', e); process.exit(1); });
