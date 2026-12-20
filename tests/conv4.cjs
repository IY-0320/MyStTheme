// Answer info with real replies (fake AI on a custom connection):
// preset-stamp and wi-fired, the way the user checks them.
//   phase "real":     reply, name toast, stamp panel, toggle change mark, swipes, world info
//   phase "interpres": translation model recorded for Interpres Custom translations
//   phase "breeze":   replies stamped by breeze are shown after breeze is turned off
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv4.cjs [phase ...]
// The interpres and breeze phases need those extensions in third-party/
// (ST-Interpres-Codeblocks, breeze); they are switched on only for their phase.
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const AI_PORT = 5006;
const PHASES = process.argv.slice(2).length ? process.argv.slice(2) : ['real', 'interpres', 'breeze'];

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const setModules = (page, map) => page.evaluate(async ({ map, BASE }) => {
    const c = SillyTavern.getContext();
    const mods = c.extensionSettings.MyStTheme.modules;
    for (const rec of Object.values(mods)) rec.enabled = false;
    for (const [id, on] of Object.entries(map)) mods[id].enabled = on;
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, BASE });

/** Switch third-party extensions on/off (needs a reload). */
async function setExtensions(page, on) {
    await page.evaluate(async (on) => {
        const c = SillyTavern.getContext();
        const all = ['third-party/breeze', 'third-party/ST-Interpres-Codeblocks'];
        c.extensionSettings.disabledExtensions = all.filter((x) => !on.includes(x));
        c.saveSettingsDebounced();
        await new Promise((r) => setTimeout(r, 2500));
    }, on);
    await page.reload();
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
}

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

async function openChat(page, name) {
    await page.evaluate(async (name) => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: { world_info: 'MST Test Book' } }];
        for (let i = 0; i < 4; i++) {
            const user = i % 2 === 1;
            chat.push({ name: user ? 'User' : ch.name, is_user: user, send_date: Date.now(), mes: `[${i}] info test` });
        }
        await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: name, chat, avatar_url: ch.avatar, force: true }) });
        const book = { entries: { 0: { uid: 0, key: ['alpha'], keysecondary: [], comment: 'Entry Alpha', content: 'alpha text', constant: true, disable: false, order: 100, position: 0, probability: 100, useProbability: true }, 1: { uid: 1, key: ['zzzunused'], keysecondary: [], comment: 'Entry Beta', content: 'beta text', constant: false, disable: false, order: 100, position: 0, probability: 100, useProbability: true } } };
        await fetch('/api/worldinfo/edit', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: 'MST Test Book', data: book }) });
        await c.updateWorldInfoList();
        await c.selectCharacterById(c.characters.indexOf(ch));
        await c.openCharacterChat(name);
    }, name);
    await page.waitForTimeout(1200);
}

async function send(page, text) {
    await page.fill('#send_textarea', text);
    await page.click('#send_but');
    await page.waitForFunction(() => document.body.dataset.generating === 'true', null, { timeout: 10000 }).catch(() => {});
    await page.waitForFunction(() => !document.body.dataset.generating, null, { timeout: 60000 });
    await page.waitForTimeout(500);
}

const lastId = (page) => page.evaluate(() => SillyTavern.getContext().chat.length - 1);
const mes = (page, id) => page.locator(`#chat > .mes[mesid="${id}"]`);

async function press(page, locator, phone) {
    await locator.scrollIntoViewIfNeeded();
    if (phone) await locator.tap();
    else await locator.click();
}

async function toastText(page) {
    await page.waitForTimeout(400);
    const t = await page.locator('#toast-container .toast').last().textContent().catch(() => '');
    await page.evaluate(() => toastr.clear());
    await page.waitForTimeout(300);
    return t;
}

