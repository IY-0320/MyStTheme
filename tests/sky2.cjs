// The new "sky corridor" design while a real (fake AI) reply is written: send, stop button, words growing, end.
// Also the settings window: picking a design shows only that design's options.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const { S22U } = require('./device.cjs');
const path = require('path');
const URL_ = process.env.ST_URL || 'http://127.0.0.1:8000/';
const SHOTS = process.env.SHOT_DIR || '.';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const AI_PORT = 5055;
let bad = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? '  ok ' : '  FAIL'} ${name}${ok ? '' : `  ${more}`}`); if (!ok) bad++; };

/** SillyTavern on the fake AI, streaming. */
async function connect(page) {
    await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    await page.waitForTimeout(400);
    await page.evaluate(() => $('#chat_completion_source').val('custom').trigger('change'));
    await page.waitForTimeout(400);
    await page.evaluate((port) => {
        $('#custom_api_url_text').val(`http://127.0.0.1:${port}/v1`).trigger('input');
        $('#custom_model_id').val('fake-model').trigger('input');
        $('#stream_toggle').prop('checked', true).trigger('change');
        $('#api_button_openai').trigger('click');
    }, AI_PORT);
    await page.waitForFunction(() => SillyTavern.getContext().onlineStatus === 'Valid', null, { timeout: 20000 });
}

