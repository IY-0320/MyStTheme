// Status board: per-person descriptions (card, lorebook entries, typed) and the status language.
// Drives the settings dialog like a user and checks what the status AI really got. Fake AIs on 5006 / 5007.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/status3.cjs
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const RP_PORT = 5006;
const SB_PORT = 5007;
const CASES = [
    { name: 'phone', context: require('./device.cjs').S22U },
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
];

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const setModules = (page, map, options = {}) => page.evaluate(async ({ map, options, BASE }) => {
    const c = SillyTavern.getContext();
    const mods = c.extensionSettings.MyStTheme.modules;
    for (const rec of Object.values(mods)) rec.enabled = false;
    for (const [id, on] of Object.entries(map)) mods[id].enabled = on;
    for (const [id, o] of Object.entries(options)) Object.assign(mods[id].options, o);
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, options, BASE });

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
    }, RP_PORT);
    await page.waitForFunction(() => SillyTavern.getContext().onlineStatus === 'Valid', null, { timeout: 20000 });
}

async function openChat(page) {
    await page.waitForFunction(() => SillyTavern.getContext().characters.length > 0, null, { timeout: 60000 }); // slow machine: the list comes late
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
        for (let i = 0; i < 6; i++) {
            const user = i % 2 === 1;
            chat.push({ name: user ? 'User' : ch.name, is_user: user, send_date: Date.now(), mes: `[${i}] ` + 'Earlier text in this chat. '.repeat(user ? 2 : 20) });
        }
        await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: 'mst-statustest', chat, avatar_url: ch.avatar, force: true }) });
        await c.selectCharacterById(c.characters.indexOf(ch));
        await c.openCharacterChat('mst-statustest');
    });
    await page.waitForTimeout(1200);
}

async function send(page, text) {
    await page.fill('#send_textarea', text);
    await page.click('#send_but');
    await page.waitForFunction(() => document.querySelector('#mes_stop')?.style.display === 'none' || getComputedStyle(document.querySelector('#mes_stop')).display === 'none', null, { timeout: 30000, polling: 100 }).catch(() => {});
    await page.waitForTimeout(300);
}

