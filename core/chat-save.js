// Saving the open chat a little later, safely.
//
// While SillyTavern opens or reloads a chat it first empties the chat in memory and then waits for the
// file. A save that goes out in that moment writes an empty list over the file being opened (its
// integrity check does not catch it: the metadata is empty too, or is the chat's own). So:
// - a delayed save only goes out when the message it is for is still in the open chat;
// - a save SillyTavern held back until another save ended can still land in that moment, so an empty
//   save of a chat whose file is being fetched is not sent.
//
// A save writes the whole chat (17MB in a long one: a second or two of work on a phone, for the page and
// for the server). SillyTavern saves by itself after a reply, and other extensions do too, so a delayed
// save is dropped when a save that went out meanwhile already carried the message as it is now.
// The other way round, SillyTavern gives up a save without a word when another one has been running for
// a second, so a save that did not really go out is tried again.

import { createLogger } from './log.js';
import { wrap } from './patch.js';

const log = createLogger('chat-save');
const RETRY_MS = 2000;
const TRIES = 5;
const st = () => SillyTavern.getContext();
const LOADS = new Set(['/api/chats/get', '/api/chats/group/get']);
const SAVES = new Set(['/api/chats/save', '/api/chats/group/save']);

/** Buttons in the input row that leave the chat. */
const LEAVES = '[data-put="go:lobby"], [data-put="st:option_close_chat"]';

let guarded = false;
/** Files being fetched right now. @type {Map<string, number>} */
const loading = new Map();

function pathOf(input) {
    try {
        return new URL(typeof input === 'string' ? input : input?.url ?? String(input), location.href).pathname;
    } catch {
        return '';
    }
}

const fileKey = (body) => (body?.id !== undefined ? `group:${body.id}` : `solo:${body?.avatar_url}:${String(body?.file_name ?? '').replace(/\.jsonl$/, '')}`);

function parse(text) {
    try { return JSON.parse(text); } catch { return null; }
}

function makeFetch(original) {
    return async function (input, init) {
        const path = typeof init?.body === 'string' ? pathOf(input) : '';
        const carried = waiting.size ? carriedBy(input, init) : [];
        if (LOADS.has(path)) {
            const key = fileKey(parse(init.body));
            loading.set(key, (loading.get(key) ?? 0) + 1);
            const done = () => {
                const left = (loading.get(key) ?? 1) - 1;
                if (left > 0) loading.set(key, left); else loading.delete(key);
            };
            // the answer still has to be read after it arrives (a big chat takes a while on a phone)
            try {
                return await original.call(this, input, init);
            } finally {
                setTimeout(done, 3000);
            }
        }
        // The body is only looked into when the chat in memory is empty: a normal save costs nothing.
        if (SAVES.has(path) && !st().chat?.length) {
            const body = parse(init.body);
            if (body && !body.force && Array.isArray(body.chat) && body.chat.length <= 1 && loading.has(fileKey(body))) {
                log.warn('an empty save was stopped while the chat was being opened');
                return new Response('{"result":"ok"}', { status: 200, headers: { 'Content-Type': 'application/json' } });
            }
        }
        const answer = original.call(this, input, init);
        if (carried.length) {
            const ok = Promise.resolve(answer).then((r) => r.ok, () => false);
            for (const [message, w] of carried) {
                w.sent = ok;
                ok.then((good) => {
                    if (waiting.get(message) !== w) return; // changed again since
                    if (good) { clearTimeout(w.timer); waiting.delete(message); } else { w.sent = null; w.refused = true; }
                });
            }
        }
        return answer;
    };
}

// ------------------------------------------------------------ messages waiting for a save

/**
 * sent: the save under way that carries it; own: our own save is going out for it; refused: a save that
 * carried it was answered with an error (SillyTavern has shown its own message then).
 * @type {Map<object, { timer: any, due: number, sent: null | Promise<boolean>, own: boolean, refused: boolean, tries: number }>}
 */
const waiting = new Map();

/** The chat file SillyTavern saves the open chat to. */
function openFile() {
    const c = st();
    return String((c.groupId ? c.groups?.find((g) => g.id == c.groupId)?.chat_id : c.characters?.[c.characterId]?.chat) ?? '');
}

/** The waiting messages that are in this save of the open chat exactly as they are now. */
function carriedBy(input, init) {
    if (!init?.body || !SAVES.has(pathOf(input))) return [];
    const body = init.body;
    // a compressed save cannot be looked into: only our own is known to carry it
    if (typeof body !== 'string') return [...waiting].filter(([, w]) => w.own);
    // the names come before the messages; a copy under another name (a branch) does not count
    const head = body.slice(0, Math.max(0, body.indexOf('"chat":[')));
    const file = head.match(/"(?:file_name|id)":("(?:[^"\\]|\\.)*")/)?.[1];
    if (!file || parse(file) !== openFile()) return [];
    const chat = st().chat ?? [];
    return [...waiting].filter(([message]) => chat.includes(message) && body.lastIndexOf(JSON.stringify(message)) > 0);
}

/** Our own save while it is going out. @type {null | Promise<boolean>} */
let going = null;

async function due(message, w) {
    // one save at a time: the one under way may carry this message too
    for (;;) {
        if (waiting.get(message) !== w) return; // saved, or changed again since
        if (w.sent) await w.sent;
        else if (going) await going;
        else break;
    }
    const all = [...waiting.values()];
    for (const x of all) x.own = true;
    w.refused = false;
    going = saveChatFor(message);
    const there = await going;
    going = null;
    for (const x of all) x.own = false;
    if (w.sent) await w.sent;
    if (waiting.get(message) !== w) return; // saved, or changed again since
    if (there && !w.refused && ++w.tries < TRIES) {
        w.timer = setTimeout(() => due(message, w), RETRY_MS);
        return;
    }
    waiting.delete(message);
}

/** Send the waiting saves now: one save carries them all. */
function flush() {
    const first = [...waiting].find(([, w]) => !w.sent);
    if (!first) return;
    clearTimeout(first[1].timer);
    due(...first);
}

/** Put the guard in place (once per page). Modules that save the chat call this when they start. */
export function guardChatSaves() {
    if (guarded) return;
    guarded = true;
    wrap('core', window, 'fetch', makeFetch, 'window.fetch');
    // Leaving the app, or touching a menu outside the chat (another chat may be opened from there, and a
    // message that is no longer in the open chat cannot be saved): nothing is left waiting.
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    document.addEventListener('pointerdown', (e) => {
        const t = e.target;
        if (waiting.size && (!t.closest?.('#chat, #form_sheld, .mst-sb-float') || t.closest(LEAVES))) flush();
    }, { capture: true, passive: true });
}

/** Save now, if the message is still part of the open chat. */
export async function saveChatFor(message) {
    const c = st();
    if (!message || !c.chat?.includes(message)) return false;
    try {
        await c.saveChat?.();
        return true;
    } catch (err) {
        log.warn('chat save failed', err);
        return false;
    }
}

/**
 * A delayed save: calls close together become one, and none is sent when another save already carried
 * the message. `wait` is for a message that will change again soon; the earliest wish counts.
 */
export function createChatSaver(ms) {
    guardChatSaves();
    return (message, wait = ms) => {
        if (!message) return;
        const old = waiting.get(message);
        clearTimeout(old?.timer);
        const w = { due: Math.min(old?.due ?? Infinity, Date.now() + wait), sent: null, own: false, refused: false, tries: 0, timer: 0 };
        w.timer = setTimeout(() => due(message, w), Math.max(0, w.due - Date.now()));
        waiting.set(message, w);
    };
}
