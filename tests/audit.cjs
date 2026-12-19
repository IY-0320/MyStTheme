// Click-through audit on the user's phone (Galaxy S22 Ultra profile, CPU 4x slower), almost every
// MST module on (user 2026-12-19: "창이란 창, 버튼이란 버튼 다 눌러보고 깜빡이거나 렉걸리거나 로딩 부분 다 체크").
// For each step: tap it, record the screen (CDP screencast) and the main-thread long tasks, then close it.
// Reports per step:
//   blink  = a frame that differs from the one before and the one after, while those two are alike
//            (something showed for a moment and went away), or a near-white / near-black frame
//   stages = how many separate big changes after the first one (the window drew in pieces)
//   busy   = long tasks (>50 ms) in the 1.5 s after the tap: total / longest, in ms
//   first  = ms from the tap to the first change on screen
//   left   = what was still open after closing it
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/audit.cjs [filter]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { S22U, phoneCpu } = require('./device.cjs');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const OUT = process.env.SHOT_DIR ? path.join(process.env.SHOT_DIR, 'audit') : null;
const FILTER = process.argv[2] ? new RegExp(process.argv[2]) : null;
const WATCH_MS = 1500;
const BUSY_WARN = 300; // ms of long tasks in the watch window that a person feels as lag
if (OUT) fs.mkdirSync(OUT, { recursive: true });

const rows = [];

