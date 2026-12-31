// Editing a second message while something still works on the first one (a translator that waits for its
// answer in MESSAGE_UPDATED). SillyTavern then forgets which message is open: confirm and cancel are dead.
// KIND=always: that work is done every time, not only for new words (then the second box opens late).
// PART=plain runs it without MST's modules, to see SillyTavern's own behaviour (no checks, only prints).
const { chromium } = require('playwright');
const { S22U } = require('./device.cjs');
const { start, setup, openChat, URL_, BASE } = require('./sky-kit.cjs');
const PLAIN_ST = process.env.PART === 'plain';

(async () => {
    const browser = await chromium.launch();
    const page = await (await browser.newContext(S22U)).newPage();
    page.setDefaultTimeout(8000);
    let bad = 0;
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const check = (label, ok, more = '') => { console.log(`${ok ? '  ok ' : PLAIN_ST ? '  -- dead:' : '  FAIL'} ${label}${ok ? '' : `  ${more}`}`); if (!ok && !PLAIN_ST) bad++; };
    await page.goto(URL_);
    await start(page);
    await setup(page, null);
    if (!PLAIN_ST) await page.evaluate(async (BASE) => {
        const l = await import(`${BASE}/core/loader.js`);
        const m = SillyTavern.getContext().extensionSettings.MyStTheme.modules;
        for (const id of ['edit-helper', 'dream-theme']) m[id].enabled = true;
        Object.assign(m['edit-helper'].options ??= {}, { bottomButtons: true });
        await l.syncModules();
    }, BASE);
    await openChat(page);
    await page.waitForTimeout(1000);
    await page.evaluate(() => {
        const { eventSource, eventTypes } = SillyTavern.getContext();
        window.SLOW = { MESSAGE_UPDATED: 0, MESSAGE_EDITED: 0 };
        // like a translator: slow the first time the words are new, at once when it has seen them
        const seen = {};
        for (const k of Object.keys(window.SLOW)) eventSource.on(eventTypes[k], (id) => {
            const mes = SillyTavern.getContext().chat[id]?.mes;
            if (window.ONCE && k === 'MESSAGE_UPDATED' && seen[id] === mes) return undefined;
            if (k === 'MESSAGE_UPDATED') seen[id] = mes;
            return new Promise((r) => setTimeout(r, window.SLOW[k]));
        });
    });
    const slow = (k, ms) => page.evaluate(([k, ms]) => { window.SLOW[k] = ms; }, [k, ms]);
    const press = (id, cls) => page.evaluate(([id, cls]) => document.querySelector(`#chat .mes[mesid="${id}"] ${cls}`)?.click(), [id, cls]);
    const box = () => page.evaluate(() => document.getElementById('curEditTextarea')?.closest('.mes').getAttribute('mesid') ?? null);
    const text = (id) => page.evaluate((id) => SillyTavern.getContext().chat[id].mes, id);
    const write = (t) => page.fill('#curEditTextarea', t);
    const opened = async (id, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await box() === String(id)) return Date.now() - t; await page.waitForTimeout(50); } return -1; };
    const closed = async (ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await box() === null) return Date.now() - t; await page.waitForTimeout(50); } return -1; };
    const saved = () => page.evaluate(async () => { const c = SillyTavern.getContext(); const ch = c.characters[c.characterId]; const r = await fetch('/api/chats/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: ch.chat, avatar_url: ch.avatar }) }); return (await r.json()).filter((m) => 'mes' in m).map((m) => m.mes); });

    await page.evaluate((once) => { window.ONCE = once; }, process.env.KIND !== 'always');
    // 1. edit one, confirm; then open another while the first is still being worked on
    await slow('MESSAGE_UPDATED', 3000);
    await press(2, '.mes_edit'); await opened(2, 3000); await write('첫 번째로 고친 글'); await press(2, '.mes_edit_done');
    check('the first box closes at once', await closed(1000) >= 0);
    await page.waitForTimeout(700);
    await press(0, '.mes_edit');
    const t0 = await opened(0, 8000);
    check('the second box opens', t0 >= 0 && (t0 < 900 || process.env.KIND === 'always'), `${t0}ms`);
    await write('두 번째로 고친 글');
    await page.waitForTimeout(4500); // the work on the first ends here
    if (!PLAIN_ST) check('the pair under the box is there', await page.locator('#chat .mst-eh-done').count() === 1);
    await press(0, PLAIN_ST ? '.mes_edit_done' : '.mst-eh-done');
    check('its confirm works after the first one is done', await closed(1500) >= 0, `box ${await box()}`);
    check('and the words are kept', await text(0) === '두 번째로 고친 글', await text(0));

    // 2. the same message again, the pencil pressed twice
    await page.waitForTimeout(3500);
    if (await box() !== null) { await page.reload(); await start(page); console.log('  (stuck, stopping here)'); await browser.close(); return; }
    await press(2, '.mes_edit'); await opened(2, 6000); await write('다시 고친 글'); await press(2, '.mes_edit_done'); await page.waitForTimeout(300);
    await press(2, '.mes_edit'); await page.waitForTimeout(200); await press(2, '.mes_edit');
    await opened(2, 8000); await page.waitForTimeout(6500); await write('세 번째 글');
    await press(2, '.mes_edit_done');
    check('the same message twice: confirm works', await closed(1500) >= 0, `box ${await box()}`);
    check('the words are kept too', await text(2) === '세 번째 글', await text(2));
    if (await box() !== null) { await browser.close(); return; }
    await page.waitForTimeout(3500);

    if (!PLAIN_ST) {
        // 3. something else made SillyTavern forget the open message
        const lose = () => page.evaluate(async () => { (await import('/script.js')).setEditedMessageId(undefined); });
        await slow('MESSAGE_UPDATED', 0);
        for (const [which, want] of [['.mes_edit_done', '길 잃은 글'], ['.mes_edit_cancel', '세 번째 글']]) {
            await press(2, '.mes_edit'); await opened(2, 3000); await write(which.includes('done') ? '길 잃은 글' : '버릴 글');
            await lose(); await press(2, which);
            check(`forgotten message, ${which}: closes`, await closed(1500) >= 0, `box ${await box()}`);
            check('with the right words', await text(2) === (which.includes('done') ? want : '길 잃은 글'), await text(2));
        }
        // 4. the forgotten box is still open and the pencil of another message is pressed
        await press(2, '.mes_edit'); await opened(2, 3000); await write('잊힌 채 고친 글'); await lose();
        await press(0, '.mes_edit');
        await page.waitForTimeout(2500);
        check('the next pencil: the forgotten words are confirmed', await text(2) === '잊힌 채 고친 글', await text(2));
        check('and only the new box is open', await page.evaluate(() => [...document.querySelectorAll('#chat .edit_textarea')].map((x) => x.closest('.mes').getAttribute('mesid')).join()) === '0');
        await write('마지막으로 고친 글'); await press(0, '.mst-eh-done');
        check('which closes as usual', await closed(1500) >= 0 && await text(0) === '마지막으로 고친 글', await text(0));
        await page.waitForTimeout(2500);
        const file = await saved();
        check('everything is in the chat file', file[0] === '마지막으로 고친 글' && file[2] === '잊힌 채 고친 글', JSON.stringify(file.map((x) => x.slice(0, 20))));
        // SillyTavern's own cancel throws this one when it forgot the message: that is the bug itself
        const others = errors.filter((e) => !/undefined \(reading 'mes'\)/.test(e));
        check('no other page errors', !others.length, others.join(' | ').slice(0, 300));
        check('no "could not save" notice', !await page.locator('.toast', { hasText: '저장하지 못했어요' }).count());
    }
    await setup(page, null);
    await page.waitForTimeout(1200);
    await browser.close();
    console.log(bad ? `${bad} FAILED` : 'all passed');
    process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.log('Error', e); process.exit(1); });
