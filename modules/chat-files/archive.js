// Chat archive: copies of chats kept in user files before they are deleted or
// shrunk by a save, so they can be put back.
//
// One entry = one chat copy:
//   { id, at, until, scope: { avatar, name } | { group, name }, file, count, why, path }
//   why: 'delete' (the chat file was deleted), 'shrink' (a save dropped messages
//   this tab had), 'lost' (a save dropped most of the messages).
// The copy file holds { scope, file, chat } (chat = the header + messages), the
// same as breeze's, so breeze's archive can be listed and restored here too.

export const KEEP_CHOICES = [0, 1, 3, 7, 14, 30];
const DAY = 86400000;
// a chat that keeps losing messages (deleting, regenerating) gets at most one
// copy in this time; the copy from the start of it is kept
export const SHRINK_GAP = 10 * 60000;

let ctx = null;
export const st = () => SillyTavern.getContext();

export function init(c) {
    ctx = c;
}
export function done() {
    ctx = null;
}

export function D() {
    const d = ctx.data();
    if (!Array.isArray(d.trash)) d.trash = [];
    if (!d.starts || typeof d.starts !== 'object') d.starts = {};
    if (!d.lastCopy || typeof d.lastCopy !== 'object') d.lastCopy = {};
    return d;
}
export const save = () => ctx?.saveData();

export function keepDays() {
    const v = Number(ctx?.options.keepDays);
    return KEEP_CHOICES.includes(v) ? v : 7;
}
export const keepsMine = () => (ctx?.options.keepScope ?? 'all') !== 'lost';

/** Bare fetch that skips our own wrap (set by index.js). */
let rawFetch = (...a) => fetch(...a);
export function setRawFetch(fn) {
    rawFetch = fn;
}
export async function post(url, body) {
    const res = await rawFetch.call(window, url, { method: 'POST', headers: st().getRequestHeaders(), body: JSON.stringify(body) });
    return res;
}

export const scopeKey = (s) => (s?.group ? `g:${s.group}` : `c:${s?.avatar}`);
export const chatKey = (s, file) => `${scopeKey(s)}|${file}`;

/** What the chat files window shows right now: a character or a group. */
export function scopeNow() {
    const c = st();
    if (c.groupId) return { group: String(c.groupId), name: c.groups?.find((g) => g.id == c.groupId)?.name || '' };
    const ch = c.characters?.[c.characterId];
    return ch ? { avatar: ch.avatar, name: ch.name } : null;
}
export function charScope(avatar, name) {
    if (!avatar) return null;
    return { avatar, name: name || st().characters?.find((c) => c.avatar === avatar)?.name || '' };
}
export function groupScope(id) {
    const g = st().groups?.find((x) => x.chats?.includes(id));
    return g ? { group: String(g.id), name: g.name || '' } : null;
}

/** Read a chat file from the server ([header, ...messages]). */
async function fetchChat(s, file) {
    const res = s.group
        ? await post('/api/chats/group/get', { id: file })
        : await post('/api/chats/get', { ch_name: s.name, file_name: file, avatar_url: s.avatar });
    if (!res.ok) throw new Error(`채팅을 못 읽었어요 (${res.status})`);
    return res;
}
export async function readChat(s, file) {
    const data = await (await fetchChat(s, file)).json();
    return Array.isArray(data) ? data : [];
}

/** The browser does this outside the page's own thread: a long chat is 17MB. */
const b64 = (parts) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).slice(String(reader.result).indexOf(',') + 1));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob(parts));
});
const fileUrl = (path) => `/${String(path).replace(/^\/+/, '')}`;

/**
 * Put a copy of the chat as it is on the server into the archive.
 * Returns true when kept, false when there was nothing to keep. Throws when it failed.
 * count = how many messages it has, when known (else the text is read through to count them).
 */
export async function keepCopy(s, file, why, count = 0) {
    const days = keepDays();
    if (!days || !s || !file) return false;
    const text = (await (await fetchChat(s, file)).text()).trim();
    if (!text.startsWith('[')) return false; // no such chat
    if (!text.endsWith(']')) throw new Error('채팅을 끝까지 못 읽었어요');
    if (!count || text.length < 5000) count = JSON.parse(text).length - 1;
    if (count < 1) return false; // only the header: an empty chat
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const name = `mst-chat-trash-${id}.json`;
    const res = await post('/api/files/upload', { name, data: await b64([`${JSON.stringify({ scope: s, file }).slice(0, -1)},"chat":`, text, '}']) });
    if (!res.ok) throw new Error(`보관하지 못했어요 (${res.status})`);
    const out = await res.json().catch(() => ({}));
    const at = Date.now();
    const d = D();
    d.trash.push({ id, at, until: at + days * DAY, scope: s, file, count, why, path: out.path || `user/files/${name}` });
    if (why !== 'delete') d.lastCopy[chatKey(s, file)] = at;
    save();
    emit();
    return true;
}

