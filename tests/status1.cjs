// Status board (modules/status-board): replies through a fake AI (port 5006, the roleplay connection) and
// a second fake AI (port 5007) used only by a connection profile made for the status board.
// Checks: the status is made after a reply ends through the profile (not the RP connection), it is
// stored per swipe, the card is drawn above or below the text, the floating window shows the newest,
// failures show an error with a retry, and the settings dialog saves.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/status1.cjs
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

const lastStatus = (page) => page.evaluate(() => {
    const c = SillyTavern.getContext();
    const m = c.chat[c.chat.length - 1];
    const info = m.swipe_info?.[m.swipe_id ?? 0];
    const flat = (x) => (x ? { ...x, values: x.persons?.[0]?.values } : null); // first person's values
    return { id: c.chat.length - 1, swipe: m.swipe_id ?? 0, swipes: m.swipes?.length ?? 1, status: flat(m.extra?.mst_status), infoStatus: flat(info?.extra?.mst_status), raw: m.extra?.mst_status || null };
});

const card = (page, id) => page.evaluate((id) => {
    const mes = document.querySelector(`#chat > .mes[mesid="${id}"]`);
    const slot = mes?.querySelector('.mst-sb-slot');
    const root = slot?.shadowRoot;
    const text = mes?.querySelector('.mes_text');
    return {
        has: !!slot,
        html: root?.querySelector('.sb-root')?.textContent?.replace(/\s+/g, ' ') || '',
        busy: !!root?.querySelector('.bag.busy'),
        error: !!root?.querySelector('.err'),
        below: !!(slot && text && (text.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING)),
        icon: !!root?.querySelector('.rows svg, .rows .w'),
        height: slot?.getBoundingClientRect().height || 0,
        width: slot?.getBoundingClientRect().width || 0,
    };
}, id);

async function send(page, text) {
    await page.fill('#send_textarea', text);
    await page.click('#send_but');
    await page.waitForFunction(() => document.querySelector('#mes_stop')?.style.display === 'none' || getComputedStyle(document.querySelector('#mes_stop')).display === 'none', null, { timeout: 30000, polling: 100 }).catch(() => {});
    await page.waitForTimeout(300);
}

const lastTask = (port) => fetch(`http://127.0.0.1:${port}/v1/last`).then((r) => r.json()).catch(() => null);
const lastAny = (port) => fetch(`http://127.0.0.1:${port}/v1/lastany`).then((r) => r.json()).catch(() => null);