/** Flip a prompt toggle in the global prompt order (what the prompt manager shows). */
const flipToggle = (page, id) => page.evaluate((id) => {
    const cc = SillyTavern.getContext().chatCompletionSettings;
    const order = cc.prompt_order.find((o) => String(o.character_id) === '100001').order;
    const prompts = new Map(cc.prompts.map((p) => [p.identifier, p]));
    const entry = id ? order.find((e) => e.identifier === id) : order.find((e) => prompts.get(e.identifier) && !prompts.get(e.identifier).marker && e.identifier !== 'main');
    entry.enabled = !entry.enabled;
    return entry.identifier;
}, id);

async function openPanel(page, id, phone) {
    await press(page, mes(page, id).locator('.extraMesButtonsHint'), phone);
    await page.waitForTimeout(300);
    await press(page, mes(page, id).locator('.mst-stamp-btn'), phone);
    await page.waitForTimeout(300);
    return page.evaluate(() => {
        const p = document.querySelector('.mst-stamp-panel');
        if (!p) return null;
        const r = p.getBoundingClientRect();
        return { text: p.textContent, inside: r.top >= 0 && r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 };
    });
}

async function closePanel(page) {
    await page.locator('.mst-stamp-panel .mst-stamp-close').click();
    await page.waitForTimeout(200);
}

