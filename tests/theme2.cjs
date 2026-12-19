// Dreamcore theme stage 2-1: chat screen on a phone.
// Bubbles, footer (time, swipes + option), tap -> ⋯ -> menu, the bottom row
// (regenerate, dial, continue) through a fake AI, the input pill, the steady
// height + keyboard lift, the option, and switching off.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme2.cjs
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';
const AI_PORT = 5006;
const FILE = 'mst-theme2';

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
    if (mods['dream-theme']) { mods['dream-theme'].options ??= {}; mods['dream-theme'].options.tapHide = false; mods['dream-theme'].options.dcPlace = 'inside'; } // 0.1.95: these checks are for the tap-to-show ⋯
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

const openChat = (page) => page.evaluate(async ({ FILE }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
    chat.push({ name: ch.name, is_user: false, send_date: now, mes: '"어서 와. 커피 식었어."' });
    chat.push({ name: 'User', is_user: true, send_date: now, mes: '오늘 면접 보고 왔어!' });
    const a = '"면접? 어땠는데. ...아니, 표정 보니까 알겠다. 잘 봤구나."\n\n컵을 내려놓으며 의자를 당겨 앉는다.\n\n"대신 오늘은 네가 얘기해."';
    chat.push({ name: ch.name, is_user: false, send_date: now, mes: a, swipes: [a, 'Another take.'], swipe_id: 0, swipe_info: [{ send_date: now, extra: {} }, { send_date: now, extra: {} }] });
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE });

const look = (page) => page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const cs = (el) => (el ? getComputedStyle(el) : null);
    const box = (el) => el?.getBoundingClientRect().toJSON();
    const mes = [...document.querySelectorAll('#chat > .mes')];
    const last = mes[mes.length - 1];
    const user = q('#chat > .mes[is_user="true"]');
    return {
        mesCount: mes.length,
        moreCount: document.querySelectorAll('#chat > .mes > .mst-dc-more').length,
        radius: cs(last)?.borderTopLeftRadius,
        avatar: cs(last?.querySelector('.mesAvatarWrapper'))?.display,
        mesButtons: cs(last?.querySelector('.mes_buttons'))?.display,
        userLeft: box(user)?.left,
        botLeft: box(last)?.left,
        lastBox: box(last),
        timeBox: box(last?.querySelector('.timestamp')),
        counterBox: box(last?.querySelector('.swipes-counter')),
        counterText: last?.querySelector('.swipes-counter')?.textContent.trim(),
        leftBox: box(last?.querySelector('.swipe_left')),
        rightBox: box(last?.querySelector('.swipe_right')),
        row: !!q('#mst-dc-row'),
        rowShown: cs(q('#mst-dc-row'))?.display,
        rowButtons: document.querySelectorAll('#mst-dc-row > button').length,
        rowBox: box(q('#mst-dc-row')),
        dialBox: box(q('#mst-dc-row .mst-dc-dial')),
        formBox: box(q('#send_form')),
        optionsButton: cs(q('#options_button'))?.display,
        sendRadius: cs(q('#send_form'))?.borderTopLeftRadius,
        sendBut: box(q('#send_but')),
        chatBox: box(q('#chat')),
        vh: window.innerHeight,
        vw: window.innerWidth,
        cls: document.documentElement.className,
        appH: document.documentElement.style.getPropertyValue('--mst-app-h'),
        kb: document.getElementById('form_sheld').style.getPropertyValue('--mst-kb'),
    };
});

