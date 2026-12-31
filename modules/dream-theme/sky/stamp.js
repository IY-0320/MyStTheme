// The line under a message. SillyTavern writes the whole date ("2026년 12월 31일 오후 1:47"), which was cut
// off after the day. The short words go into attributes and chat.css shows those; the real text stays as it
// is, so anything that reads it finds what SillyTavern wrote.
// Also here: the thought box has a fixed height, and keeps its newest line in sight while it is written.

// How they are written is the person's choice: options skyDate and skyClock (settings page "날짜와 시간").
const DAY = { ko: ['M월 D일', 'YYYY년 M월 D일'], ja: ['M月D日', 'YYYY年M月D日'], zh: ['M月D日', 'YYYY年M月D日'] };

/** The day of a moment, written the chosen way. */
export function dayWords(m, style) {
    if (style === 'words' || style === 'near') {
        const [near, far] = DAY[String(m.locale()).slice(0, 2)] ?? ['MMM D', 'MMM D, YYYY'];
        return m.format(style === 'near' && m.year() === new Date().getFullYear() ? near : far);
    }
    return m.format(style === 'short' ? 'YY.MM.DD' : 'YYYY.MM.DD');
}
export const clockWords = (m, style) => (style === 'none' ? '' : m.format(style === 'full' ? 'HH:mm' : 'LT'));

export function startStamp(ctx) {
    const chat = document.getElementById('chat');
    if (!chat) return;
    const { eventTypes, timestampToMoment } = ctx.st();

    function stamp(mes) {
        const el = mes.querySelector('.timestamp');
        const msg = ctx.st().chat?.[Number(mes.getAttribute('mesid'))];
        const m = el && msg?.send_date ? timestampToMoment?.(msg.send_date) : null;
        if (!el) return;
        if (!m?.isValid?.()) { delete el.dataset.skDay; delete el.dataset.skHm; return; }
        const day = dayWords(m, ctx.options.skyDate);
        const hm = clockWords(m, ctx.options.skyClock);
        if (el.dataset.skDay !== day) el.dataset.skDay = day;
        if (el.dataset.skHm !== hm) el.dataset.skHm = hm;
    }

    const all = () => chat.querySelectorAll(':scope > .mes').forEach(stamp);
    const latest = () => [...chat.children].slice(-2).forEach((m) => { if (m.classList.contains('mes')) stamp(m); });
    all();
    ctx.observe(chat, (records) => {
        for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1 && n.classList.contains('mes')) stamp(n);
    }, { childList: true });
    // another swipe has another time, and it is written into the same element
    for (const name of ['MESSAGE_SWIPED', 'MESSAGE_RECEIVED', 'CHARACTER_MESSAGE_RENDERED', 'GENERATION_STARTED', 'GENERATION_ENDED']) {
        if (eventTypes[name]) ctx.on(eventTypes[name], () => requestAnimationFrame(latest));
    }
    if (eventTypes.MESSAGE_UPDATED) ctx.on(eventTypes.MESSAGE_UPDATED, all);
    // index.js hands watchOption out after the parts have started
    ctx.timeout(() => ctx.watchOption?.((key) => { if (key === 'skyDate' || key === 'skyClock') all(); }), 0);
    ctx.cleanup(() => chat.querySelectorAll('.timestamp[data-sk-day]').forEach((el) => { delete el.dataset.skDay; delete el.dataset.skHm; }));

    /* ---------- the thought box follows the newest line, until the person scrolls up in it ---------- */

    let due = 0;
    let box = null;
    let end = 0; // how tall the words were last time
    function follow() {
        due = 0;
        const now = chat.querySelector(':scope > .last_mes .mes_reasoning_details[open][data-state="thinking"] .mes_reasoning');
        if (now !== box) { box = now; end = 0; }
        if (!box) return;
        const tall = box.scrollHeight;
        if (tall !== end && box.scrollTop + box.clientHeight >= end - 30) box.scrollTop = tall;
        end = tall;
    }
    if (eventTypes.STREAM_TOKEN_RECEIVED) ctx.on(eventTypes.STREAM_TOKEN_RECEIVED, () => { due ||= requestAnimationFrame(follow); });
    ctx.cleanup(() => cancelAnimationFrame(due));
}
