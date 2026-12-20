// Fewer, smaller requests.
//
// 1. Same file asked twice at once → one download.
//    Plain same-origin GET requests for files (not /api/) that are already on
//    their way are shared: every caller gets its own copy of the one answer.
//    Requests with a cancel signal, a body, a cache mode or extra headers
//    are left alone. Nothing is kept after the answer arrives (no cache).
// 2. Chat saves are sent gzip-compressed when SillyTavern is reached over the
//    internet (not localhost / home network). Chat files are text and shrink
//    to about a fifth, which matters on phone data and slow uplinks.
//    SillyTavern's server unpacks gzip request bodies by itself (body-parser).
//    If the server ever refuses it, the save is sent again uncompressed and
//    compression stays off until the page is reloaded.
// 3. (translateIdle) SillyTavern's built-in Translate extension listens to every
//    message update. With its auto mode set to "none" and no translation on the
//    message there is nothing for it to do, yet for some messages it still
//    redraws and saves the whole chat. Its listener is skipped then.
// 4. (settingsParts) SillyTavern's Quick Reply extension (at every start) and its world info list fetch
//    the whole /api/settings/get (all presets, themes, settings.json) only to read the quick reply sets
//    or the world info names. Those two calls are told apart by who called fetch (the call stack) and
//    sent to the MST server plugin's /settings-part, which answers with just that part. Any other
//    caller, no plugin, or any error: the normal request, unchanged.
// 5. (versionMemo) SillyTavern's /version answer runs six git commands on the server (0.8s on the
//    user's phone) and JS-Slash-Runner waits for it while the extensions start one by one. The last
//    answer is kept in localStorage and handed out at once; the real answer is fetched behind it (once
//    per page load) and kept for next time. Right after a SillyTavern update the version shows the old
//    number for one load.
// 6. (localPlain) Tells the MST server plugin (0.1.7+) whether answers to this phone itself may skip
//    gzip (the server and the browser are the same phone: packing 12MB of settings or a whole chat
//    only to unpack it again). The plugin does the work; other devices always get gzip.
// 7. (fastChat) Opening a chat: SillyTavern's /api/chats/get parses the whole chat file on the server
//    and turns it back into text to send (seconds for a 17MB chat on a phone). The MST server plugin
//    (0.1.8+) sends the same lines as they are. The answer is used only if it parses, every entry is
//    an object and the count matches the plugin's line count; otherwise (and with no plugin) the normal
//    request is sent. Read only: saving is untouched.

const SAVE_PATHS = new Set(['/api/chats/save', '/api/chats/group/save']);
const CHAT_GETS = { '/api/chats/get': '/api/plugins/mst/chat-get', '/api/chats/group/get': '/api/plugins/mst/group-chat-get' };

/** Plugin route for a chat read request, or null. */
function fastChatRoute(input, init) {
    if (typeof input !== 'string' || init?.method !== 'POST' || typeof init.body !== 'string') return null;
    let url;
    try { url = new URL(input, location.href); } catch { return null; }
    if (url.origin !== location.origin || url.search) return null;
    return CHAT_GETS[url.pathname] || null;
}
const MIN_GZIP_BYTES = 32 * 1024;
const VERSION_KEY = 'mst-version-answer';

/** @type {null | { ctx: any, inflight: Map<string, Promise<Response>>, gzipBroken: boolean, saved: number, translateGuarded: boolean }} */
let s = null;

function isPrivateHost(hostname) {
    const h = hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '::1') return true;
    if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
    const m = /^172\.(\d+)\./.exec(h);
    if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true;
    if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return true; // CGNAT / Tailscale
    if (/^f[cd][0-9a-f]{2}:/.test(h) || /^fe80:/.test(h)) return true;
    return false;
}

function plainGet(input, init) {
    if (typeof input !== 'string' && !(input instanceof URL)) return null; // Request objects carry their own options
    if (init && Object.keys(init).some((k) => !['method', 'credentials'].includes(k))) return null;
    if (init?.method && init.method.toUpperCase() !== 'GET') return null;
    const url = new URL(String(input), location.href);
    if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return null;
    return `${init?.credentials ?? ''}|${url.href}`;
}

