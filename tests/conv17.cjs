// Floor manager part 3 (floor-manager): find and replace, saved rules (and BaiBai import),
// "pick several", "edit by hand". No AI needed.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv17.cjs
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';
const FILE = 'mst-floorhand';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
    { name: 'phone', context: require('./device.cjs').S22U },
];
const FLOOR = 'Alpha one is here...\n\nBeta two comes next...\n\n```\ncode line\n\ncode again\n```\n\nGamma three, *softly*.\n\nDelta four ends it.';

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

const openChat = (page) => page.evaluate(async ({ FILE, FLOOR }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
    chat.push({ name: ch.name, is_user: false, send_date: Date.now(), mes: 'Earlier story one.' });
    chat.push({ name: 'User', is_user: true, send_date: Date.now(), mes: 'Earlier user line.' });
    chat.push({ name: ch.name, is_user: false, send_date: Date.now(), mes: FLOOR, swipes: [FLOOR], swipe_id: 0, swipe_info: [{ send_date: Date.now(), extra: {} }], extra: {} });
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE, FLOOR });

const mes = (page) => page.evaluate(() => SillyTavern.getContext().chat[2].mes);
const fileMes = (page) => page.evaluate(async (FILE) => {
    const c = SillyTavern.getContext();
    const ch = c.characters[c.characterId];
    const r = await fetch('/api/chats/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, avatar_url: ch.avatar }) });
    return (await r.json())[3]?.mes;
}, FILE);
const setMes = (page, t) => page.evaluate(async (t) => {
    const c = SillyTavern.getContext();
    c.chat[2].mes = t;
    c.chat[2].swipes[0] = t;
    c.updateMessageBlock(2, c.chat[2]);
    await c.saveChat();
}, t);

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const phone = cs.name === 'phone';
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 3).join(' / ')));
    page.on('dialog', (d) => d.accept());
    const press = (loc) => (phone ? loc.tap() : loc.click());
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
    await setModules(page, {});
    await openChat(page);
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        c.extensionSettings.baibai_pen = {
            phrases: [{ id: 1, name: '짧게', instruction: 'Keep it short.', favorite: false }],
            replaceRules: [
                { id: 11, name: '말줄임표', pattern: '\\.{3}', replacement: '…', isRegex: true, enabled: true },
                { id: 12, name: '꺼진 규칙', pattern: 'Delta', replacement: 'DELTA', isRegex: false, enabled: false },
            ],
        };
        delete c.extensionSettings.MyStTheme.modules['floor-manager'].data;
    });
    check('module on', (await setModules(page, { 'floor-manager': true }))[0] === 'on');
    const data = await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['floor-manager'].data);
    check('BaiBai rules imported', data.rules?.length === 2 && data.rules[0].isRegex && data.rules[1].enabled === false && data.imported.rules === true, JSON.stringify(data.rules));

    await page.evaluate(() => document.getElementById('mst_fm_wand').click());
    await page.waitForTimeout(400);
    await page.fill('.mst-fm [data-field="query"]', '#2');
    await page.waitForTimeout(400);
    await press(page.locator('.mst-fm-card[data-floor="2"] .mst-fm-pre'));
    await page.waitForTimeout(300);
    await press(page.locator('[data-act="overallfold"]'));
    await press(page.locator('[data-act="replacefold"]'));
    await page.waitForTimeout(200);
    check('rule list shows imported', (await page.$$('.mst-fm-rule')).length === 2 && (await page.$eval('.mst-fm-badge', (e) => e.textContent)) === '1');

    // plain find and replace
    check('replace off while empty', await page.$eval('[data-act="replace"]', (e) => e.disabled));
    await page.fill('.mst-fm [data-field="find"]', 'two');
    await page.fill('.mst-fm [data-field="repl"]', '$2');
    check('replace on', !(await page.$eval('[data-act="replace"]', (e) => e.disabled)));
    await press(page.locator('[data-act="replace"]'));
    await page.waitForTimeout(1200);
    check('plain replace puts text as is', (await mes(page)).includes('Beta $2 comes next'), await mes(page));
    check('saved to file', (await fileMes(page))?.includes('Beta $2 comes'));
    check('find box kept after write', (await page.$eval('.mst-fm [data-field="find"]', (e) => e.value)) === 'two');
    check('undo bar', (await page.$('.mst-fm-undo')) !== null);
    await press(page.locator('.mst-fm-undo [data-act="undo"]'));
    await page.waitForTimeout(1200);
    check('undo', (await mes(page)) === FLOOR);

    // pattern with group, /…/i form
    await page.fill('.mst-fm [data-field="find"]', '/(gamma) three/i');
    await page.fill('.mst-fm [data-field="repl"]', '$1 THREE');
    await page.locator('.mst-fm [data-field="regex"]').check();
    await press(page.locator('[data-act="replace"]'));
    await page.waitForTimeout(1200);
    check('pattern replace with $1 and flags', (await mes(page)).includes('Gamma THREE, *softly*.'), await mes(page));
    await setMes(page, FLOOR);
    await page.waitForTimeout(500);

    // broken pattern: nothing changes
    await page.fill('.mst-fm [data-field="find"]', '(unclosed');
    await press(page.locator('[data-act="replace"]'));
    await page.waitForTimeout(600);
    check('broken pattern changes nothing', (await mes(page)) === FLOOR);

    // save the quick find as a rule
    await page.fill('.mst-fm [data-field="find"]', 'Alpha');
    await page.fill('.mst-fm [data-field="repl"]', 'ALPHA');
    await page.locator('.mst-fm [data-field="regex"]').uncheck();
    await press(page.locator('[data-act="rquick"]'));
    await page.waitForTimeout(200);
    check('rule form filled from quick find', (await page.$eval('.mst-fm [data-rf="pattern"]', (e) => e.value)) === 'Alpha');
    await page.fill('.mst-fm [data-rf="name"]', '알파 크게');
    await press(page.locator('[data-act="rsave"]'));
    await page.waitForTimeout(200);
    check('rule saved', (await page.$$('.mst-fm-rule')).length === 3);
    // edit a rule: turn on the off one, then off the regex one
    await page.locator('.mst-fm-rule:nth-child(2) [data-ruleon]').check();
    await page.waitForTimeout(200);
    await page.locator('.mst-fm-rule:nth-child(1) [data-ruleon]').uncheck();
    await page.waitForTimeout(200);
    check('run button counts 2', /2개 돌리기/.test(await page.$eval('[data-act="rrun"]', (e) => e.textContent)));
    await press(page.locator('[data-act="rrun"]'));
    await page.waitForTimeout(1200);
    const after = await mes(page);
    check('rules run in order', after.startsWith('ALPHA one is here...') && after.endsWith('DELTA four ends it.'), after);
    await press(page.locator('.mst-fm-undo [data-act="undo"]'));
    await page.waitForTimeout(1000);
    // delete a rule through its form
    await press(page.locator('.mst-fm-rule:nth-child(3) [data-act="redit"]'));
    await page.waitForTimeout(200);
    await press(page.locator('[data-act="rdel"]'));
    await page.waitForTimeout(200);
    check('rule deleted', (await page.$$('.mst-fm-rule')).length === 2);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fh-${cs.name}-replace.png` });

    // pick several
    await press(page.locator('.mst-fm-modes [data-mode="multi"]'));
    await page.waitForTimeout(200);
    check('apply off with nothing', await page.$eval('[data-act="multiapply"]', (e) => e.disabled));
    await press(page.locator('.mst-fm-para[data-para="1"] .mst-fm-pline'));
    await press(page.locator('.mst-fm-para[data-para="3"] .mst-fm-pline'));
    await page.waitForTimeout(150);
    check('two picked', (await page.$$('.mst-fm-para.picked')).length === 2);
    await press(page.locator('[data-act="picker"][data-where="bulk"]'));
    await page.waitForTimeout(150);
    await press(page.locator('.mst-fm-picker [data-act="pickphrase"]'));
    await page.waitForTimeout(150);
    await page.fill('.mst-fm [data-field="bulk"]', 'Warmer tone.');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fh-${cs.name}-multi.png` });
    check('apply on, counts 2', /2문단에 넣기/.test(await page.$eval('[data-act="multiapply"]', (e) => e.textContent)) && !(await page.$eval('[data-act="multiapply"]', (e) => e.disabled)));
    await press(page.locator('[data-act="multiapply"]'));
    await page.waitForTimeout(250);
    check('back to mark mode', await page.$eval('.mst-fm-modes .on', (e) => e.dataset.mode) === 'mark');
    const notes = await page.$$eval('.mst-fm-para.marked .mst-fm-noteview', (l) => l.map((e) => e.textContent));
    check('notes on both', JSON.stringify(notes) === JSON.stringify(['Keep it short.\nWarmer tone.', 'Keep it short.\nWarmer tone.']), JSON.stringify(notes));

    // edit by hand
    await press(page.locator('.mst-fm-modes [data-mode="manual"]'));
    await page.waitForTimeout(200);
    check('one box per piece (code block too)', (await page.$$('.mst-fm-draft')).length === 5);
    check('save off until changed', await page.$eval('[data-act="manualsave"]', (e) => e.disabled));
    await page.fill('.mst-fm [data-draft="1"]', 'Beta was rewritten by hand.');
    await page.fill('.mst-fm [data-draft="4"]', '');
    await page.waitForTimeout(150);
    check('changed boxes marked', (await page.$$('.mst-fm-para.marked')).length === 2);
    await press(page.locator('[data-act="manualdrop"]'));
    await page.waitForTimeout(150);
    check('drop restores', (await page.$eval('.mst-fm [data-draft="1"]', (e) => e.value)) === 'Beta two comes next...');
    await page.fill('.mst-fm [data-draft="1"]', 'Beta was rewritten by hand.');
    await page.fill('.mst-fm [data-draft="4"]', '');
    await press(page.locator('[data-act="manualsave"]'));
    await page.waitForTimeout(1200);
    const want = 'Alpha one is here...\n\nBeta was rewritten by hand.\n\n```\ncode line\n\ncode again\n```\n\nGamma three, *softly*.';
    check('hand edit saved, empty paragraph dropped', (await mes(page)) === want, JSON.stringify(await mes(page)));
    check('in file', (await fileMes(page)) === want);
    check('chat block updated', /rewritten by hand/.test(await page.$eval('#chat .mes[mesid="2"] .mes_text', (e) => e.textContent)));
    await press(page.locator('.mst-fm-undo [data-act="undo"]'));
    await page.waitForTimeout(1000);
    check('undo hand edit', (await mes(page)) === FLOOR);
    if (SHOTS) {
        await press(page.locator('.mst-fm-modes [data-mode="manual"]'));
        await page.waitForTimeout(200);
        await page.screenshot({ path: `${SHOTS}/fh-${cs.name}-manual.png` });
    }

    await setModules(page, {});
    check('no page errors', errors.length === 0, errors.join(' | '));
    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        const ch = c.characters[c.characterId];
        delete c.extensionSettings.baibai_pen;
        delete c.extensionSettings.MyStTheme.modules['floor-manager'].data;
        c.saveSettingsDebounced();
        await c.executeSlashCommandsWithOptions('/closechat');
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: ch.avatar }) });
    }, FILE);
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
