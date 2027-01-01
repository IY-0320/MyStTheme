// The new "sky corridor" design, step 1: colours, chat, reasoning box, input, pill menu.
// ST_URL, SHOT_DIR as in the other tests. SHOTS=1 also takes a picture of every colour set by day and night.
const { chromium } = require('playwright');
const { S22U } = require('./device.cjs');
const path = require('path');
const URL_ = process.env.ST_URL || 'http://127.0.0.1:8000/';
const SHOTS = process.env.SHOT_DIR || '.';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const FILE = 'MST sky1';
let bad = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? '  ok ' : '  FAIL'} ${name}${ok ? '' : `  ${more}`}`); if (!ok) bad++; };

const start = (page) => page.waitForFunction(() => { try { return !!SillyTavern.getContext().extensionSettings.MyStTheme && !document.getElementById('preloader'); } catch { return false; } }, null, { timeout: 120000 });
const setup = (page, opts) => page.evaluate(async ({ BASE, opts }) => {
    const c = SillyTavern.getContext();
    const mods = c.extensionSettings.MyStTheme.modules;
    const l = await import(`${BASE}/core/loader.js`);
    for (const r of Object.values(mods)) r.enabled = false;
    await l.syncModules(); // it may be running with the other design
    mods['dream-theme'].enabled = opts !== null;
    Object.assign(mods['dream-theme'].options ??= {}, opts ?? {});
    c.saveSettingsDebounced();
    await l.syncModules();
    return l.getModuleState('dream-theme')?.status;
}, { BASE, opts });
const option = (page, key, value) => page.evaluate(async ({ BASE, key, value }) => {
    SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].options[key] = value;
    (await import(`${BASE}/core/loader.js`)).notifyOptionChange('dream-theme', key);
}, { BASE, key, value });
const openChat = (page) => page.evaluate(async ({ FILE }) => {
    const c = SillyTavern.getContext();
    const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
    const now = Date.now();
    const a = '"왔어? 문은 열어 두고 와도 돼."\n\n창밖으로 구름이 천천히 흘러갔다. 복도 끝의 불은 꺼져 있었지만, 바닥에는 아직 오후의 빛이 길게 남아 있었다.\n\n*전에도 이 복도를 걸은 적이 있는 것 같은데.*\n\n> 조용한 게 아니라, 다들 자고 있는 거야.\n\n***\n\n그녀는 창틀에 기대어 손끝으로 유리를 두드렸다.';
    const think = '문을 열어 두라고 한 건 처음이 아니다. 지난번보다 조금 편하게 대해도 좋겠다.\n\n창밖을 먼저 보여 주고, 손짓은 하나만.';
    const extra = { reasoning: think, reasoning_duration: 4000 };
    const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
        { name: ch.name, is_user: false, send_date: now, mes: '"너도 곧 익숙해질걸."' },
        { name: 'User', is_user: true, send_date: now, mes: '여기 원래 이렇게 조용했어?' },
        { name: ch.name, is_user: false, send_date: now, mes: a, extra, swipes: [a, '다른 답'], swipe_id: 0, swipe_info: [{ send_date: now, extra }, { send_date: now, extra: {} }] }];
    await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: FILE, chat, avatar_url: ch.avatar, force: true }) });
    await c.selectCharacterById(c.characters.indexOf(ch));
    await c.openCharacterChat(FILE);
}, { FILE });

/** Contrast of every text colour against the lightest and darkest point of the background picture. */
const contrast = (page) => page.evaluate(async () => {
    const cs = getComputedStyle(document.documentElement);
    const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgb = (color) => { paint.canvas.width = paint.canvas.height = 1; paint.fillStyle = color; paint.fillRect(0, 0, 1, 1); return [...paint.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const img = new Image();
    img.src = cs.getPropertyValue('--sk-bg').match(/url\("(.*?)"\)/)[1];
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = 96; cv.height = 200;
    const g = cv.getContext('2d');
    g.drawImage(img, 0, 0, 96, 200);
    const d = g.getImageData(0, 0, 96, 200).data;
    let lo = 1, hi = 0;
    for (let i = 0; i < d.length; i += 4) { const l = lum([d[i], d[i + 1], d[i + 2]]); lo = Math.min(lo, l); hi = Math.max(hi, l); }
    const probe = document.createElement('i');
    document.body.append(probe);
    const col = (n) => { probe.style.color = `var(--sk-${n})`; return lum(rgb(getComputedStyle(probe).color)); };
    const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const out = {};
    for (const n of ['ink', 'sub', 'dlg', 'th', 'quo', 'danger']) out[n] = Math.min(ratio(col(n), lo), ratio(col(n), hi), ...['paper', 'soft'].map((p) => ratio(col(n), col(p))));
    out.button = ratio(col('main'), 1);
    probe.remove();
    return out;
});

(async () => {
    const browser = await chromium.launch();
    const page = await (await browser.newContext(S22U)).newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const asked = [];
    page.on('request', (r) => { if (r.url().includes('/dream-theme/')) asked.push(r.url().split('/dream-theme/')[1]); });
    try {
        await page.goto(URL_);
        await start(page);
        await setup(page, null);
        asked.length = 0;
        check('starts', await setup(page, { design: 'sky', skyColor: 'dawn', skyTime: 'day', skyThink: 'plate', skyBreak: 'star', tapHide: true, dcPlace: 'gap', dcPins: [], topBar: false, inputRows: 'double', sendBtn: true, swipes: true, kbStable: true }) === 'on');
        await page.waitForTimeout(1200);
        check('the classic look is not fetched', !asked.some((u) => /^(style|deco9?|chat|lobby)\.css|^index\.js|^(lobby|motion|toastkao)\.js/.test(u)), asked.join(' '));
        check('only the chosen colour set is fetched', !asked.some((u) => /img\/(film|mist)-|dawn-night/.test(u)), asked.filter((u) => u.includes('img/')).join(' '));
        await page.screenshot({ path: path.join(SHOTS, 'sky1-lobby.png') });
        await openChat(page);
        await page.evaluate(() => { document.querySelector('#mst-side .mst-side-close')?.click(); }); // more room for the words
        await page.evaluate(() => document.getElementById('send_but').classList.remove('displayNone')); // SillyTavern hides it until an API is connected
        await page.waitForTimeout(1500);

        const m = await page.evaluate(() => {
            const box = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] : null; };
            const css = (s, p) => getComputedStyle(document.querySelector(s))[p];
            const tip = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(s) != null : false; };
            return {
                root: document.documentElement.className, side: document.documentElement.classList.contains('mst-side-open'),
                user: box('#chat .mes[is_user="true"] .mes_block'), bot: box('#chat .last_mes .mes_text'), chat: box('#chat'), form: box('#send_form'),
                think: box('#chat .last_mes .mes_reasoning_details'), menu: box('#mst-sk-menu'), send: box('#send_but'), quick: box('.mst-sk-quick'),
                hit: ['#mst-sk-menu', '#send_but', '.mst-sk-quick', '#mst-in-regen', '#mst-in-cont', '.last_mes .mst-dc-more'].filter((s) => !tip(s)),
                q: css('.last_mes .mes_text q', 'color'), em: css('.last_mes .mes_text em', 'color'), ink: css('.last_mes .mes_text p', 'color'), hr: css('.last_mes .mes_text hr', 'maskImage').slice(0, 30),
                wide: document.querySelector('#chat').scrollWidth - document.querySelector('#chat').clientWidth, w: innerWidth, h: innerHeight,
                stick: [...document.querySelectorAll('#chat .mes')].filter((x) => { const a = x.getBoundingClientRect(); return [...x.children].some((k) => { const b = k.getBoundingClientRect(); return b.width && (b.top < a.top - 1 || b.bottom > a.bottom + 1); }); }).length,
            };
        });
        check('the bubble is small and on the right', m.user && m.user[2] >= m.w - 24 && m.user[2] - m.user[0] <= 300, JSON.stringify(m.user));
        check('four text colours', new Set([m.q, m.em, m.ink]).size === 3, [m.q, m.em, m.ink].join());
        check('the scene line is drawn', m.hr.startsWith('url("data:image/svg'), m.hr);
        check('no sideways scroll, nothing sticks out of a message', m.wide === 0 && m.stick === 0, `${m.wide} ${m.stick}`);
        check('menu and send are 44px, inside the input', [m.menu, m.send].every((b) => b && b[2] - b[0] === 44 && b[3] <= m.form[3] && b[2] <= m.form[2]), JSON.stringify([m.menu, m.send, m.form]));
        check('every small button can be pressed', m.hit.length === 0, m.hit.join());
        await page.screenshot({ path: path.join(SHOTS, 'sky1-chat.png') });

        /* the pill menu */
        await page.click('#mst-sk-menu');
        await page.waitForTimeout(250);
        const pills = await page.evaluate(() => {
            const b = [...document.querySelectorAll('#mst-sk-pills [data-go]')].map((x) => x.getBoundingClientRect());
            const x = document.querySelector('.mst-sk-close').getBoundingClientRect(), o = document.querySelector('#mst-sk-menu').getBoundingClientRect();
            return { n: b.length, top: b[0].top, bottom: b[b.length - 1].bottom, over: o.top, same: Math.abs(x.left - o.left) + Math.abs(x.top - o.top) };
        });
        check('eight pills above the button, ✕ on the button', pills.n === 8 && pills.top >= 0 && pills.bottom < pills.over && pills.same < 2, JSON.stringify(pills));
        await page.screenshot({ path: path.join(SHOTS, 'sky1-menu.png') });
        await page.click('.mst-sk-close');
        check('✕ closes it', await page.evaluate(() => document.getElementById('mst-sk-pills').hidden));
        const go = async (name) => { await page.click('#mst-sk-menu'); await page.waitForTimeout(150); await page.click(`#mst-sk-pills [data-go="${name}"]`); await page.waitForTimeout(900); };
        const drawer = (id) => page.evaluate((id) => !!document.querySelector(`#${id} > .drawer-content.openDrawer`), id);
        const shut = async () => { await page.evaluate(() => document.querySelectorAll('.drawer-content.openDrawer .mst-dx-b').forEach((b) => b.click())); await page.waitForTimeout(500); };
        await go('settings'); check('설정 opens', await drawer('user-settings-button')); await page.screenshot({ path: path.join(SHOTS, 'sky1-settings.png') }); await shut();
        check('the ✕ on a drawer closes it', !(await drawer('user-settings-button')));
        await go('persona'); check('페르소나 opens', await drawer('persona-management-button')); await shut();
        await go('library'); check('서재 opens', await page.isVisible('#mst-sk-library')); await page.click('#mst-sk-library .mst-sk-x');
        await go('tools'); check('도구판 opens, without the half moon', await page.evaluate(() => !!document.querySelector('#mst-sk-tools')?.getClientRects().length && !document.querySelector('.mst-dial-moon')));
        await page.screenshot({ path: path.join(SHOTS, 'sky1-tools.png') });
        await page.click('#mst-sk-tools .mst-sk-x'); await page.waitForTimeout(300);
        await go('preset'); check('프리셋 opens', await page.evaluate(() => document.documentElement.classList.contains('mst-preset-open'))); await page.screenshot({ path: path.join(SHOTS, 'sky1-preset.png') });
        await page.evaluate(() => document.querySelector('#mst-sk-preset .mst-sk-x')?.click());
        await go('quick'); check('퀵리플 opens', await page.evaluate(() => document.documentElement.classList.contains('mst-qr-open'))); await page.screenshot({ path: path.join(SHOTS, 'sky1-quick.png') });
        await page.click('.mst-sk-quick'); check('the bolt closes it again', await page.evaluate(() => !document.documentElement.classList.contains('mst-qr-open')));

        /* message menu, editing */
        await page.click('.last_mes .mst-dc-more'); await page.waitForTimeout(200);
        check('⋯ opens the message menu', await page.evaluate(() => document.querySelectorAll('#mst-dc-menu .mst-dc-item').length > 4));
        await page.screenshot({ path: path.join(SHOTS, 'sky1-mesmenu.png') });
        await page.click('#mst-dc-menu .mst-dc-item >> nth=0'); await page.waitForTimeout(500);
        check('고치기 opens the editor', await page.evaluate(() => !!document.querySelector('.last_mes #curEditTextarea')));
        await page.screenshot({ path: path.join(SHOTS, 'sky1-edit.png') });
        await page.evaluate(() => document.querySelector('.last_mes .mes_edit_cancel').click()); await page.waitForTimeout(400);

        /* tap hides the input, the handle brings it back */
        // the press that closed the editor sent it away already
        await page.evaluate(() => { if (document.documentElement.classList.contains('mst-tuck')) document.querySelector('#mst-tuck-handle').click(); }); await page.waitForTimeout(600);
        const formTop = () => page.evaluate(() => Math.round(document.getElementById('send_form').getBoundingClientRect().top));
        const before = await formTop();
        await page.evaluate(() => document.querySelector('.last_mes .mes_text p').click()); await page.waitForTimeout(900);
        check('a tap on the chat hides the input', (await formTop()) > before + 60);
        await page.screenshot({ path: path.join(SHOTS, 'sky1-tuck.png') });
        await page.click('#mst-tuck-handle'); await page.waitForTimeout(600);
        check('the handle brings it back', Math.abs((await formTop()) - before) < 2);

        /* keyboard: kb.js reads the visual viewport; here its number is set by hand */
        await page.evaluate(() => ['form_sheld', 'chat'].forEach((id) => document.getElementById(id).style.setProperty('--mst-kb', '300px')));
        check('the keyboard lifts the input', Math.abs((await formTop()) - (before - 300)) < 3, String(await formTop()));
        await page.evaluate(() => ['form_sheld', 'chat'].forEach((id) => document.getElementById(id).style.setProperty('--mst-kb', '0px')));

        /* reasoning: three shapes, shut and open */
        for (const kind of ['plate', 'orbit', 'moonlit']) {
            await option(page, 'skyThink', kind);
            for (const open of [false, true]) {
                await page.evaluate((o) => { document.querySelector('.last_mes .mes_reasoning_details').open = o; document.querySelector('.last_mes').scrollIntoView(); }, open);
                await page.waitForTimeout(350);
                const b = await page.evaluate(() => { const r = document.querySelector('.last_mes .mes_reasoning_details').getBoundingClientRect(); return [r.width, r.height, r.right, innerWidth]; });
                check(`reasoning ${kind} ${open ? 'open' : 'shut'}`, open ? b[1] > 120 : b[1] >= 44 && b[1] <= 72 && b[2] <= b[3], b.map(Math.round).join());
                await page.screenshot({ path: path.join(SHOTS, `sky1-think-${kind}-${open ? 'open' : 'shut'}.png`) });
            }
        }
        await page.evaluate(() => { document.querySelector('.last_mes .mes_reasoning_details').open = false; });
        await option(page, 'skyThink', 'plate');

        for (const color of ['dawn', 'film', 'mist']) for (const time of ['day', 'night']) {
            await option(page, 'skyColor', color); await option(page, 'skyTime', time);
            await page.waitForTimeout(400);
            const c = await contrast(page);
            check(`${color} ${time}: words readable (4.5)`, Object.values(c).every((v) => v >= 4.5), JSON.stringify(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, +v.toFixed(2)]))));
            if (process.env.SHOTS) await page.screenshot({ path: path.join(SHOTS, `sky1-${color}-${time}.png`) });
        }
        await option(page, 'skyBreak', 'vine');
        check('another scene line', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sk-break').length > 900));

        /* the design can be changed on the fly, and off leaves nothing */
        await option(page, 'design', 'classic'); await page.waitForTimeout(2500);
        check('back to the classic design', await page.evaluate(() => { const c = document.documentElement.classList; return c.contains('mst-dream') && !c.contains('mst-sky') && !!document.getElementById('mst-dream-scene') && !document.getElementById('mst-sk-pills') && !document.querySelector('.mst-sk-quick'); }));
        await option(page, 'design', 'sky'); await page.waitForTimeout(2500);
        check('and to the new one again', await page.evaluate(() => { const c = document.documentElement.classList; return c.contains('mst-sky') && !document.getElementById('mst-dream-scene') && document.querySelectorAll('#mst-sk-menu').length === 1; }));
        await setup(page, null); await page.waitForTimeout(800);
        const left = await page.evaluate(() => [document.documentElement.className.match(/mst-(sky|dream|think|dc|tuck|lobby|lb)\S*/g), document.querySelectorAll('[id^="mst-sk"], [id^="mst-in-"], #mst-dc-row, .mst-sk-quick, [data-mst-module="dream-theme"]').length, getComputedStyle(document.documentElement).getPropertyValue('--sk-ink')]);
        check('off leaves nothing', !left[0] && left[1] === 0 && !left[2], JSON.stringify(left));
        check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    } catch (e) { bad++; console.log('Error', e); }
    await browser.close();
    console.log(bad ? `${bad} failed` : 'all passed');
    process.exit(bad ? 1 : 0);
})();