async function gzip(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Response(stream).blob();
}

const SETTINGS_PART_OF = [
    ['/scripts/extensions/quick-reply/', 'quickReplyPresets'],
    ['/scripts/world-info.js', 'world_names'],
];

/** Which one part of the settings answer this caller reads, or null. */
/** A plain GET of /version (SillyTavern's own address, no query, no body). */
function isVersionGet(input, init) {
    if (init?.body || (init?.method && init.method.toUpperCase() !== 'GET')) return false;
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url;
    if (!raw) return false;
    if (input instanceof Request && input.method !== 'GET') return false;
    let url;
    try { url = new URL(raw, location.href); } catch { return false; }
    return url.origin === location.origin && url.pathname === '/version' && !url.search;
}

function settingsPartFor(input, init) {
    if (typeof input !== 'string' && !(input instanceof URL)) return null;
    if ((init?.method ?? 'GET').toUpperCase() !== 'POST') return null;
    let url;
    try { url = new URL(String(input), location.href); } catch { return null; }
    if (url.origin !== location.origin || url.pathname !== '/api/settings/get') return null;
    // other extensions may wrap fetch too: look further back than the usual 10 frames
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 40;
    const stack = new Error().stack || '';
    Error.stackTraceLimit = limit;
    for (const [where, part] of SETTINGS_PART_OF) if (stack.includes(where)) return part;
    return null;
}

