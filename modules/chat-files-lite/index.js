// Chat files window, lighter.
//
// A character with hundreds of chat files gets hundreds of rows in the
// "Manage chat files" window. Scrolling them stutters on phones, and after
// the window is closed the rows stay in the page and keep it heavy.
// 1. Rows outside the visible part of the list are skipped by the browser
//    (style.css, content-visibility).
// 2. When the window closes, the list is emptied. SillyTavern fills it again
//    every time the window opens, so nothing is lost.
// 3. (fastList) Opening the window shows the list this character had last time
//    at once, kept on the device. SillyTavern's own request still goes out; when
//    its answer differs, the empty search box is "typed into" so SillyTavern
//    draws the list again, and that second ask gets the fresh answer without a
//    new request. A typed search is never touched. First open: as before.

const SEARCH = '/api/chats/search';
const STORE = 'mst-chat-files-lite';
const KEEP = 6; // characters whose list is kept
const MAX_TEXT = 400_000;

/** @type {null | { ctx: any, popup: HTMLElement, list: HTMLElement, wasOpen: boolean, fresh: string | null }} */
let s = null;

const jsonReply = (text) => new Response(text, { status: 200, headers: { 'Content-Type': 'application/json' } });

function readStore() {
    try {
        const v = JSON.parse(localStorage.getItem(STORE) || '[]');
        return Array.isArray(v) ? v : [];
    } catch {
        return [];
    }
}

function cached(avatar) {
    return readStore().find((e) => e?.a === avatar)?.t ?? null;
}

function remember(avatar, text) {
    if (text.length > MAX_TEXT) return;
    try {
        const rest = readStore().filter((e) => e?.a !== avatar).slice(0, KEEP - 1);
        localStorage.setItem(STORE, JSON.stringify([{ a: avatar, t: text }, ...rest]));
    } catch {
        // storage full or blocked: the next open just waits for the server
    }
}

/** The request body of an empty-search list for one character, or null. */
function plainAsk(input, init) {
    let path = '';
    try {
        path = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href).pathname;
    } catch { return null; }
    if (path !== SEARCH || typeof init?.body !== 'string') return null;
    try {
        const b = JSON.parse(init.body);
        if (b?.query || b?.group_id || typeof b?.avatar_url !== 'string' || !b.avatar_url) return null;
        return b;
    } catch {
        return null;
    }
}

/** Make SillyTavern draw the list again (its own search box handler, empty text). */
function redraw(text) {
    const box = document.getElementById('select_chat_search');
    if (!s || !(box instanceof HTMLInputElement) || box.value !== '' || !isOpen(s.popup)) return;
    s.fresh = text;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    // the handler is debounced; whatever asks first within a few seconds gets the fresh list
    setTimeout(() => { if (s && s.fresh === text) s.fresh = null; }, 4000);
}

function makeFetch(original) {
    return async function (input, init) {
        const ask = s?.ctx.options.fastList !== false ? plainAsk(input, init) : null;
        if (!ask) return original.call(this, input, init);
        if (s.fresh !== null) {
            const text = s.fresh;
            s.fresh = null;
            return jsonReply(text);
        }
        const avatar = ask.avatar_url;
        const old = cached(avatar);
        const live = original.call(this, input, init);
        if (old === null) {
            const res = await live;
            if (res.ok) res.clone().text().then((t) => remember(avatar, t)).catch(() => {});
            return res;
        }
        live.then(async (res) => {
            if (!res.ok) return;
            const text = await res.text();
            remember(avatar, text);
            if (text !== old && s) {
                s.ctx.log.info('chat files changed since last time: list drawn again');
                redraw(text);
            }
        }).catch(() => { /* keep showing the kept list */ });
        return jsonReply(old);
    };
}

function isOpen(popup) {
    return popup.isConnected && getComputedStyle(popup).display !== 'none';
}

function check() {
    if (!s) return;
    const open = isOpen(s.popup);
    if (s.wasOpen && !open && s.list.childElementCount > 0) {
        const n = s.list.childElementCount;
        s.list.replaceChildren();
        s.ctx.log.info(`chat files window closed: removed ${n} rows`);
    }
    s.wasOpen = open;
}

export async function enable(ctx) {
    const popup = document.getElementById('shadow_select_chat_popup');
    const list = document.getElementById('select_chat_div');
    if (!popup || !list) throw new Error('chat files window not found');
    s = { ctx, popup, list, wasOpen: isOpen(popup), fresh: null };
    ctx.wrap(window, 'fetch', makeFetch, 'window.fetch');
    // SillyTavern opens / closes the window by changing its inline style (jQuery transition).
    ctx.observe(popup, check, { attributes: true, attributeFilter: ['style', 'class'] });
}

export async function disable() {
    s = null;
}