(async () => {
    const ai = spawn(process.execPath, [path.join(__dirname, 'fake-ai.cjs')], { env: { ...process.env, PORT: String(AI_PORT), STEP_MS: '45' }, stdio: 'ignore' });
    const browser = await chromium.launch();
    try {
        const page = await (await browser.newContext(S22U)).newPage();
        page.setDefaultTimeout(8000);
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e)));
        await page.goto(URL_);
        await page.waitForFunction(() => { try { return SillyTavern.getContext().characters.length > 0 && !!SillyTavern.getContext().extensionSettings.MyStTheme && !document.getElementById('preloader'); } catch { return false; } }, null, { timeout: 120000 });
        await page.evaluate(async (BASE) => {
            const c = SillyTavern.getContext();
            const mods = c.extensionSettings.MyStTheme.modules;
            const l = await import(`${BASE}/core/loader.js`);
            for (const r of Object.values(mods)) r.enabled = false;
            await l.syncModules();
            mods['dream-theme'].enabled = true;
            Object.assign(mods['dream-theme'].options, { design: 'classic', skyThink: 'plate', skyColor: 'dawn', skyTime: 'day', tapHide: true, topBar: false, sendBtn: true });
            await l.syncModules();
        }, BASE);
        await page.waitForTimeout(1500);

        /* the settings window */
        const shown = () => page.evaluate(() => [...document.querySelectorAll('#mst-settings [data-module="dream-theme"][data-key]')].filter((x) => x.getClientRects().length).map((x) => x.dataset.key));
        await page.evaluate(() => { document.querySelector('#extensions-settings-button .drawer-toggle').click(); });
        await page.waitForTimeout(700);
        await page.evaluate(() => document.querySelector('#mst-entry .mst-entry-head').click());
        await page.evaluate(() => document.querySelector('#mst-settings .mst-tab[data-tab="look"]').click());
        await page.evaluate(() => { if (document.querySelector('#mst-settings [data-body-for="dream-theme"]').hidden) document.querySelector('#mst-settings [data-more="dream-theme"]').click(); });
        await page.waitForTimeout(300);
        const one = await shown();
        if (!process.env.CLASSIC) await page.click('#mst-settings .mst-picks input[value="sky"]');
        await page.waitForTimeout(2500);
        // The new picker exposes colour swatches and shape rows instead of the classic selects.
        await page.waitForSelector('#mst-settings.mst-sk-set [data-shape="skyBreak"]');
        const two = await shown();
        const palette = await page.locator('#mst-settings [data-color]:visible').count();
        const breaks = await page.isVisible('#mst-settings [data-shape="skyBreak"]');
        check('the classic design shows no new options', one.includes('design') && one.includes('weirdDeco') && !one.includes('skyColor'), one.join());
        check('the new design shows its own, not the classic ones', palette === 3 && breaks && !two.includes('weirdDeco') && !two.includes('scene'), two.join());
        check('picking it in the window switches the look', await page.evaluate(() => document.documentElement.classList.contains('mst-sky')));
        await page.screenshot({ path: path.join(SHOTS, 'sky2-panel.png') });
        await page.evaluate(() => { document.querySelector('#mst-settings .mst-win-close, #mst-settings [data-action="close"], #mst-settings button[title="닫기"], #mst-settings button[aria-label="닫기"]').click(); document.querySelectorAll('.drawer-content.openDrawer .mst-dx-b').forEach((b) => b.click()); });

        /* a reply */
        await page.evaluate(async () => {
            const c = SillyTavern.getContext();
            await c.selectCharacterById(c.characters.findIndex((x) => x.avatar === 'default_Seraphina.png'));
            await c.executeSlashCommandsWithOptions('/newchat');
        });
        await connect(page);
        await page.waitForTimeout(800);
        const box = (s) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.width, r.height].map(Math.round).join('x'); }, s);
        check('the send button shows once connected', await box('#send_but') === '44x44', await box('#send_but'));
        await page.fill('#send_textarea', '여기 원래 이렇게 조용했어? 문은 열어 두고 갈게.');
        await page.screenshot({ path: path.join(SHOTS, 'sky2-typed.png') });
        await page.click('#send_but');
        await page.waitForSelector('#send_form .mes_stop', { state: 'visible' });
        await page.waitForTimeout(900);
        check('while it writes: a round stop button, no send button', await box('#send_form .mes_stop') === '44x44' && await box('#send_but') === '0x0', `${await box('#send_form .mes_stop')} ${await box('#send_but')}`);
        await page.screenshot({ path: path.join(SHOTS, 'sky2-writing.png') });
        const grows = await page.evaluate(async () => {
            let worst = 0; let n = 0;
            for (let i = 0; i < 15; i++) {
                const m = document.querySelector('#chat .last_mes');
                const at = (e) => e.getBoundingClientRect();
                worst = Math.max(worst, at(m.querySelector('.mes_text')).bottom - at(m).bottom, at(m.querySelector('.mes_text')).bottom - at(m.querySelector('.timestamp')).top);
                n += 1;
                await new Promise((r) => setTimeout(r, 100));
            }
            return { worst: Math.round(worst), n };
        });
        check('while it writes: the bubble grows with its words, the date stays under them', grows.worst <= 0, JSON.stringify(grows));
        await page.waitForSelector('#send_form .mes_stop', { state: 'hidden', timeout: 60000 });
        await page.waitForTimeout(600);
        const end = await page.evaluate(() => { const c = document.getElementById('chat'); return { rest: Math.round(c.scrollHeight - c.scrollTop - c.clientHeight), len: document.querySelector('#chat .last_mes .mes_text').textContent.length, user: document.querySelectorAll('#chat .mes[is_user="true"]').length }; });
        check('the reply arrived and the chat is at its end', end.len > 1000 && end.rest < 4 && end.user === 1, JSON.stringify(end));
        await page.screenshot({ path: path.join(SHOTS, 'sky2-end.png') });
        await page.click('#mst-in-regen');
        await page.waitForSelector('#send_form .mes_stop', { state: 'visible' });
        await page.click('#send_form .mes_stop');
        await page.waitForSelector('#send_form .mes_stop', { state: 'hidden' });
        check('again and stop work', true);
        check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    } catch (e) { bad++; console.log('Error', e); }
    await browser.close();
    ai.kill();
    console.log(bad ? `${bad} failed` : 'all passed');
    process.exit(bad ? 1 : 0);
})();