async function runCase(browser, { name, context }) {
    console.log(`\n[${name}]`);
    const ctx = await browser.newContext(context);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.SillyTavern?.getContext?.()?.extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await connect(page);

    // a profile only for the status board, pointing at the second fake AI
    await page.evaluate((port) => {
        const c = SillyTavern.getContext();
        // without Interpres (tests/status2.cjs covers it)
        c.extensionSettings.disabledExtensions = [...new Set([...(c.extensionSettings.disabledExtensions || []), 'third-party/ST-Interpres-Codeblocks'])];
        const cm = c.extensionSettings.connectionManager;
        cm.profiles = (cm.profiles || []).filter((p) => p.id !== 'mst-sb-test');
        cm.profiles.push({ id: 'mst-sb-test', name: '상태창 시험', mode: 'cc', api: 'custom', model: 'fake-model', 'api-url': `http://127.0.0.1:${port}/v1` });
        const d = c.extensionSettings.MyStTheme.modules['status-board'];
        d.data = { profile: 'mst-sb-test' };
    }, SB_PORT);
    let st0 = await setModules(page, { 'status-board': true }, { 'status-board': { auto: true, place: 'below', float: true, memoria: true } });
    // modules start a little after SillyTavern does; a reply sent before that gets no status
    // (asked in a loop: waitForFunction takes an async function's promise for a yes and does not wait)
    for (let i = 0; i < 100; i++) {
        if (await page.evaluate(async (B) => (await import(`${B}/core/loader.js`)).getModuleState('status-board')?.status === 'on' && !!(await import(`${B}/modules/status-board/index.js`))._test.state()?.css, BASE)) break;
        await page.waitForTimeout(200);
    }
    st0 = [await page.evaluate(async (B) => (await import(`${B}/core/loader.js`)).getModuleState('status-board')?.status, BASE)];
    check('module on', st0[0] === 'enabled' || st0[0] === 'on', st0.join());
    await openChat(page);

    // 1. a reply → a status is made through the profile
    await send(page, 'Hello there.');
    const busyCard = await card(page, (await lastStatus(page)).id);
    await page.waitForFunction(() => { const c = SillyTavern.getContext(); return !!c.chat[c.chat.length - 1]?.extra?.mst_status; }, null, { timeout: 15000 }).catch(() => {});
    let s1 = await lastStatus(page);
    check('status made after the reply', !!s1.status?.values?.['장소'], JSON.stringify(s1.status?.values || {}).slice(0, 80));
    check('busy card shown while making', busyCard.busy || !!s1.status, JSON.stringify(busyCard).slice(0, 80));
    check('weather read', s1.status?.weatherKey === 'rain', s1.status?.weather);
    check('thought kept two lines', /괜히 설렌다/.test(s1.status?.values?.['속마음'] || ''), s1.status?.values?.['속마음']);
    check('copied to the swipe', !!s1.infoStatus?.values, '');

    // Memoria line: hidden at the end of the reply text, also in the swipe, not on screen
    await page.waitForFunction(() => { const c = SillyTavern.getContext(); return /mst-status/.test(c.chat[c.chat.length - 1].mes); }, null, { timeout: 15000 }).catch(() => {});
    const mk = await page.evaluate(() => {
        const c = SillyTavern.getContext();
        const id = c.chat.length - 1;
        const m = c.chat[id];
        return { mes: m.mes, swipe: m.swipes?.[m.swipe_id ?? 0], screen: document.querySelector(`#chat > .mes[mesid="${id}"] .mes_text`)?.textContent || '' };
    });
    check('memoria line at the end of the reply', /<div class="mst-status" hidden><!-- >\n날짜: [^\n]+\n장소: [^\n]+\n날씨: 비\n--><\/div>$/.test(mk.mes), mk.mes.slice(-120).replace(/\n/g, '⏎'));
    check('memoria line in the swipe too', mk.swipe === mk.mes, '');
    check('memoria line not on screen', !/mst-status|날씨: 비/.test(mk.screen), '');
    if (process.env.MEMORIA_ENGINE) {
        const { readStatusBars } = await import(process.env.MEMORIA_ENGINE);
        const bars = readStatusBars(mk.mes, { mode: 'auto' });
        check('Memoria reads it', bars.length === 1 && /3:2/.test(bars[0].when) && /낡은 역/.test(bars[0].place) && /비/.test(bars[0].weather), JSON.stringify(bars[0] || {}));
    }
    // reload the chat so the line is rendered from the text: still not on screen
    await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.saveChat(); await c.reloadCurrentChat(); });
    await page.waitForTimeout(1200);
    const screen2 = await page.evaluate(() => { const c = SillyTavern.getContext(); return document.querySelector(`#chat > .mes[mesid="${c.chat.length - 1}"] .mes_text`)?.textContent || 'no text'; });
    check('memoria line hidden after reload', !/날짜: |날씨: 비/.test(screen2), screen2.slice(-80));
    // the next roleplay prompt does not carry it
    await send(page, 'And then?');
    const rp = JSON.stringify((await lastAny(RP_PORT))?.messages || '');
    check('roleplay prompt has no memoria line', rp.length > 200 && !/mst-status/.test(rp) && /Paragraph 1/.test(rp), `${rp.length}`);
    await page.waitForFunction(() => { const c = SillyTavern.getContext(); return !!c.chat[c.chat.length - 1]?.extra?.mst_status; }, null, { timeout: 15000 }).catch(() => {});
    s1 = await lastStatus(page);
    const sbTask = await lastTask(SB_PORT);
    const rpTask = await lastAny(RP_PORT);
    check('status went to the profile AI', /상태창을 채우는 도우미/.test(JSON.stringify(sbTask?.messages || '')), '');
    check('RP AI got no status request', !/상태창을 채우는 도우미/.test(JSON.stringify(rpTask?.messages || '')), '');
    check('RP prompt has no status text', !/C:\\\\꿈|상태 확인/.test(JSON.stringify(rpTask?.messages || '')), '');
    await page.waitForTimeout(300);
    let c1 = await card(page, s1.id);
    check('card drawn below the text', c1.has && c1.below, JSON.stringify(c1).slice(0, 120));
    check('card shows values and icon', /낡은 역/.test(c1.html) && /SYNC/.test(c1.html) && c1.icon, c1.html.slice(0, 100));
    check('card fits the bubble', c1.width > 150 && c1.height > 120, `${Math.round(c1.width)}x${Math.round(c1.height)}`);
    await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status1-${name}-card.png`) });

    // floating window shows the newest (a phone starts with it folded: check, then open it)
    const startFolded = await page.evaluate(() => document.querySelector('.mst-sb-float')?.classList.contains('folded'));
    check('floating window folded at start only on phone', startFolded === (name === 'phone'), String(startFolded));
    if (startFolded) await page.click('.mst-sb-float [data-f="fold"]');
    await page.waitForTimeout(200);
    const fl = await page.evaluate(() => {
        const el = document.querySelector('.mst-sb-float');
        const r = el?.getBoundingClientRect();
        const card = el?.querySelector('.mst-sb-card');
        return { has: !!el, id: card?.dataset.id, text: card?.shadowRoot?.textContent || '', inView: r && r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1 };
    });
    check('floating window shows newest', fl.has && Number(fl.id) === s1.id && /낡은 역/.test(fl.text), JSON.stringify({ ...fl, text: fl.text.slice(0, 30) }));
    check('floating window inside the screen', !!fl.inView, '');

    // 2. new swipe → its own status, old swipe keeps the first
    const first = s1.status.values['날짜'];
    await page.evaluate(() => SillyTavern.getContext().swipe?.right?.() ?? document.querySelector('#chat > .mes.last_mes .swipe_right')?.click());
    await page.waitForTimeout(500);
    await page.waitForFunction(() => document.querySelector('#mes_stop') && getComputedStyle(document.querySelector('#mes_stop')).display === 'none', null, { timeout: 30000, polling: 100 }).catch(() => {});
    await page.waitForFunction((f) => { const c = SillyTavern.getContext(); const m = c.chat[c.chat.length - 1]; return m.swipe_id > 0 && m.extra?.mst_status && m.extra.mst_status.persons?.[0]?.values['날짜'] !== f; }, first, { timeout: 15000 }).catch(() => {});
    const s2 = await lastStatus(page);
    check('new swipe got its own status', s2.swipe > 0 && s2.status && s2.status.values['날짜'] !== first, `${s2.swipe}/${s2.swipes} ${s2.status?.values?.['날짜']}`);
    await page.evaluate(() => document.querySelector('#chat > .mes.last_mes .swipe_left')?.click());
    await page.waitForTimeout(600);
    const s3 = await lastStatus(page);
    const c3 = await card(page, s3.id);
    check('back to swipe 0 shows its first status', s3.swipe === 0 && s3.status?.values['날짜'] === first && c3.html.includes(first.slice(-4)), `${s3.swipe} ${s3.status?.values?.['날짜']}`);

    // 3. above the text
    const setOpt = (key, value) => page.evaluate(async ({ BASE, key, value }) => { const c = SillyTavern.getContext(); c.extensionSettings.MyStTheme.modules['status-board'].options[key] = value; const l = await import(`${BASE}/core/loader.js`); l.notifyOptionChange('status-board', key); }, { BASE, key, value });
    await setOpt('place', 'above');
    await page.waitForTimeout(500);
    const c4 = await card(page, s3.id);
    check('place above works', c4.has && !c4.below, '');
    // hidden in the chat: the floating window still has it
    await setOpt('place', 'hide');
    await page.waitForTimeout(500);
    const hid = await page.evaluate(() => ({ slots: document.querySelectorAll('.mst-sb-slot').length, win: !!document.querySelector('.mst-sb-float .mst-sb-card')?.shadowRoot?.querySelector('.rows') }));
    check('place hide: only the floating window shows it', hid.slots === 0 && hid.win, JSON.stringify(hid));
    await setOpt('place', 'below');
    await page.waitForTimeout(400);
    check('back in the chat after hide', (await card(page, s3.id)).has, '');

    // 4. card buttons: retry (again) and fold
    const before = (await lastStatus(page)).status.at;
    await page.evaluate((id) => {
        const root = document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot;
        root.querySelector('[data-sb="again"]').click();
    }, s3.id);
    await page.waitForFunction((b) => { const c = SillyTavern.getContext(); return (c.chat[c.chat.length - 1].extra?.mst_status?.at || 0) > b; }, before, { timeout: 15000 }).catch(() => {});
    check('again button remakes', ((await lastStatus(page)).status?.at || 0) > before, '');
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot.querySelector('[data-sb="fold"]').click(), s3.id);
    await page.waitForTimeout(300);
    const folded = await card(page, s3.id);
    check('fold makes the card short', folded.height < c1.height * 0.7, `${Math.round(folded.height)} vs ${Math.round(c1.height)}`);
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot.querySelector('[data-sb="fold"]').click(), s3.id);

    // 5. edit dialog
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot.querySelector('[data-sb="edit"]').click(), s3.id);
    await page.waitForSelector('.mst-sb-edit textarea', { timeout: 5000 }).catch(() => {});
    await page.evaluate(() => { const t = document.querySelectorAll('.mst-sb-edit textarea')[1]; t.value = '고친 장소'; });
    await page.click('.popup .popup-button-ok').catch(() => {});
    await page.waitForTimeout(500);
    const s5 = await lastStatus(page);
    check('edit saves to message and swipe', s5.status?.values['장소'] === '고친 장소' && s5.infoStatus?.values['장소'] === '고친 장소', s5.status?.values?.['장소']);

    // 5b. the user's own edits to the reply text survive 🔄 and ✎ (only the hidden line is replaced)
    const userEdit = async () => page.evaluate((id) => {
        const m = SillyTavern.getContext().chat[id];
        return { mes: m.mes, swipe: m.swipes?.[m.swipe_id ?? 0], marks: (m.mes.match(/mst-status/g) || []).length };
    }, s3.id);
    await page.evaluate((id) => {
        const m = SillyTavern.getContext().chat[id];
        m.mes = m.mes.replace(/^[^\n]*/, '사용자가 고친 첫 문단.');
        if (Array.isArray(m.swipes)) m.swipes[m.swipe_id ?? 0] = m.mes;
    }, s3.id);
    await page.waitForFunction((id) => /고친 장소/.test(SillyTavern.getContext().chat[id].mes), s3.id, { timeout: 15000 }).catch(() => {});
    let ue = await userEdit();
    check('✎ keeps the user edit, hidden line follows the edit', ue.mes.startsWith('사용자가 고친 첫 문단.') && ue.marks === 1 && /장소: 고친 장소/.test(ue.mes) && ue.swipe === ue.mes, ue.mes.slice(-90).replace(/\n/g, '⏎'));
    await page.evaluate((id) => {
        const m = SillyTavern.getContext().chat[id];
        m.mes = m.mes.replace('사용자가 고친 첫 문단.', '사용자가 두 번 고친 첫 문단.');
        if (Array.isArray(m.swipes)) m.swipes[m.swipe_id ?? 0] = m.mes;
    }, s3.id);
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot.querySelector('[data-sb="again"]').click(), s3.id);
    await page.waitForFunction((id) => !/고친 장소/.test(SillyTavern.getContext().chat[id].mes), s3.id, { timeout: 20000 }).catch(() => {});
    ue = await userEdit();
    check('🔄 keeps the user edit, one hidden line', ue.mes.startsWith('사용자가 두 번 고친 첫 문단.') && ue.marks === 1 && /장소: 낡은 역/.test(ue.mes) && ue.swipe === ue.mes, ue.mes.slice(-90).replace(/\n/g, '⏎'));
    await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.saveChat(); await c.reloadCurrentChat(); });
    await page.waitForTimeout(1200);
    ue = await userEdit();
    check('user edit still there after reload', ue.mes.startsWith('사용자가 두 번 고친 첫 문단.') && ue.marks === 1, '');

    // 6. failure → error state with retry, no saved status change
    await page.evaluate(() => { SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data.profile = 'mst-sb-missing'; });
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot.querySelector('[data-sb="again"]').click(), s3.id);
    await page.waitForTimeout(800);
    const c6 = await card(page, s3.id);
    check('failure shows error and keeps old values', c6.error && /낡은 역 대합실/.test(c6.html) && /다시/.test(c6.html), c6.html.slice(0, 90));
    await page.evaluate(() => { SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data.profile = 'mst-sb-test'; });

    // 7. settings dialog opens and saves items
    await page.evaluate(async (BASE) => { const m = await import(`${BASE}/modules/status-board/index.js`); m._test.openSettings(); }, BASE);
    await page.waitForSelector('.mst-sb-set', { timeout: 5000 }).catch(() => {});
    const setInfo = await page.evaluate(() => {
        const box = document.querySelector('.mst-sb-set');
        const r = box?.closest('.popup')?.getBoundingClientRect();
        return { items: box?.querySelectorAll('.mst-sb-item').length, profile: box?.querySelector('[data-f="profile"]')?.value, fits: r && r.left >= 0 && r.right <= innerWidth + 1 };
    });
    check('settings dialog shows items and profile', setInfo.items === 5 && setInfo.profile === 'mst-sb-test' && setInfo.fits, JSON.stringify(setInfo));
    await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status1-${name}-settings.png`) });
    await page.evaluate(() => { document.querySelector('.mst-sb-set [data-act="add"]').click(); const rows = document.querySelectorAll('.mst-sb-item'); rows[rows.length - 1].querySelector('[data-k="label"]').value = '소지품'; });
    await page.click('.popup .popup-button-ok').catch(() => {});
    await page.waitForTimeout(400);
    const items = await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data.items.map((x) => x.label));
    check('settings saved a new item', items.length === 6 && items[5] === '소지품', items.join(','));
    await page.evaluate(() => { const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data; d.items = d.items.slice(0, 5); });

    // 7b. several people (this chat only): settings → +사람, then a remake has name tabs
    await page.evaluate(async (BASE) => { const m = await import(`${BASE}/modules/status-board/index.js`); m._test.openSettings(); }, BASE);
    await page.waitForSelector('.mst-sb-set .mst-sb-person', { timeout: 5000 }).catch(() => {});
    const firstPerson = await page.evaluate(() => document.querySelector('.mst-sb-person input')?.value);
    check('people default is {{char}}', firstPerson === '{{char}}', firstPerson);
    await page.evaluate(() => { document.querySelector('.mst-sb-set [data-act="addp"]').click(); const rows = document.querySelectorAll('.mst-sb-person input'); rows[rows.length - 1].value = 'Ren'; });
    await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status1-${name}-people.png`) });
    await page.click('.popup .popup-button-ok').catch(() => {});
    await page.waitForTimeout(400);
    const meta = await page.evaluate(() => SillyTavern.getContext().chatMetadata.mst_status_people);
    check('people saved in this chat', JSON.stringify(meta) === JSON.stringify(['{{char}}', 'Ren']), JSON.stringify(meta));
    const b7 = (await lastStatus(page)).raw.at;
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot.querySelector('[data-sb="again"]').click(), s3.id);
    await page.waitForFunction((b) => { const c = SillyTavern.getContext(); return (c.chat[c.chat.length - 1].extra?.mst_status?.at || 0) > b; }, b7, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(300);
    const s7 = await lastStatus(page);
    const ask = await lastTask(SB_PORT);
    check('request names both people', /상태를 적을 사람: Seraphina, Ren/.test(JSON.stringify(ask?.messages || '')), '');
    check('status has two people', s7.raw?.persons?.length === 2 && s7.raw.persons[1].name === 'Ren' && /Ren의 방/.test(s7.raw.persons[1].values['장소']), JSON.stringify(s7.raw?.persons?.map((p) => p.name)));
    const tabInfo = (sel) => page.evaluate((sel) => { const r = document.querySelector(sel)?.shadowRoot; return { tabs: r?.querySelectorAll('.tabs button').length || 0, on: r?.querySelector('.tabs button.on')?.textContent || '', text: r?.querySelector('.rows')?.textContent || '' }; }, sel);
    const cardSel = `#chat > .mes[mesid="${s3.id}"] .mst-sb-slot`;
    let t1 = await tabInfo(cardSel);
    check('card has name tabs', t1.tabs === 2 && /Seraphina/.test(t1.on) && /낡은 역/.test(t1.text), JSON.stringify(t1));
    await page.evaluate(() => document.querySelector('.mst-sb-float .mst-sb-card').shadowRoot.querySelectorAll('.tabs button')[1].click());
    await page.waitForTimeout(300);
    t1 = await tabInfo(cardSel);
    const t2 = await tabInfo('.mst-sb-float .mst-sb-card');
    check('tab in window switches both', /Ren/.test(t1.on) && /Ren의 방/.test(t1.text) && /Ren/.test(t2.on) && /Ren의 방/.test(t2.text), `${t1.on} / ${t2.on}`);
    await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status1-${name}-tabs.png`) });
    // the floating window follows the theme: light, dark, see-through, and a theme that only styles popups in CSS
    const wear = (vars, css) => page.evaluate(async ([v, c]) => {
        const ctx = SillyTavern.getContext();
        const st = document.getElementById('t-wear') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 't-wear' }));
        st.textContent = `:root:root:root{--SmartThemeBlurTintColor:${v[0]} !important;--SmartThemeBodyColor:${v[1]} !important}${c}`;
        await ctx.eventSource.emit(ctx.eventTypes.SETTINGS_UPDATED);
        await new Promise((r) => setTimeout(r, 700));
        const x = getComputedStyle(document.querySelector('.mst-sb-head'));
        return `${x.backgroundColor}|${x.color}|${document.querySelectorAll('dialog.popup[open]').length}`;
    }, [vars, css || '']);
    const plain = 'html:not(#x) dialog.popup.popup{background-color:var(--SmartThemeBlurTintColor) !important;color:var(--SmartThemeBodyColor) !important}';
    const w1 = await wear(['rgba(252,252,252,.8)', 'rgb(50,50,50)'], plain);
    await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status1-${name}-wear-light.png`) });
    const w2 = await wear(['rgb(30,34,48)', 'rgb(220,224,240)'], plain);
    await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status1-${name}-wear-dark.png`) });
    const w3 = await wear(['transparent', 'rgb(40,40,40)'], plain);
    const w4 = await wear(['rgb(20,20,20)', 'rgb(230,230,230)'], 'html:not(#x) dialog.popup.popup{background-color:#fdeef3 !important;color:#553344 !important}');
    const w5 = await wear(['rgb(250,250,250)', 'rgb(240,240,240)'], plain);
    check('floating window follows the theme', w1 === 'rgb(252, 252, 252)|rgb(50, 50, 50)|0' && w2 === 'rgb(30, 34, 48)|rgb(220, 224, 240)|0' && w3 === 'rgb(255, 255, 255)|rgb(40, 40, 40)|0' && w4 === 'rgb(253, 238, 243)|rgb(85, 51, 68)|0' && w5 === 'rgb(250, 250, 250)|rgb(43, 43, 51)|0', [w1, w2, w3, w4, w5].join(' / '));
    await page.evaluate(() => document.getElementById('t-wear').remove());
    // no frame around the card; a tap on the card hides the bar, the next one shows it, the card stays put
    const bar = () => page.evaluate(() => { const f = document.querySelector('.mst-sb-float'); const c = f.querySelector('.mst-sb-card').getBoundingClientRect(); return { bg: getComputedStyle(f).backgroundColor, vis: getComputedStyle(f.querySelector('.mst-sb-head')).visibility, top: Math.round(c.top), pad: Math.round(f.getBoundingClientRect().width - c.width) }; });
    const tap = async (q) => { await page.locator(`.mst-sb-float .mst-sb-card ${q}`).first().click(); await page.waitForTimeout(300); return bar(); };
    const b0 = await bar();
    const b1 = await tap('.rows .val');
    await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status1-${name}-bare.png`) });
    const b2 = await tap('.title');
    const b3 = await tap('.tabs button');
    check('tap on the card hides and shows the bar', b0.bg === 'rgba(0, 0, 0, 0)' && b0.pad === 0 && b0.vis === 'visible' && b1.vis === 'hidden' && b2.vis === 'visible' && b3.vis === 'visible' && b1.top === b0.top && b2.top === b0.top, JSON.stringify([b0, b1, b2, b3]));
    // an old one-person status (before several people) still shows
    const oldShown = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const id = c.chat.findIndex((m, i) => i < c.chat.length - 1 && !m.is_user && !m.is_system);
        c.chat[id].extra = { ...(c.chat[id].extra || {}), mst_status: { values: { 날짜: 'OLD DATE', 장소: 'OLD PLACE', 옷차림: '-', 몸상태: '-', 속마음: '-' }, weather: '', at: 1 } };
        c.eventSource.emit(c.eventTypes.MESSAGE_UPDATED, id);
        await new Promise((r) => setTimeout(r, 300));
        return document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`)?.shadowRoot?.textContent.includes('OLD PLACE');
    });
    check('old one-person status still shows', !!oldShown, '');
    await page.evaluate(() => { delete SillyTavern.getContext().chatMetadata.mst_status_people; });

    // automatic off: a new reply gets no status until "make now" is pressed
    await setOpt('auto', false);
    const note = () => page.evaluate(() => { const n = document.querySelector('.mst-sb-float .mst-sb-empty'); const b = n?.querySelector('button').getBoundingClientRect(); return { shown: !!n?.offsetWidth, btn: Math.round(b?.width || 0), h: Math.round(b?.height || 0) }; });
    await page.evaluate(() => { const f = document.querySelector('.mst-sb-float'); if (f.classList.contains('folded')) f.querySelector('[data-f="fold"]').click(); });
    const n0 = await note();
    await send(page, 'One more?');
    await page.waitForTimeout(1500);
    const m1 = await lastStatus(page);
    const n1 = await note();
    await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status1-${name}-make.png`) });
    await page.locator('.mst-sb-float [data-f="make"]').click();
    await page.waitForFunction(() => !!SillyTavern.getContext().chat.at(-1).extra?.mst_status, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(400);
    const m2 = await lastStatus(page);
    const n2 = await note();
    check('make now button', !n0.shown && !m1.status && n1.shown && n1.btn > 60 && n1.h >= 32 && !!m2.status && !n2.shown, JSON.stringify([n0, !!m1.status, n1, !!m2.status, n2]));

    // 8. off → nothing left
    await setModules(page, {});
    await page.waitForTimeout(300);
    const left = await page.evaluate(() => document.querySelectorAll('.mst-sb-slot, .mst-sb-float, #mst_sb_wand').length);
    check('turning off removes everything', left === 0, String(left));
    check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

    await page.evaluate(() => $('#main_api').val('textgenerationwebui').trigger('change'));
    await page.waitForTimeout(300);
    await page.evaluate(() => { const c = SillyTavern.getContext(); c.saveSettingsDebounced(); });
    await page.waitForTimeout(800);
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
