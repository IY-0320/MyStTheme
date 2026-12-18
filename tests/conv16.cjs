// Floor manager part 2 (floor-manager): mark mode, the request, the result review, putting
// the edits into the floor, undo. Through a fake AI (tests/fake-ai.cjs on port 5006).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv16.cjs
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';
const AI_PORT = 5006;
const FILE = 'mst-floorpen';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
    { name: 'phone', context: require('./device.cjs').S22U },
];
const FLOOR = 'Alpha one is here.\n\nBeta two comes next.\n\n```\ncode line\n\ncode again\n```\n\nGamma three, *softly*.\n\nDelta four ends it.';
const SHOWN = '알파 하나.\n\n베타 둘.\n\n```\ncode line\n\ncode again\n```\n\n감마 셋.\n\n델타 넷.';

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

async function connect(page) {
    await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    await page.waitForTimeout(400);
    await page.evaluate(() => $('#chat_completion_source').val('custom').trigger('change'));
    await page.waitForTimeout(400);
    await page.evaluate((port) => {
        $('#custom_api_url_text').val(`http://127.0.0.1:${port}/v1`).trigger('input');
        $('#custom_model_id').val('fake-model').trigger('input');
        $('#stream_toggle').prop('checked', false).trigger('change');
        $('#api_button_openai').trigger('click');
    }, AI_PORT);
    await page.waitForFunction(() => SillyTavern.getContext().onlineStatus === 'Valid', null, { timeout: 20000 });
}

const openChat = (page) => page.evaluate(async ({ FILE, FLOOR, SHOWN }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
    chat.push({ name: ch.name, is_user: false, send_date: Date.now(), mes: 'Earlier story one.' });
    chat.push({ name: 'User', is_user: true, send_date: Date.now(), mes: 'Earlier user line.' });
    chat.push({ name: ch.name, is_user: false, send_date: Date.now(), mes: FLOOR, swipes: [FLOOR], swipe_id: 0, swipe_info: [{ send_date: Date.now(), extra: {} }], extra: { display_text: SHOWN } });
    chat.push({ name: 'User', is_user: true, send_date: Date.now(), mes: 'A later line.' });
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE, FLOOR, SHOWN });

