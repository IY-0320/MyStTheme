// Paragraph regeneration (para-regen) through a fake AI (tests/fake-ai.cjs on port 5006):
// buttons, opening from a selection (original and translated text), the request
// (SillyTavern's own prompt without the reply, the task at the end), results, and
// putting the result in as a new swipe.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv13.cjs
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const AI_PORT = 5006;
const FILE = 'mst-pararegen';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
    { name: 'phone', context: require('./device.cjs').S22U },
];
const REPLY = 'Alpha one is here.\n\nBeta two comes next.\n\n```\ncode line\n\ncode again\n```\n\nGamma three, *softly*.\n\nDelta four ends it.';
const SHOWN = '알파 하나가 여기 있어요.\n\n베타 둘이 다음이에요.\n\n```\ncode line\n\ncode again\n```\n\n감마 셋, *조용히*.\n\n델타 넷으로 끝나요.';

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

const openChat = (page) => page.evaluate(async ({ FILE, REPLY, SHOWN }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
    chat.push({ name: ch.name, is_user: false, send_date: Date.now(), mes: 'An earlier reply about the forest.' });
    chat.push({ name: 'User', is_user: true, send_date: Date.now(), mes: 'Tell me more, please.' });
    chat.push({ name: ch.name, is_user: false, send_date: Date.now(), mes: REPLY, swipes: [REPLY], swipe_id: 0, swipe_info: [{ send_date: Date.now(), extra: {} }], extra: { display_text: SHOWN } });
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE, REPLY, SHOWN });

/** Select the words inside the last reply's text and let the selection button come. */
const selectText = (page, words) => page.evaluate((words) => {
    const box = document.querySelector('#chat .mes.last_mes .mes_text');
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
        const i = node.textContent.indexOf(words);
        if (i >= 0) {
            const r = document.createRange();
            r.setStart(node, i);
            r.setEnd(node, i + words.length);
            const sel = document.getSelection();
            sel.removeAllRanges();
            sel.addRange(r);
            return true;
        }
    }
    return false;
}, words);

