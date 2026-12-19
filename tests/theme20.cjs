// Dreamcore theme 0.1.77: design sample 9 in the theme (my quote = balloons, bot quote = curtain tent,
// notifications with cut-outs and faces). Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/theme20.cjs
const { chromium, devices } = require('playwright');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const SHOTS = process.env.SHOT_DIR || '';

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

const FILE = 'mst-theme20';
const MES = 'She tilts her head. "You heard it too?" *Maybe it was only the water.*\n\n> The pool was quiet that night.\n\n```\nmood: calm\nplace: pool\n```';

const openChat = (page) => page.evaluate(async ({ FILE, MES }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
        { name: 'User', is_user: true, send_date: now, mes: 'I said:\n\n> the clouds came down\n\nthat was it.' },
        { name: ch.name, is_user: false, send_date: now, mes: MES }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE, MES });


const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };

async function run(browser) {
    console.log('\n[phone]');
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await setModules(page, { 'dream-theme': true });
    await openChat(page);
    await page.waitForTimeout(1500);

    const q = await page.evaluate(() => {
        const st = (el, p) => getComputedStyle(el, p);
        const mine = document.querySelector('#chat .mes[is_user="true"] .mes_text blockquote');
        const bot = document.querySelector('#chat .mes:not([is_user="true"]) .mes_text blockquote');
        return {
            mine: [st(mine, '::before').backgroundImage, st(mine, '::after').backgroundImage, st(mine).borderRadius],
            bot: [st(bot, '::before').backgroundImage, st(bot, '::after').backgroundImage],
            anim: [st(mine).animationName, st(bot).animationName],
        };
    });
    check('my quote: two whole balloons', /st-balloon-floor-pink/.test(q.mine[0]) && /st-balloon-floor-green/.test(q.mine[1]) && q.mine[2] === '20px', JSON.stringify(q.mine));
    check('bot quote: curtain tent (lace valance, curtains both sides)', /st-curtain-valance/.test(q.bot[0]) && /st-curtain-left/.test(q.bot[1]) && /st-curtain-right/.test(q.bot[1]), JSON.stringify(q.bot.map((x) => x.slice(0, 80))));
    check('quotes do not jitter', q.anim.every((a) => a === 'none'), JSON.stringify(q.anim));
    await page.evaluate(() => document.querySelector('#chat .mes:not([is_user="true"]) .mes_text blockquote').scrollIntoView({ block: 'center' }));
    await shot(page, 't20-quotes');

    const t = await page.evaluate(async () => {
        toastr.options.timeOut = 0; toastr.options.extendedTimeOut = 0;
        toastr.info('saved');
        toastr.success('done', 'Done');
        toastr.warning('almost full', 'Wait');
        toastr.error('no connection', 'Problem');
        await new Promise((r) => setTimeout(r, 400));
        const st = (el, p) => getComputedStyle(el, p);
        const get = (k) => {
            const el = document.querySelector(`#toast-container > .toast-${k}`);
            return { kao: el.querySelector('.mst-kao')?.textContent, title: el.querySelector('.toast-title')?.textContent, big: st(el, '::before').backgroundImage, small: st(el, '::after').backgroundImage, bg: st(el).backgroundImage, align: st(el).textAlign, border: st(el).borderTopStyle };
        };
        return { info: get('info'), success: get('success'), warning: get('warning'), error: get('error') };
    });
    await shot(page, 't20-toasts');
    check('faces on each kind', t.info.kao === '( ˘ω˘ )' && t.success.kao === '(｡•̀ᴗ-)✧' && t.warning.kao === '(°ロ°;)' && t.error.kao === '( ⊙ _ ⊙ )', JSON.stringify([t.info.kao, t.success.kao, t.warning.kao, t.error.kao]));
    check('no title: the face gets its own line; a title keeps its text', t.info.title === '( ˘ω˘ )' && t.success.title === '(｡•̀ᴗ-)✧Done', JSON.stringify([t.info.title, t.success.title]));
    check('big cut-outs: mailbox, tea party, door on a cloud, black cat', /st-mailbox/.test(t.info.big) && /st-teaset/.test(t.success.big) && /pc-exitcloud/.test(t.warning.big) && /st-cat/.test(t.error.big));
    const many = (x) => (x.match(/url\(/g) || []).length;
    check('several small cut-outs on blue, green, orange', many(t.info.small) >= 4 && many(t.success.small) >= 3 && many(t.warning.small) >= 4, JSON.stringify([many(t.info.small), many(t.success.small), many(t.warning.small)]));
    check('no pink house on green (user)', !/pc-pinkhouse/.test(t.success.small));
    check('red is dark with static', /tx-tv-static/.test(t.error.bg) && /linear-gradient/.test(t.error.bg), t.error.bg.slice(0, 80));
    check('cards: dashed edge, centered text', ['info', 'success', 'warning', 'error'].every((k) => t[k].border === 'dashed' && t[k].align === 'center'));

    await page.evaluate(() => toastr.clear());
    await page.waitForTimeout(800);
    const later = await page.evaluate(async () => { toastr.info('again'); await new Promise((r) => setTimeout(r, 300)); return document.querySelector('#toast-container > .toast-info .mst-kao')?.textContent; });
    check('a new toast box after the old one closed still gets faces', later === '( ˘ω˘ )', String(later));

    await setModules(page, {});
    await page.waitForTimeout(300);
    const off = await page.evaluate(async () => { const left = document.querySelectorAll('#toast-container .mst-kao').length; toastr.info('off'); await new Promise((r) => setTimeout(r, 300)); return [left, document.querySelectorAll('#toast-container .mst-kao').length]; });
    check('theme off: faces removed and not added', off[0] === 0 && off[1] === 0, JSON.stringify(off));
    await page.evaluate(async (FILE) => {
        toastr.clear();
        const c = SillyTavern.getContext();
        await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${FILE}.jsonl`, avatar_url: 'default_Seraphina.png' }) });
    }, FILE);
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
