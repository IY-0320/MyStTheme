// Convenience modules, part 2 (preset-stamp, wi-fired).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv2.cjs
// Needs Seraphina. Makes chat "mst-stamptest" and lorebook "MST Test Book".
// There is no AI in the test, so generations are played by sending
// SillyTavern's own events by hand.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
    { name: 'phone', context: require('./device.cjs').S22U },
];

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const setModules = (page, map) => page.evaluate(async ({ map, BASE }) => {
    const c = SillyTavern.getContext();
    for (const rec of Object.values(c.extensionSettings.MyStTheme.modules)) rec.enabled = false;
    for (const [id, on] of Object.entries(map)) c.extensionSettings.MyStTheme.modules[id].enabled = on;
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, BASE });

async function setup(page) {
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
        for (let i = 0; i < 6; i++) {
            const user = i % 2 === 1;
            chat.push({ name: user ? 'User' : ch.name, is_user: user, send_date: Date.now(), mes: `[${i}] stamp test` });
        }
        await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: 'mst-stamptest', chat, avatar_url: ch.avatar, force: true }) });
        const book = { entries: { 0: { uid: 0, key: ['alpha'], keysecondary: [], comment: 'Entry Alpha', content: 'alpha text', constant: true, disable: false, order: 100, position: 0 }, 1: { uid: 1, key: ['beta'], keysecondary: [], comment: 'Entry Beta', content: 'beta text', constant: false, disable: false, order: 100, position: 0 } } };
        await fetch('/api/worldinfo/edit', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: 'MST Test Book', data: book }) });
        await c.updateWorldInfoList();
        await c.selectCharacterById(c.characters.indexOf(ch));
        await c.openCharacterChat('mst-stamptest');
    });
    await page.waitForTimeout(1200);
}

/** Play one generation: start → world info → reply → received. */
const fakeReply = (page, text, wi) => page.evaluate(async ({ text, wi }) => {
    const c = SillyTavern.getContext();
    await c.eventSource.emit(c.eventTypes.GENERATION_STARTED, 'normal', {}, false);
    if (wi) await c.eventSource.emit(c.eventTypes.WORLD_INFO_ACTIVATED, wi);
    const start = new Date(Date.now() - 4200).toISOString();
    const msg = { name: 'Seraphina', is_user: false, send_date: Date.now(), mes: text, gen_started: start, gen_finished: new Date().toISOString(), extra: { token_count: 321 } };
    c.chat.push(msg);
    c.addOneMessage(msg);
    const id = c.chat.length - 1;
    await c.eventSource.emit(c.eventTypes.MESSAGE_RECEIVED, id, 'normal');
    await c.eventSource.emit(c.eventTypes.CHARACTER_MESSAGE_RENDERED, id, 'normal');
    await c.eventSource.emit(c.eventTypes.GENERATION_ENDED, c.chat.length);
    await new Promise((r) => setTimeout(r, 200));
    return id;
}, { text, wi });