const menuItems = (page) => page.$$eval('#mst-dc-menu .mst-dc-item span', (xs) => xs.map((x) => x.textContent));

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
    await connect(page);
    await openChat(page);
    await page.waitForTimeout(800);

    const st = await setModules(page, { 'dream-theme': true });
    check('module on', st[0] === 'on', st[0]);
    await page.waitForTimeout(800);
    let L = await look(page);
    check('three bubbles', L.mesCount === 3, String(L.mesCount));
    check('a ⋯ in every bubble', L.moreCount === L.mesCount, `${L.moreCount}/${L.mesCount}`);
    check('ruled band bubble, no rounded box (0.1.87)', L.radius === '0px', L.radius);
    check('no big picture by the bubble', L.avatar === 'none', L.avatar);
    check('SillyTavern message icons hidden', L.mesButtons === 'none', L.mesButtons);
    check('my bubble starts at the same left as the bot (user 2026-12-19)', Math.abs(L.userLeft - L.botLeft) < 2, `${L.userLeft} vs ${L.botLeft}`);
    const inside = (b, o) => b && o && b.left >= o.left - 1 && b.right <= o.right + 1 && b.top >= o.top - 1 && b.bottom <= o.bottom + 1;
    check('time in the footer of the bubble', inside(L.timeBox, L.lastBox) && L.timeBox.bottom > L.lastBox.bottom - 24, JSON.stringify(L.timeBox));
    check('swipes ‹ 1/2 › in the footer', inside(L.counterBox, L.lastBox) && inside(L.rightBox, L.lastBox) && inside(L.leftBox, L.lastBox) && L.leftBox.right <= L.counterBox.left + 2 && L.counterBox.right <= L.rightBox.left + 2, `${L.counterText} ${JSON.stringify([L.leftBox?.left, L.counterBox?.left, L.rightBox?.left])}`);
    check('time and swipes do not overlap', L.timeBox.right <= L.leftBox.left, JSON.stringify({ time: L.timeBox, left: L.leftBox, msg: L.lastBox }));
    check('bottom row with three buttons', L.row && L.rowShown === 'flex' && L.rowButtons === 3);
    check('row sits above the input', L.rowBox.bottom <= L.formBox.top + 1, `${L.rowBox.bottom} / ${L.formBox.top}`);
    check('SillyTavern ≡ button hidden', L.optionsButton === 'none', L.optionsButton);
    check('input is a rounded card (two rows: 24px)', L.sendRadius === '24px', L.sendRadius);
    check('send button inside the pill', inside(L.sendBut, L.formBox));
    check('input at the bottom of the screen', L.formBox.bottom <= L.vh && L.formBox.bottom > L.vh - 40, `${L.formBox.bottom} / ${L.vh}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t2-chat.png` });

    // ⋯ is hidden until the bubble is tapped
    const moreOn = () => page.evaluate(() => [...document.querySelectorAll('#chat > .mes')].map((m) => getComputedStyle(m.querySelector('.mst-dc-more')).opacity !== '0'));
    check('⋯ hidden at first', (await moreOn()).every((x) => !x));
    await page.locator('#chat > .mes .mes_text').last().click();
    await page.waitForTimeout(200);
    let on = await moreOn();
    check('tap on a bubble shows its ⋯ only', on[on.length - 1] && on.filter(Boolean).length === 1, JSON.stringify(on));
    check('a tap alone opens no menu', !(await page.$('#mst-dc-menu')));
    await page.locator('#chat > .mes .ch_name').first().click();
    await page.waitForTimeout(200);
    on = await moreOn();
    check('tap on another bubble moves the ⋯', on[0] && on.filter(Boolean).length === 1, JSON.stringify(on));
    await page.locator('#chat > .mes .mes_text').last().click();
    await page.waitForTimeout(200);
    await page.locator('#chat > .mes .mst-dc-more').last().click();
    await page.waitForTimeout(200);
    let items = await menuItems(page);
    check('⋯ opens the menu', items.includes('고치기') && items.includes('복사') && items.some((t) => t.startsWith('지우기')), items.join(', '));
    check('menu lists other message icons', items.length > 4, String(items.length));
    const mb = await page.evaluate(() => document.getElementById('mst-dc-menu')?.getBoundingClientRect().toJSON());
    check('menu inside the screen', mb && mb.left >= 0 && mb.right <= L.vw && mb.bottom <= L.vh, JSON.stringify(mb));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t2-menu.png` });
    await page.click('#mst-dc-menu .mst-dc-item:has-text("고치기")');
    await page.waitForTimeout(500);
    check('고치기 opens the edit box', await page.evaluate(() => !!document.querySelector('#curEditTextarea')));
    check('⋯ hidden while editing', await page.evaluate(() => getComputedStyle(document.querySelector('.mes:has(#curEditTextarea) .mst-dc-more')).display === 'none'));
    await page.evaluate(() => document.querySelector('#chat .mes:has(#curEditTextarea) .mes_edit_cancel')?.click());
    await page.waitForTimeout(400);

    // ⋯ opens, tapping outside closes
    await page.locator('#chat > .mes .mes_text').last().click();
    await page.waitForTimeout(200);
    await page.locator('#chat > .mes .mst-dc-more').last().click();
    await page.waitForTimeout(200);
    check('⋯ opens the menu again', !!(await page.$('#mst-dc-menu')));
    await page.mouse.click(20, 120);
    await page.waitForTimeout(200);
    check('tap outside closes it', !(await page.$('#mst-dc-menu')));

    // dial -> half moon (stage 3, checked in detail by theme5)
    await page.click('#mst-dc-row .mst-dc-dial');
    await page.waitForTimeout(300);
    check('dial opens the half moon', await page.evaluate(() => !document.getElementById('mst-dial').hidden));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t2-dial.png` });
    await page.mouse.click(200, 150);
    await page.waitForTimeout(300);
    check('half moon closes on tap outside', await page.evaluate(() => document.getElementById('mst-dial').hidden));

    // regenerate and continue through the fake AI
    const textBefore = await page.evaluate(() => SillyTavern.getContext().chat.at(-1).mes);
    await page.click('#mst-dc-row [data-act="regen"]');
    await page.waitForFunction((t) => { const m = SillyTavern.getContext().chat.at(-1); return !m.is_user && m.mes !== t && m.mes.length > 0; }, textBefore, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
    const reg = await page.evaluate(() => { const c = SillyTavern.getContext(); const m = c.chat.at(-1); return { n: c.chat.length, swipes: m.swipes?.length ?? 1, start: m.mes.slice(0, 12) }; });
    check('↻ regenerates the last reply (SillyTavern regenerate)', reg.n === 3 && reg.swipes === 1 && reg.start.startsWith('Paragraph'), JSON.stringify(reg));
    const lenBefore = await page.evaluate(() => SillyTavern.getContext().chat.at(-1).mes.length);
    await page.click('#mst-dc-row [data-act="cont"]');
    await page.waitForFunction((n) => SillyTavern.getContext().chat.at(-1).mes.length > n, lenBefore, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
    const lenAfter = await page.evaluate(() => SillyTavern.getContext().chat.at(-1).mes.length);
    check('→ continues the last reply', lenAfter > lenBefore, `${lenBefore} -> ${lenAfter}`);

    // → with nothing of the character's to continue sends instead (never writes onto my message)
    let n0 = await page.evaluate(() => SillyTavern.getContext().chat.length);
    await page.fill('#send_textarea', 'typed then arrow');
    await page.click('#mst-dc-row [data-act="cont"]');
    await page.waitForFunction((n) => { const c = SillyTavern.getContext().chat; return c.length === n + 2 && !c.at(-1).is_user && c.at(-1).mes.length > 0; }, n0, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
    let arr = await page.evaluate(() => { const c = SillyTavern.getContext().chat; return { n: c.length, prev: c.at(-2).is_user && c.at(-2).mes, lastBot: !c.at(-1).is_user }; });
    check('→ with text typed sends it', arr.n === n0 + 2 && arr.prev === 'typed then arrow' && arr.lastBot, JSON.stringify(arr));
    await page.evaluate(() => SillyTavern.getContext().executeSlashCommandsWithOptions('/send only mine'));
    await page.waitForTimeout(500);
    n0 = await page.evaluate(() => SillyTavern.getContext().chat.length);
    await page.click('#mst-dc-row [data-act="cont"]');
    await page.waitForFunction((n) => { const c = SillyTavern.getContext().chat; return c.length === n + 1 && !c.at(-1).is_user && c.at(-1).mes.length > 0; }, n0, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
    arr = await page.evaluate(() => { const c = SillyTavern.getContext().chat; return { n: c.length, mine: c.at(-2).mes, lastBot: !c.at(-1).is_user }; });
    check('→ after my own message gets a new reply, my message untouched', arr.n === n0 + 1 && arr.mine === 'only mine' && arr.lastBot, JSON.stringify(arr));
    L = await look(page);
    check('⋯ still in every bubble after new replies', L.moreCount === L.mesCount, `${L.moreCount}/${L.mesCount}`);

    // delete my message through the menu
    const countBefore = await page.evaluate(() => SillyTavern.getContext().chat.length);
    await page.locator('#chat > .mes[is_user="true"] .mes_text').first().click();
    await page.waitForTimeout(200);
    await page.locator('#chat > .mes[is_user="true"] .mst-dc-more').first().click();
    await page.waitForTimeout(200);
    await page.click('#mst-dc-menu .mst-dc-item.mst-dc-danger');
    await page.waitForSelector('.popup .popup-button-ok', { timeout: 5000 }).catch(() => {});
    await page.click('.popup .popup-button-ok').catch(() => {});
    await page.waitForTimeout(800);
    const countAfter = await page.evaluate(() => SillyTavern.getContext().chat.length);
    check('지우기 asks, then deletes', countAfter === countBefore - 1, `${countBefore} -> ${countAfter}`);

    // steady height + keyboard lift
    L = await look(page);
    check('steady height is on', L.cls.includes('mst-dream-kb') && parseInt(L.appH, 10) === L.vh, `${L.appH} / ${L.vh}`);
    const fullH = L.vh;
    await page.focus('#send_textarea');
    const vp = page.viewportSize();
    await page.setViewportSize({ width: vp.width, height: vp.height - 300 });
    await page.waitForTimeout(500);
    L = await look(page);
    check('typing: height kept', parseInt(L.appH, 10) === fullH, L.appH);
    check('typing: keyboard measured', Math.abs(parseInt(L.kb, 10) - 300) <= 2, L.kb);
    check('typing: input lifted above the keyboard', L.formBox.bottom <= L.vh + 1 && L.formBox.bottom > L.vh - 40, `${L.formBox.bottom} / ${L.vh}`);
    check('typing: chat ends above the row', L.chatBox.bottom <= L.formBox.top + 2, `${L.chatBox.bottom} / ${L.formBox.top}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/t2-keyboard.png` });
    await page.evaluate(() => document.activeElement.blur());
    await page.setViewportSize(vp);
    await page.waitForTimeout(500);
    L = await look(page);
    check('keyboard closed: back down', parseInt(L.kb, 10) === 0 && L.formBox.bottom > L.vh - 40, `${L.kb} ${L.formBox.bottom}`);

    // swipe arrows option
    const swipeShown = () => page.evaluate(() => { const m = [...document.querySelectorAll('#chat > .mes')].at(-1); return getComputedStyle(m.querySelector('.swipeRightBlock')).display !== 'none'; });
    check('swipe arrows shown by default', await swipeShown());
    await setOption(page, 'swipes', false);
    await page.waitForTimeout(200);
    check('option off: swipe arrows hidden', !(await swipeShown()));
    await setOption(page, 'swipes', true);
    await page.waitForTimeout(200);
    check('option on: swipe arrows back', await swipeShown());

    await setOption(page, 'kbStable', false);
    await page.waitForTimeout(200);
    L = await look(page);
    check('option off: steady height off', !L.cls.includes('mst-dream-kb') && !L.appH);
    check('option off: chat screen stays', L.row);
    await setOption(page, 'kbStable', true);
    await page.waitForTimeout(200);
    check('option on again', (await look(page)).cls.includes('mst-dream-kb'));

    // off
    await setModules(page, {});
    await page.waitForTimeout(500);
    const off = await page.evaluate(() => ({
        row: !!document.getElementById('mst-dc-row'),
        more: document.querySelectorAll('.mst-dc-more').length,
        cls: document.documentElement.className,
        appH: document.documentElement.style.getPropertyValue('--mst-app-h'),
        optionsButton: getComputedStyle(document.getElementById('options_button')).display,
        menuStyle: document.getElementById('options').style.cssText,
        avatar: getComputedStyle(document.querySelector('#chat .mes .mesAvatarWrapper')).display,
    }));
    check('off: row and ⋯ removed', !off.row && off.more === 0);
    check('off: classes and height removed', !/mst-dream/.test(off.cls) && !off.appH, off.cls);
    check('off: SillyTavern ≡ button back', off.optionsButton !== 'none', off.optionsButton);
    check('off: SillyTavern menu position left to SillyTavern', !/important/.test(off.menuStyle), off.menuStyle);
    check('off: pictures back', off.avatar !== 'none', off.avatar);
    check('no page errors', errors.length === 0, errors.join(' | '));

    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: ch.avatar }) });
    }, FILE);
    await page.evaluate(() => $('#main_api').val('textgenerationwebui').trigger('change'));
    await page.waitForTimeout(1500);
    await context.close();
}

(async () => {
    const ai = spawn(process.execPath, [path.join(__dirname, 'fake-ai.cjs')], { env: { ...process.env, PORT: String(AI_PORT) }, stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 500));
    const browser = await chromium.launch();
    try {
        await run(browser);
    } finally {
        await browser.close();
        ai.kill();
    }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