const lastTask = () => fetch(`http://127.0.0.1:${AI_PORT}/v1/last`, { method: 'POST' }).then((r) => r.json());
const fileFloor = (page) => page.evaluate(async (FILE) => {
    const c = SillyTavern.getContext();
    const ch = c.characters[c.characterId];
    const r = await fetch('/api/chats/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, avatar_url: ch.avatar }) });
    const j = await r.json();
    return j[3];
}, FILE);

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const phone = cs.name === 'phone';
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 3).join(' / ')));
    const press = (loc) => (phone ? loc.tap() : loc.click());
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
    await setModules(page, {});
    await connect(page);
    await openChat(page);
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        c.extensionSettings.MyStTheme.modules['floor-manager'].data = { phrases: [{ id: 7, name: '짧게', text: 'Keep the lines short.', pin: false }], imported: { phrases: true }, myPrompt: 'MY EXTRA RULE' };
    });
    check('module on', (await setModules(page, { 'floor-manager': true }))[0] === 'on');

    await page.evaluate(() => document.getElementById('mst_fm_wand').click());
    await page.waitForTimeout(400);
    await page.fill('.mst-fm [data-field="query"]', '#2');
    await page.waitForTimeout(400);
    await press(page.locator('.mst-fm-card[data-floor="2"] .mst-fm-pre'));
    await page.waitForTimeout(300);

    // mark mode
    check('edit tab, mark mode', await page.$eval('.mst-fm-modes .on', (e) => e.dataset.mode) === 'mark');
    const paras = await page.$$eval('.mst-fm-para[data-para]', (l) => l.map((e) => e.dataset.para));
    check('4 paragraphs, code block fixed', JSON.stringify(paras) === '["1","2","3","4"]' && (await page.$$('.mst-fm-para.fixed')).length === 1);
    check('translation under paragraphs', (await page.$eval('.mst-fm-para[data-para="2"] .mst-fm-tr', (e) => e.textContent)) === '베타 둘.');
    check('generate off with nothing asked', await page.$eval('.mst-fm-foot [data-act="gen"]', (e) => e.disabled));

    await press(page.locator('.mst-fm-para[data-para="1"] .mst-fm-pline'));
    await page.waitForTimeout(200);
    check('note box opens with focus', await page.evaluate(() => document.activeElement?.dataset?.note === '1'));
    await page.locator('.mst-fm [data-note="1"]').fill('make it brighter');
    await press(page.locator('.mst-fm-para[data-para="1"] [data-act="paradone"]'));
    await page.waitForTimeout(200);
    check('paragraph marked', await page.$eval('.mst-fm-para[data-para="1"]', (e) => e.classList.contains('marked')));
    check('count 1', (await page.$eval('.mst-fm-meta b', (e) => e.textContent)) === '1');
    // note from a quick phrase on paragraph 3
    await press(page.locator('.mst-fm-para[data-para="3"] .mst-fm-pline'));
    await page.waitForTimeout(200);
    await press(page.locator('.mst-fm-para[data-para="3"] [data-act="picker"]'));
    await page.waitForTimeout(200);
    await press(page.locator('.mst-fm-para[data-para="3"] [data-act="pickphrase"]'));
    await page.waitForTimeout(200);
    check('quick phrase into note', (await page.$eval('.mst-fm [data-note="3"]', (e) => e.value)) === 'Keep the lines short.');
    await press(page.locator('.mst-fm-para[data-para="3"] [data-act="paradone"]'));
    // overall: phrase chip + text, turns 1, no world info
    await press(page.locator('.mst-fm-box [data-act="picker"]'));
    await page.waitForTimeout(200);
    await press(page.locator('.mst-fm-box [data-act="pickphrase"]'));
    await page.waitForTimeout(200);
    check('overall phrase chip', (await page.$$('.mst-fm-chipx')).length === 1);
    await page.locator('.mst-fm [data-field="overall"]').fill('Use more color words.');
    await page.locator('.mst-fm [data-field="wi"]').uncheck();
    check('generate on', !(await page.$eval('.mst-fm-foot [data-act="gen"]', (e) => e.disabled)));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fp-${cs.name}-mark.png` });

    await press(page.locator('.mst-fm-foot [data-act="gen"]'));
    await page.waitForSelector('.mst-fm-patch', { timeout: 20000 });
    const task = await lastTask();
    const sys = task.messages?.[0]?.content || '';
    const user = task.messages?.[1]?.content || '';
    check('request: my prompt first, rules', sys.startsWith('MY EXTRA RULE') && /related="/.test(sys));
    check('request: card and persona, no world info', /<character name="Seraphina">/.test(user) && !/<world_info>/.test(user));
    check('request: one turn before the floor', /Earlier story one\./.test(user) && /Earlier user line\./.test(user) && !/A later line/.test(user));
    check('request: paragraphs without code', /<p4>\nDelta four ends it\.\n<\/p4>/.test(user) && !/code line/.test(user.split('<message')[1] || ''));
    check('request: notes and overall', /p1: make it brighter/.test(user) && /p3: Keep the lines short\./.test(user) && /Overall: Keep the lines short\.\nUse more color words\./.test(user));

    // result view
    const kinds = await page.$$eval('.mst-fm-patch', (l) => l.map((e) => [e.querySelector('.mst-fm-pn').textContent, e.querySelector('.mst-fm-kind').textContent, e.classList.contains('take')]));
    check('patches: two marked taken, one related left out', JSON.stringify(kinds) === JSON.stringify([['P1', '표시한 문단', true], ['P2', '같이 고친 문단', false], ['P3', '표시한 문단', true]]), JSON.stringify(kinds));
    check('related reason shown', (await page.$eval('.mst-fm-patch[data-patch="1"] .mst-fm-reason', (e) => e.textContent)) === 'kept it consistent');
    check('put button counts 2', /2개 넣기/.test(await page.$eval('.mst-fm-foot [data-act="put"]', (e) => e.textContent)));
    await press(page.locator('.mst-fm-patch[data-patch="1"] [data-act="patchon"]'));
    await page.waitForTimeout(150);
    check('take related: 3', /3개 넣기/.test(await page.$eval('.mst-fm-foot [data-act="put"]', (e) => e.textContent)));
    // touch up the first rewrite
    await press(page.locator('.mst-fm-patch[data-patch="0"] [data-act="patchedit"]'));
    await page.waitForTimeout(150);
    await page.locator('.mst-fm [data-patchtext="0"]').fill('Alpha, touched up by hand.');
    await press(page.locator('.mst-fm-patch[data-patch="0"] [data-act="patchedit"]'));
    await page.waitForTimeout(150);
    // leave out P3
    await press(page.locator('.mst-fm-patch[data-patch="2"] [data-act="patchoff"]'));
    await page.waitForTimeout(150);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fp-${cs.name}-result.png` });

    // regenerate gives round 2, back to mark keeps notes
    await press(page.locator('.mst-fm-foot [data-act="gen"]'));
    await page.waitForFunction(() => /round 2/.test(document.querySelector('.mst-fm-patch .mst-fm-cmp.new')?.textContent || ''), null, { timeout: 20000 });
    check('regenerate replaces result', true);
    await press(page.locator('[data-act="backmark"]'));
    await page.waitForTimeout(200);
    check('back to mark keeps notes', await page.$$eval('.mst-fm-para.marked', (l) => l.length) === 2);
    await press(page.locator('.mst-fm-foot [data-act="showresult"]'));
    await page.waitForTimeout(200);
    await press(page.locator('.mst-fm-patch[data-patch="1"] [data-act="patchon"]'));
    await press(page.locator('.mst-fm-patch[data-patch="2"] [data-act="patchoff"]'));
    await page.waitForTimeout(150);

    // put in
    await press(page.locator('.mst-fm-foot [data-act="put"]'));
    await page.waitForTimeout(1500);
    const want = 'Rewritten floor paragraph 1, round 2.\n\nRelated fix 2, round 2.\n\n```\ncode line\n\ncode again\n```\n\nGamma three, *softly*.\n\nDelta four ends it.';
    const mem = await page.evaluate(() => SillyTavern.getContext().chat[2]);
    check('floor text replaced (code block kept)', mem.mes === want, JSON.stringify(mem.mes));
    check('swipe text too', mem.swipes?.[0] === want);
    check('chat block shows it', /Related fix 2, round 2/.test(await page.$eval('#chat .mes[mesid="2"] .mes_text', (e) => e.textContent)));
    check('saved to file', (await fileFloor(page))?.mes === want);
    check('undo bar shown', (await page.$('.mst-fm-undo')) !== null);
    check('back in mark mode, notes cleared', await page.$$eval('.mst-fm-para.marked', (l) => l.length) === 0);

    // undo
    await press(page.locator('.mst-fm-undo [data-act="undo"]'));
    await page.waitForTimeout(1500);
    check('undo puts the old text back', await page.evaluate((F) => SillyTavern.getContext().chat[2].mes === F, FLOOR));
    check('undo saved', (await fileFloor(page))?.mes === FLOOR);
    check('undo bar gone', (await page.$('.mst-fm-undo')) === null);

    // delete suggestion and overall-only request
    await press(page.locator('.mst-fm-para[data-para="4"] .mst-fm-pline'));
    await page.locator('.mst-fm [data-note="4"]').fill('delete this');
    await press(page.locator('.mst-fm-para[data-para="4"] [data-act="paradone"]'));
    await press(page.locator('.mst-fm-foot [data-act="gen"]'));
    await page.waitForSelector('.mst-fm-patch', { timeout: 20000 });
    check('delete suggestion', (await page.$eval('.mst-fm-patch .mst-fm-kind', (e) => e.textContent)) === '지우기 제안');
    await press(page.locator('.mst-fm-foot [data-act="put"]'));
    await page.waitForTimeout(1500);
    check('paragraph removed cleanly', await page.evaluate(() => SillyTavern.getContext().chat[2].mes) === 'Alpha one is here.\n\nBeta two comes next.\n\n```\ncode line\n\ncode again\n```\n\nGamma three, *softly*.');
    await press(page.locator('.mst-fm-undo [data-act="undo"]'));
    await page.waitForTimeout(1200);

    // the floor changed elsewhere: put is refused
    await press(page.locator('.mst-fm-para[data-para="1"] .mst-fm-pline'));
    await page.locator('.mst-fm [data-note="1"]').fill('again');
    await press(page.locator('.mst-fm-para[data-para="1"] [data-act="paradone"]'));
    await press(page.locator('.mst-fm-foot [data-act="gen"]'));
    await page.waitForSelector('.mst-fm-patch', { timeout: 20000 });
    await page.evaluate(() => { SillyTavern.getContext().chat[2].mes += ' (changed)'; });
    await press(page.locator('.mst-fm-foot [data-act="put"]'));
    await page.waitForTimeout(800);
    check('stale floor not overwritten', await page.evaluate(() => SillyTavern.getContext().chat[2].mes.endsWith(' (changed)')));
    await page.evaluate((F) => { SillyTavern.getContext().chat[2].mes = F; }, FLOOR);

    await setModules(page, {});
    check('no page errors', errors.length === 0, errors.join(' | '));
    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        const ch = c.characters[c.characterId];
        delete c.extensionSettings.MyStTheme.modules['floor-manager'].data;
        c.saveSettingsDebounced();
        await c.executeSlashCommandsWithOptions('/closechat');
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: ch.avatar }) });
    }, FILE);
    await page.evaluate(() => $('#main_api').val('textgenerationwebui').trigger('change'));
    await page.waitForTimeout(1500);
    await browser.close();
}

(async () => {
    // a fresh fake AI per case: its round counter starts again at 1
    for (const cs of CASES) {
        const ai = spawn(process.execPath, [path.join(__dirname, 'fake-ai.cjs')], { env: { ...process.env, PORT: String(AI_PORT) }, stdio: 'ignore' });
        await new Promise((r) => setTimeout(r, 500));
        try {
            await run(cs);
        } finally {
            ai.kill();
            await new Promise((r) => setTimeout(r, 300));
        }
    }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
