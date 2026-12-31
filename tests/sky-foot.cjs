// The line under a message (time and buttons) and the fixed size of the thought box.
const { boot } = require('./sky-kit.cjs');

(async () => {
    const t = await boot('foot', { skyReply: 'bubble', skyThink: 'orbit', skyTime: 'night', dcPlace: 'inside', dcPins: ['hide', 'delete'] });
    const { page, check, shot } = t;
    await t.openChat();
    await page.waitForTimeout(800);
    const foot = (who) => page.evaluate((who) => {
        const all = [...document.querySelectorAll('#chat .mes')];
        const m = who === 'last' ? all.at(-1) : who === 'user' ? all.findLast((x) => x.getAttribute('is_user') === 'true') : all.findLast((x) => x.getAttribute('is_user') !== 'true' && !x.classList.contains('last_mes'));
        const r = (q) => { const e = m.querySelector(q); const b = e?.getClientRects().length ? e.getBoundingClientRect() : null; return b && { x: Math.round(b.x), r: Math.round(b.right), mid: Math.round(b.y + b.height / 2) }; };
        const b = m.querySelector('.mes_block').getBoundingClientRect();
        const el = m.querySelector('.timestamp');
        const pre = getComputedStyle(el, '::before').content;
        return { bx: Math.round(b.x), br: Math.round(b.right), time: r('.timestamp'), more: r('.mst-dc-more'), pins: r('.mst-dc-pins'), left: r('.swipe_left'), day: pre, hm: el.dataset.skHm, text: el.textContent, both: el.scrollHeight <= 17, on: getComputedStyle(m.querySelector('.mst-dc-more')).opacity };
    }, who);
    const tap = async (sel) => { await page.locator(sel).click({ position: { x: 40, y: 12 } }); await page.waitForTimeout(400); };
    const YEAR = String(new Date().getFullYear());

    const a = await foot('last');
    check('the day is written with its year, 2026.12.31, and the time is there', a.both && !!a.hm && new RegExp(`^"${YEAR}\\.\\d\\d\\.\\d\\d"$`).test(a.day), JSON.stringify(a));
    check('SillyTavern\'s own words stay in the page', a.text.includes(YEAR), a.text);
    check('the time stands at the edge of the bubble', a.time.x - a.bx >= 0 && a.time.x - a.bx <= 8, JSON.stringify(a));
    await shot('quiet');
    await tap('#chat .last_mes .mes_text');
    const b = await foot('last');
    check('a tap shows the buttons and the time stays where it was', b.on === '1' && b.time.x === a.time.x, JSON.stringify(b));
    check('time, buttons and swipes stand in this order without touching', b.time.r <= b.pins.x && b.pins.r <= b.more.x + 2 && (!b.left || b.more.r <= b.left.x + 2), JSON.stringify(b));
    check('all on one line', Math.max(b.time.mid, b.more.mid, b.pins.mid, b.left?.mid ?? b.more.mid) - Math.min(b.time.mid, b.more.mid, b.pins.mid, b.left?.mid ?? b.more.mid) <= 2, JSON.stringify(b));
    await shot('last');
    const o = await foot('other');
    check('an older reply: buttons at the right edge', Math.abs(o.br - o.more.r) <= 10 && o.time.x === a.time.x, JSON.stringify(o));
    const u = await foot('user');
    check('own words: the time at the right edge, the buttons before it', u.br - u.time.r <= 10 && u.more.r <= u.time.x && u.pins.r <= u.more.x + 2, JSON.stringify(u));
    await tap('#chat .mes[is_user="true"]:last-of-type .mes_text, #chat .mes[is_user="true"] .mes_text');
    await shot('own');
    await t.option('dcPins', ['edit', 'copy', 'hide', 'delete']);
    await page.waitForTimeout(400);
    const f = await foot('last');
    check('four buttons: no overlap, the day is kept', f.time.r <= f.pins.x && f.time.r - f.time.x > 40, JSON.stringify(f));
    await t.option('dcPins', ['hide', 'delete']);

    // the longest Korean time, in every place
    await page.evaluate(() => document.querySelectorAll('#chat .timestamp').forEach((e) => { e.dataset.skDay = '12월 31일'; e.dataset.skHm = '오후 11:47'; }));
    for (const who of ['last', 'other', 'user']) {
        const k = await foot(who);
        check(`Korean date and time fit whole (${who})`, k.both && (who === 'user' ? k.more.r <= k.time.x : k.time.r <= k.pins.x), JSON.stringify(k));
    }
    await tap('#chat .last_mes .mes_text');
    await shot('korean');
    const ko = await page.evaluate(() => { const m = SillyTavern.getContext().timestampToMoment(new Date(2026, 11, 31, 13, 47).toISOString()).clone().locale('ko-kr'); return [m.locale(), m.format('M월 D일 LT')]; });
    check('the Korean calendar gives these words', ko[0].startsWith('ko') && ko[1] === '12월 31일 오후 1:47', JSON.stringify(ko));

    // every choice, with the longest day and a Korean clock: the day is always whole, on every kind of message
    const ways = await page.evaluate(async () => {
        const { dayWords, clockWords } = await import('/scripts/extensions/third-party/MyStTheme/modules/dream-theme/sky/stamp.js');
        const m = SillyTavern.getContext().timestampToMoment(new Date(new Date().getFullYear(), 11, 31, 23, 47).toISOString()).clone().locale('ko');
        const was = m.clone().subtract(2, 'years');
        return { day: Object.fromEntries(['dots', 'short', 'words', 'near', undefined].map((k) => [k, dayWords(m, k)])), old: dayWords(was, 'near'), clock: Object.fromEntries(['half', 'full', 'none', undefined].map((k) => [k, clockWords(m, k)])) };
    });
    check('the words', JSON.stringify([ways.day, ways.clock]) === JSON.stringify([{ dots: `${YEAR}.12.31`, short: `${YEAR.slice(2)}.12.31`, words: `${YEAR}년 12월 31일`, near: '12월 31일', undefined: `${YEAR}.12.31` }, { half: '오후 11:47', full: '23:47', none: '', undefined: '오후 11:47' }]) && ways.old.startsWith(String(YEAR - 2)), JSON.stringify(ways));
    for (const [k, day] of Object.entries(ways.day).slice(0, 4)) {
        await page.evaluate(({ day, hm }) => document.querySelectorAll('#chat .timestamp').forEach((e) => { e.dataset.skDay = day; e.dataset.skHm = hm; }), { day, hm: ways.clock.half });
        for (const who of ['last', 'other', 'user']) {
            const f = await page.evaluate((who) => { const all = [...document.querySelectorAll('#chat .mes')]; const m = who === 'last' ? all.at(-1) : who === 'user' ? all.findLast((x) => x.getAttribute('is_user') === 'true') : all.findLast((x) => x.getAttribute('is_user') !== 'true' && !x.classList.contains('last_mes'));
                const el = m.querySelector('.timestamp'); const c = document.createElement('span'); c.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${getComputedStyle(el, '::before').font}`; c.textContent = el.dataset.skDay; document.body.append(c); const need = c.getBoundingClientRect().width; c.remove();
                return { need: Math.round(need), has: Math.round(el.clientWidth), time: el.scrollHeight <= 17 }; }, who);
            check(`${k}: the whole day fits (${who})`, f.has >= f.need, JSON.stringify(f));
            if (k !== 'words') check(`${k}: and the time (${who})`, f.time, JSON.stringify(f));
        }
    }
    await t.option('skyDate', 'short'); await t.option('skyClock', 'none'); await page.waitForTimeout(200);
    check('a choice changes the chat at once', await page.evaluate(() => { const d = document.querySelector('#chat .last_mes .timestamp').dataset; return /^\d\d\.\d\d\.\d\d$/.test(d.skDay) && d.skHm === ''; }));
    await t.option('skyDate', 'dots'); await t.option('skyClock', 'half'); await page.waitForTimeout(200);

    // another year is written out; another swipe has its own time
    const old = await page.evaluate(async () => {
        const { chat, eventSource, eventTypes } = SillyTavern.getContext();
        const i = chat.length - 1; const was = chat[i].send_date;
        chat[i].send_date = '2024-03-05T10:20:00.000Z';
        await eventSource.emit(eventTypes.MESSAGE_SWIPED, i);
        await new Promise((r) => setTimeout(r, 200));
        const day = document.querySelector('#chat .last_mes .timestamp').dataset.skDay;
        chat[i].send_date = was; await eventSource.emit(eventTypes.MESSAGE_SWIPED, i);
        return day;
    });
    check('an older year is written out', old.includes('2024'), old);

    /* ---------- the thought box ---------- */
    await page.evaluate(() => {
        const d = document.querySelector('#chat .last_mes .mes_reasoning_details');
        d.querySelector('.mes_reasoning').innerHTML = '<p>생각이 길게 이어지고 있다. 물가를 따라 걷는 동안 무슨 말을 할지 고른다.</p>'.repeat(30);
        d.open = true;
    });
    const seen = {};
    for (const think of ['orbit', 'plate', 'moonlit']) {
        await t.option('skyThink', think);
        await page.waitForTimeout(400);
        const v = await page.evaluate(() => {
            const d = document.querySelector('#chat .last_mes .mes_reasoning_details'); const w = d.querySelector('.mes_reasoning');
            w.scrollTop = 1e6;
            const p = w.lastElementChild.getBoundingClientRect(); const act = d.querySelector('.mes_reasoning_actions').getBoundingClientRect(); const r = w.getBoundingClientRect();
            const out = { box: Math.round(d.offsetHeight), scrolls: w.scrollTop > 100, clear: Math.round(r.bottom - p.bottom), under: Math.round(act.top - p.bottom), wide: w.scrollWidth <= w.clientWidth };
            w.scrollTop = 0; d.scrollIntoView({ block: 'center' });
            return out;
        });
        seen[think] = v.box;
        check(`${think}: a long thought keeps its size and scrolls inside`, v.box <= 400 && v.scrolls && v.wide, JSON.stringify(v));
        check(`${think}: the end can be read, clear of the fade and the buttons`, v.clear >= 20 && v.under >= 0, JSON.stringify(v));
        await shot(`think-${think}`);
    }
    // while it is being written the newest line stays in sight, until the person scrolls up in it
    const flow = await page.evaluate(async () => {
        const { eventSource, eventTypes } = SillyTavern.getContext();
        const d = document.querySelector('#chat .last_mes .mes_reasoning_details'); const w = d.querySelector('.mes_reasoning');
        const was = d.dataset.state; d.dataset.state = 'thinking';
        const more = async () => { w.innerHTML += '<p>한 줄 더.</p>'; await eventSource.emit(eventTypes.STREAM_TOKEN_RECEIVED, ''); await new Promise((r) => setTimeout(r, 80)); return Math.round(w.scrollHeight - w.clientHeight - w.scrollTop); };
        const a = [await more(), await more()];
        w.scrollTop -= 200;
        const b = await more();
        d.dataset.state = was;
        return [...a, b];
    });
    check('it follows the newest line, and stops when scrolled up', flow[0] <= 1 && flow[1] <= 1 && flow[2] > 150, JSON.stringify(flow));
    const small = await page.evaluate(() => { const d = document.querySelector('#chat .last_mes .mes_reasoning_details'); d.querySelector('.mes_reasoning').innerHTML = '<p>짧은 생각.</p>'; return d.offsetHeight; });
    check('a short thought takes less', small < seen.moonlit - 100, String(small));
    await t.finish();
})();