const lastTask = (port) => fetch(`http://127.0.0.1:${port}/v1/last`).then((r) => r.json()).catch(() => null);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runCase(browser, { name, context }) {
    console.log(`\n[${name}]`);
    const ctx = await browser.newContext(context);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const shot = (n) => page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status3-${name}-${n}.png`) });
    await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.SillyTavern?.getContext?.()?.extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await connect(page);
    await page.evaluate(async (port) => {
        const c = SillyTavern.getContext();
        // without Interpres (tests/status2.cjs covers it): the status follows the story's own language
        c.extensionSettings.disabledExtensions = [...new Set([...(c.extensionSettings.disabledExtensions || []), 'third-party/ST-Interpres-Codeblocks'])];
        const cm = c.extensionSettings.connectionManager;
        cm.profiles = (cm.profiles || []).filter((p) => p.id !== 'mst-sb-test');
        cm.profiles.push({ id: 'mst-sb-test', name: '상태창 시험', mode: 'cc', api: 'custom', model: 'fake-model', 'api-url': `http://127.0.0.1:${port}/v1` });
        c.extensionSettings.MyStTheme.modules['status-board'].data = { profile: 'mst-sb-test' };
        const e = (uid, comment, content) => ({ uid, key: [comment], keysecondary: [], comment, content, disable: uid === 1, order: 100, position: 0, displayIndex: uid });
        await c.saveWorldInfo('mst-sb-book', { entries: { 0: e(0, 'Gojo looks', 'GOJO-LOOKS white hair'), 1: e(1, 'Gojo habits', '@@depth 3\nGOJO-HABITS sweet tooth'), 2: e(2, 'Other', 'OTHER-ENTRY') } }, true);
        await c.updateWorldInfoList();
    }, SB_PORT);
    await setModules(page, { 'status-board': true, 'dream-theme': name === 'phone' }, { 'status-board': { auto: false, place: 'below', float: false, memoria: false } });
    await page.waitForFunction(async (B) => !!(await import(`${B}/modules/status-board/index.js`))._test.state()?.css, BASE, { timeout: 20000, polling: 200 });
    await openChat(page);
    await send(page, 'Hello there.');

    const settings = async () => {
        await page.evaluate(async (B) => { (await import(`${B}/modules/status-board/index.js`))._test.openSettings(); }, BASE);
        await page.waitForSelector('.mst-sb-people');
        await sleep(400);
    };
    const ok = async () => { await page.locator('.popup:visible .popup-button-ok').last().click(); await sleep(700); };
    const make = async () => {
        const at = await page.evaluate(() => SillyTavern.getContext().chat.at(-1).extra?.mst_status?.at || 0);
        await page.evaluate(async (B) => { (await import(`${B}/modules/status-board/index.js`))._test.make(SillyTavern.getContext().chat.length - 1); }, BASE);
        await page.waitForFunction((a) => (SillyTavern.getContext().chat.at(-1).extra?.mst_status?.at || 0) > a, at, { timeout: 10000 });
        const t = await lastTask(SB_PORT);
        return { sys: t.messages.find((m) => m.role === 'system').content, user: t.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n') };
    };
    const pickMode = async (v) => { await page.locator('[data-pick="mode"]').click(); await sleep(400); await shot('look-list'); await page.locator(`.mst-sb-choice [data-v="${v}"]`).click(); await sleep(500); };
    const labels = () => page.evaluate(() => [...document.querySelectorAll('.mst-sb-person [data-act="descp"]')].map((x) => x.textContent.trim()));

    let t = await make();
    check('nothing extra is sent by default', !/설정\]/.test(t.user) && /이야기와 같은 언어/.test(t.sys), '');

    // a second person, lorebook entries through the dialog
    await settings();
    await page.evaluate(() => document.querySelector('.mst-sb-set [data-act="addp"]').click());
    await page.locator('.mst-sb-person input').nth(1).fill('Gojo');
    check('both rows start with no description', (await labels()).join() === '설명 없음,설명 없음', (await labels()).join());
    await page.locator('.mst-sb-person [data-act="descp"]').nth(1).click();
    await page.waitForSelector('.mst-sb-desc');
    await page.selectOption('[data-d="kind"]', 'wi');
    await page.selectOption('[data-d="book"]', 'mst-sb-book');
    await page.waitForFunction(() => document.querySelectorAll('.mst-sb-entries input').length === 3, null, { timeout: 5000 }).catch(() => {});
    await page.fill('[data-d="find"]', 'gojo');
    check('search narrows the entries', (await page.locator('.mst-sb-entries input').count()) === 2, '');
    await page.locator('.mst-sb-entries label').nth(0).click();
    await page.locator('.mst-sb-entries label').nth(1).click();
    await sleep(900);
    const dlg = await page.evaluate(() => {
        const box = document.querySelector('.mst-sb-desc');
        const r = box.closest('.popup').getBoundingClientRect();
        return { chips: box.querySelectorAll('.mst-sb-chips button').length, size: box.querySelector('.mst-sb-size').textContent, fits: r.left >= 0 && r.right <= innerWidth + 1, over: box.scrollWidth - box.clientWidth };
    });
    check('chosen entries and length shown, dialog fits', dlg.chips === 2 && /약 \d+토큰/.test(dlg.size) && dlg.fits && dlg.over <= 1, JSON.stringify(dlg));
    await shot('desc');
    await ok();
    check('row says what is linked', (await labels())[1] === '월드인포 2', (await labels()).join());

    // {{char}}: the card
    await page.locator('.mst-sb-person [data-act="descp"]').nth(0).click();
    await page.waitForSelector('.mst-sb-desc');
    await page.selectOption('[data-d="kind"]', 'card');
    await ok();
    await page.selectOption('[data-f="lang"]', 'ja');
    await shot('settings');
    const rows = await page.evaluate(() => [...document.querySelectorAll('.mst-sb-person')].map((r) => { const t = [...r.children].map((x) => { const b = x.getBoundingClientRect(); return b.top + b.height / 2; }); return Math.round(Math.max(...t) - Math.min(...t)); }));
    const cut = await page.evaluate(() => [...document.querySelectorAll('.mst-sb-person')].some((r) => r.scrollWidth > r.clientWidth + 1 || [...r.querySelectorAll('.mst-sb-chip span')].some((x) => x.scrollWidth > x.clientWidth + 1 && x.clientWidth)));
    check('each person stays on one line, nothing cut', rows.every((d) => d <= 4) && !cut, `${rows.join()} ${cut}`);
    await page.evaluate(() => document.querySelector('.mst-sb-items').scrollIntoView({ block: 'center' }));
    await shot('settings2');
    await ok();
    t = await make();
    const card = await page.evaluate(() => { const c = SillyTavern.getContext(); return c.substituteParams(c.characters[c.characterId].description).replace(/<[^>]+>/g, '').trim().slice(0, 40); });
    check('card text sent for {{char}}', card.length > 10 && t.user.includes(`[Seraphina 설정]\n${card}`), card);
    check('linked entries sent for the second person', /\[Gojo 설정\]\nGOJO-LOOKS white hair\n\nGOJO-HABITS sweet tooth/.test(t.user) && !/OTHER-ENTRY|@@depth/.test(t.user), '');
    check('chosen language asked', /값은 일본어\(Japanese\)로 써\. 이야기나 전 상태창이 다른 언어여도/.test(t.sys), '');
    check('language kept on the status', (await page.evaluate(() => SillyTavern.getContext().chat.at(-1).extra.mst_status.lang)) === 'ja', '');

    // the link follows an edit; a deleted entry is skipped
    await page.evaluate(async () => { const c = SillyTavern.getContext(); const b = structuredClone(await c.loadWorldInfo('mst-sb-book')); b.entries[0].content = 'GOJO-LOOKS-NEW'; delete b.entries[1]; await c.saveWorldInfo('mst-sb-book', b, true); });
    t = await make();
    check('edited lorebook is used, deleted entry skipped', /\[Gojo 설정\]\nGOJO-LOOKS-NEW(\n|$)/.test(t.user) && !/GOJO-HABITS/.test(t.user), '');

    // typed text, kept by name for another chat; another language by hand
    await settings();
    await page.locator('.mst-sb-person [data-act="descp"]').nth(1).click();
    await page.waitForSelector('.mst-sb-desc');
    await page.selectOption('[data-d="kind"]', 'text');
    await page.fill('[data-d="text"]', 'TYPED about {{user}}');
    await ok();
    await page.selectOption('[data-f="lang"]', 'custom');
    await page.fill('[data-f="langText"]', 'Français');
    await ok();
    t = await make();
    check('typed text sent, macros filled', /\[Gojo 설정\]\nTYPED about (?!\{\{)\S/.test(t.user) && !/GOJO-LOOKS/.test(t.user), '');
    check('typed language asked', /값은 Français로 써/.test(t.sys), '');
    await page.evaluate(() => { delete SillyTavern.getContext().chatMetadata.mst_status_people; });
    await settings();
    await page.locator('.mst-sb-person input').nth(0).fill('gojo');
    check('same name in another room finds its text', (await labels())[0] === '직접 씀', (await labels()).join());
    await page.locator('.popup:visible .popup-button-cancel').last().click();
    await sleep(400);

    // places: this chat > this character > everywhere; a persona as the text; saved people are one tap away
    const openDesc = async (i) => { await page.locator('.mst-sb-person [data-act="descp"]').nth(i).click(); await page.waitForSelector('.mst-sb-desc'); await sleep(300); };
    const type = async (scope, text) => { await openDesc(0); await page.selectOption('[data-d="scope"]', scope); await page.selectOption('[data-d="kind"]', 'text'); await page.fill('[data-d="text"]', text); await ok(); };
    await page.evaluate(() => { const p = SillyTavern.getContext().powerUserSettings; p.personas['t-kei.png'] = 'Kei'; p.persona_descriptions['t-kei.png'] = { description: 'KEI-PERSONA for {{char}}', position: 0 }; });
    await settings();
    const chip = await page.evaluate(() => [...document.querySelectorAll('.mst-sb-saved [data-act="savedp"]')].map((x) => x.textContent.trim()));
    await page.locator('.mst-sb-saved [data-act="savedp"]').first().click();
    const added = await page.evaluate(() => ({ names: [...document.querySelectorAll('.mst-sb-person input')].map((x) => x.value), left: [...document.querySelectorAll('.mst-sb-saved [data-act="savedp"]')].map((x) => x.textContent.trim()) }));
    check('saved person goes in with one tap', chip.join() === 'Gojo' && added.names[1] === 'Gojo' && !added.left.length, JSON.stringify([chip, added]));
    await page.locator('.mst-sb-person [data-act="delp"]').nth(0).click();
    await type('char', 'CHAR-TEXT');
    await type('chat', 'CHAT-TEXT');
    await openDesc(0);
    const sc = await page.evaluate(() => ({ now: document.querySelector('[data-d="scope"]').value, opts: [...document.querySelectorAll('[data-d="scope"] option')].map((x) => x.textContent), text: document.querySelector('[data-d="text"]').value }));
    await page.selectOption('[data-d="scope"]', 'all');
    await sleep(500);
    const sa = await page.evaluate(() => { const b = document.querySelector('.mst-sb-desc'); return { text: b.querySelector('[data-d="text"]').value, note: b.querySelector('.mst-sb-scope span').textContent, over: b.scrollWidth - b.clientWidth }; });
    await shot('scope');
    check('each place keeps its own text', sc.now === 'chat' && sc.text === 'CHAT-TEXT' && sc.opts.every((x) => /저장됨/.test(x)) && /TYPED/.test(sa.text) && /이 채팅방만/.test(sa.note) && sa.over <= 1, JSON.stringify([sc, sa]));
    await page.locator('.popup:visible .popup-button-cancel').last().click();
    await sleep(400);
    await ok();
    t = await make();
    const u1 = t.user;
    const forget = async () => { await settings(); await openDesc(0); await page.locator('[data-d="forget"]').click(); await sleep(400); await ok(); await page.locator('.popup:visible .popup-button-cancel').last().click(); await sleep(400); await ok(); };
    await forget();
    const u2 = (await make()).user;
    await forget();
    const u3 = (await make()).user;
    check('chat, then character, then everywhere', /\[Gojo 설정\]\nCHAT-TEXT/.test(u1) && /\[Gojo 설정\]\nCHAR-TEXT/.test(u2) && /\[Gojo 설정\]\nTYPED/.test(u3), '');
    await settings();
    await openDesc(0);
    await page.selectOption('[data-d="kind"]', 'persona');
    await page.selectOption('[data-d="persona"]', 't-kei.png');
    await shot('persona');
    await ok();
    check('row says persona', (await labels())[0] === '페르소나', (await labels()).join());
    await ok();
    check('persona text sent', /\[Gojo 설정\]\nKEI-PERSONA for (?!\{\{)\S/.test((await make()).user), '');
    const moved = await page.evaluate(async (B) => { const m = await import(`${B}/modules/status-board/people-desc.js`); const d = { charDescs: { 'a.png': { x: { name: 'X', kind: 'text', text: 'T' } } } }; m.renamed(d, 'a.png', 'b.png'); return JSON.stringify(d); }, BASE);
    check('descriptions follow a renamed character', moved === '{"charDescs":{"b.png":{"x":{"name":"X","kind":"text","text":"T"}}}}', moved);
    // the looks below are checked with two people
    await page.evaluate(() => { SillyTavern.getContext().chatMetadata.mst_status_people = ['{{char}}', 'Gojo']; });
    await make();
    await page.evaluate(() => { const c = SillyTavern.getContext(); const p = c.powerUserSettings; delete p.personas['t-kei.png']; delete p.persona_descriptions['t-kei.png']; delete c.chatMetadata.mst_status_people; c.extensionSettings.MyStTheme.modules['status-board'].data.descs = { gojo: { name: 'Gojo', kind: 'text', entries: [], text: 'TYPED about {{user}}' } }; });

    // several own templates: an old single one becomes the first, a new one starts empty, picking brings the text back
    const openTpls = async () => { await page.locator('[data-tpl="pick"]').click(); await page.waitForSelector('.mst-sb-tpls'); await sleep(400); };
    const closeTop = async () => { await page.locator('.popup:visible .popup-button-ok').last().click(); await sleep(500); };
    const listed = () => page.evaluate(() => { const w = document.querySelector('.mst-sb-tpls'); const l = w.querySelector('.mst-sb-list'); return { names: [...w.querySelectorAll('.mst-sb-tplrow span')].map((x) => x.textContent), h: Math.round(l.getBoundingClientRect().height), scrolls: l.scrollHeight > l.clientHeight, over: w.scrollWidth - w.clientWidth }; });
    const boxes = async () => { await openTpls(); const { names } = await listed(); await closeTop(); return page.evaluate((names) => { const b = document.querySelector('.mst-sb-set'); const q = (k) => b.querySelector(k); return { html: q('[data-f="html"]').value, css: q('[data-f="css"]').value, names, now: q('[data-tpl="pick"] span').textContent, over: b.scrollWidth - b.clientWidth }; }, names); };
    const pickTpl = async (label) => { await openTpls(); await page.locator('.mst-sb-tplrow [data-w="use"]', { has: page.getByText(label, { exact: true }) }).click(); await sleep(500); };
    const named = async (act, text) => { await page.locator(`[data-tpl="${act}"]`).click(); await sleep(400); await page.locator('.popup:visible .popup-input').last().fill(text); await ok(); };
    await page.evaluate(() => { const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data; delete d.templates; d.template = { mode: 'custom', html: '<b>OLD {{장소}}</b>', css: 'b{color:red}' }; });
    await settings();
    const p0 = await boxes();
    await named('new', '두번째');
    const p1 = await boxes();
    await page.fill('[data-f="html"]', '<i>SECOND</i>');
    await pickTpl('내 틀');
    const p2 = await boxes();
    await page.locator('[data-tpl="pick"]').scrollIntoViewIfNeeded();
    await shot('templates');
    await named('copy', '복사본');
    const p3 = await boxes();
    await named('name', '세번째');
    await pickTpl('두번째');
    await ok();
    await settings();
    const p4 = await boxes();
    await pickTpl('세번째');
    await openTpls();
    await page.locator('.mst-sb-tplrow', { has: page.getByText('세번째', { exact: true }) }).locator('[data-w="del"]').click();
    await sleep(400);
    await ok();
    await closeTop();
    const p5 = await boxes();
    await page.locator('.popup:visible .popup-button-cancel').last().click(); // cancelled: nothing is lost
    await sleep(400);
    await settings();
    const p6 = await boxes();
    await page.locator('.popup:visible .popup-button-cancel').last().click();
    await sleep(400);
    // many templates: the window keeps its size, several go at once; the preview changes person
    const few = await (async () => { await settings(); await openTpls(); const l = await listed(); await closeTop(); await page.locator('.popup:visible .popup-button-cancel').last().click(); await sleep(400); return l; })();
    await page.evaluate(() => { const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data; for (let i = 0; i < 12; i++) d.templates.push({ id: `x${i}`, name: `여분 ${i}`, html: '<u>{{이름}}</u>', css: '' }); });
    await settings();
    await openTpls();
    const lots = await listed();
    const seen = await page.evaluate(() => { const l = document.querySelector('.mst-sb-tpls .mst-sb-list').getBoundingClientRect(); const r = document.querySelector('.mst-sb-tplrow.on').getBoundingClientRect(); return r.top >= l.top - 1 && r.bottom <= l.bottom + 1; });
    check('the template in use is in view', seen, '');
    await shot('templates-list');
    await page.locator('[data-w="many"]').click();
    for (let i = 0; i < 12; i++) await page.locator('.mst-sb-tplrow', { has: page.getByText(`여분 ${i}`, { exact: true }) }).locator('[data-w="tick"]').click();
    await shot('templates-many');
    await page.locator('[data-w="delmany"]').click();
    await sleep(400);
    await ok();
    const after = await listed();
    await closeTop();
    await page.fill('[data-f="html"]', '<u>{{이름}}</u>');
    await sleep(500);
    const pv = () => page.evaluate(() => document.querySelector('.mst-sb-preview').shadowRoot.querySelector('u')?.textContent);
    const v0 = await pv();
    await page.locator('.mst-sb-preview [data-sb="person"]').nth(1).click();
    await sleep(500);
    const v1 = await pv();
    await page.locator('.popup:visible .popup-button-cancel').last().click();
    await sleep(400);
    check('template window: same size, scrolls, deletes several', few.h === lots.h && !few.scrolls && lots.scrolls && lots.over <= 1 && lots.names.length === 15 && after.names.join() === '내 틀,두번째,세번째', JSON.stringify([few, lots.h, lots.scrolls, lots.over, after]));
    check('preview changes person', v0 === 'Seraphina' && v1 === 'Gojo', `${v0} ${v1}`);
    const drawn = await page.evaluate(() => document.querySelector('#chat > .mes.last_mes .mst-sb-slot')?.shadowRoot.textContent || '');
    check('templates: old one kept, new one empty, picking switches', p0.names.join() === '내 틀' && /OLD/.test(p0.html) && p1.now === '두번째' && !p1.html && !p1.css && p2.html === p0.html && p2.css === p0.css && p2.over <= 1, JSON.stringify([p0, p1, p2]));
    check('templates: copy, rename, save, delete, cancel', p3.html === p0.html && p4.now === '두번째' && p4.html === '<i>SECOND</i>' && p4.names.join() === '내 틀,두번째,세번째' && p5.names.join() === '내 틀,두번째' && p6.names.join() === p4.names.join() && /SECOND/.test(drawn), JSON.stringify([p3.now, p4, p5.names, p6.names, drawn.slice(0, 40)]));
    await page.evaluate(() => { const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data; delete d.templates; d.template = { mode: 'g1', html: '', css: '' }; });

    // own template: the example fills both boxes, the preview shows it, a name tag goes in at the cursor
    await settings();
    await pickMode('custom');
    await page.locator('[data-act="example"]').click();
    await sleep(500);
    await page.locator('[data-var="장소"]').click();
    await sleep(500);
    const tp = await page.evaluate(() => { const b = document.querySelector('.mst-sb-set'); return { html: b.querySelector('[data-f="html"]').value, pv: b.querySelector('.mst-sb-preview').shadowRoot?.textContent || '', over: b.scrollWidth - b.clientWidth }; });
    check('example, name tag and preview work', /{{속마음}}/.test(tp.html) && (tp.html.match(/{{장소}}/g) || []).length === 2 && /낡은 역/.test(tp.pv) && tp.over <= 1, JSON.stringify(tp).slice(-160));
    await page.evaluate(() => document.querySelector('.mst-sb-custom').scrollIntoView({ block: 'start' }));
    await shot('template');
    await ok();
    const own = await page.evaluate(() => document.querySelector('#chat > .mes.last_mes .mst-sb-slot').shadowRoot.querySelector('.card')?.textContent || '');
    check('own template is drawn on the reply', /낡은 역/.test(own), own.slice(0, 60));
    await page.evaluate(() => { SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data.template.mode = 'g1'; });

    await page.evaluate(() => { SillyTavern.getContext().chatMetadata.mst_status_people = ['{{char}}', 'Gojo']; });
    // music look: loaded when chosen, card avatar as cover, own picture for a person without a card, ⏩ changes the person
    await settings();
    await pickMode('music');
    await sleep(900);
    const cv0 = await page.evaluate(() => [...document.querySelectorAll('.mst-sb-cover')].map((r) => `${r.dataset.name}:${!!r.querySelector('img')}`).join());
    await page.locator('.mst-sb-cover').nth(1).locator('[data-act="cover"]').scrollIntoViewIfNeeded();
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.mst-sb-cover').nth(1).locator('[data-act="cover"]').click()]);
    await fc.setFiles(path.join(__dirname, '..', 'design', 'refs', '41-pixel-city-dusk.webp'));
    await sleep(700);
    await shot('covers');
    // leaving the picker without a file (Android back) sends a bubbling cancel: the settings stay open
    await page.evaluate(() => document.querySelector('.mst-sb-set input[type="file"]').dispatchEvent(new Event('cancel', { bubbles: true })));
    await sleep(500);
    check('settings stay open when no picture is picked', await page.evaluate(() => !!document.querySelector('dialog[open] .mst-sb-set')), '');
    const cv1 = await page.evaluate(() => [...document.querySelectorAll('.mst-sb-cover')].map((r) => !!r.querySelector('img')).join());
    await ok();
    await sleep(700);
    check('covers: avatar found, own picture added', cv0 === 'Seraphina:true,Gojo:false' && cv1 === 'true,true', `${cv0} / ${cv1}`);
    const look = (sel) => page.evaluate((q) => { const r = document.querySelector(q)?.shadowRoot; const c = r?.querySelector('.c'); return c ? { name: c.querySelector('.meta b').textContent, src: (c.querySelector('.cov')?.src || '').slice(0, 10), over: c.scrollWidth - c.clientWidth, h: c.offsetHeight, w: c.offsetWidth, pics: [...c.querySelectorAll('img')].every((i) => i.naturalWidth > 0), t: c.textContent.replace(/\s+/g, ' ').slice(0, 200) } : null; }, sel);
    const last = '#chat > .mes.last_mes .mst-sb-slot';
    const m1 = await look(last);
    await page.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'end' }), last);
    await sleep(300);
    await shot('music');
    await page.locator(`${last} .ct button`).nth(2).click();
    await sleep(300);
    const m2 = await look(last);
    await shot('music2');
    const wide = await page.evaluate((q) => { const h = document.querySelector(q); const c = h.shadowRoot.querySelector('.c'); const out = []; for (const w of [340, 300, 280, 250, 220]) { h.style.width = `${w}px`; const t = c.querySelector('.tools').getBoundingClientRect(); const cat = c.querySelector('.cat').getBoundingClientRect(); const b = c.getBoundingClientRect(); out.push(c.scrollWidth - c.clientWidth <= 1 && t.left >= b.left && (cat.width === 0 || t.left >= cat.right - 8)); } h.style.width = ''; return out; }, last);
    await page.locator(`${last} .ct [data-win]`).click();
    await sleep(300);
    const m3 = await look(last);
    await shot('music3');
    await page.locator(`${last} .ct [data-win]`).click();
    check('music look: covers, next person, fold', m1?.name === 'Seraphina' && m1.src.startsWith('blob:') && m1.pics && m1.over <= 1 && m2.name === 'Gojo' && m2.src.startsWith('data:image') && m3.h < 90, JSON.stringify([m1, m2?.name, m2?.src, m3?.h]).slice(0, 420));
    check('music look fits narrow cards', wide.every(Boolean), wide.join());
    await page.evaluate(() => { const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data; d.template.mode = 'g1'; d.covers = {}; });

    // 봇카드: the open bot's card picture for a person whose name is not the card's name; a card's own name goes back to it
    await page.evaluate(() => { SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data.covers = { gojo: 'data:image/png;base64,iVBORw0KGgo=', seraphina: 'data:image/png;base64,iVBORw0KGgo=' }; });
    await settings();
    await pickMode('music');
    await sleep(400);
    for (const k of [0, 1]) { await page.locator('.mst-sb-cover').nth(k).locator('[data-act="covercard"]').click(); await sleep(400); }
    await page.locator('.mst-sb-cover').nth(1).scrollIntoViewIfNeeded();
    await shot('botcard');
    const bc = await page.evaluate(() => [...document.querySelectorAll('.mst-sb-cover')].map((r) => ({ src: (r.querySelector('img')?.src || '').slice(0, 5), again: !!r.querySelector('[data-act="covercard"]'), over: r.scrollWidth - r.clientWidth })));
    await ok();
    await sleep(500);
    const kept = await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data.covers);
    await page.locator(`${last} .ct button`).nth(2).click();
    await sleep(300);
    const bm = await look(last);
    check('bot card picture can be used for a cover', bc.length === 2 && bc.every((x) => x.src === 'blob:' && !x.again && x.over <= 0) && kept.gojo === 'card:default_Seraphina.png' && !('seraphina' in kept) && bm.src.startsWith('blob:'), JSON.stringify([bc, kept, bm?.name, bm?.src]).slice(0, 300));
    await page.evaluate(() => { const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data; d.template.mode = 'g1'; d.covers = {}; });

    // Y2K look: asks for a mood word only while it is chosen, shows its picture, tabs change the person, folds
    const task = async () => JSON.stringify((await fetch(`http://127.0.0.1:${SB_PORT}/v1/last`).then((r) => r.json())).messages || []);
    const before = await task();
    await settings();
    await pickMode('y2k');
    await ok();
    await sleep(700);
    const y = (sel) => page.evaluate((q) => { const c = document.querySelector(q)?.shadowRoot?.querySelector('.c'); return c?.querySelector('.web') ? { on: c.querySelector('.tab.on').textContent, mood: c.querySelector('.mb .l')?.textContent || '', pos: c.querySelector('.big')?.style.backgroundPosition, over: c.scrollWidth - c.clientWidth, h: c.offsetHeight, pics: [...c.querySelectorAll('img')].every((i) => i.naturalWidth > 0) } : null; }, sel);
    await page.locator(`${last} .tab`).nth(0).click();
    await sleep(300);
    const y0 = await y(last);
    await page.locator(`${last} [data-sb="again"]`).click();
    await page.waitForFunction((q) => document.querySelector(q)?.shadowRoot?.querySelector('.mb .l'), last, { timeout: 20000 }).catch(() => {});
    await sleep(400);
    const y1 = await y(last);
    const asked = await task();
    await page.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'end' }), last);
    await shot('y2k');
    await page.locator(`${last} .tab`).nth(1).click();
    await sleep(300);
    const y2 = await y(last);
    await shot('y2k2');
    const fits = await page.evaluate((q) => { const h = document.querySelector(q); const c = h.shadowRoot.querySelector('.c'); const out = []; for (const w of [340, 300, 270, 240, 215]) { h.style.width = `${w}px`; const b = c.getBoundingClientRect(); out.push([...c.querySelectorAll('.win, .task button, .in > *, .mb p')].every((e) => { const r = e.getBoundingClientRect(); return r.right <= b.right + 1 && r.left >= b.left - 1 && (e.tagName !== 'BUTTON' || e.scrollWidth <= e.clientWidth + 1); })); } h.style.width = ''; return out; }, last);
    await page.locator(`${last} .fold`).click();
    await sleep(300);
    const y3 = await y(last);
    await page.locator(`${last} .fold`).click();
    check('Y2K look: mood picture, tabs, fold', y0?.mood === '' && !!y0?.pos && y0.pics && y1.mood === '설렘' && y2.on === 'Gojo' && y2.mood === '짜증' && y2.pos !== y1.pos && y1.over <= 0 && y3.h < 130, JSON.stringify([y0, y1, y2, y3]));
    check('mood word asked only for the Y2K look, adult words for adults only', !/표정 낱말/.test(before) && /표정 낱말/.test(asked) && /성인 인물에게만/.test(asked), '');
    check('Y2K look fits narrow cards', fits.every(Boolean), fits.join());
    await page.locator(`${last} [data-sb="edit"]`).click();
    await page.locator('select[data-mood]').selectOption('일하는 중');
    await ok();
    await sleep(500);
    check('mood can be changed by hand', (await y(last)).mood === '일하는 중', '');
    await page.evaluate(() => { SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data.template.mode = 'g1'; });

    // a theme that makes a reply a grid with a fixed row for the text: the card keeps the text's width and side
    await page.evaluate(() => { const e = document.createElement('style'); e.id = 't-grid'; e.textContent = '#chat .mes{display:grid !important;grid-template-columns:30px 40px minmax(0,1fr)}#chat .mes .mes_block,#chat .mes .mesAvatarWrapper,#chat .mes .ch_name{display:contents !important}#chat .mes .mes_text{grid-row:4;grid-column:1/-1;margin-bottom:5px}#chat .mes .mes_media_wrapper{grid-row:5;grid-column:1/-1}'; document.head.append(e); });
    const gridAt = async (place) => {
        await page.evaluate(async ({ B, place }) => { SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].options.place = place; (await import(`${B}/core/loader.js`)).notifyOptionChange('status-board', 'place'); }, { B: BASE, place });
        await sleep(600);
        return page.evaluate((q) => { const c = document.querySelector(q); const t = c.closest('.mes').querySelector('.mes_text'); const range = document.createRange(); range.selectNodeContents(t); const a = c.getBoundingClientRect(); const b = range.getBoundingClientRect(); const m = c.closest('.mes').getBoundingClientRect(); return { w: Math.round(a.width), tw: t.offsetWidth, above: a.bottom <= b.top + 1, below: a.top >= b.bottom - 1, inside: a.bottom <= m.bottom + 1 && a.top >= m.top - 1 }; }, last);
    };
    const gb = await gridAt('below');
    const ga = await gridAt('above');
    // a theme that lines the parts of a reply up by order number in a wrapping row
    await page.evaluate(() => { document.getElementById('t-grid').textContent = '#chat .mes{display:flex !important;flex-wrap:wrap}#chat .mes .mes_block,#chat .mes .mesAvatarWrapper,#chat .mes .ch_name{display:contents !important}#chat .mes .mes_text{order:11;flex:0 0 100%;padding:3px 0 0 14px !important}'; });
    const fb = await gridAt('below');
    const fa = await gridAt('above');
    check('ordered-row themes: full width, right side', [fb, fa].every((x) => x.w >= x.tw - 1 && x.inside) && fb.below && fa.above, JSON.stringify([fb, fa]));
    await page.evaluate(() => { document.getElementById('t-grid').remove(); const c = SillyTavern.getContext(); c.eventSource.emit(c.eventTypes.SETTINGS_UPDATED); });
    await sleep(700);
    const gx = await gridAt('below');
    const leftover = await page.evaluate((q) => { const c = document.querySelector(q); return `${c.getAttribute('style') || ''}|${c.closest('.mes').querySelector('.mes_text').style.margin}`; }, last);
    check('grid themes: full width, right side, nothing left after', [gb, ga].every((x) => x.w >= Math.min(520, x.tw) - 1 && x.inside) && gb.below && ga.above && gx.below && leftover === '|', JSON.stringify([gb, ga, gx, leftover]));

    // the roleplay prompt has none of it
    await send(page, 'And then?');
    const rp = JSON.stringify((await fetch(`http://127.0.0.1:${RP_PORT}/v1/lastany`).then((r) => r.json())).messages);
    check('roleplay prompt has no descriptions', !/TYPED about|GOJO-LOOKS/.test(rp), '');
    check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        await fetch('/api/worldinfo/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: 'mst-sb-book' }) });
        const m = c.extensionSettings.MyStTheme.modules['status-board']; m.enabled = false; m.data = {};
        $('#main_api').val('textgenerationwebui').trigger('change');
        c.saveSettingsDebounced();
    });
    await page.waitForTimeout(1200);
    await ctx.close();
}

(async () => {
    const fake = path.join(__dirname, 'fake-ai.cjs');
    const ais = [RP_PORT, SB_PORT].map((p) => spawn('node', [fake], { env: { ...process.env, PORT: String(p), STEP_MS: '4' }, stdio: 'ignore' }));
    await new Promise((r) => setTimeout(r, 600));
    const browser = await chromium.launch();
    try {
        for (const c of CASES) await runCase(browser, c);
    } finally {
        await browser.close();
        ais.forEach((a) => a.kill());
    }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