(async () => {
    const browser = await chromium.launch();
    const context = await browser.newContext({ ...S22U });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-entry', { state: 'attached', timeout: 60000 });
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        const reg = await import(`${BASE}/core/registry.js`);
        const list = reg.MODULES || Object.values(reg).find(Array.isArray);
        const mods = c.extensionSettings.MyStTheme.modules;
        for (const m of list) { mods[m.id] = mods[m.id] || { options: {} }; mods[m.id].enabled = m.category !== 'test'; }
        Object.assign(mods['dream-theme'].options, { tapHide: true, dcPlace: 'gap' });
        c.saveSettingsDebounced();
        const loader = await import(`${BASE}/core/loader.js`);
        await loader.syncModules();
    }, BASE);
    // a chat with some length, a tagged character to open later
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
        for (let i = 0; i < 16; i++) {
            const user = i % 2 === 1;
            chat.push({ name: user ? 'User' : ch.name, is_user: user, send_date: Date.now(), mes: `[${i}] ` + '"Quoted line." *A thought.* Plain words in this chat. '.repeat(user ? 2 : i === 10 ? 60 : 12) });
        }
        await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: 'mst-audit', chat, avatar_url: ch.avatar, force: true }) });
        await c.selectCharacterById(c.characters.indexOf(ch));
        await c.openCharacterChat('mst-audit');
    });
    await page.waitForTimeout(2500);
    await page.evaluate(() => {
        window.__mstLong = [];
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__mstLong.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'longtask' });
    });
    await phoneCpu(page);
    const cdp = await context.newCDPSession(page);
    let frames = null;
    let t0 = 0;
    const mark = () => { frames = lastFrame ? [lastFrame] : []; t0 = Date.now(); }; // "the tap is now"
    let lastFrame = null; // frames come only when the screen changes: the one before a tap is the baseline
    cdp.on('Page.screencastFrame', (f) => {
        lastFrame = { t: Date.now(), data: f.data };
        if (frames) frames.push(lastFrame);
        cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 40, maxWidth: 192, maxHeight: 395 });
    await page.waitForTimeout(500);

    const tapSel = async (sel) => {
        const box = await page.locator(sel).first().boundingBox();
        if (!box) {
            const chips = await page.evaluate(() => [...document.querySelectorAll('#mst-dial .mst-dial-chip')].map(e => e.dataset.name).join('|'));
            throw new Error(`not on screen: ${sel}${sel.includes('dial-chip') ? ` (chips: ${chips})` : ''}`);
        }
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    };
    const openNow = () => page.evaluate(() => {
        const out = [];
        const shown = (e) => e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0;
        for (const id of ['mst-dial', 'mst-side-pick', 'mst-settings', 'mst-qr', 'mst-preset', 'mst-cs', 'mst-pf', 'mst-cl', 'mst-fm', 'options', 'extensionsMenu', 'mst-dc-menu']) {
            const e = document.getElementById(id);
            if (shown(e) && !(id === 'mst-dial' && !e.classList.contains('open') && !e.querySelector('.mst-dial-tools:not([hidden])'))) out.push(id);
        }
        for (const d of document.querySelectorAll('.drawer-content.openDrawer, .popup[open], dialog[open]')) out.push(d.id || d.className.split(' ')[0]);
        const top = [...document.querySelectorAll('.mst-cs-top')].find((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.mst-cs-top') === e; });
        if (top) out.push('character window');
        return out;
    });
    const closeAll = async () => {
        for (let i = 0; i < 3; i++) {
            const open = await openNow();
            if (!open.length) return [];
            // the quick reply and preset panels sit where the keyboard goes: their own button closes them
            if (open.includes('mst-qr')) await tapSel('#mst-side [data-short="quick"]').catch(() => {});
            if (open.includes('mst-preset')) await tapSel('#mst-side [data-short="preset"]').catch(() => {});
            await page.keyboard.press('Escape');
            await page.waitForTimeout(250);
            await page.evaluate(() => {
                // the top-most visible close button (✕), else a shade
                const shown = (e) => { const r = e.getBoundingClientRect(); return r.height > 0 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e; };
                const xs = [...document.querySelectorAll('button[aria-label="닫기"], button[title="닫기"], [data-act="close"], .mst-win-x, .mst-side-x, .popup[open] .popup-button-cancel, .popup[open] .popup-button-close')].filter(shown);
                if (xs.length) xs[0].click();
                else for (const sel of ['#mst-side-shade', '.mst-dial-shade', '#mst-win-shade']) {
                    const e = document.querySelector(sel);
                    if (e && e.getBoundingClientRect().height > 0) { e.click(); break; }
                }
                const d = document.querySelector('.drawer-content.openDrawer');
                if (d) d.closest('.drawer')?.querySelector('.drawer-toggle, .drawer-icon')?.click();
            });
            await page.waitForTimeout(400);
        }
        return openNow();
    };

    async function step(name, open, opts = {}) {
        if (FILTER && !FILTER.test(name)) return;
        await closeAll();
        // every step starts in the same chat
        const inChat = await page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.() === 'mst-audit');
        if (!inChat && !opts.anyChat) await page.evaluate(async () => { const c = SillyTavern.getContext(); const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png'); await c.selectCharacterById(c.characters.indexOf(ch)); await c.openCharacterChat('mst-audit'); }).then(() => page.waitForTimeout(2000));
        await page.waitForTimeout(300);
        mark();
        let p0 = await page.evaluate(() => performance.now());
        let err = '';
        const tStart = t0;
        try { await open(); } catch (e) { err = String(e.message || e).split('\n')[0].slice(0, 90); }
        await page.waitForTimeout(opts.watch || WATCH_MS);
        const got = frames;
        frames = null;
        // a step that first opened something else (the board) and then tapped: count from that tap
        if (t0 !== tStart) p0 += t0 - tStart;
        const longs = await page.evaluate((p0) => window.__mstLong.filter((x) => x.t >= p0 - 5), p0);
        if (OUT) await page.screenshot({ path: path.join(OUT, `${name.replace(/[^\w가-힣-]+/g, '_')}.png`) });
        const left = opts.keep ? [] : await closeAll();
        // analyse the frames in the page (small grey copies)
        const grey = await page.evaluate(async (list) => {
            const cv = document.createElement('canvas'); cv.width = 24; cv.height = 48;
            const g = cv.getContext('2d', { willReadFrequently: true });
            const out = [];
            for (const d of list) {
                const img = new Image(); img.src = `data:image/jpeg;base64,${d}`; await img.decode();
                g.drawImage(img, 0, 0, 24, 48);
                const px = g.getImageData(0, 0, 24, 48).data; const a = [];
                for (let i = 0; i < px.length; i += 4) a.push((px[i] + px[i + 1] + px[i + 2]) / 3);
                out.push(a);
            }
            return out;
        }, got.map((f) => f.data));
        const diff = (a, b) => a.reduce((s, v, k) => s + Math.abs(v - b[k]), 0) / a.length;
        const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
        let blinks = 0;
        for (let i = 1; i + 1 < grey.length; i++) {
            if (diff(grey[i - 1], grey[i]) > 14 && diff(grey[i], grey[i + 1]) > 14 && diff(grey[i - 1], grey[i + 1]) < 5) blinks++;
        }
        for (const g of grey) { const m = mean(g); if (m > 248 || m < 25) blinks++; }
        const big = [];
        for (let i = 1; i < grey.length; i++) if (diff(grey[i - 1], grey[i]) > 3) big.push(got[i].t - t0);
        // changes that come >120 ms after the previous one count as separate stages
        let stages = 0;
        for (let i = 1; i < big.length; i++) if (big[i] - big[i - 1] > 120) stages++;
        const busy = Math.round(longs.reduce((s, x) => s + x.d, 0));
        const longest = Math.round(Math.max(0, ...longs.map((x) => x.d)));
        rows.push({ frames: got.length, name, first: big.length ? big[0] : -1, stages, blinks, busy, longest, left: left.join(','), err });
        const flag = (blinks ? ' BLINK' : '') + (stages > 1 ? ' STAGES' : '') + (busy > BUSY_WARN ? ' LAG' : '') + (left.length ? ' LEFT-OPEN' : '') + (err ? ' ERR' : '');
        console.log(`${flag ? '  !! ' : '  ok '} ${name.padEnd(28)} first ${String(big.length ? big[0] : '-').padStart(5)}ms  stages ${stages}  blink ${blinks}  busy ${busy}/${longest}ms  frames ${got.length}${left.length ? `  left: ${left.join(',')}` : ''}${err ? `  err: ${err}` : ''}`);
    }

    const side = (k) => () => tapSel(`#mst-side [data-short="${k}"]`);
    const board = async (label) => {
        await tapSel('#mst-side [data-short="menu"]');
        await page.waitForTimeout(700);
        const sel = `#mst-dial .mst-dial-chip[data-name="${label.toLowerCase()}"]`;
        await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'center' }), sel);
        await page.waitForTimeout(200);
        mark();
        await tapSel(sel);
    };
    const moon = async (act) => {
        await tapSel('#mst-dc-row [data-act="dial"]');
        await page.waitForTimeout(700);
        mark();
        await tapSel(`#mst-dial .mst-dial-b[data-act="${act}"]`);
    };

    console.log('[side panel]');
    for (const k of ['menu', 'quick', 'preset', 'char', 'wand', 'more']) await step(`side ${k}`, side(k));
    await step('side photo change', () => tapSel('#mst-side .mst-side-change, #mst-side [data-act="pick"], #mst-side .mst-side-photo'));
    await step('side close', () => tapSel('#mst-side .mst-side-close'), { keep: true });
    await step('side open again', () => tapSel('#mst-side-tab'), { keep: true });

    console.log('[dial moon buttons]');
    await step('dial open', () => tapSel('#mst-dc-row [data-act="dial"]'));
    const backToChat = () => page.evaluate(async () => { const c = SillyTavern.getContext(); const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png'); await c.selectCharacterById(c.characters.indexOf(ch)); await c.openCharacterChat('mst-audit'); }).then(() => page.waitForTimeout(2500));
    for (const act of ['lobby', 'library', 'preset', 'quick', 'tools', 'settings']) {
        await step(`dial ${act}`, () => moon(act));
        if (act === 'lobby' || act === 'library') { await closeAll(); await backToChat(); if (OUT) await page.screenshot({ path: path.join(OUT, `after-${act}.png`) }); }
    }

    console.log('[tools board items]');
    for (const label of ['연결', 'AI 응답', '서식', '로어북', '페르소나', '배경', '확장', '사용자 설정', '캐릭터', '대화 기록', '저자 노트', '층 관리기']) {
        await step(`board ${label}`, () => board(label));
    }
    // back into the chat after the lobby / library
    await page.evaluate(async () => { const c = SillyTavern.getContext(); const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png'); await c.selectCharacterById(c.characters.indexOf(ch)); await c.openCharacterChat('mst-audit'); });
    await page.waitForTimeout(2500);

    console.log('[input row]');
    await step('preset folders button', () => tapSel('#mst-pf-button'));
    await step('connection list button', () => tapSel('#mst-cl-button'));
    await step('input tap (keyboard)', () => tapSel('#send_textarea'));
    await page.evaluate(() => document.activeElement?.blur());
    await step('tap chat (tuck)', async () => { const b = await page.locator('#chat').boundingBox(); await page.touchscreen.tap(b.x + b.width * 0.7, b.y + 80); }, { keep: true });
    await step('tuck handle (untuck)', () => tapSel('#mst-tuck-handle'), { keep: true });

    console.log('[messages]');
    await step('message ⋯ menu', () => tapSel('#chat .last_mes .mst-dc-more'));
    await step('reasoning open', async () => {
        await page.evaluate(() => {
            const t = document.querySelector('#message_template .mes_reasoning_details');
            const host = document.querySelector('#chat .last_mes .mes_text');
            if (!t || !host || document.getElementById('mst-audit-rs')) return;
            const d = t.cloneNode(true); d.id = 'mst-audit-rs'; d.dataset.hasContent = 'true';
            d.querySelector('.mes_reasoning').innerHTML = '<p>thinking about it</p>';
            host.closest('.mes').classList.add('reasoning'); host.before(d);
        });
        await page.waitForTimeout(300);
        mark();
        await tapSel('#mst-audit-rs .mes_reasoning_summary');
    }, { keep: true });
    await step('long message 펼치기', async () => {
        // long-chat folds a long answer only once it comes near the screen
        await page.evaluate(() => document.querySelector('#chat .mes[mesid="11"]')?.scrollIntoView({ block: 'start' }));
        await page.waitForTimeout(1200);
        await page.evaluate(() => document.querySelector('#chat .mes.mst-lc-collapsed .mst-lc-toggle')?.scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(400);
        mark();
        await tapSel('#chat .mes.mst-lc-collapsed .mst-lc-toggle');
    });

    console.log('[MST settings window]');
    await step('MST window open', async () => {
        await page.evaluate(() => document.querySelector('#mst-entry .mst-entry-head').click());
    });
    for (const tab of ['convenience', 'speed', 'look', 'tools']) {
        await step(`MST tab ${tab}`, async () => {
            await page.evaluate(() => document.querySelector('#mst-entry .mst-entry-head').click()); await page.waitForTimeout(900);
            mark();
            await tapSel(`#mst-settings .mst-tab[data-tab="${tab}"]`);
        });
    }
    await step('MST search', async () => {
        await page.evaluate(() => document.querySelector('#mst-entry .mst-entry-head').click()); await page.waitForTimeout(900);
        mark();
        await page.locator('#mst-settings [data-role="search"]').fill('키보드');
    });

    console.log('[characters]');
    const chars = await page.evaluate(() => {
        const c = SillyTavern.getContext();
        const tagged = new Set(Object.entries(c.tagMap || {}).filter(([, v]) => v?.length).map(([k]) => k));
        return c.characters.map((x, i) => ({ i, name: x.name, tagged: tagged.has(x.avatar) })).slice(0, 8);
    });
    // give one character a tag if none has one, so the tag path is walked too
    if (!chars.some((x) => x.tagged) && chars.length > 1) {
        await page.evaluate((i) => {
            const c = SillyTavern.getContext();
            const ch = c.characters[i];
            let tag = c.tags.find((t) => t.name === 'mst-audit');
            if (!tag) { tag = { id: 'mst-audit-tag', name: 'mst-audit', color: '', color2: '' }; c.tags.push(tag); }
            c.tagMap[ch.avatar] = [...new Set([...(c.tagMap[ch.avatar] || []), tag.id])];
        }, chars[1].i);
        chars[1].tagged = true;
    }
    for (const ch of chars.slice(0, 5)) {
        await step(`open char ${ch.name}${ch.tagged ? ' (tags)' : ''}`, () => page.evaluate((i) => SillyTavern.getContext().selectCharacterById(i), ch.i), { watch: 2500, anyChat: true });
    }

    await cdp.send('Page.stopScreencast').catch(() => {});
    await browser.close();
    const bad = rows.filter((r) => r.blinks || r.stages > 1 || r.busy > BUSY_WARN || r.left || r.err);
    console.log(`\n${rows.length} steps, ${bad.length} to look at; page errors: ${errors.length}`);
    for (const e of errors) console.log('  page error:', e);
    if (OUT) fs.writeFileSync(path.join(OUT, 'audit.json'), JSON.stringify(rows, null, 1));
})();