const picked = (page) => page.$$eval('.mst-pr-para input:checked', (xs) => xs.map((x) => Number(x.dataset.pick)));
const lastTask = () => fetch(`http://127.0.0.1:${AI_PORT}/v1/last`, { method: 'POST' }).then((r) => r.json());

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const touch = cs.name === 'phone';
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    const press = (loc) => (touch ? loc.tap() : loc.click());
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
    await setModules(page, {});
    await connect(page);
    await openChat(page);
    await page.waitForTimeout(1200);
    check('module loads', (await setModules(page, { 'para-regen': true }))[0] === 'on');
    await page.waitForTimeout(300);
    const btns = await page.evaluate(() => [...document.querySelectorAll('#chat .mes')].map((m) => {
        const b = m.querySelector('.mst-pr-btn');
        return !!b && getComputedStyle(b).display !== 'none';
    }));
    check('button only on the last reply', JSON.stringify(btns) === '[false,false,true]', JSON.stringify(btns));

    // from the button: nothing checked, code block not a paragraph
    await page.evaluate(() => document.querySelector('#chat .mes.last_mes .mst-pr-btn').click());
    await page.waitForSelector('.mst-pr', { timeout: 3000 }).catch(() => {});
    check('window opens', await page.locator('.mst-pr').count() === 1);
    check('four paragraphs (code left out)', await page.locator('.mst-pr-para').count() === 4);
    check('none checked, button off', (await picked(page)).length === 0 && await page.locator('[data-act="go"][disabled]').count() === 1);
    check('translation shown under each', await page.locator('.mst-pr-tr').count() === 4);
    check('preset shown', ((await page.textContent('.mst-pr-fixed b')) || '').trim().length > 0);
    await page.keyboard.press('Escape');
    check('Escape closes', await page.locator('.mst-pr').count() === 0);

    // from a selection of the shown (translated) text
    check('text selected', await selectText(page, '베타 둘이'));
    await page.waitForSelector('.mst-pr-selbtn', { timeout: 3000 }).catch(() => {});
    check('selection button', await page.locator('.mst-pr-selbtn').count() === 1);
    await press(page.locator('.mst-pr-selbtn'));
    await page.waitForSelector('.mst-pr', { timeout: 3000 }).catch(() => {});
    check('selected paragraph checked (translation)', JSON.stringify(await picked(page)) === '[2]', JSON.stringify(await picked(page)));
    check('selection button gone', await page.locator('.mst-pr-selbtn').count() === 0);

    await press(page.locator('.mst-pr-para[data-n="4"]'));
    check('two checked', JSON.stringify(await picked(page)) === '[2,4]' && (await page.textContent('.mst-pr-foot small')).includes('2/4'));
    await page.fill('.mst-pr-wish', 'more rain');
    await press(page.locator('[data-act="go"]'));
    await page.waitForSelector('.mst-pr-fresh', { timeout: 20000 }).catch(() => {});
    check('result shown', await page.locator('.mst-pr-fresh').count() === 2 && (await page.textContent('.mst-pr-para[data-n="2"] .mst-pr-fresh')).includes('Rewritten paragraph 2'));
    const task = await lastTask();
    const msgs = task?.messages ?? [];
    const lastMsg = msgs[msgs.length - 1]?.content ?? '';
    check('task at the end', /Rewrite ONLY these paragraphs: p2, p4\./.test(lastMsg) && lastMsg.includes('more rain') && lastMsg.includes('<p3>'));
    check('prompt from SillyTavern (card, history)', msgs.length > 3 && msgs.some((m) => String(m.content).includes('Tell me more, please.')));
    check('the reply itself not in the history', !msgs.slice(0, -1).some((m) => String(m.content).includes('Delta four ends it')));
    check('chat untouched so far', await page.evaluate(() => SillyTavern.getContext().chat.at(-1).swipes.length === 1));
    await press(page.locator('[data-act="go"]'));
    await page.waitForFunction(() => document.querySelector('.mst-pr-nav span')?.textContent === '2/2', null, { timeout: 20000 }).catch(() => {});
    check('second result, 2/2', (await page.textContent('.mst-pr-nav span').catch(() => '')) === '2/2');
    await press(page.locator('[data-act="prev"]'));
    check('back to 1/2', (await page.textContent('.mst-pr-nav span')) === '1/2');
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/pr-${cs.name}-window.png` });
    const want1 = await page.textContent('.mst-pr-para[data-n="2"] .mst-pr-fresh');

    await press(page.locator('[data-act="put"]'));
    await page.waitForFunction(() => SillyTavern.getContext().chat.at(-1).swipe_id === 1, null, { timeout: 8000 }).catch(() => {});
    const m = await page.evaluate(() => {
        const x = SillyTavern.getContext().chat.at(-1);
        return { id: x.swipe_id, n: x.swipes.length, mes: x.mes, first: x.swipes[0], extra: x.extra };
    });
    check('new swipe and shown', m.id === 1 && m.n === 2, JSON.stringify({ id: m.id, n: m.n }));
    check('picked paragraphs replaced, rest kept', m.mes.includes(want1.trim()) && m.mes.includes('Alpha one is here.') && m.mes.includes('Gamma three, *softly*.')
        && m.mes.includes('```\ncode line\n\ncode again\n```') && !m.mes.includes('Delta four'), JSON.stringify(m.mes));
    check('original swipe kept', m.first === REPLY);
    check('old translation not carried over', !m.extra?.display_text);
    check('window closed', await page.locator('.mst-pr').count() === 0);
    await page.waitForFunction(() => document.querySelector('#chat .mes.last_mes .mes_text')?.textContent.includes('Rewritten paragraph 2'), null, { timeout: 5000 }).catch(() => {});
    check('screen shows the new text', (await page.textContent('#chat .mes.last_mes .mes_text')).includes('Rewritten paragraph 2'), (await page.textContent('#chat .mes.last_mes .mes_text')).slice(0, 80));
    await page.waitForTimeout(1500);
    const saved = await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        const ch = c.characters[c.characterId];
        const res = await fetch('/api/chats/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, avatar_url: ch.avatar }) });
        const data = await res.json();
        return data.at(-1);
    }, FILE);
    check('saved to the file', saved?.swipes?.length === 2 && saved.swipe_id === 1);
    await page.evaluate(() => SillyTavern.getContext().swipe.left());
    await page.waitForTimeout(800);
    check('swipe left: original back', await page.evaluate((r) => SillyTavern.getContext().chat.at(-1).mes === r, REPLY));

    // a reply that is not the last one: no window
    await page.evaluate(() => document.querySelector('#chat .mes[mesid="0"] .mst-pr-btn')?.click());
    check('not on older replies', await page.locator('.mst-pr').count() === 0);

    await setModules(page, {});
    check('module off: buttons gone', await page.locator('.mst-pr-btn').count() === 0);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        const ch = c.characters[c.characterId];
        await c.executeSlashCommandsWithOptions('/closechat');
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: ch.avatar }) });
    }, FILE);
    await page.evaluate(() => $('#main_api').val('textgenerationwebui').trigger('change'));
    await page.waitForTimeout(1500);
    await browser.close();
}

(async () => {
    const ai = spawn(process.execPath, [path.join(__dirname, 'fake-ai.cjs')], { env: { ...process.env, PORT: String(AI_PORT) }, stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 500));
    try {
        for (const cs of CASES) await run(cs);
    } finally {
        ai.kill();
    }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
