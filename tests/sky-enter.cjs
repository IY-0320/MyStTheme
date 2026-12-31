// The new sky corridor, on the way between the start screen and a chat: every painted frame is looked at.
// Nothing of the classic design (its side panel) may show, and the input keeps its width and its rows.
const { boot } = require('./sky-kit.cjs');

(async () => {
    const { page, check, shot, finish, openChat } = await boot('sky-enter', { skyTime: 'night' });
    await openChat();
    await page.waitForTimeout(1500);
    const watch = () => page.evaluate(() => {
        window.mstSeen = { frames: 0, old: 0, left: 0, widths: new Set() };
        const look = () => {
            const s = window.mstSeen;
            s.frames++;
            if ([...document.querySelectorAll('#mst-side, #mst-side-tab, #mst-lobby, #mst-dc-row .mst-dc-dial')].some((e) => e.getClientRects().length)) s.old++;
            if (parseFloat(getComputedStyle(document.getElementById('sheld')).paddingLeft) > 0) s.left++;
            s.widths.add(Math.round(document.getElementById('send_form').getBoundingClientRect().width));
            window.mstLook = requestAnimationFrame(look);
        };
        look();
    });
    const seen = () => page.evaluate(() => { cancelAnimationFrame(window.mstLook); const s = window.mstSeen; return { ...s, widths: [...s.widths] }; });
    const clean = (name, s) => {
        check(`${name}: nothing of the classic design in ${s.frames} frames`, s.frames > 20 && !s.old && !s.left, JSON.stringify(s));
        check(`${name}: the input keeps its width`, s.widths.length === 1, JSON.stringify(s.widths));
    };
    const home = async () => { await page.evaluate(() => $('#option_close_chat').trigger('click')); await page.waitForSelector('.mst-sk-lb [data-row]'); await page.waitForTimeout(1200); };
    const inChat = () => page.waitForFunction(() => SillyTavern.getContext().characterId !== undefined && document.querySelectorAll('#chat .mes').length > 0 && !document.documentElement.classList.contains('mst-lobby'));

    await watch();
    await home();
    clean('chat to lobby', await seen());

    for (const [name, wait] of [['lobby to chat, fast', 0], ['lobby to chat, a slow server', 350]]) {
        const slow = async (r) => { await new Promise((ok) => setTimeout(ok, wait)); r.continue().catch(() => {}); };
        if (wait) await page.route('**/api/**', slow);
        await watch();
        await page.locator('.mst-sk-lb [data-row]').first().tap();
        await inChat();
        await page.waitForTimeout(1800);
        clean(name, await seen());
        if (wait) await page.unroute('**/api/**', slow);
        if (!wait) await home();
    }
    check('the picture is in the reply', await page.evaluate(() => !!document.querySelector('#chat .mst-sk-portrait')));
    check('the choice for the classic design is kept', await page.evaluate(() => typeof SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].data?.side?.open === 'boolean'));
    await shot('chat');
    await finish();
})();