/** Flip the first real prompt toggle of the global prompt order; returns its identifier. */
const flipToggle = (page, back) => page.evaluate((back) => {
    const cc = SillyTavern.getContext().chatCompletionSettings;
    const order = cc.prompt_order.find((o) => String(o.character_id) === '100001').order;
    const prompts = new Map(cc.prompts.map((p) => [p.identifier, p]));
    const entry = back ? order.find((e) => e.identifier === back) : order.find((e) => prompts.get(e.identifier) && !prompts.get(e.identifier).marker);
    entry.enabled = !entry.enabled;
    return entry.identifier;
}, back);

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    const stt = await setModules(page, { 'preset-stamp': true, 'wi-fired': true });
    check('modules on', stt.every((x) => x === 'on'), stt.join(','));
    await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    await page.waitForTimeout(800);
    await setup(page);

    const wi = [
        { world: 'MST Test Book', uid: 0, constant: true, comment: 'Entry Alpha', key: ['alpha'] },
        { world: 'MST Test Book', uid: 1, constant: false, comment: 'Entry Beta', key: ['beta'] },
    ];
    const id1 = await fakeReply(page, 'first stamped reply', wi);
    const r1 = await page.evaluate((id) => {
        const c = SillyTavern.getContext();
        const m = c.chat[id];
        const stamp = m.extra?.preset_stamp;
        return { stamp, list: c.chatMetadata.preset_stamp_toggles?.[stamp?.toggles_key]?.length ?? 0, wi: m.extra?.mst_wi?.length ?? 0, btn: !!document.querySelector(`#chat > .mes[mesid="${id}"] .mst-stamp-btn`) };
    }, id1);
    check('reply stamped (preset, api, time)', !!r1.stamp && r1.stamp.api !== undefined && r1.stamp.at > 0 && 'preset' in r1.stamp, JSON.stringify(r1.stamp)?.slice(0, 120));
    check('toggle list kept once in the chat table', !!r1.stamp?.toggles_key && r1.list > 0 && !('toggles' in r1.stamp), `${r1.list} toggles`);
    check('used world info written to the reply', r1.wi === 2);
    check('stamp button added to the message', r1.btn);
    const chip1 = await page.locator(`#chat > .mes[mesid="${id1}"] .mst-wi-chip`).textContent().catch(() => '');
    check('"월드인포 2" mark in the name line', chip1 === '월드인포 2', chip1);

    // second reply after changing one toggle
    const flipped = await flipToggle(page);
    const id2 = await fakeReply(page, 'second stamped reply', null);
    const r2 = await page.evaluate((id) => ({
        chip: document.querySelector(`#chat > .mes[mesid="${id}"] .mst-stamp-chip`)?.textContent ?? '',
        wiChip: !!document.querySelector(`#chat > .mes[mesid="${id}"] .mst-wi-chip`),
        keys: Object.keys(SillyTavern.getContext().chatMetadata.preset_stamp_toggles || {}).length,
    }), id2);
    check('name line shows "토글 1개 바뀜"', r2.chip === '토글 1개 바뀜', r2.chip);
    check('no world info mark when none went in', !r2.wiChip);
    check('two different toggle lists in the table', r2.keys === 2, String(r2.keys));

    // toast from the name
    await page.locator(`#chat > .mes[mesid="${id2}"] .name_text`).click();
    await page.waitForTimeout(400);
    const toast = await page.locator('#toast-container .toast').last().textContent().catch(() => '');
    check('pressing the AI name shows the info toast', toast.includes('답 정보') && toast.includes('프리셋') && toast.includes('토글'), toast.slice(0, 90));
    await page.evaluate(() => toastr.clear());

    // panel from the stamp button
    await page.locator(`#chat > .mes[mesid="${id2}"] .mst-stamp-btn`).evaluate((el) => el.click());
    await page.waitForTimeout(300);
    const panel = await page.evaluate(() => {
        const p = document.querySelector('.mst-stamp-panel');
        if (!p) return null;
        const r = p.getBoundingClientRect();
        return { text: p.textContent, inside: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1, tags: p.querySelectorAll('.mst-stamp-tag').length, first: p.querySelector('.mst-stamp-toggles li .mst-stamp-tag') !== null };
    });
    check('panel opens on screen', !!panel?.inside);
    check('panel shows time taken and tokens', !!panel && panel.text.includes('든 시간') && panel.text.includes('4.2초') && panel.text.includes('321'), panel?.text.slice(0, 120));
    check('changed toggle listed first with its tag', !!panel && panel.tags === 1 && panel.first);
    await page.locator('.mst-stamp-panel .mst-stamp-close').click();
    check('panel closes', (await page.locator('.mst-stamp-panel').count()) === 0);

    // world info list and opening the entry
    await page.locator(`#chat > .mes[mesid="${id1}"] .mst-wi-chip`).click();
    await page.waitForTimeout(300);
    const items = await page.locator('.mst-wi-pop .mst-wi-item').allTextContents();
    check('world info list shows both entries', items.join('|') === 'Entry Alpha|Entry Beta', items.join('|'));
    await page.locator('.mst-wi-pop .mst-wi-item').nth(1).click();
    await page.waitForTimeout(2500);
    const opened = await page.evaluate(() => {
        const e = document.querySelector('#world_popup_entries_list .world_entry[uid="1"]');
        return { visible: !!e && e.getBoundingClientRect().height > 0, book: $('#world_editor_select option:selected').text(), open: !!e?.querySelector('.world_entry_edit, .inline-drawer-content') };
    });
    check('entry opened in the world info editor', opened.visible && opened.book === 'MST Test Book' && opened.open, JSON.stringify(opened));
    await page.evaluate(() => { if ($('#WorldInfo').is(':visible')) $('#WIDrawerIcon').trigger('click'); });
    await page.waitForTimeout(500);

    // records made by breeze before the switch are shown too
    const old = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const m = c.chat[2 * 0];
        const id = 0;
        m.extra = m.extra || {};
        m.extra.breeze_wi = [{ w: 'MST Test Book', u: 0, c: true, t: 'Entry Alpha' }];
        m.extra.preset_stamp = { model: 'old-model', api: 'openai', preset: 'Old Preset', at: Date.now() - 1e6, via: 'gen' };
        await c.eventSource.emit(c.eventTypes.MESSAGE_UPDATED, id);
        await new Promise((r) => setTimeout(r, 200));
        return document.querySelector('#chat > .mes[mesid="0"] .mst-wi-chip')?.textContent ?? '';
    });
    check('breeze world info record shown', old === '월드인포 1', old);
    await page.locator('#chat > .mes[mesid="0"] .name_text').click();
    await page.waitForTimeout(400);
    const oldToast = await page.locator('#toast-container .toast').last().textContent().catch(() => '');
    check('breeze stamp shown in the toast', oldToast.includes('Old Preset') && oldToast.includes('old-model'), oldToast.slice(0, 90));
    await page.evaluate(() => toastr.clear());

    // the new "checks" option in the settings panel
    const opt = await page.evaluate(async (BASE) => {
        const boxes = document.querySelectorAll('#mst-settings input[data-type="checks"][data-module="preset-stamp"]');
        const preset = [...boxes].find((b) => b.closest('.mst-opt-checks').textContent.includes('알림에 넣을 정보') && b.dataset.value === 'preset');
        preset.click();
        await new Promise((r) => setTimeout(r, 100));
        const after = SillyTavern.getContext().extensionSettings.MyStTheme.modules['preset-stamp'].options.toast;
        preset.click();
        await new Promise((r) => setTimeout(r, 100));
        const back = SillyTavern.getContext().extensionSettings.MyStTheme.modules['preset-stamp'].options.toast;
        return { n: boxes.length, after, back };
    }, BASE);
    check('settings: 26 checkboxes for the two lists', opt.n === 26, String(opt.n));
    check('settings: unchecking removes it, checking adds it back', !opt.after.includes('preset') && opt.back.includes('preset'), `${opt.after} / ${opt.back}`);

    await flipToggle(page, flipped);
    await page.evaluate(() => $('#main_api').val('textgenerationwebui').trigger('change'));
    await setModules(page, {});
    await page.waitForTimeout(300);
    const left = await page.evaluate(() => document.querySelectorAll('.mst-stamp-btn, .mst-stamp-chip, .mst-wi-chip').length);
    check('off: marks and buttons removed', left === 0, String(left));
    await page.waitForTimeout(1500);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
