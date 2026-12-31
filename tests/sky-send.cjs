// → only sends, "continue" has a button of its own; a list saved before that gets it beside the arrow.
// Needs the fake AI (started here).
const { spawn } = require('child_process');
const path = require('path');
const { boot } = require('./sky-kit.cjs');
const PORT = 5006;
(async () => {
    const ai = spawn(process.execPath, [path.join(__dirname, 'fake-ai.cjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
    process.on('exit', () => ai.kill());
    const t = await boot('sky-send', { tapHide: false });
    const { page, check, shot, finish } = t;
    await t.openChat();
    await page.waitForTimeout(800);
    await page.evaluate(() => $('#main_api').val('openai').trigger('change')); await page.waitForTimeout(400);
    await page.evaluate(() => $('#chat_completion_source').val('custom').trigger('change')); await page.waitForTimeout(400);
    await page.evaluate((port) => {
        $('#custom_api_url_text').val(`http://127.0.0.1:${port}/v1`).trigger('input');
        $('#custom_model_id').val('fake-model').trigger('input');
        $('#stream_toggle').prop('checked', false).trigger('change');
        $('#api_button_openai').trigger('click');
    }, PORT);
    await page.waitForFunction(() => SillyTavern.getContext().onlineStatus === 'Valid', null, { timeout: 20000 });
    await page.waitForTimeout(500);
    const chat = () => page.evaluate(() => { const c = SillyTavern.getContext().chat; const l = c.at(-1); return { n: c.length, user: !!l.is_user, len: l.mes.length, prev: c.at(-2)?.mes, at: document.body.dataset.generating ?? '' }; });
    const quiet = async (ok) => { for (let i = 0; i < 75; i++) { const c = await chat(); if (ok(c) && !c.at) return c; await page.waitForTimeout(200); } return chat(); };
    const tap = (id) => page.locator(id).tap();
    const said = () => page.evaluate(() => { const s = [...document.querySelectorAll('.toast-message')].map((e) => e.textContent).join(' '); toastr.clear(); return s; });

    const row = await page.evaluate(() => ['mst-in-more', 'mst-in-cont'].map((id) => { const b = document.getElementById(id); return [b.title, !!b.getClientRects().length, !!b.querySelector('svg, i')].join(); }));
    check('both stand in the row with their names', row.join('|') === '이어 쓰기,true,true|전송,true,true', row.join('|'));
    await shot('row');
    let a = await chat();
    await tap('#mst-in-more');
    let b = await quiet((c) => c.len > a.len);
    check('"continue" goes on with the last reply', b.n === a.n && b.len > a.len && !b.user, JSON.stringify([a, b]));

    await page.waitForTimeout(600); await said();
    await page.fill('#send_textarea', 'half a thought');
    a = await chat();
    await tap('#mst-in-more'); await page.waitForTimeout(900);
    b = await chat();
    check('with words in the input it sends nothing, says why and keeps them', b.n === a.n && b.len === a.len && await page.inputValue('#send_textarea') === 'half a thought' && /전송/.test(await said()), JSON.stringify([a, b]));
    await tap('#mst-in-cont');
    b = await quiet((c) => c.n === a.n + 2 && !c.user && c.len > 0);
    check('→ sends them', b.n === a.n + 2 && b.prev === 'half a thought' && await page.inputValue('#send_textarea') === '', JSON.stringify([a, b]));

    await page.waitForTimeout(600);
    await page.evaluate(() => SillyTavern.getContext().executeSlashCommandsWithOptions('/send only mine'));
    await page.waitForTimeout(700); await said();
    a = await chat();
    await tap('#mst-in-more'); await page.waitForTimeout(900);
    b = await chat();
    check('"continue" never writes onto my own message', b.n === a.n && b.len === a.len && b.user && /이어 쓸 답/.test(await said()), JSON.stringify([a, b]));
    await tap('#mst-in-cont');
    b = await quiet((c) => c.n === a.n + 1 && !c.user && c.len > 0);
    check('→ gets the reply to it', b.n === a.n + 1 && !b.user && b.prev === 'only mine', JSON.stringify([a, b]));

    // lists saved before
    const ids = () => page.evaluate(() => [...document.querySelectorAll('#leftSendForm > .mst-sk-ib')].filter((e) => e.getClientRects().length).map((e) => e.id).join());
    for (const [name, put, want] of [
        ['an old list gets it beside the arrow', { list: ['quick', 'cont', 'regen'], off: [] }, 'mst-in-quick,mst-in-more,mst-in-cont,mst-in-regen'],
        ['an old list without the arrow does not', { list: ['quick', 'regen'], off: [] }, 'mst-in-quick,mst-in-regen'],
        ['taken out in a new list it stays out', { list: ['quick', 'cont'], off: [], v: 2 }, 'mst-in-quick,mst-in-cont'],
        ['its tool put out before is enough', { list: ['cont', { key: 'st:option_continue', label: '이어서' }], off: [] }, 'mst-in-cont,mst-in-st-option_continue'],
    ]) {
        await t.option('skyPut', put); await page.waitForTimeout(300);
        const now = await ids();
        check(name, now === want, now);
    }
    await t.option('skyPut', null); await page.waitForTimeout(300);

    // more buttons than one line holds: two lines, never a column
    await page.evaluate(() => { for (let i = 0; i < 6; i++) { const d = document.createElement('div'); d.id = `other_icon_${i}`; d.className = 'fa-solid fa-star interactable'; d.title = `아이콘 ${i}`; document.getElementById(i % 2 ? 'leftSendForm' : 'rightSendForm').prepend(d); } });
    await page.waitForTimeout(500);
    const lines = await page.evaluate(() => { const r = [...document.querySelectorAll('#leftSendForm > *, #rightSendForm > *')].map((e) => e.getBoundingClientRect()).filter((x) => x.width); return [new Set(r.map((x) => Math.round((x.top + x.height / 2) / 12))).size, r.every((x) => x.left >= 0 && x.right <= innerWidth), Math.round(document.getElementById('nonQRFormItems').getBoundingClientRect().height)]; });
    check('too many buttons make lines, not a column', lines[0] <= (process.env.PHONE ? 4 : 2) && lines[1] && lines[2] < 230, lines.join());
    await shot('many');
    await finish();
    ai.kill();
})();
