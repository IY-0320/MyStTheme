// Dreamcore theme stage 4: quick reply panel with folders, preset panel, 꺼내기, on a phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme6.cjs
const { chromium, devices } = require('playwright');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';
const FILE = 'mst-theme6';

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
    // 0.1.78: the bottom bar fades until touched and the first tap only shows it; these checks press it directly
    if (mods['dream-theme']) { mods['dream-theme'].options ??= {}; mods['dream-theme'].options.tapHide = false; }
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, BASE });

const setOption = (page, key, value) => page.evaluate(async ({ key, value, BASE }) => {
    const c = SillyTavern.getContext();
    c.extensionSettings.MyStTheme.modules['dream-theme'].options[key] = value;
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.notifyOptionChange('dream-theme', key);
}, { key, value, BASE });

const openChat = (page) => page.evaluate(async (FILE) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
        { name: ch.name, is_user: false, send_date: now, mes: 'Hello there.' },
        { name: 'User', is_user: true, send_date: now, mes: 'Hi!' },
        { name: ch.name, is_user: false, send_date: now, mes: 'How are you?' }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, FILE);

const drawerOpen = (page, holder) => page.evaluate((h) => !!document.querySelector(`#${h} > .drawer-content.openDrawer, #${h} .drawer-content.openDrawer`), holder);
const closeDrawers = (page) => page.evaluate(() => { $('.openDrawer').not('.pinnedOpen').toggleClass('closedDrawer openDrawer'); });

const qrLook = (page) => page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const box = (el) => (el ? el.getBoundingClientRect().toJSON() : null);
    const p = q('#mst-qr');
    return {
        open: !!p && !p.hidden && getComputedStyle(p).display !== 'none',
        box: box(p),
        input: box(q('#send_form')),
        tabs: [...document.querySelectorAll('#mst-qr .mst-qr-tab')].map((t) => t.textContent.trim() + (t.classList.contains('on') ? '*' : '')),
        cells: [...document.querySelectorAll('#mst-qr .mst-qr-b')].map((b) => [...b.children].map((x) => x.textContent.trim()).filter(Boolean).join(' ') + (b.classList.contains('mst-qr-folder') ? '[F]' : '')),
        path: q('#mst-qr .mst-qr-path b')?.textContent.trim() ?? '',
        self: !!q('#mst-qr .mst-qr-run'),
        bar: q('#qr--bar') ? getComputedStyle(q('#qr--bar')).display : 'none',
    };
});
const vars = (page) => page.evaluate(() => ({ ...(SillyTavern.getContext().chatMetadata.variables ?? {}) }));
const qrCell = (page, text) => page.locator('#mst-qr .mst-qr-b', { hasText: text }).first();
async function longPress(page, loc) {
    const r = await loc.boundingBox();
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
    await page.waitForTimeout(200);
}

