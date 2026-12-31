// Recent chats on the home screen: open the chat directly.
//
// When a recent chat is pressed on the home screen, SillyTavern first selects
// the character, which loads and draws that character's *last opened* chat,
// and only then switches to the pressed chat and draws again. With long
// chats that is two full loads.
// Right before SillyTavern handles the press, the character's "last opened
// chat" is set to the pressed one, so selecting the character opens it at
// once. SillyTavern then finds the chat open already and skips its own step of
// writing that name to the character's file, so it is written here a moment
// after the chat is up; without it the older chat would open next time.
// - Group chats are left alone.
// - With lazy-loaded characters (server setting), a character is only a
//   summary until it is opened and the full load would overwrite the value,
//   so the full character is fetched first and the press is replayed.
// - While a reply is being generated SillyTavern does not switch characters;
//   then the press is left to SillyTavern untouched.
//
// Option "fastList": the home screen asks the server for the recent chats
// list every time, and the list stays empty while the server reads all chat
// files. The last list is kept in the browser and shown at once; the real
// list is fetched behind it and, only if it differs, the home screen is drawn
// once more with it. This needs SillyTavern's welcome-screen.js (internal file,
// allowed by the user for this feature).

import { internal, expectFunctions } from '../../core/internal.js';

const RECENT = '/api/chats/recent';
const STORE = 'mst:recent-chats';

/** Opened here, but not yet in the character's file. @type {null | { avatar: string, name: string }} */
let unwritten = null;
const WRITE_AFTER = 1500; // the chat is being drawn now

/** @type {null | { ctx: any, replaying: Element | null, fresh: string | null }} */
let s = null;

const jsonReply = (text) => new Response(text, { status: 200, headers: { 'Content-Type': 'application/json' } });

function storeKey(body) {
    return `${STORE}:${body}`;
}

function readStore(key) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeStore(key, text) {
    try {
        // Keep only the newest list (one key), so old variants do not pile up.
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && k.startsWith(`${STORE}:`) && k !== key) localStorage.removeItem(k);
        }
        localStorage.setItem(key, text);
    } catch {
        // storage full or blocked: next visit just waits for the server
    }
}

const onHome = () => s && s.ctx.st().getCurrentChatId?.() === undefined;

async function redraw(text) {
    if (!onHome()) return;
    // a temporary chat was started meanwhile (it has no name either): redrawing would empty it
    if (s.ctx.st().chat?.length && !document.querySelector('#chat > .welcomePanel')) return;
    try {
        const ws = await internal('scripts/welcome-screen.js');
        expectFunctions(ws, ['openWelcomeScreen'], 'welcome-screen.js');
        s.fresh = text;
        await ws.openWelcomeScreen({ force: true });
    } catch (err) {
        s?.ctx.log.warn(`could not redraw the home screen: ${err.message}`);
    } finally {
        if (s) s.fresh = null;
    }
}

function makeFetch(original) {
    return async function (input, init) {
        let path = '';
        try {
            path = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href).pathname;
        } catch { /* not a URL we care about */ }
        if (!s || !s.ctx.options.fastList || path !== RECENT || typeof init?.body !== 'string' || !onHome()) {
            return original.call(this, input, init);
        }
        // The redraw below asks again: give it the list just fetched, no second request.
        if (s.fresh !== null) return jsonReply(s.fresh);

        const key = storeKey(init.body);
        const cached = readStore(key);
        if (cached === null) {
            const res = await original.call(this, input, init);
            if (res.ok) res.clone().text().then((t) => writeStore(key, t)).catch(() => {});
            return res;
        }
        original.call(this, input, init).then(async (res) => {
            if (!res.ok || !s) return;
            const text = await res.text();
            if (text === cached) return;
            writeStore(key, text);
            s.ctx.log.info('recent chats changed since last time: home screen redrawn');
            await redraw(text);
        }).catch(() => { /* keep showing the stored list */ });
        return jsonReply(cached);
    };
}

function generating() {
    const stop = document.getElementById('mes_stop');
    return !!stop && getComputedStyle(stop).display !== 'none';
}

async function onClick(event) {
    if (!s || !s.ctx.options.direct) return;
    const item = event.target instanceof Element ? event.target.closest('#chat .recentChat') : null;
    if (!item || item.classList.contains('group')) return;
    // Buttons inside the row (rename, delete, pin) do their own thing.
    if (event.target.closest('.renameChat, .deleteChat, .pinChat, button')) return;
    if (s.replaying === item) {
        s.replaying = null;
        return;
    }
    const avatar = item.getAttribute('data-avatar');
    const fileName = item.getAttribute('data-file');
    if (!avatar || !fileName || generating()) return;

    const c = s.ctx.st();
    const ch = c.characters.find((x) => x.avatar === avatar);
    if (!ch) return;
    const name = fileName.replace(/\.jsonl$/i, '');
    if (String(c.characterId) === String(c.characters.indexOf(ch))) return; // same character: no double load anyway

    if (ch.shallow && typeof c.getOneCharacter === 'function') {
        // Hold the press, load the full character, then press again.
        event.stopImmediatePropagation();
        event.preventDefault();
        try {
            await c.getOneCharacter(avatar);
        } catch (err) {
            s?.ctx.log.warn(`could not load ${avatar}: ${err.message}`);
        }
        if (!s) return;
        const full = s.ctx.st().characters.find((x) => x.avatar === avatar);
        if (full) point(full, name);
        s.replaying = item;
        item.click();
        return;
    }
    point(ch, name);
}

function point(ch, name) {
    if (ch.chat === name) return;
    ch.chat = name;
    unwritten = { avatar: ch.avatar, name };
}

/** As SillyTavern does when a chat is opened: the character's file remembers which one. */
async function writeName({ avatar, name }) {
    const c = s?.ctx.st();
    if (!c || c.groupId || c.characters[c.characterId]?.avatar !== avatar || c.getCurrentChatId?.() !== name) return;
    try {
        const res = await fetch('/api/characters/merge-attributes', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ avatar, chat: name }) });
        if (!res.ok) throw new Error(String(res.status));
    } catch (err) {
        s?.ctx.log.warn(`the last chat's name was not written: ${err.message}`);
    }
}

export async function enable(ctx) {
    s = { ctx, replaying: null, fresh: null };
    ctx.wrap(window, 'fetch', makeFetch, 'window.fetch');
    // Window capture: runs before SillyTavern's own listener on the row.
    ctx.listen(window, 'click', onClick, true);
    ctx.on(ctx.st().eventTypes.CHAT_CHANGED, () => {
        const w = unwritten;
        unwritten = null;
        if (w) ctx.timeout(() => writeName(w), WRITE_AFTER);
    });
}

export async function disable() {
    s = null;
    unwritten = null;
}

export function onOptionChange() {
    // Options are read on every request / press.
}
