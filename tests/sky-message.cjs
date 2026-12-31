// Exercise ST's own controls and events. No generation, network connection or paid API.
const { boot } = require('./sky-kit.cjs');
(async () => {
    const { page: p, openChat, option, check, shot, finish } = await boot('msg');
    await openChat();
    const pause = () => p.waitForTimeout(430);
    for (const [width, time, color] of [[360, 'day', 'dawn'], [430, 'night', 'film']]) {
        await p.setViewportSize({ width, height: 790 });
        await option('skyColor', color);
        await option('skyTime', time);
        await p.click('#mst-sk-menu');
        await pause();
        await shot('glass' + width);
        await p.click('.mst-sk-close');
        await p.click('.last_mes .mst-dc-more');
        await p.waitForSelector('.mst-sk-mframe');
        await shot('menu' + width);
        check('original actions retained', await p.locator('.mst-sk-mmenu .mst-dc-item').count() > 4);
        await p.keyboard.press('Escape');
        await pause();
        if (await p.isVisible('.mst-sk-mshade')) await p.mouse.click(3, 3);
        await p.evaluate(async () => {
            const c = SillyTavern.getContext();
            document.body.dataset.generating = 'true';
            await c.eventSource.emit(c.eventTypes.GENERATION_AFTER_COMMANDS, 'normal', {});
        });
        await p.waitForSelector('.mst-sk-wait');
        await p.waitForTimeout(1700);
        check('butterfly appears', await p.isVisible('.mst-sk-wait'));
        await shot('wait' + width);
        const oldTop = await p.evaluate(async () => {
            const c = SillyTavern.getContext();
            const chat = document.querySelector('#chat');
            chat.dispatchEvent(new Event('touchmove'));
            chat.scrollTop = 0;
            const edge = chat.offsetHeight;
            document.body.dataset.generating = 'false';
            await c.eventSource.emit(c.eventTypes.GENERATION_ENDED, c.chat.length);
            return edge;
        });
        await pause();
        // SillyTavern keeps the lower edge in place when the input takes another height (its buttons come back)
        check('finishing does not pull a reader down', await p.evaluate(t => { const el = document.querySelector('#chat'); return Math.abs(el.scrollTop + el.offsetHeight - t) < 3; }, oldTop));
        await p.evaluate(() => { const el = document.querySelector('#chat'); el.scrollTop = el.scrollHeight; });
        await pause();
        check('stop clears the butterfly', !await p.isVisible('.mst-sk-wait'));
        for (const kind of ['text', 'ticket', 'long']) {
            await option('skyAsk', kind === 'text' ? kind : 'ticket');
            await p.evaluate(long => {
                const c = SillyTavern.getContext();
                window.result = c.callGenericPopup('<h3>이 대화를 지울까요?</h3>' + '지우면 되돌릴 수 없어요.'.repeat(long ? 35 : 1), c.POPUP_TYPE.CONFIRM);
            }, kind === 'long');
            await p.waitForSelector('dialog.mst-sk-ask');
            await pause();
            await shot(kind + width);
            check(kind + ' shape', (await p.isVisible('.mst-sk-ticket')) === (kind === 'ticket'));
            await p.click('dialog[open] .popup-button-cancel');
            check('cancel returns', !(await p.evaluate(() => window.result)));
        }
        await p.evaluate(() => {
            for (const [kind, msg] of [['success', '저장했어요'], ['warning', '이름을 적어 주세요'], ['error', '연결을 확인해 주세요']]) {
                toastr[kind](msg, '', { timeOut: 0, extendedTimeOut: 0 });
            }
        });
        await pause();
        await shot('notices' + width);
        check('only the newest has a line', await p.locator('.mst-sk-late:visible').count() === 1);
        await p.locator('.toast-close-button').first().click();
        await p.evaluate(() => toastr.clear());
        await pause();
    }
    await finish();
})().catch(e => { console.error(e); process.exit(1); });
