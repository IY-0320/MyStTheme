// Saving the open chat a little later, safely.
//
// While SillyTavern opens or reloads a chat it first empties the chat in memory and then waits for the
// file. A save that goes out in that moment writes an empty list over the file being opened (its
// integrity check does not catch it: the metadata is empty too, or is the chat's own). So:
// - a delayed save only goes out when the message it is for is still in the open chat;
// - a save SillyTavern held back until another save ended can still land in that moment, so an empty
//   save of a chat whose file is being fetched is not sent.

import { createLogger } from './log.js';
import { wrap } from './patch.js';

const log = createLogger('chat-save');
const st = () => SillyTavern.getContext();
const LOADS = new Set(['/api/chats/get', '/api/chats/group/get']);
const SAVES = new Set(['/api/chats/save', '/api/chats/group/save']);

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
        return original.call(this, input, init);
    };
}

/** Put the guard in place (once per page). Modules that save the chat call this when they start. */
export function guardChatSaves() {
    if (guarded) return;
    guarded = true;
    wrap('core', window, 'fetch', makeFetch, 'window.fetch');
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

/** A delayed save: calls close together become one. */
export function createChatSaver(ms) {
    guardChatSaves();
    let timer = 0;
    return (message) => {
        clearTimeout(timer);
        timer = setTimeout(() => saveChatFor(message), ms);
    };
}