async function run(browser) {
    console.log('\n[phone]');
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
    await setModules(page, {});
    await openChat(page);
    await page.waitForTimeout(600);
    // test quick reply sets: MST기본 on the bar, MST헬퍼프롬 only as folder content
    await page.evaluate(() => {
        const a = globalThis.quickReplyApi;
        for (const n of a.listGlobalSets()) a.removeGlobalSet(n);
        a.addGlobalSet('MST기본', true);
        const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].data;
        if (d?.side) delete d.side.shorts;
        for (const q of a.getSetByName('MST기본').qrList.filter((x) => !['계속', '다시 써 줘'].includes(x.label))) q.delete();
    });
    const st = await setModules(page, { 'dream-theme': true });
    check('module on', st[0] === 'on', st[0]);
    await page.waitForTimeout(500);

    /* ---------- quick reply panel ---------- */
    let Q = await qrLook(page);
    check('SillyTavern quick reply bar hidden, panel closed', Q.bar === 'none' && !Q.open, Q.bar);
    await page.click('#mst-side [data-short="quick"]');
    await page.waitForTimeout(300);
    Q = await qrLook(page);
    check('빠른 opens the panel under the input', Q.open && Q.box.top >= Q.input.bottom - 1, `${JSON.stringify(Q.box)} input ${Q.input?.bottom}`);
    check('tabs = sets on the bar', Q.tabs.join(',') === 'MST기본*', Q.tabs.join(','));
    check('numbered buttons + 폴더 만들기', Q.cells.join('|') === '1 계속|2 다시 써 줘|＋ 폴더 만들기', Q.cells.join('|'));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't6-qr.png') });
    await qrCell(page, '계속').click();
    await page.waitForTimeout(500);
    check('tap runs the quick reply', (await vars(page)).mstq1 === 'a', JSON.stringify(await vars(page)));

    // make a folder
    await qrCell(page, '폴더 만들기').click();
    await page.waitForTimeout(200);
    await page.fill('#mst-qr .mst-qr-name', '헬퍼');
    const choices = await page.evaluate(() => [...document.querySelectorAll('#mst-qr input[name="in"]')].map((i) => i.value));
    check('folder form lists the other sets (not the one it goes in)', choices.includes('MST헬퍼프롬') && !choices.includes('MST기본'), choices.join(','));
    await page.check('#mst-qr input[name="in"][value="MST헬퍼프롬"]');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't6-make.png') });
    await page.click('#mst-qr [data-act="make-ok"]');
    await page.waitForTimeout(300);
    Q = await qrLook(page);
    const link = await page.evaluate(() => globalThis.quickReplyApi.getQrByLabel('MST기본', '헬퍼')?.contextList.map((c) => c.set?.name));
    check('폴더 만들기 = /qr-contextadd set="MST기본" label="헬퍼" MST헬퍼프롬', JSON.stringify(link) === '["MST헬퍼프롬"]', JSON.stringify(link));
    check('folder shows as 📁', Q.cells.some((c) => c.endsWith('헬퍼[F]')), Q.cells.join('|'));
    await qrCell(page, '헬퍼').click();
    await page.waitForTimeout(200);
    Q = await qrLook(page);
    check('folder opens its items', Q.path.includes('헬퍼') && Q.cells.join('|') === '1 도움1' && !Q.self, `${Q.path} ${Q.cells.join('|')}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't6-folder.png') });
    await qrCell(page, '도움1').click();
    await page.waitForTimeout(500);
    check('item in a folder runs', (await vars(page)).mstq2 === 'b');
    await page.click('#mst-qr [data-act="back"]');
    await page.waitForTimeout(150);
    Q = await qrLook(page);
    check('‹ 뒤로 goes back to the set', Q.tabs.length === 1 && Q.cells.length === 4, Q.cells.join('|'));

    // a folder whose button has a message, chained: runs like SillyTavern's context menu
    await page.evaluate(() => {
        const a = globalThis.quickReplyApi;
        a.createQuickReply('MST기본', '묶음', { message: '/setvar key=mstp 1' });
        a.createContextItem('MST기본', '묶음', 'MST헬퍼프롬', true);
    });
    await page.click('#mst-side [data-short="quick"]');
    await page.click('#mst-side [data-short="quick"]');
    await page.waitForTimeout(200);
    await qrCell(page, '묶음').click();
    await page.waitForTimeout(200);
    Q = await qrLook(page);
    check('folder with a message: "▶ 이 버튼 실행"', Q.self);
    await page.evaluate(() => { delete SillyTavern.getContext().chatMetadata.variables.mstp; delete SillyTavern.getContext().chatMetadata.variables.mstq2; });
    await qrCell(page, '도움1').click();
    await page.waitForTimeout(500);
    let V = await vars(page);
    check('chained item runs the folder button first, then itself', V.mstp === '1' && V.mstq2 === 'b', JSON.stringify(V));
    await page.evaluate(() => { delete SillyTavern.getContext().chatMetadata.variables.mstp; });
    await page.click('#mst-qr [data-act="self"]');
    await page.waitForTimeout(500);
    check('▶ runs the folder button itself', (await vars(page)).mstp === '1');
    await page.click('#mst-qr [data-act="back"]');
    await page.waitForTimeout(150);

    // long press a folder: change what is in it
    await longPress(page, qrCell(page, '헬퍼'));
    const editing = await page.evaluate(() => !!document.querySelector('#mst-qr [data-act="edit-ok"]') && document.querySelector('#mst-qr input[value="MST헬퍼프롬"]').checked);
    check('long press on a folder opens its form, its set ticked', editing);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't6-edit.png') });
    await page.uncheck('#mst-qr input[name="in"][value="MST헬퍼프롬"]');
    await page.click('#mst-qr [data-act="edit-ok"]');
    await page.waitForTimeout(300);
    Q = await qrLook(page);
    const after = await page.evaluate(() => globalThis.quickReplyApi.getQrByLabel('MST기본', '헬퍼')?.contextList.filter((c) => c.set).length);
    check('unticked: link removed, no longer a folder', after === 0 && Q.cells.some((c) => c.endsWith('헬퍼')) && !Q.cells.some((c) => c.endsWith('헬퍼[F]')), `${after} ${Q.cells.join('|')}`);
    await longPress(page, qrCell(page, '헬퍼'));
    const editor = await page.waitForSelector('#qr--modalEditor', { timeout: 3000 }).then(() => true).catch(() => false);
    check('long press on a plain button opens SillyTavern\'s editor', editor);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    // put it back as a folder and remove it with 폴더 풀기
    await page.evaluate(() => globalThis.quickReplyApi.createContextItem('MST기본', '헬퍼', 'MST헬퍼프롬', false));
    if (!(await qrLook(page)).open) await page.click('#mst-side [data-short="quick"]');
    else { await page.click('#mst-side [data-short="quick"]'); await page.click('#mst-side [data-short="quick"]'); }
    await page.waitForTimeout(200);
    await longPress(page, qrCell(page, '헬퍼'));
    await page.click('#mst-qr [data-act="edit-drop"]');
    await page.waitForTimeout(300);
    await page.click('.popup .popup-button-ok');
    await page.waitForTimeout(400);
    const gone = await page.evaluate(() => !globalThis.quickReplyApi.getQrByLabel('MST기본', '헬퍼') && !!globalThis.quickReplyApi.getQrByLabel('MST기본', '묶음'));
    check('폴더 풀기 on an empty-message folder removes that button only', gone);

    // keyboard
    await page.click('#mst-qr [data-act="kb"]');
    await page.waitForTimeout(200);
    Q = await qrLook(page);
    check('⌨ 키보드로 closes the panel and goes to the input', !Q.open && await page.evaluate(() => document.activeElement?.id === 'send_textarea'));
    await page.evaluate(() => document.activeElement?.blur());
    await page.click('#mst-side [data-short="quick"]');
    await page.waitForTimeout(150);
    await page.focus('#send_textarea');
    await page.waitForTimeout(150);
    check('typing closes the panel', !(await qrLook(page)).open);
    await page.evaluate(() => document.activeElement?.blur());
    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(200);
    await page.click('#mst-dial [data-act="quick"]');
    await page.waitForTimeout(400);
    check('half moon 퀵리플 opens the panel', (await qrLook(page)).open);
    await page.click('#mst-qr [data-act="kb"]');
    await page.evaluate(() => document.activeElement?.blur());

    /* ---------- preset panel ---------- */
    await page.evaluate(async () => {
        $('#main_api').val('openai').trigger('change');
        await new Promise((r) => setTimeout(r, 800));
    });
    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(500);
    await page.click('#mst-dial .mst-dial-b[data-act="preset"]');
    await page.waitForTimeout(400);
    const P = () => page.evaluate(() => {
        const p = document.querySelector('#mst-preset');
        return {
            open: !!p && !p.hidden && getComputedStyle(p).display !== 'none',
            box: p?.getBoundingClientRect().toJSON(),
            side: document.querySelector('#mst-side')?.getBoundingClientRect().right,
            items: [...document.querySelectorAll('#mst-preset .mst-pr-item')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
            rows: [...document.querySelectorAll('#mst-preset .mst-pr-row')].map((r) => r.textContent.trim() + (r.classList.contains('on') ? ':on' : ':off')),
        };
    });
    let R = await P();
    check('프리셋 opens the panel next to the side panel', R.open && R.box.left >= R.side, `${JSON.stringify(R.box)} side ${R.side}`);
    check('presets listed, current one ✓ with model · temperature', R.items.some((t) => t.startsWith('✓ Default')) && R.items.some((t) => /^MST 시험.*0\.7/.test(t)), R.items.join(' | '));
    const stRows = await page.evaluate(() => [...document.querySelectorAll('#completion_prompt_manager_list li[data-pm-identifier]')].filter((li) => li.querySelector('.prompt-manager-toggle-action')).length);
    check('함께 보낼 것: every prompt that has a switch', R.rows.length > 0 && R.rows.length === stRows, `${R.rows.length} vs ${stRows}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't6-preset.png') });
    const first = await page.evaluate(() => {
        const r = document.querySelector('#mst-preset .mst-pr-row');
        const id = r.dataset.pm;
        const was = document.querySelector(`#completion_prompt_manager_list li[data-pm-identifier="${id}"] .prompt-manager-toggle-action`).classList.contains('fa-toggle-on');
        return { id, was };
    });
    await page.click('#mst-preset .mst-pr-row');
    await page.waitForTimeout(400);
    const flipped = await page.evaluate((id) => document.querySelector(`#completion_prompt_manager_list li[data-pm-identifier="${id}"] .prompt-manager-toggle-action`).classList.contains('fa-toggle-on'), first.id);
    R = await P();
    check('switch flips SillyTavern\'s own prompt switch', flipped === !first.was && R.rows[0].endsWith(flipped ? ':on' : ':off'), `${first.was} -> ${flipped} ${R.rows[0]}`);
    await page.click('#mst-preset .mst-pr-row');
    await page.waitForTimeout(400);
    await page.click('#mst-preset .mst-pr-item:has-text("MST 시험")');
    await page.waitForTimeout(1200);
    R = await P();
    const sel = await page.evaluate(() => SillyTavern.getContext().getPresetManager().getSelectedPresetName());
    check('tap a preset switches to it', sel === 'MST 시험' && R.items.some((t) => t.startsWith('✓ MST 시험')), `${sel} ${R.items.join(' | ')}`);
    await page.click('#mst-preset .mst-pr-item:has-text("Default")');
    await page.waitForTimeout(1200);
    await page.click('#mst-preset [data-drawer="WI-SP-button"]');
    await page.waitForTimeout(600);
    check('로어북 closes the panel and opens the drawer', !(await P()).open && await drawerOpen(page, 'WI-SP-button'));
    await closeDrawers(page);
    await page.waitForTimeout(400);
    await page.click('#mst-dc-row [data-act="dial"]');
    await page.waitForTimeout(200);
    await page.click('#mst-dial [data-act="preset"]');
    await page.waitForTimeout(400);
    check('half moon 프리셋 opens the panel', (await P()).open);
    await page.mouse.click(50, 150);
    await page.waitForTimeout(200);
    check('tap outside closes it', !(await P()).open);
    await page.evaluate(async () => {
        $('#main_api').val('textgenerationwebui').trigger('change');
        await new Promise((r) => setTimeout(r, 500));
    });

    /* ---------- 꺼내기 ---------- */
    const shorts = () => page.evaluate(() => [...document.querySelectorAll('#mst-side .mst-side-short button')].map((b) => b.textContent.trim()));
    check('default shortcuts', (await shorts()).join(',') === '메뉴,빠른,프리셋,캐릭터,＋ 꺼내기', (await shorts()).join(','));
    await page.click('#mst-side [data-short="more"]');
    await page.waitForTimeout(300);
    const W = () => page.evaluate(() => ({
        count: document.querySelector('#mst-side-pick .mst-side-count')?.textContent,
        subs: [...document.querySelectorAll('#mst-side-pick .mst-side-pick-sub')].map((s) => s.textContent),
        preview: [...document.querySelectorAll('#mst-side-pick .mst-side-preview > span')].map((s) => s.textContent.trim()),
    }));
    let w = await W();
    check('꺼내기 window: count, preview, groups incl. toolbox ones', w.count === '4/5' && w.preview.join(',') === '메뉴,빠른,프리셋,캐릭터' && ['바로가기', '이 답변', '이 대화', '설정'].every((g) => w.subs.includes(g)), JSON.stringify(w));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't6-shorts.png') });
    await page.click('#mst-side-pick .mst-side-srow:has-text("대화 기록")');
    await page.waitForTimeout(150);
    w = await W();
    check('turning one on: 5/5 and on the side panel', w.count === '5/5' && (await shorts()).includes('대화 기록'), `${w.count} ${(await shorts()).join(',')}`);
    await page.click('#mst-side-pick .mst-side-srow:has-text("로어북")');
    await page.waitForTimeout(150);
    w = await W();
    check('a sixth is refused', w.count === '5/5' && !(await shorts()).includes('로어북'));
    await page.click('#mst-side-pick .mst-side-back');
    await page.waitForTimeout(150);
    await page.click('#mst-side [data-short="st:option_select_chat"]');
    await page.waitForTimeout(800);
    const chats = await page.evaluate(() => { const p = document.getElementById('shadow_select_chat_popup'); return !!p && getComputedStyle(p).display !== 'none'; });
    check('the new shortcut presses its item (chat list opens)', chats);
    await page.click('#select_chat_cross');
    await page.waitForTimeout(500);
    const saved = await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].data.side.shorts.join(','));
    check('choice saved', saved === 'menu,quick,preset,char,st:option_select_chat', saved);
    await page.click('#mst-side [data-short="more"]');
    await page.waitForTimeout(200);
    await page.click('#mst-side-pick .mst-side-srow:has-text("대화 기록")');
    await page.click('#mst-side-pick .mst-side-back');
    await page.waitForTimeout(150);
    check('turned off again', (await shorts()).join(',') === '메뉴,빠른,프리셋,캐릭터,＋ 꺼내기');
    await page.click('#mst-side [data-short="menu"]');
    await page.waitForTimeout(300);
    check('메뉴 = the half moon with the toolbox', await page.evaluate(() => !document.querySelector('#mst-dial').hidden && !document.querySelector('#mst-dial .mst-dial-tools').hidden));
    await page.keyboard.press('Escape');

    await page.evaluate(() => {
        const a = globalThis.quickReplyApi;
        a.getQrByLabel('MST기본', '묶음')?.delete();
        a.removeGlobalSet('MST기본');
    });
    check('no page errors', errors.length === 0, errors.join(' / '));
    await context.close();
}

(async () => {
    const browser = await chromium.launch();
    try {
        await run(browser);
    } finally {
        await browser.close();
    }
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})();
