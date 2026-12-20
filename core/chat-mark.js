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
                if (p === '/api/chats/get' || p === '/api/chats/group/get' || p === '/api/plugins/mst/chat-get' || p === '/api/plugins/mst/group-chat-get') push(chatMarks.gets, item);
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

// --- which extension's "chat changed" handler took how long
//
// CHAT_CHANGED handlers run one after another, each waited for (lib/eventemitter.js emit). To see
// them one by one: listeners added from MST's start on are named by where they were added (the
// extension folder in the call stack); at each CHAT_CHANGED the listener list is swapped for timed
// stand-ins only while emit copies it (emit takes a copy at once), then put back right away, so
// removing a listener later works as before and nothing else about the handlers changes.

const names = new WeakMap(); // listener → who added it
export const handlerRuns = []; // [{ at, list: [[name, ms]] }]

function whoAdded() {
    const stack = String(new Error().stack || '').split('\n');
    for (const line of stack) {
        const m = line.match(/\/scripts\/extensions\/(third-party\/)?([^/]+)\/([^:)]*)/);
        if (m) {
            if (m[2] === 'MyStTheme') {
                const mod = m[3].match(/^modules\/([^/]+)\//);
                if (mod) return `MST: ${mod[1]}`;
                continue; // MST's own core (this file, the patch ledger)
            }
            return m[1] ? decodeURIComponent(m[2]) : `기본: ${decodeURIComponent(m[2])}`;
        }
        const core = line.match(/\/(script\.js|scripts\/[^:)]+\.js)/);
        if (core && !core[1].includes('lib/')) return `실리태번 본체 (${core[1].replace('scripts/', '')})`;
    }
    return '';
}

let timing = false;
export function startHandlerTiming(wrap) {
    if (timing) return;
    timing = true;
    const c = SillyTavern.getContext();
    const es = c.eventSource;
    const EVENT = c.eventTypes.CHAT_CHANGED;
    const nameIt = (original) => function (event, listener, ...rest) {
        if (event === EVENT && typeof listener === 'function' && !names.has(listener)) {
            const who = whoAdded();
            if (who) names.set(listener, who);
        }
        return original.call(this, event, listener, ...rest);
    };
    for (const fn of ['on', 'makeFirst', 'makeLast']) {
        if (typeof es[fn] === 'function') wrap(es, fn, nameIt, `eventSource.${fn} (chat changed names)`);
    }
    wrap(es, 'emit', (original) => function (event, ...args) {
        const list = event === EVENT ? this.events?.[event] : null;
        if (!Array.isArray(list) || !list.length) return original.call(this, event, ...args);
        const run = { at: performance.now(), list: [] };
        push(handlerRuns, run, 6);
        const kept = list.slice();
        const timed = kept.map((fn) => {
            const name = names.get(fn) || (fn.name ? `실리태번 본체·먼저 켜진 확장 (${fn.name})` : '실리태번 본체·먼저 켜진 확장');
            return function (...a) {
                const t = performance.now();
                const done = () => run.list.push([name, performance.now() - t]);
                let r;
                try { r = fn.apply(this, a); } catch (e) { done(); throw e; }
                if (r && typeof r.then === 'function') return r.finally(done);
                done();
                return r;
            };
        });
        list.splice(0, list.length, ...timed);
        let p;
        try {
            p = original.call(this, event, ...args); // takes its copy of the list right away
        } finally {
            // put the real listeners back (keep any that were added meanwhile)
            const now = this.events[event];
            if (now === list) {
                const added = list.filter((fn) => !timed.includes(fn));
                list.splice(0, list.length, ...kept, ...added);
            }
        }
        return p;
    }, 'eventSource.emit (chat changed times)');
}