async function phaseReal(browser, phone) {
    console.log(`\n[real replies, ${phone ? 'phone' : 'desktop'}]`);
    const context = await browser.newContext(phone ? require('./device.cjs').S22U : { viewport: { width: 1300, height: 850 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    const st = await setModules(page, { 'preset-stamp': true, 'wi-fired': true });
    check('modules on', st.every((x) => x === 'on'), st.join(','));
    await connect(page);
    await openChat(page, 'mst-infotest');

    await send(page, 'hello');
    const a = await lastId(page);
    const stamp = await page.evaluate((id) => SillyTavern.getContext().chat[id].extra?.preset_stamp, a);
    check('reply stamped: model, connection, endpoint, preset', stamp?.model === 'fake-model' && stamp?.api === 'custom' && stamp?.endpoint === '127.0.0.1:5006' && !!stamp?.preset, JSON.stringify(stamp)?.slice(0, 140));
    check('world info mark: "월드인포 1" (only the always-on entry)', (await mes(page, a).locator('.mst-wi-chip').textContent().catch(() => '')) === '월드인포 1');

    await press(page, mes(page, a).locator('.name_text'), phone);
    const t1 = await toastText(page);
    check('AI name → toast with model and preset', t1.includes('fake-model') && t1.includes('프리셋') && t1.includes(stamp?.preset || '?'), t1.slice(0, 100));

    const p1 = await openPanel(page, a, phone);
    check('"…" → stamp button → panel on screen', !!p1?.inside, JSON.stringify(p1 && { inside: p1.inside }));
    check('panel: endpoint, time taken, tokens', !!p1 && p1.text.includes('127.0.0.1:5006') && p1.text.includes('든 시간') && p1.text.includes('토큰 개수'), p1?.text.slice(0, 160));
    await closePanel(page);

    const flipped = await flipToggle(page);
    await send(page, 'again');
    const b = await lastId(page);
    const chipB = await mes(page, b).locator('.mst-stamp-chip').textContent().catch(() => '');
    check('one toggle changed → "토글 1개 바뀜" on the next reply', chipB === '토글 1개 바뀜', chipB);

    // swipe: toggle back first, so the new swipe matches the first reply again
    await flipToggle(page, flipped);
    await press(page, mes(page, b).locator('.swipe_right'), phone);
    await page.waitForFunction(() => document.body.dataset.generating === 'true', null, { timeout: 10000 }).catch(() => {});
    await page.waitForFunction(() => !document.body.dataset.generating, null, { timeout: 60000 });
    await page.waitForTimeout(600);
    const sw = await page.evaluate((id) => {
        const m = SillyTavern.getContext().chat[id];
        return { swipe: m.swipe_id, n: m.swipes?.length, s0: m.swipe_info?.[0]?.extra?.preset_stamp?.toggles_key, s1: m.swipe_info?.[1]?.extra?.preset_stamp?.toggles_key };
    }, b);
    check('swipe 2 has its own stamp', sw.swipe === 1 && sw.n === 2 && !!sw.s1 && sw.s0 !== sw.s1, JSON.stringify(sw));
    check('swipe 2 (toggles same as before): no change mark', (await mes(page, b).locator('.mst-stamp-chip').count()) === 0);
    await press(page, mes(page, b).locator('.swipe_left'), phone);
    await page.waitForTimeout(800);
    const chipBack = await mes(page, b).locator('.mst-stamp-chip').textContent().catch(() => '');
    check('back to swipe 1: "토글 1개 바뀜" again', chipBack === '토글 1개 바뀜', chipBack);
    const p2 = await openPanel(page, b, phone);
    check('panel of swipe 1 lists the changed toggle', !!p2 && /새로 켬|끔/.test(p2.text), p2?.text.slice(0, 100));
    await closePanel(page);

    // world info list opens the entry
    await press(page, mes(page, a).locator('.mst-wi-chip'), phone);
    await page.waitForTimeout(300);
    const items = await page.locator('.mst-wi-pop .mst-wi-item').allTextContents();
    check('world info list: Entry Alpha', items.join('|') === 'Entry Alpha', items.join('|'));
    await press(page, page.locator('.mst-wi-pop .mst-wi-item').first(), phone);
    await page.waitForTimeout(2500);
    const opened = await page.evaluate(() => !!document.querySelector('#world_popup_entries_list .world_entry[uid="0"]') && $('#WorldInfo').is(':visible'));
    check('entry opened in the world info editor', opened);
    await page.evaluate(() => { if ($('#WorldInfo').is(':visible')) $('#WIDrawerIcon').trigger('click'); });

    await setModules(page, {});
    await page.waitForTimeout(1500);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await context.close();
}

async function phaseInterpres(browser) {
    console.log('\n[Interpres translation, phone]');
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    if (process.env.DEBUG) page.on('console', (m) => { if (/icb|Interpres|rror|번역/i.test(m.text())) console.log('console:', m.text().slice(0, 200)); });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await setExtensions(page, ['third-party/ST-Interpres-Codeblocks']);
    await setModules(page, { 'preset-stamp': true });
    await connect(page);
    await openChat(page, 'mst-transtest');
    await send(page, 'hello');
    const a = await lastId(page);
    // Interpres "current connection" mode → translated by the fake AI
    await page.evaluate(() => { const s = SillyTavern.getContext().extensionSettings.interpres_codeblocks; if (s) s.apiMode = 'current'; });
    // Interpres may translate a new reply by itself; press its button only if it did not
    const auto = await page.waitForFunction((id) => !!SillyTavern.getContext().chat[id].extra?.display_text, a, { timeout: 8000 }).then(() => true).catch(() => false);
    if (!auto) {
        await press(page, mes(page, a).locator('.extraMesButtonsHint'), true);
        await page.waitForTimeout(300);
        await press(page, mes(page, a).locator('.icb_msg_btn'), true);
    }
    console.log(`  (translated ${auto ? 'automatically' : 'with the button'})`);
    await page.waitForFunction((id) => !!SillyTavern.getContext().chat[id].extra?.display_text, a, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const rec = await page.evaluate((id) => SillyTavern.getContext().chat[id].extra?.preset_stamp_translation, a);
    if (process.env.DEBUG) console.log(await page.evaluate((id) => { const e = SillyTavern.getContext().chat[id].extra; return { keys: Object.keys(e), dt: (e.display_text || '').slice(0, 40), loaded: !!document.querySelector('.icb_msg_btn'), set: SillyTavern.getContext().extensionSettings.interpres_codeblocks?.apiMode }; }, a));
    check('translation done: translation model recorded', rec?.model === 'fake-model', JSON.stringify(rec));
    await press(page, mes(page, a).locator('.name_text'), true);
    const t = await toastText(page);
    check('toast shows the translation model', t.includes('번역 모델') && t.includes('fake-model'), t.slice(0, 120));
    await setModules(page, {});
    await setExtensions(page, []);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await context.close();
}

async function phaseBreeze(browser) {
    console.log('\n[old replies stamped by breeze, phone]');
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await setModules(page, {});
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        c.extensionSettings.breeze = c.extensionSettings.breeze || {};
        c.extensionSettings.breeze.enabled = { ...(c.extensionSettings.breeze.enabled || {}), preset_stamp: true, worldinfo_fired: true };
        c.saveSettingsDebounced();
    });
    await setExtensions(page, ['third-party/breeze']);
    await connect(page);
    await openChat(page, 'mst-breezetest');
    await send(page, 'hello from breeze time');
    const a = await lastId(page);
    const made = await page.evaluate((id) => { const e = SillyTavern.getContext().chat[id].extra || {}; return { stamp: e.preset_stamp, wi: e.breeze_wi }; }, a);
    check('breeze stamped the reply', !!made.stamp?.model, JSON.stringify(made.stamp)?.slice(0, 120));
    check('breeze recorded world info', Array.isArray(made.wi) && made.wi.length === 1, JSON.stringify(made.wi));
    await page.evaluate(() => SillyTavern.getContext().saveChat());
    await page.waitForTimeout(800);

    // breeze off, MST on
    await setExtensions(page, []);
    await setModules(page, { 'preset-stamp': true, 'wi-fired': true });
    await page.evaluate(async () => { const c = SillyTavern.getContext(); const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png'); await c.selectCharacterById(c.characters.indexOf(ch)); await c.openCharacterChat('mst-breezetest'); });
    await page.waitForTimeout(1500);
    await press(page, mes(page, a).locator('.name_text'), true);
    const t = await toastText(page);
    check('MST toast shows breeze\'s stamp', t.includes(made.stamp?.model || '?') && t.includes('프리셋'), t.slice(0, 120));
    const chip = await mes(page, a).locator('.mst-wi-chip').textContent().catch(() => '');
    check('MST shows breeze\'s world info record', chip === '월드인포 1', chip);
    const p = await openPanel(page, a, true);
    check('MST panel opens for the old reply', !!p?.inside && p.text.includes('프리셋'));
    await closePanel(page);
    await setModules(page, {});
    await page.waitForTimeout(1000);
    const breezeErrors = errors.filter((e) => !/breeze/i.test(e));
    check('no page errors (from MST)', breezeErrors.length === 0, breezeErrors.join(' | '));
    await context.close();
}

(async () => {
    const ai = spawn(process.execPath, [path.join(__dirname, 'fake-ai.cjs')], { env: { ...process.env, PORT: String(AI_PORT) }, stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 500));
    const browser = await chromium.launch();
    try {
        if (PHASES.includes('real')) { await phaseReal(browser, true); await phaseReal(browser, false); }
        if (PHASES.includes('interpres')) await phaseInterpres(browser);
        if (PHASES.includes('breeze')) await phaseBreeze(browser);
    } finally {
        // leave the test SillyTavern on text completion, extensions off
        const page = await (await browser.newContext()).newPage();
        await page.goto(ST_URL).catch(() => {});
        await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 }).catch(() => {});
        await page.evaluate(async () => {
            const c = SillyTavern.getContext();
            c.extensionSettings.disabledExtensions = ['third-party/breeze', 'third-party/ST-Interpres-Codeblocks'];
            $('#main_api').val('textgenerationwebui').trigger('change');
            c.saveSettingsDebounced();
            await new Promise((r) => setTimeout(r, 2500));
        }).catch(() => {});
        await browser.close();
        ai.kill();
    }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
