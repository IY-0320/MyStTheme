// Taps that did nothing (user 2026-12-31):
//   - a tap on the chat hides the input also when an edit box was left open somewhere off the screen,
//     and never while that box is in sight
//   - buttons outside the chat that move it are not undone by the "show the new reply" hold
//   - the question window's words are not larger than they need to be (SHOT_DIR: a picture of it)
const { chromium } = require('playwright');
const { S22U } = require('./device.cjs');
const { start, setup, openChat, PLAIN, URL_, BASE, SHOTS } = require('./sky-kit.cjs');

(async () => {
    const browser = await chromium.launch();
    const page = await (await browser.newContext(S22U)).newPage();
    page.setDefaultTimeout(8000);
    let bad = 0;
    const check = (label, ok, more = '') => { console.log(`${ok ? '  ok ' : '  FAIL'} ${label}${ok ? '' : `  ${more}`}`); if (!ok) bad++; };
    page.on('pageerror', (e) => check('no page errors', false, String(e)));
    await page.goto(URL_);
    await start(page);
    await setup(page, PLAIN);
    await page.evaluate(async (BASE) => {
        const m = SillyTavern.getContext().extensionSettings.MyStTheme.modules;
        for (const id of ['edit-helper', 'reply-focus', 'long-chat']) m[id].enabled = true;
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, BASE);
    await openChat(page);
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        const long = (n, w) => Array.from({ length: n }, (_, k) => `${w} ${k}. The rain kept falling on the old station roof while the lamps flickered one by one.`).join('\n\n');
        window.add = (user, n, w) => { const m = { name: user ? 'User' : 'Seraphina', is_user: user, send_date: Date.now(), mes: long(n, w) }; c.chat.push(m); c.addOneMessage(m); return c.chat.length - 1; };
        for (let i = 0; i < 6; i++) window.add(!!(i % 2), 8, 'Paragraph');
        // a row of buttons as extensions put above the input: the press counts at pointerup on the document
        const row = document.createElement('div');
        row.id = 'test-row';
        row.style.cssText = 'order:2;flex:0 0 100%;display:flex;height:40px;touch-action:pan-x';
        row.innerHTML = '<div style="flex:1" data-by="-500">up</div><div style="flex:1" data-by="500">down</div>';
        document.getElementById('send_form').prepend(row);
        let by = 0;
        row.addEventListener('pointerdown', (e) => { by = Number(e.target.dataset.by); });
        document.addEventListener('pointerup', () => { const n = by; by = 0; const chat = document.getElementById('chat'); if (n) Promise.resolve().then(() => chat.scrollTo({ top: chat.scrollTop + n, behavior: 'instant' })); });
    });
    await page.waitForTimeout(800);
    const top = () => page.evaluate(() => Math.round(document.getElementById('chat').scrollTop));
    const tucked = () => page.evaluate(() => document.documentElement.classList.contains('mst-tuck'));
    const tapWords = async () => {
        const at = await page.evaluate(() => { for (let y = 250; y < 600; y += 12) for (const x of [150, 200, 90]) if (document.elementFromPoint(x, y)?.closest('.mes_text') && !document.elementFromPoint(x, y).closest('textarea, a, button, .menu_button')) return { x, y }; return null; });
        await page.touchscreen.tap(at.x, at.y);
        await page.waitForTimeout(800);
    };
    const back = async () => { await page.evaluate(() => document.documentElement.classList.contains('mst-tuck') && document.getElementById('mst-tuck-handle').click()); await page.waitForTimeout(400); };
    const tapRow = async (word) => { const b = await page.locator('#test-row div', { hasText: word }).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(600); };

    await tapWords();
    check('a tap on the words hides the input', await tucked());
    await back();
    await page.evaluate(() => document.querySelector('#chat .mes[mesid="0"] .mes_edit').click());
    await page.waitForTimeout(500);
    await page.evaluate(() => { document.activeElement.blur(); document.querySelector('#chat .mes[mesid="0"]').scrollIntoView({ block: 'start' }); });
    await page.waitForTimeout(1800);
    await tapWords();
    check('not while an edit box is in sight', !await tucked());
    await back();
    await page.evaluate(() => { const c = document.getElementById('chat'); c.scrollTop = c.scrollHeight; });
    await page.waitForTimeout(600);
    await tapWords();
    check('an edit box left open off the screen does not stop it', await tucked());
    check('and its words are still there', await page.evaluate(() => !!document.querySelector('#chat .mes[mesid="0"] .edit_textarea')?.value));
    await back();
    await page.evaluate(() => document.querySelector('#chat .mes[mesid="0"] .mes_edit_cancel').click());
    await page.waitForTimeout(700);
    await back(); // the press on the cancel button was a tap on the chat too

    // a reply comes and is placed; then the row is pressed
    const reply = async (during) => {
        await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.eventSource.emit(c.eventTypes.GENERATION_STARTED, 'normal', {}, false); window.add(false, 14, 'Reply'); const x = document.getElementById('chat'); x.scrollTop = x.scrollHeight; });
        await page.waitForTimeout(400);
        await during?.();
        await page.evaluate(async () => { const c = SillyTavern.getContext(); const id = c.chat.length - 1; await c.eventSource.emit(c.eventTypes.MESSAGE_RECEIVED, id); await c.eventSource.emit(c.eventTypes.CHARACTER_MESSAGE_RENDERED, id); await c.eventSource.emit(c.eventTypes.GENERATION_ENDED, c.chat.length); });
        await page.waitForTimeout(500);
    };
    const start0 = () => page.evaluate(() => { const c = document.getElementById('chat').getBoundingClientRect(); return (document.querySelector('#chat .last_mes').getBoundingClientRect().top - c.top) / c.height; });
    await reply();
    const at = await start0();
    check('the start of a new reply is shown', at > 0 && at < 0.6, String(at));
    const t0 = await top();
    await tapRow('up');
    const t1 = await top();
    check('a button that moves the chat up right after a reply works', t1 < t0 - 300, `${t0} -> ${t1}`);
    await page.waitForTimeout(3200);
    await reply(async () => { await tapRow('up'); });
    const t2 = await start0();
    check('moved up while the reply came: it stays there', t2 > 0.6 || t2 < 0, String(t2));
    await page.waitForTimeout(3200);
    await reply(async () => { await page.locator('#send_textarea').tap(); });
    const t3 = await start0();
    check('only touching the input meanwhile: the new reply is still shown', t3 > 0 && t3 < 0.6, String(t3));

    await page.evaluate(() => { document.activeElement?.blur(); const { Popup, POPUP_TYPE } = SillyTavern.getContext(); new Popup('<h3>이대로 적용할까요?</h3><b>설치 1개</b><br>https://example.com/some/extension<br>확장은 채팅·설정·API 키에 접근할 수 있어요. 믿을 수 있는 곳에서 만든 것만 설치하세요.', POPUP_TYPE.CONFIRM, '', { okButton: '확인', cancelButton: '아니요' }).show(); });
    await page.waitForTimeout(900);
    const ask = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); const f = (q) => parseFloat(getComputedStyle(d.querySelector(q)).fontSize); const b = [...d.querySelectorAll('.popup-controls .menu_button')].filter((x) => x.offsetHeight); return { cls: d.className, title: f('.mst-sk-q'), words: f('.popup-content'), answer: f('.popup-button-ok'), low: Math.min(...b.map((x) => x.offsetHeight)) }; });
    check('the question is in quiet sizes', ask.title <= 22 && ask.words <= 15 && ask.answer <= 17, JSON.stringify(ask));
    check('its answers are still large enough for a finger', ask.low >= 44, String(ask.low));
    await page.screenshot({ path: `${SHOTS}/ask-text.png` });
    await page.locator('dialog[open] .popup-button-cancel').tap();
    await page.waitForTimeout(500);
    await setup(page, null);
    await page.waitForTimeout(1200);
    await browser.close();
    console.log(bad ? `${bad} FAILED` : 'all passed');
    process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.log('Error', e); process.exit(1); });
