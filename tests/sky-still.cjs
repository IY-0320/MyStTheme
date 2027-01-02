// Hiding and showing the input never moves the words on the screen: in the middle of a chat, near its end and
// at the very end (user 2027-01-02). Every frame is looked at, so a jump that is put right again counts too.
const { boot } = require('./sky-kit.cjs');

(async () => {
    const { page, openChat, check, shot, finish } = await boot('still');
    await openChat();
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const p = '"말을 했다." 그리고 *생각했다*. 창밖으로 구름이 흘러갔다. '.repeat(9);
        for (let i = 0; i < 12; i++) c.chat.push({ name: i % 2 ? c.chat[0].name : 'User', is_user: !(i % 2), send_date: Date.now(), mes: `${p}\n\n${p}${i}`, extra: {} });
        await c.saveChat();
        await c.openCharacterChat(c.chatId);
    });
    await page.waitForFunction(() => document.querySelectorAll('#chat > .mes').length > 8);
    await page.waitForTimeout(5000);

    /** Follows one paragraph that is on the screen while `act` runs; how far it ever was from its place. */
    const moved = async (act) => {
        await page.evaluate(() => {
            const box = document.querySelector('#chat').getBoundingClientRect();
            const el = [...document.querySelectorAll('#chat .mes_text p')].find((p) => { const r = p.getBoundingClientRect(); return r.bottom > box.top + 130 && r.top < box.bottom - 30; });
            const w = window.W = { on: true, far: 0, y: el.getBoundingClientRect().top };
            // read after the frame is painted: before that, sizes are still being dealt with
            const after = new MessageChannel();
            const loop = () => { if (w.on) requestAnimationFrame(() => after.port2.postMessage(0)); };
            after.port1.onmessage = () => { const d = el.getBoundingClientRect().top - w.y; if (Math.abs(d) > Math.abs(w.far)) w.far = d; loop(); };
            loop();
        });
        await act();
        await page.waitForTimeout(1100);
        return page.evaluate(() => { W.on = false; return Math.round(W.far * 10) / 10; });
    };
    const tucked = () => page.evaluate(() => document.documentElement.classList.contains('mst-tuck'));
    const end = () => page.evaluate(() => { const c = document.querySelector('#chat'); return Math.round(c.scrollHeight - c.scrollTop - c.clientHeight); });
    const hide = async () => page.touchscreen.tap(190, 300);
    const show = async () => page.touchscreen.tap(190, await page.evaluate(() => innerHeight - 6));

    for (const [name, back] of [['in the middle', 1500], ['near the end', 60], ['at the end', 0]]) {
        await page.evaluate((back) => { const c = document.querySelector('#chat'); c.scrollTop = c.scrollHeight - c.clientHeight - back; }, back);
        await page.waitForTimeout(500);
        const from = await end();
        const a = await moved(hide);
        check(`${name}: hidden, nothing moved`, await tucked() && Math.abs(a) <= 1, `${a}px`);
        await shot(`hidden-${back}`);
        const b = await moved(show);
        check(`${name}: shown, nothing moved`, !(await tucked()) && Math.abs(b) <= 1, `${b}px`);
        check(`${name}: the same distance to the end as before`, Math.abs(await end() - from) <= 1, `${from} -> ${await end()}`);
    }

    // hidden at the end, then read upwards and come back: no empty strip is left under the last words
    await hide();
    await page.waitForTimeout(1000);
    const strip = () => page.evaluate(() => { const c = document.querySelector('#chat'); return Math.round(c.scrollHeight - c.scrollTop - c.clientHeight - 0) + '/' + (c.style.paddingBottom || '0'); });
    await page.evaluate(() => { document.querySelector('#chat').scrollTop -= 700; });
    await page.waitForTimeout(300);
    await page.evaluate(() => { const c = document.querySelector('#chat'); c.scrollTop = c.scrollHeight; });
    await page.waitForTimeout(300);
    check('after reading upwards the end is at the lower edge again', await strip() === '0/0', await strip());
    const c = await moved(show);
    check('shown from there, nothing moved', Math.abs(c) <= 1, `${c}px`);

    // another chat starts without any of it
    await page.evaluate(() => { const c = document.querySelector('#chat'); c.scrollTop = c.scrollHeight; });
    await page.waitForTimeout(300);
    await hide();
    await page.waitForTimeout(1000);
    await page.evaluate(() => SillyTavern.getContext().openCharacterChat(SillyTavern.getContext().chatId));
    await page.waitForTimeout(4000);
    check('a chat opened anew: the input is there, the end is at the edge', !(await tucked()) && await end() <= 2 && await strip() === `${await end()}/0`, await strip());
    await finish();
})().catch((e) => { console.log('FAIL', String(e.stack).slice(0, 600)); process.exit(1); });
