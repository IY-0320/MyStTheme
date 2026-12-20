// Chat open marks (user 2026-12-20: "채팅 열고 닫는 게 느려"): notes, for every chat that opens, when
// each step happened, so "채팅 열기 시간 보기" can show where the time went. Only notes times; the
// report is put together when the button is pressed (ui/speed-check.js chatOpenReport).
//
// SillyTavern opens a chat in this order (script.js openCharacterChat / getChat / getChatResult):
//   wait for a running save, clear the old chat from the screen, ask the server (/api/chats/get),
//   read the answer, draw the messages, then CHAT_CHANGED (every extension's handler, one by one),
//   then CHAT_LOADED.
// Seen from here: the last press before the request, the request's own timing (resource timing),
// the first message put on the screen, CHAT_CHANGED (first listener), CHAT_LOADED (first listener),
// the frame after that, and long tasks (the phone busy). Saves (/api/chats/save) are noted too.

const KEEP = 12;
export const chatMarks = { presses: [], gets: [], saves: [], changed: [], loaded: [], painted: [], firstMes: [], longTasks: [] };

const push = (list, value, max = KEEP) => { list.push(value); if (list.length > max) list.shift(); };
let started = false;

export function startChatMarks() {
    if (started) return;
    started = true;
    const now = () => performance.now();

    // presses (the tap that opened a chat comes shortly before its request)
    document.addEventListener('pointerdown', (e) => { if (e.isTrusted) push(chatMarks.presses, now(), 30); }, { capture: true, passive: true });

    // the chat requests themselves
    try {
        new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
                let p = '';
                try { p = new URL(e.name).pathname; } catch { continue; }
                const item = { start: e.startTime, wait: e.responseStart, end: e.responseEnd, sent: e.encodedBodySize, size: e.decodedBodySize };
                if (p === '/api/chats/get' || p === '/api/chats/group/get') push(chatMarks.gets, item);
                else if (p === '/api/chats/save' || p === '/api/chats/group/save') push(chatMarks.saves, item);
            }
        }).observe({ type: 'resource', buffered: false });
    } catch { /* no resource timing */ }
    try {
        new PerformanceObserver((list) => {
            for (const e of list.getEntries()) push(chatMarks.longTasks, [e.startTime, e.duration], 400);
        }).observe({ type: 'longtask', buffered: false });
    } catch { /* no long task timing */ }

    // the first message put on the screen after a chat request
    const chat = document.getElementById('chat');
    if (chat) {
        new MutationObserver((records) => {
            const g = chatMarks.gets[chatMarks.gets.length - 1];
            const last = chatMarks.firstMes[chatMarks.firstMes.length - 1];
            if (!g || (last && last > g.start)) return;
            for (const r of records) {
                for (const n of r.addedNodes) {
                    if (n instanceof HTMLElement && n.classList.contains('mes')) { push(chatMarks.firstMes, now()); return; }
                }
            }
        }).observe(chat, { childList: true });
    }

    const c = SillyTavern.getContext();
    const ev = c.eventTypes;
    const first = (name, fn) => (typeof c.eventSource.makeFirst === 'function' ? c.eventSource.makeFirst(name, fn) : c.eventSource.on(name, fn));
    first(ev.CHAT_CHANGED, () => { push(chatMarks.changed, now()); });
    if (ev.CHAT_LOADED) {
        first(ev.CHAT_LOADED, () => {
            push(chatMarks.loaded, now());
            requestAnimationFrame(() => requestAnimationFrame(() => push(chatMarks.painted, now())));
        });
    }
}
