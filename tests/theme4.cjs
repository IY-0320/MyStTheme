// Dreamcore theme stage 2-3: NovelAI picture in the side panel, on a phone.
// SceneBook's server plugin, SillyTavern's /imagine and the connection profile request are replaced with
// stand-ins, so nothing is really drawn and no AI is called.
// Checks: the prompt uses SceneBook+ style + person look (read only) + expression
// tags from SceneBook+'s profile; auto drawing after a reply; the picture is kept
// on the message and shown first; manual "지금 그리기"; removing it; card look when
// no SceneBook+ person; auto off; without SceneBook+: /imagine, and a notice when its source is not NovelAI.
// Usage: ST_URL=http://127.0.0.1:8000/ ST_DATA=<SillyTavern>/data/default-user node tests/theme4.cjs
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const ST_DATA = process.env.ST_DATA || '/tmp/claude-0/s/561588287205/scratchpad/st/SillyTavern/data/default-user';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';
const FILE = 'mst-theme4';
const CHAR = 'Seraphina';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};
const galleryDir = path.join(ST_DATA, 'user', 'images', CHAR);
const made = [];
function put(dir, name, buf) {
    fs.mkdirSync(dir, { recursive: true });
    const p = path.join(dir, name);
    if (!fs.existsSync(p)) made.push(p);
    fs.writeFileSync(p, buf);
}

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

const openChat = (page) => page.evaluate(async (FILE) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
    chat.push({ name: ch.name, is_user: false, send_date: now, mes: 'Hello there.' });
    chat.push({ name: 'User', is_user: true, send_date: now, mes: 'Hi!' });
    chat.push({ name: ch.name, is_user: false, send_date: now, mes: 'She smiles warmly and waves at you.' });
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, FILE);

// Stand-ins for /imagine and the profile request; SceneBook+ settings for the test.
const stub = (page, { person }) => page.evaluate(({ person }) => {
    const c = SillyTavern.getContext();
    const w = window;
    if (!w.__mstT4) {
        w.__mstT4 = {
            sd: c.extensionSettings.sd ? JSON.parse(JSON.stringify(c.extensionSettings.sd)) : null,
            sb: c.extensionSettings.autopic2 ? JSON.parse(JSON.stringify(c.extensionSettings.autopic2)) : undefined,
            cm: JSON.parse(JSON.stringify(c.extensionSettings.connectionManager ?? null)),
            send: c.ConnectionManagerRequestService.sendRequest,
            hadCmd: !!c.SlashCommandParser.commands.imagine,
            cb: c.SlashCommandParser.commands.imagine?.callback,
        };
    }
    w.__mstT4.draws = [];
    w.__mstT4.asks = [];
    c.extensionSettings.sd ??= {};
    c.extensionSettings.sd.source = 'novel';
    c.extensionSettings.connectionManager ??= { profiles: [] };
    c.extensionSettings.connectionManager.profiles ??= [];
    if (!c.extensionSettings.connectionManager.profiles.some(p => p.id === 'mst-t4-prof')) {
        c.extensionSettings.connectionManager.profiles.push({ id: 'mst-t4-prof', name: 'MST test profile' });
    }
    c.extensionSettings.autopic2 = {
        model: 'nai-diffusion-4-5-full', steps: 40, scale: 5, references: [{ id: 'x' }],
        style: 'masterpiece, pastel dreamcore, full body, intricate forest background',
        negative: 'lowres',
        profileId: 'mst-t4-prof',
        library: person ? [{ id: 'p1', name: 'Seraphina', appearance: '1girl, pink hair, amber eyes', outfit: 'white dress', negative: 'short hair' }] : [],
    };
    c.ConnectionManagerRequestService.sendRequest = async (id, messages) => {
        w.__mstT4.asks.push({ id, system: messages[0].content, user: messages[1].content });
        await new Promise(r => setTimeout(r, 150));
        if (/description into image tags/.test(messages[0].content)) return { content: 'Tags: 1girl, long pink hair, green dress' };
        return { content: 'smile, waving, looking at viewer, smile' };
    };
    const fake = async (args, prompt) => {
        w.__mstT4.draws.push({ args, prompt, by: 'imagine' });
        await new Promise(r => setTimeout(r, 300));
        return `user/images/Seraphina/mst-nai-${w.__mstT4.draws.length}.png`;
    };
    w.__mstT4.fetch ??= window.fetch;
    window.fetch = async (url, init) => {
        const json = (x) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
        if (url === '/api/plugins/autopic2/generate') {
            const b = JSON.parse(init.body);
            w.__mstT4.draws.push({ args: { width: b.config.width, height: b.config.height, negative: b.scene.negative }, prompt: b.scene.prompt, config: b.config, by: 'scenebook' });
            await new Promise(r => setTimeout(r, 300));
            return json({ id: b.id, status: 'done', url: 'user/images/Seraphina/mst-nai-1.png' });
        }
        if (url === '/api/images/upload') return json({ path: `user/images/Seraphina/mst-nai-${w.__mstT4.draws.length}.png` });
        return w.__mstT4.fetch.call(window, url, init);
    };
    if (c.SlashCommandParser.commands.imagine) c.SlashCommandParser.commands.imagine.callback = fake;
    else c.SlashCommandParser.commands.imagine = { callback: fake };
}, { person });

