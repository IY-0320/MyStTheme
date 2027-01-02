// A single owner for the chat/swipe records and the generation listener.
import { takeTurns } from './draw-scenebook.js';
import { buildPortrait, cannotDraw, drawPicture } from './nai.js';

const TAG_RE = /\{\{img::\s*([^}]+?)\s*\}\}/gi;
const norm = (s) => String(s ?? '').toLowerCase().replace(/\.(png|webp|gif|jpe?g|avif|bmp)$/i, '').replace(/[\s_\-.]/g, '');
function fileOf(path) {
    try {
        return decodeURIComponent(String(path).split('?')[0].split('/').pop());
    } catch {
        return String(path).split('?')[0].split('/').pop();
    }
}

/** Still the same reply: what is added at its end meanwhile (a hidden line, a continued answer) does not count. */
const sameReply = (a, b) => typeof a === 'string' && typeof b === 'string' && a.slice(0, 60).trim() === b.slice(0, 60).trim();

export function startPortrait(ctx, side, { changed, busy, ratio }) {
    const st = () => ctx.st();
    const ev = st().eventTypes;
    function speaker() {
        const c = st();
        if (c.groupId) {
            for (let i = c.chat.length - 1; i >= 0; i--) {
                const m = c.chat[i];
                if (!m || m.is_user || m.is_system) continue;
                const ch = c.characters.find(x => x.avatar === m.original_avatar) ?? c.characters.find(x => x.name === m.name);
                if (ch) return { ch, msg: m, id: i };
            }
            const group = c.groups?.find(g => g.id === c.groupId);
            const first = group?.members?.[0];
            const ch = c.characters.find(x => x.avatar === first);
            return ch ? { ch, msg: null, id: -1 } : null;
        }
        const ch = c.characters?.[c.characterId];
        if (!ch) return null;
        let msg = null;
        let id = -1;
        for (let i = c.chat.length - 1; i >= 0; i--) {
            const m = c.chat[i];
            if (m && !m.is_user && !m.is_system) {
                msg = m;
                id = i;
                break;
            }
        }
        return { ch, msg, id };
    }

    /** Sprite folder: Character Assets link / preset, then SillyTavern's expression override, then the name. */
    function spriteFolder(ch) {
        const es = st().extensionSettings;
        const ca = es['character-assets']?.characterAssets?.[ch.name];
        if (ca) {
            const base = String(ca.linkedCharacter || '').trim() || ch.name;
            return ca.activeAssetPreset ? `${base}/${ca.activeAssetPreset}` : base;
        }
        const avatarName = String(ch.avatar || '').replace(/\.[^/.]+$/, '');
        const override = es.expressionOverrides?.find?.(e => e.name === avatarName);
        return override?.path || ch.name;
    }

    const spriteCache = new Map();
    async function sprites(folder) {
        if (spriteCache.has(folder)) return spriteCache.get(folder);
        const job = fetch(`/api/sprites/get?name=${encodeURIComponent(folder)}`, { cache: 'no-cache' })
            .then(r => (r.ok ? r.json() : []))
            .then(list => (Array.isArray(list) ? list : []))
            .catch(() => []);
        spriteCache.set(folder, job);
        return job;
    }

    function lastTag(msg) {
        if (!msg?.mes) return null;
        let last = null;
        for (const m of String(msg.mes).matchAll(TAG_RE)) last = m[1];
        return last;
    }

    function matchSprite(list, tag) {
        const want = norm(tag);
        if (!want) return null;
        const named = list.map(s => ({ s, n: norm(fileOf(s.path)) }));
        return (named.find(x => x.n === want)
            ?? list.map(s => ({ s, n: norm(s.label) })).find(x => x.n === want)
            ?? named.find(x => x.n.startsWith(want) && /^\d*$/.test(x.n.slice(want.length)))
        )?.s ?? null;
    }

    const cardUrl = (ch) => `/characters/${encodeURIComponent(ch.avatar)}`;
    const thumbUrl = (ch) => st().getThumbnailUrl?.('avatar', ch.avatar) ?? cardUrl(ch);

    function galleryFolder(ch) {
        return st().extensionSettings.gallery?.folders?.[ch.avatar] ?? ch.name;
    }

    async function sanitized(name) {
        try {
            const r = await fetch('/api/files/sanitize-filename', { method: 'POST', headers: st().getRequestHeaders(), body: JSON.stringify({ fileName: name }) });
            if (r.ok) return (await r.json()).fileName || name;
        } catch { /* use the name as is */ }
        return name;
    }

    async function galleryItems(ch) {
        const folder = galleryFolder(ch);
        try {
            const r = await fetch('/api/images/list', {
                method: 'POST',
                headers: st().getRequestHeaders(),
                body: JSON.stringify({ folder, type: 0b011, sortField: 'date', sortOrder: 'desc' }),
            });
            const files = r.ok ? await r.json() : [];
            const safe = await sanitized(folder);
            return (Array.isArray(files) ? files : []).map(f => ({ file: f, url: `user/images/${encodeURIComponent(safe)}/${encodeURIComponent(f)}` }));
        } catch {
            return [];
        }
    }

    function pickedUrl(ch) {
        const p = side.pick[ch.avatar];
        if (p?.src === 'gallery' && p.url) return p.url;
        return cardUrl(ch);
    }

    const fitOf = (url) => ({ x: 50, y: 15, z: 1, ...(side.fit[url] || {}) });
    function applyFit(el, url) {
        if (!el) return;
        const f = fitOf(url);
        el.style.objectPosition = `${f.x}% ${f.y}%`;
        el.style.transformOrigin = `${f.x}% ${f.y}%`;
        el.style.transform = f.z > 1 ? `scale(${f.z})` : '';
    }


    function at(id, c = st()) {
        const msg = c.chat?.[id];
        if (!msg || msg.is_system || msg.is_user) return null;
        const ch = characterOf(c, msg);
        return ch ? { ch, msg, id } : null;
    }

    async function resolve({ ch, msg }, fallback = true) {
        const url = msg?.extra?.mst_portrait?.url;
        if (url) return url;
        const tag = side.followTags && lastTag(msg);
        if (tag) {
            const hit = matchSprite(await sprites(spriteFolder(ch)), tag);
            if (hit) return hit.path;
        }
        return fallback ? pickedUrl(ch) : null;
    }

    async function dropNai(msg, save = true) {
        if (!msg?.extra?.mst_portrait || !st().chat.includes(msg)) return;
        delete msg.extra.mst_portrait;
        const info = msg.swipe_info?.[msg.swipe_id ?? 0];
        if (info?.extra) delete info.extra.mst_portrait;
        if (save) await st().saveChat?.();
    }

    let drawing = null;
    let pending = null;
    let warned = false;
    const stop = () => {
        pending = null;
        drawing?.abort();
    };
    let disposed = false;
    ctx.on(ev.CHAT_CHANGED, () => { spriteCache.clear(); stop(); });
    ctx.cleanup(() => { disposed = true; stop(); });

    /* ---------- NovelAI picture ---------- */

    if (globalThis.window) takeTurns(ctx);

    function characterOf(c, msg) {
        if (c.groupId) return c.characters.find(x => x.avatar === msg.original_avatar) ?? c.characters.find(x => x.name === msg.name) ?? null;
        return c.characters?.[c.characterId] ?? null;
    }

    async function draw(id, manual) {
        if (disposed) return;
        const c = st();
        const who = at(id, c);
        if (!who) return;
        const { msg, ch } = who;
        const why = cannotDraw(c);
        if (why) {
            if (manual || !warned) toastr.info(why, 'MST NAI 그림');
            warned = true;
            return;
        }
        const chatId = c.getCurrentChatId?.();
        const swipe = msg.swipe_id ?? 0;
        if (drawing) {
            pending = { id, manual, msg, swipe, chatId };
            return;
        }
        const text = msg.mes;
        const current = () => !disposed && st().getCurrentChatId?.() === chatId && st().chat?.[id] === msg;
        drawing = new AbortController();
        const { signal } = drawing;
        busy(true);
        try {
            const look = side.looks[ch.avatar];
            const p = await buildPortrait(ctx, { ch, msg, looks: side.looks, signal });
            if (signal.aborted || !current() || !sameReply(msg.mes, text) || (msg.swipe_id ?? 0) !== swipe) return;
            if (side.looks[ch.avatar] !== look) ctx.saveData();
            const url = await drawPicture(st(), { ...p, ratio: ratio?.(id), signal, manual, folder: galleryFolder(ch) });
            if (signal.aborted || !current()) return;
            if (!url) throw new Error('그림 주소를 받지 못했어요');
            const now = st();
            if (!sameReply((msg.swipe_id ?? 0) === swipe ? msg.mes : msg.swipes?.[swipe], text)) return;
            const rec = { url, prompt: p.prompt, at: Date.now() };
            const info = Array.isArray(msg.swipe_info) ? msg.swipe_info[swipe] : null;
            if (info) {
                info.extra ??= {};
                info.extra.mst_portrait = rec;
            }
            if ((msg.swipe_id ?? 0) === swipe) {
                msg.extra ??= {};
                msg.extra.mst_portrait = rec;
            }
            await now.saveChat?.();
            if (!disposed) changed();
        } catch (err) {
            if (signal.aborted) return;
            ctx.log.error('NAI picture failed', err);
            // the same answer after every reply until it is installed: said once
            if (err.code === 'NO_PLUGIN' && !manual && warned) return;
            if (err.code === 'NO_PLUGIN') warned = true;
            toastr.warning(String(err?.message ?? err), 'NAI 그림을 못 그렸어요');
        } finally {
            drawing = null;
            if (!disposed) busy(false);
            if (pending) {
                const next = pending;
                pending = null;
                if (!disposed && (next.manual || side.naiAuto) && st().getCurrentChatId?.() === next.chatId
                    && st().chat?.[next.id] === next.msg && (next.msg.swipe_id ?? 0) === next.swipe) draw(next.id, next.manual);
            }
        }
    }

    const SKIP_TYPES = new Set(['quiet', 'impersonate', 'first_message', 'continue', 'appendFinal', 'append', 'extension', 'command']);
    if (ev.MESSAGE_RECEIVED) {
        ctx.on(ev.MESSAGE_RECEIVED, (id, type) => {
            if (SKIP_TYPES.has(type)) return;
            const n = Number(id);
            if (!Number.isInteger(n)) return;
            // On a new swipe ST can copy the previous record into the new extra.
            const msg = st().chat?.[n];
            const rec = msg?.extra?.mst_portrait;
            if (type === 'swipe' && rec && msg.swipe_info?.some((s, i) =>
                i !== msg.swipe_id && s?.extra?.mst_portrait?.url === rec.url)) {
                delete msg.extra.mst_portrait;
                const info = msg.swipe_info[msg.swipe_id];
                if (info?.extra?.mst_portrait?.url === rec.url) delete info.extra.mst_portrait;
            }
            if (side.naiAuto) draw(n, false);
        });
    }

    return { speaker, at, resolve, galleryItems, galleryFolder, sanitized, cardUrl,
        thumbUrl, fitOf, applyFit, dropNai, draw, stop };
}
