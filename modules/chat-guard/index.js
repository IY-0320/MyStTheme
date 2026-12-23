// Chat loss guard.
//
// When SillyTavern reloads the open chat (after changing regex, persona,
// some settings ...) it first empties the chat in memory and then asks the
// server for the file again. If that request fails (connection dropped,
// server error, broken answer), it shows only the greeting and later saves
// that, so the whole chat file is overwritten with one message.
//
// This module keeps a light copy of the open chat (the list of message
// objects, not a deep copy) and, when a load request for *that same chat*
// fails, answers it with the copy instead. SillyTavern then draws the chat
// as if the load had worked.
// - Only requests for the chat that is open right now are touched; opening
//   another chat, a new chat, a branch etc. go straight through.
// - An empty list from the server ([]) means the file is really empty or was
//   deleted elsewhere; that is left to SillyTavern.

const SOLO = '/api/chats/get';
const GROUP = '/api/chats/group/get';

/** @type {null | { ctx: any, copy: null | { key: string, messages: object[], metadata: object } }} */
let s = null;

function currentKey() {
    const c = s.ctx.st();
    if (c.groupId) return `group:${c.getCurrentChatId?.() ?? ''}`;
    const ch = c.characters?.[c.characterId];
    if (!ch) return '';
    return `solo:${ch.avatar}:${ch.chat}`;
}

function requestKey(path, body) {
    if (path === GROUP) return `group:${body?.id ?? ''}`;
    return `solo:${body?.avatar_url ?? ''}:${body?.file_name ?? ''}`;
}

function takeCopy() {
    if (!s) return;
    const c = s.ctx.st();
    if (!Array.isArray(c.chat) || c.chat.length === 0) return; // emptied for a reload: keep the old copy
    const key = currentKey();
    if (!key) return;
    s.copy = { key, messages: c.chat.slice(), metadata: c.chatMetadata ?? {} };
}

function pathOf(input) {
    try {
        const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
        return new URL(url, location.href).pathname;
    } catch {
        return '';
    }
}

function rescue(reason) {
    const { metadata, messages } = s.copy;
    s.ctx.log.warn(`chat reload failed (${reason}); kept the ${messages.length} messages already on screen`);
    toastr.warning('채팅을 다시 불러오지 못해서, 보고 있던 채팅을 그대로 지켰어요.', 'MyStTheme');
    const body = JSON.stringify([{ chat_metadata: metadata }, ...messages]);
    return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function makeFetch(original) {
    return async function (input, init) {
        const path = pathOf(input);
        if (!s || (path !== SOLO && path !== GROUP) || !s.copy || typeof init?.body !== 'string') {
            return original.call(this, input, init);
        }
        let body;
        try {
            body = JSON.parse(init.body);
        } catch {
            return original.call(this, input, init);
        }
        // Only a reload of the chat that is open (and was copied) is guarded.
        if (requestKey(path, body) !== s.copy.key || currentKey() !== s.copy.key) {
            return original.call(this, input, init);
        }

        let response;
        try {
            response = await original.call(this, input, init);
        } catch (err) {
            if (err?.name === 'AbortError') throw err;
            return rescue(`network: ${err?.message ?? err}`);
        }
        if (!response.ok) return rescue(`server ${response.status}`);
        // checked when SillyTavern reads it, so a big chat is not read twice
        const read = response.json.bind(response);
        response.json = async () => {
            let why = 'answer is not a message list';
            try {
                const data = await read();
                if (Array.isArray(data)) return data;
            } catch (err) {
                if (err?.name === 'AbortError') throw err;
                why = 'answer is not JSON';
            }
            return rescue(why).json();
        };
        return response;
    };
}

export async function enable(ctx) {
    s = { ctx, copy: null };
    ctx.wrap(window, 'fetch', makeFetch, 'window.fetch');

    const t = ctx.st().eventTypes;
    const events = [
        t.CHAT_CHANGED, t.CHAT_LOADED, t.MESSAGE_SENT, t.MESSAGE_RECEIVED, t.MESSAGE_EDITED,
        t.MESSAGE_DELETED, t.MESSAGE_SWIPED, t.MESSAGE_UPDATED, t.GENERATION_ENDED, t.MORE_MESSAGES_LOADED,
    ].filter(Boolean);
    for (const type of events) ctx.on(type, () => takeCopy());
    takeCopy();
}

export async function disable() {
    s = null;
}