const unstub = (page) => page.evaluate(() => {
    const c = SillyTavern.getContext();
    const s = window.__mstT4;
    if (!s) return;
    if (s.sd) c.extensionSettings.sd = s.sd; else delete c.extensionSettings.sd;
    if (s.sb === undefined) delete c.extensionSettings.autopic2; else c.extensionSettings.autopic2 = s.sb;
    c.extensionSettings.connectionManager = s.cm;
    window.fetch = s.fetch;
    c.ConnectionManagerRequestService.sendRequest = s.send;
    if (s.hadCmd) c.SlashCommandParser.commands.imagine.callback = s.cb;
    else delete c.SlashCommandParser.commands.imagine;
    c.saveSettingsDebounced();
});

const state = (page) => page.evaluate(() => {
    const c = SillyTavern.getContext();
    const m = c.chat[c.chat.length - 1];
    const media = document.querySelector('#mst-side .mst-side-photo :is(img, video)');
    return {
        draws: window.__mstT4.draws,
        asks: window.__mstT4.asks.map(a => ({ id: a.id, kind: /description/.test(a.system) ? 'look' : 'expr', user: a.user })),
        rec: m.extra?.mst_portrait ?? null,
        swipeRec: m.swipe_info?.[m.swipe_id ?? 0]?.extra?.mst_portrait ?? null,
        src: media?.getAttribute('src') || '',
        busy: document.querySelector('#mst-side .mst-side-photo')?.classList.contains('mst-side-busy'),
        looks: c.extensionSettings.MyStTheme?.modules?.['dream-theme']?.data?.side?.looks ?? null,
    };
});

const receive = (page) => page.evaluate(async () => {
    const c = SillyTavern.getContext();
    await c.eventSource.emit(c.eventTypes.MESSAGE_RECEIVED, c.chat.length - 1, 'normal');
});
const waitDraws = (page, n) => page.waitForFunction(n => window.__mstT4.draws.length >= n && !document.querySelector('#mst-side .mst-side-busy'), n, { timeout: 8000 }).catch(() => {});