function makeFetch(original) {
    return async function (input, init) {
        if (!s) return original.call(this, input, init);

        // 4. one part of the settings instead of all of it
        const part = s.ctx.options.settingsParts && !s.partBroken ? settingsPartFor(input, init) : null;
        if (part) {
            try {
                const r = await original.call(this, '/api/plugins/mst/settings-part', { method: 'POST', headers: init.headers, body: JSON.stringify({ part }) });
                if (r.ok) {
                    s.ctx.log.info(`settings: sent only ${part}`);
                    return r;
                }
                if (r.status === 404) s.partBroken = true; // no plugin, or an old one: stop asking
            } catch { /* fall through to the normal request */ }
            return original.call(this, input, init);
        }

        // 7. the chat file as it is
        const route = s.ctx.options.fastChat !== false && !s.chatBroken ? fastChatRoute(input, init) : null;
        if (route) {
            try {
                const r = await original.call(this, route, { method: 'POST', headers: init.headers, body: init.body, signal: init.signal });
                const lines = Number(r.headers.get('X-MST-Lines'));
                if (r.ok && lines > 0) {
                    const text = await r.text();
                    const data = JSON.parse(text);
                    if (Array.isArray(data) && data.length === lines && data.every((x) => x && typeof x === 'object')) {
                        const out = new Response(text, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
                        out.json = async () => data; // already read once
                        return out;
                    }
                    s.ctx.log.warn('fast chat read: answer did not match, asking SillyTavern');
                } else if (r.status === 404) s.chatBroken = true; // no plugin, or an old one
            } catch (e) {
                if (e?.name === 'AbortError') throw e;
            }
            return original.call(this, input, init);
        }

        // 5. the remembered version answer
        if (s.ctx.options.versionMemo !== false && isVersionGet(input, init)) {
            const fresh = s.versionFresh || (s.versionFresh = original.call(this, '/version').then(async (r) => {
                if (r.ok) {
                    const text = await r.clone().text();
                    try { JSON.parse(text); localStorage.setItem(VERSION_KEY, text); } catch { /* not kept */ }
                }
                return r;
            }));
            const kept = localStorage.getItem(VERSION_KEY);
            if (kept) return new Response(kept, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
            return (await fresh).clone();
        }

        // 1. shared GETs
        let key = null;
        try {
            key = s.ctx.options.dedupe ? plainGet(input, init) : null;
        } catch {
            key = null;
        }
        if (key) {
            let pending = s.inflight.get(key);
            if (!pending) {
                pending = original.call(this, input, init);
                s.inflight.set(key, pending);
                const forget = () => s?.inflight.delete(key);
                pending.then(forget, forget);
                const response = await pending;
                return response.clone();
            }
            s.ctx.log.info(`shared a download: ${key.split('|')[1]}`);
            return (await pending).clone();
        }

        // 2. compressed chat saves
        if (s.ctx.options.gzipSave && !s.gzipBroken && typeof init?.body === 'string' && init.body.length >= MIN_GZIP_BYTES
            && typeof CompressionStream === 'function' && (init.method ?? 'GET').toUpperCase() === 'POST') {
            let url;
            try {
                url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href);
            } catch {
                url = null;
            }
            const headers = new Headers(init.headers);
            if (url && SAVE_PATHS.has(url.pathname) && !headers.has('Content-Encoding')
                && (s.ctx.options.gzipLocal || !isPrivateHost(url.hostname))) {
                const blob = await gzip(init.body);
                headers.set('Content-Encoding', 'gzip');
                if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
                const response = await original.call(this, input, { ...init, headers, body: blob });
                if (response.status === 415 || response.status === 400) {
                    // 400 can also be a real refusal (integrity); sending plain once more settles it.
                    const plain = await original.call(this, input, init);
                    if (plain.ok) {
                        s.gzipBroken = true;
                        s.ctx.log.warn(`server refused a compressed save (${response.status}); compression off until reload`);
                    }
                    return plain;
                }
                s.saved += init.body.length - blob.size;
                s.ctx.log.info(`chat save ${Math.round(init.body.length / 1024)} KB → ${Math.round(blob.size / 1024)} KB`);
                return response;
            }
        }

        return original.call(this, input, init);
    };
}

function isTranslateListener(fn) {
    if (typeof fn !== 'function') return false;
    const src = Function.prototype.toString.call(fn);
    return src.includes('shouldTranslateFunction') && src.includes('translateFunction(');
}

function translateIdle(messageId) {
    const c = s.ctx.st();
    if (String(c.extensionSettings?.translate?.auto_mode ?? '').toLowerCase() !== 'none') return false;
    const m = c.chat?.[Number(messageId)];
    return !!m && !m.extra?.display_text;
}

/** Find the Translate extension's message update listener and put a guard around it. */
function guardTranslate(tries = 0) {
    if (!s || s.translateGuarded) return;
    const c = s.ctx.st();
    const list = c.eventSource?.events?.[c.eventTypes?.MESSAGE_UPDATED];
    const i = Array.isArray(list) ? list.findIndex(isTranslateListener) : -1;
    if (i === -1) {
        // the built-in extension may still be loading; give up after half a minute (not installed / turned off)
        if (tries < 15) setTimeout(() => guardTranslate(tries + 1), 2000);
        return;
    }
    s.translateGuarded = true;
    s.ctx.wrap(list, String(i), (original) => function (messageId, ...rest) {
        if (s?.ctx.options.translateIdle !== false && translateIdle(messageId)) return Promise.resolve();
        return original.call(this, messageId, ...rest);
    }, 'Translate: MESSAGE_UPDATED');
}

/** Bring the plugin's "no gzip to this phone" in line with the option (plugin 0.1.7+ only). */
async function syncPlainLocal() {
    if (!s) return;
    const want = s.ctx.options.localPlain !== false;
    const { pluginInfo } = await import('../../core/plugin.js');
    const info = await pluginInfo();
    if (!info || typeof info.plainLocal !== 'boolean' || info.plainLocal === want) return;
    try {
        const r = await fetch('/api/plugins/mst/plain-local', { method: 'POST', headers: s.ctx.st().getRequestHeaders(), body: JSON.stringify({ on: want }) });
        if (r.ok) { info.plainLocal = want; s.ctx.log.info(`plugin: no gzip to this phone ${want ? 'on' : 'off'}`); }
    } catch { /* plugin gone */ }
}

export async function enable(ctx) {
    s = { ctx, inflight: new Map(), gzipBroken: false, partBroken: false, chatBroken: false, saved: 0, translateGuarded: false };
    ctx.wrap(window, 'fetch', makeFetch, 'window.fetch');
    guardTranslate();
    setTimeout(() => syncPlainLocal().catch(() => {}), 3000); // not in the way of the start
}

export async function disable() {
    s = null;
}

export function onOptionChange() {
    // Options are read on every request; the plugin's switch is told here.
    syncPlainLocal().catch(() => {});
}