/** A shrink copy for this chat was made a short while ago. */
export function copiedLately(s, file) {
    const t = D().lastCopy[chatKey(s, file)];
    return typeof t === 'number' && Date.now() - t < SHRINK_GAP;
}

export function list() {
    return D().trash.slice().sort((a, b) => b.at - a.at);
}
export const daysLeft = (t) => Math.max(0, Math.ceil((t.until - Date.now()) / DAY));

async function dropFile(t) {
    try {
        await post('/api/files/delete', { path: String(t.path).replace(/^\/+/, '') });
    } catch {
        // the file may be gone already
    }
}

/** Remove entries (and their files). ids = null: all. */
export async function purge(ids = null) {
    const d = D();
    const go = d.trash.filter((t) => !ids || ids.includes(t.id));
    for (const t of go) await dropFile(t);
    d.trash = d.trash.filter((t) => !go.includes(t));
    save();
    emit();
    return go.length;
}

/** Entries past their time are removed with their files. */
export async function purgeOld() {
    const now = Date.now();
    const old = D().trash.filter((t) => t.until < now).map((t) => t.id);
    if (old.length) await purge(old);
    // forget old shrink marks
    const d = D();
    for (const [k, v] of Object.entries(d.lastCopy)) if (now - v > SHRINK_GAP) delete d.lastCopy[k];
}

/** Chat names the scope has now. */
async function namesOf(s) {
    if (s.group) return new Set(st().groups?.find((g) => g.id == s.group)?.chats ?? []);
    const res = await post('/api/chats/search', { query: '', avatar_url: s.avatar, group_id: null });
    const rows = res.ok ? await res.json() : [];
    return new Set(rows.map((r) => String(r.file_name).replace(/\.jsonl$/, '')));
}

/** Put a chat back. Returns the name it got. */
export async function restore(id) {
    const d = D();
    const t = d.trash.find((x) => x.id === id);
    if (!t) throw new Error('보관함에 없어요');
    const s = t.scope;
    const c = st();
    const group = s.group ? c.groups?.find((g) => g.id == s.group) : null;
    if (s.group ? !group : !c.characters?.some((x) => x.avatar === s.avatar)) {
        throw new Error(`${s.name || '그 캐릭터'}이(가) 지금 없어서 되돌릴 수 없어요`);
    }
    const res = await rawFetch.call(window, fileUrl(t.path), { cache: 'no-store' });
    if (!res.ok) throw new Error(`보관 파일이 없어요 (${res.status})`);
    const { chat } = await res.json();
    if (!Array.isArray(chat)) throw new Error('보관 파일이 망가졌어요');
    const taken = await namesOf(s);
    let name = t.file;
    while (taken.has(name)) name += ' (되돌림)';
    const saved = s.group
        ? await post('/api/chats/group/save', { id: name, chat, force: true })
        : await post('/api/chats/save', { ch_name: s.name, file_name: name, chat, avatar_url: s.avatar, force: true });
    if (!saved.ok) throw new Error(`저장하지 못했어요 (${saved.status})`);
    if (group && !group.chats.includes(name)) {
        group.chats.push(name);
        await post('/api/groups/edit', group);
    }
    await dropFile(t);
    d.trash = d.trash.filter((x) => x !== t);
    save();
    emit();
    return name;
}

/** Copy breeze's archive list once (the files stay where they are; breeze's list is only read). */
export function importBreeze() {
    const d = D();
    if (d.imported) return 0;
    d.imported = true;
    const src = st().extensionSettings?.breeze?.options?.chat_file_list?.trash;
    let n = 0;
    if (Array.isArray(src)) {
        for (const b of src) {
            if (!b || !Array.isArray(b.items)) continue;
            const until = b.until ?? (b.at ?? Date.now()) + 7 * DAY;
            b.items.forEach((it, i) => {
                if (!it?.store || !it.file) return;
                const id = `bz${b.id ?? b.at ?? Date.now()}-${i}`;
                if (d.trash.some((t) => t.id === id)) return;
                d.trash.push({ id, at: b.at ?? b.id ?? Date.now(), until, scope: b.scope, file: it.file, count: Number(it.count) || 0, why: it.why || 'delete', path: `user/files/${it.store}`, from: 'breeze' });
                n++;
            });
        }
    }
    save();
    return n;
}

// --- change listeners (the window redraws its archive count)

const listeners = new Set();
export function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
function emit() {
    for (const fn of listeners) {
        try {
            fn();
        } catch (error) {
            console.error('[MyStTheme] chat-files listener', error);
        }
    }
}
