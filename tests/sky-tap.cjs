// A tap on the chat sends the input away at once, and the person's own words are on the page as soon as the
// butterfly is (SillyTavern draws them only after the whole chat is saved: the save is held back here).
// The answers come from fake-ai.cjs, nothing goes out.
const { spawn } = require('child_process');
const path = require('path');
const { boot } = require('./sky-kit.cjs');
const PORT = 5007;

(async () => {
    const ai = spawn(process.execPath, [path.join(__dirname, 'fake-ai.cjs')], { env: { ...process.env, PORT: String(PORT), STEP_MS: '10', FIRST_MS: '1500' }, stdio: 'ignore' });
    process.on('exit', () => ai.kill());
    const { page, openChat, check, shot, finish, errors } = await boot('tap');
    await openChat();
    await page.waitForTimeout(1000);

    // ---- a tap on the chat
    const spot = () => page.evaluate(() => {
        const box = document.querySelector('#chat').getBoundingClientRect();
        for (const el of [...document.querySelectorAll('#chat .mes:not([is_user="true"]) .mes_text p')].reverse()) {
            const r = el.getBoundingClientRect();
            const y = r.top + r.height / 2;
            if (y > box.top + 60 && y < box.bottom - 40 && el.contains(document.elementFromPoint(r.left + 20, y))) return { x: r.left + 20, y };
        }
        return null;
    });
    const place = () => page.evaluate(() => ({ top: Math.round(document.querySelector('#form_sheld').getBoundingClientRect().top), vh: innerHeight, tuck: document.documentElement.classList.contains('mst-tuck') }));
    const words = await spot();
    check('words to tap', !!words);
    const before = await place();
    await page.evaluate(() => {
        window.T = {};
        document.addEventListener('pointerup', () => { T.up ??= performance.now(); }, { capture: true });
        const f = document.querySelector('#form_sheld');
        const loop = () => { if (T.up && f.getBoundingClientRect().top > innerHeight - 30) T.gone = performance.now() - T.up; else requestAnimationFrame(loop); };
        loop();
    });
    await page.touchscreen.tap(words.x, words.y);
    await page.waitForTimeout(900);
    const gone = await page.evaluate(() => Math.round(T.gone));
    check('the input is gone before a second tap could come', gone < 400, gone);
    let now = await place();
    check('it stays away, only the handle is left', now.tuck && now.vh - now.top <= 20 && now.vh - now.top >= 8, JSON.stringify(now));
    await page.touchscreen.tap(190, now.vh - 6);
    await page.waitForTimeout(600);
    now = await place();
    check('the handle brings it back', !now.tuck && now.top === before.top, JSON.stringify([before, now]));

    const again = await spot();
    const opens = await page.evaluate(() => { const m = SillyTavern.getContext().extensionSettings.MyStTheme.modules['edit-helper']; return !!m?.enabled && m.options?.tapEdit === '3'; });
    if (opens) for (let i = 0; i < 3; i++) { await page.touchscreen.tap(again.x, again.y); await page.waitForTimeout(90); }
    await page.waitForTimeout(900);
    now = await place();
    if (opens) check('three taps still open the editor, with the input not left half away', await page.evaluate(() => !!document.querySelector('#curEditTextarea')) && !now.tuck, JSON.stringify(now));
    check('nothing is left moved', await page.evaluate(() => !document.querySelector('#form_sheld').getAnimations().some((a) => a.effect.getTiming().fill === 'forwards')));
    if (opens) await page.evaluate(() => document.querySelector('.mes_edit_cancel:not([style*="none"])')?.click());
    await page.waitForTimeout(700);

    // ---- sending
    await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    await page.waitForTimeout(300);
    await page.evaluate(() => $('#chat_completion_source').val('custom').trigger('change'));
    await page.waitForTimeout(300);
    await page.evaluate((port) => {
        $('#custom_api_url_text').val(`http://127.0.0.1:${port}/v1`).trigger('input');
        $('#custom_model_id').val('fake-model').trigger('input');
        $('#stream_toggle').prop('checked', true).trigger('change');
        $('#api_button_openai').trigger('click');
    }, PORT);
    await page.waitForFunction(() => SillyTavern.getContext().onlineStatus === 'Valid', null, { timeout: 20000 });
    let hold = 1500;
    let saving = 0;
    await page.route('**/api/chats/save', async (route) => { saving++; await new Promise((r) => setTimeout(r, hold)); await route.continue(); saving--; });

    const watch = (mark) => page.evaluate((mark) => {
        const w = window.W = { on: true, frames: [], t: performance.now() };
        const chat = document.querySelector('#chat');
        const loop = () => {
            if (!w.on) return;
            const real = [...chat.querySelectorAll(':scope > .mes[is_user="true"]')].filter((m) => m.textContent.includes(mark));
            const drawn = [...chat.querySelectorAll('.mst-sk-sent')];
            const at = (real[0] ?? drawn[0])?.getBoundingClientRect();
            w.frames.push([Math.round(performance.now() - w.t), real.length, drawn.length, !!chat.querySelector('.mst-sk-wait'), at ? Math.round(at.top) : null, at ? Math.round(at.height) : null]);
            requestAnimationFrame(loop);
        };
        loop();
    }, mark);
    const seen = () => page.evaluate(() => { W.on = false; return W.frames; });
    // SillyTavern takes no new words until the answer is saved as well
    const idle = async () => {
        await page.waitForFunction(() => !document.body.dataset.generating, null, { timeout: 30000 });
        for (let calm = 0; calm < 6;) { await page.waitForTimeout(250); calm = saving ? 0 : calm + 1; }
    };

    const mine = await page.evaluate(() => SillyTavern.getContext().chat.filter((m) => m.is_user).length);
    await watch('첫째말');
    await page.evaluate(() => { document.querySelector('#send_textarea').value = '첫째말 *생각* "말"'; document.querySelector('#send_but').click(); });
    await page.waitForSelector('.mst-sk-wait');
    await page.waitForTimeout(600);
    const drawn = await page.evaluate(() => { const g = document.querySelector('.mst-sk-sent'); return { text: g?.querySelector('.mst-sk-mywords')?.innerHTML, below: !!g && g.getBoundingClientRect().bottom <= document.querySelector('.mst-sk-wait').getBoundingClientRect().top + 1, inChat: SillyTavern.getContext().chat.length, dom: document.querySelectorAll('#chat .mes').length }; });
    await shot('drawn');
    await page.waitForFunction(() => document.querySelector('#chat .mes[is_user="true"]:nth-last-child(-n+3) .mes_text')?.textContent.includes('첫째말') || [...document.querySelectorAll('#chat .mes[is_user="true"]')].some((m) => m.textContent.includes('첫째말')));
    await page.waitForTimeout(400);
    const f1 = await seen();
    const real = await page.evaluate(() => [...document.querySelectorAll('#chat .mes[is_user="true"]')].at(-1).querySelector('.mes_text').innerHTML);
    check('the words stand there with the butterfly', f1.filter((f) => f[3]).every((f) => f[1] + f[2] >= 1), JSON.stringify(f1.filter((f) => f[3] && f[1] + f[2] < 1).slice(0, 3)));
    check('before the save is done', f1.some((f) => f[2] === 1 && f[1] === 0));
    check('never two of them, never none again', f1.slice(f1.findIndex((f) => f[1] + f[2] > 0)).every((f) => f[1] + f[2] === 1), JSON.stringify(f1.filter((f) => f[1] + f[2] > 1).slice(0, 3)));
    check('the same words as the real one, above the butterfly', drawn.text === real && drawn.below, JSON.stringify([drawn, real]));
    const swap = f1.findIndex((f) => f[1] === 1);
    check('it stays in its place when the real one comes', Math.abs(f1[swap][4] + f1[swap][5] - f1[swap - 1][4] - f1[swap - 1][5]) <= 2, JSON.stringify([f1[swap - 1], f1[swap]]));
    await idle();
    const kept = await page.evaluate(() => ({ mine: SillyTavern.getContext().chat.filter((m) => m.is_user).length, left: document.querySelectorAll('.mst-sk-sent').length }));
    check('one message more in the chat, no drawing left', kept.mine === mine + 1 && !kept.left, JSON.stringify([mine, kept]));

    // words with a macro are filled in by SillyTavern: no drawing, and the butterfly waits for them
    await watch('둘째말');
    await page.evaluate(() => { document.querySelector('#send_textarea').value = '둘째말 {{char}}'; document.querySelector('#send_but').click(); });
    await page.waitForSelector('.mst-sk-wait');
    await page.waitForTimeout(200);
    const f2 = await seen();
    check('with a macro: the real words first, then the butterfly', f2.every((f) => !f[2] && (!f[3] || f[1] === 1)), JSON.stringify(f2.filter((f) => f[2] || (f[3] && !f[1])).slice(0, 3)));
    await idle();

    // another answer, nothing typed
    await watch('@@');
    await page.evaluate(() => { document.querySelector('#send_textarea').value = '남은 글'; document.querySelector('#option_regenerate').click(); });
    await page.waitForSelector('.mst-sk-wait');
    await page.waitForTimeout(300);
    const f3 = await seen();
    check('another answer draws no words, and what is typed stays', f3.every((f) => !f[2]) && await page.evaluate(() => document.querySelector('#send_textarea').value === '남은 글'));
    await idle();

    // stopped while it is saving
    hold = 1500;
    await page.evaluate(() => { document.querySelector('#send_textarea').value = '셋째말'; document.querySelector('#send_but').click(); });
    await page.waitForSelector('.mst-sk-sent');
    await page.evaluate(() => document.querySelector('#mes_stop').click());
    await page.waitForTimeout(300);
    check('stopped while it is saving: the butterfly goes, the words stay', await page.evaluate(() => !document.querySelector('.mst-sk-wait') && !!document.querySelector('.mst-sk-sent')));
    await page.waitForTimeout(4000);
    await idle();
    check('stopped: the words are there once', await page.evaluate(() => (document.querySelector('.mst-sk-sent, .mst-sk-wait') ? -1 : SillyTavern.getContext().chat.filter((m) => m.is_user).length)) === mine + 3);

    // a command on its own
    await page.evaluate(() => { document.querySelector('#send_textarea').value = '/echo 안녕'; document.querySelector('#send_but').click(); });
    await page.waitForTimeout(700);
    check('a command draws nothing', await page.evaluate(() => !document.querySelector('.mst-sk-sent, .mst-sk-wait')));
    errors.splice(0, errors.length, ...errors.filter((e) => !/Generation was aborted/.test(e))); // SillyTavern's own word for a stop
    ai.kill();
    await finish();
})().catch((e) => { console.log('FAIL', String(e.stack).slice(0, 600)); process.exit(1); });