async function run(browser) {
    const context = await browser.newContext({ ...devices['iPhone 13'] });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
    await setModules(page, {});
    await openChat(page);
    await page.waitForTimeout(600);
    const st = await setModules(page, { 'dream-theme': true });
    check('theme on', st[0] === 'on', st.join());
    await page.waitForTimeout(500);

    // 1. auto drawing after a reply, SceneBook+ person
    await stub(page, { person: true });
    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        const side = c.extensionSettings.MyStTheme.modules['dream-theme'].data.side;
        side.naiAuto = true;
        side.looks = {};
    });
    await receive(page);
    await page.waitForFunction(() => document.querySelector('#mst-side .mst-side-busy'), null, { timeout: 3000 }).catch(() => {});
    const mid = await state(page);
    check('busy sign while drawing', mid.busy === true);
    await waitDraws(page, 1);
    await page.waitForTimeout(300);
    let s = await state(page);
    const d = s.draws[0];
    check('one picture drawn', s.draws.length === 1, String(s.draws.length));
check('drawn by SceneBook, its model and scale, never past the free steps and size, no references', d && d.by === 'scenebook' && d.config.model === 'nai-diffusion-4-5-full' && d.config.scale === 5 && d.config.steps === 28 && !d.config.references.length && d.args.width === 832 && d.args.height === 1216, JSON.stringify(d));
    check('prompt = SceneBook+ style + person look + tags + framing',
        d && d.prompt === 'masterpiece, pastel dreamcore, 1girl, pink hair, amber eyes, white dress, smile, waving, looking at viewer, solo, upper body, face focus, simple background', d?.prompt);
    check('negative = SceneBook+ + person + ours', d && /^lowres, short hair, multiple people/.test(d.args.negative), d?.args.negative);
    check('tags asked with SceneBook+ profile, reply included', s.asks.length === 1 && s.asks[0].id === 'mst-t4-prof' && s.asks[0].kind === 'expr' && /waves at you/.test(s.asks[0].user), JSON.stringify(s.asks));
    check('picture kept on the message', s.rec?.url === 'user/images/Seraphina/mst-nai-1.png', JSON.stringify(s.rec));
    check('picture shown in the panel', /mst-nai-1\.png/.test(s.src), s.src);
    const sbAfter = await page.evaluate(() => SillyTavern.getContext().extensionSettings.autopic2.library[0].appearance);
    check('SceneBook+ settings untouched', sbAfter === '1girl, pink hair, amber eyes');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't4-nai.png') });

    // 2. picker shows NAI section; manual draw
    await page.click('#mst-side .mst-side-change');
    await page.waitForSelector('#mst-side-pick .mst-side-draw');
    const pk = await page.evaluate(() => ({
        note: document.querySelector('#mst-side-pick .mst-side-nai-note')?.textContent,
        auto: document.querySelector('#mst-side-pick .mst-side-auto input')?.checked,
        undraw: !!document.querySelector('#mst-side-pick .mst-side-undraw'),
    }));
    check('picker: NAI note names the SceneBook+ person', /씬북\+ 인물 "Seraphina"/.test(pk.note || ''), pk.note);
    check('picker: auto on, remove button shown', pk.auto && pk.undraw, JSON.stringify(pk));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 't4-pick.png') });
    await page.click('#mst-side-pick .mst-side-draw');
    await waitDraws(page, 2);
    await page.waitForTimeout(300);
    s = await state(page);
    check('manual draw makes a new picture', s.draws.length === 2 && /mst-nai-2\.png/.test(s.src), s.src);

    // 2b. picking the card drops the reply's NAI picture
    await page.click('#mst-side .mst-side-change');
    await page.waitForSelector('#mst-side-pick .mst-side-cell[data-src="card"]');
    await page.click('#mst-side-pick .mst-side-cell[data-src="card"]');
    await page.waitForTimeout(600);
    s = await state(page);
    check('manual pick drops the NAI picture', !s.rec && !/mst-nai/.test(s.src), s.src);
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const m = c.chat[c.chat.length - 1];
        m.extra.mst_portrait = { url: 'user/images/Seraphina/mst-nai-2.png' };
        await c.eventSource.emit(c.eventTypes.MESSAGE_UPDATED, c.chat.length - 1);
    });
    await page.waitForTimeout(500);

    // 3. remove it -> back to the card
    await page.click('#mst-side .mst-side-change');
    await page.waitForSelector('#mst-side-pick .mst-side-undraw');
    await page.click('#mst-side-pick .mst-side-undraw');
    await page.waitForTimeout(600);
    s = await state(page);
    check('removed: no picture on message, card shown', !s.rec && !/mst-nai/.test(s.src), s.src);

    // 4. no SceneBook+ person: look from the card, asked once and kept
    await stub(page, { person: false });
    await receive(page);
    await waitDraws(page, 1);
    await page.waitForTimeout(300);
    s = await state(page);
    check('card look asked, then expression', s.asks.length === 2 && s.asks[0].kind === 'look' && s.asks[1].kind === 'expr', JSON.stringify(s.asks.map(a => a.kind)));
    check('card look used in prompt', /pastel dreamcore, 1girl, long pink hair, green dress, smile/.test(s.draws[0]?.prompt || ''), s.draws[0]?.prompt);
    check('card look kept', s.looks?.['default_Seraphina.png'] === '1girl, long pink hair, green dress', JSON.stringify(s.looks));
    await receive(page);
    await waitDraws(page, 2);
    s = await state(page);
    check('kept look not asked again', s.asks.filter(a => a.kind === 'look').length === 1, String(s.asks.length));

    // 5. two replies in a row: one at a time, the later one waits
    await stub(page, { person: true });
    await receive(page);
    await receive(page);
    await page.waitForFunction(() => window.__mstT4.draws.length, null, { timeout: 8000, polling: 20 });
    const one = (await state(page)).draws.length;
    await waitDraws(page, 2);
    s = await state(page);
    check('one at a time, then the waiting one', one === 1 && s.draws.length === 2, `${one} then ${s.draws.length}`);

    // 6. auto off
    await stub(page, { person: true });
    await page.click('#mst-side .mst-side-change');
    await page.waitForSelector('#mst-side-pick .mst-side-auto input');
    await page.click('#mst-side-pick .mst-side-auto input');
    await page.mouse.click(5, 5);
    await receive(page);
    await page.waitForTimeout(800);
    s = await state(page);
    check('auto off: nothing drawn', s.draws.length === 0, String(s.draws.length));

    // 7. without SceneBook+: SillyTavern's own way; source not NovelAI: notice, nothing drawn
    await page.evaluate(() => { delete SillyTavern.getContext().extensionSettings.autopic2; });
    await page.evaluate(() => { SillyTavern.getContext().extensionSettings.sd.source = 'comfy'; });
    await page.click('#mst-side .mst-side-change');
    await page.waitForSelector('#mst-side-pick .mst-side-draw');
    const note = await page.evaluate(() => document.querySelector('#mst-side-pick .mst-side-nai-note')?.textContent);
    check('picker says to choose NovelAI', /NovelAI로 골라/.test(note || ''), note);
    await page.click('#mst-side-pick .mst-side-draw');
    await page.waitForTimeout(600);
    s = await state(page);
    const toast = await page.evaluate(() => [...document.querySelectorAll('#toast-container .toast')].map(t => t.textContent).join(' | '));
    check('not NovelAI: toast, no picture', s.draws.length === 0 && /NovelAI/.test(toast), toast);
    await page.evaluate(() => {
        const side = SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].data.side;
        side.naiAuto = true;
    });

    check('no page errors', errors.length === 0, errors.join(' | '));
    await unstub(page);
    await page.evaluate(async (FILE) => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: ch.avatar }) });
    }, FILE);
    await setModules(page, {});
    await page.waitForTimeout(1000);
    await context.close();
}

(async () => {
    for (let i = 1; i <= 8; i++) put(galleryDir, `mst-nai-${i}.png`, PNG);
    const browser = await chromium.launch();
    try {
        await run(browser);
    } finally {
        await browser.close();
        for (const p of made) fs.rmSync(p, { force: true });
    }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
