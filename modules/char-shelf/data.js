// Character list window: what it reads from SillyTavern, and the things it
// hands back. The window only draws; opening a chat, favorites and tags are
// done the way SillyTavern does them, so its own list shows the same.

import { searchText, searchHit } from '../../core/search.js';

let ctx = null;

export function init(c) {
    ctx = c;
}

export function done() {
    ctx = null;
}

const st = () => ctx.st();

// --- module data

const LAYOUTS = ['shelf', 'list', 'grid'];
export const SORTS = [
    { id: 'name', label: '가나다순', icon: 'fa-arrow-down-a-z' },
    { id: 'name-desc', label: '가나다 거꾸로', icon: 'fa-arrow-down-z-a' },
    { id: 'recent', label: '최근 대화순', icon: 'fa-clock-rotate-left' },
    { id: 'chats', label: '대화 많은 순', icon: 'fa-comments' },
    { id: 'new', label: '새로 만든 순', icon: 'fa-wand-magic-sparkles' },
    { id: 'old', label: '오래된 순', icon: 'fa-hourglass-start' },
];

/** Module data, repaired. */
export function D() {
    const d = ctx.data();
    if (!LAYOUTS.includes(d.layout)) d.layout = 'shelf';
    if (!SORTS.some((x) => x.id === d.sort)) d.sort = 'name';
    if (!d.place || typeof d.place !== 'object') d.place = {};
    return d;
}

export const save = () => ctx.saveData();

/** Take breeze's window place and last view once, reading only. */
export function importBreeze() {
    const d = D();
    if (d.imported) return false;
    d.imported = true;
    const b = ctx.st().extensionSettings?.breeze?.options?.character_shelf;
    let took = false;
    if (b && typeof b === 'object') {
        if (LAYOUTS.includes(b.layout)) {
            d.layout = b.layout;
            took = true;
        }
        for (const k of ['wide', 'narrow']) {
            const p = b.place?.[k];
            if (p && typeof p === 'object' && !d.place[k]) {
                d.place[k] = Object.fromEntries(['x', 'y', 'w', 'h'].filter((n) => Number.isFinite(p[n])).map((n) => [n, p[n]]));
                took = true;
            }
        }
    }
    save();
    return took;
}

// --- entries

const thumb = (avatar) => (avatar && avatar !== 'none' ? st().getThumbnailUrl('avatar', avatar) : '');
const when = (v) => {
    const n = typeof v === 'number' ? v : Date.parse(v ?? '');
    return Number.isFinite(n) ? n : 0;
};

/** Characters and groups in one shape. */
export function entries() {
    const c = st();
    const out = [];
    (c.characters ?? []).forEach((ch, idx) => {
        if (!ch) return;
        out.push({
            key: `c:${ch.avatar}`,
            kind: 'char',
            idx,
            tagKey: ch.avatar,
            name: String(ch.name ?? ''),
            img: thumb(ch.avatar),
            fav: !!(ch.fav === true || ch.fav === 'true' || ch.data?.extensions?.fav),
            last: when(ch.date_last_chat),
            size: Number(ch.chat_size) || 0,
            created: when(ch.create_date ?? ch.date_added),
        });
    });
    for (const g of c.groups ?? []) {
        if (!g) continue;
        const members = (g.members ?? []).slice(0, 4).map((a) => thumb(a)).filter(Boolean);
        out.push({
            key: `g:${g.id}`,
            kind: 'group',
            id: g.id,
            tagKey: g.id,
            name: String(g.name ?? ''),
            img: g.avatar_url && g.avatar_url !== 'none' ? g.avatar_url : '',
            imgs: members,
            fav: !!g.fav,
            last: when(g.date_last_chat),
            size: Number(g.chat_size) || 0,
            created: when(g.create_date),
        });
    }
    return out;
}

/** Is this entry the chat that is open now? */
export function isCurrent(e) {
    const c = st();
    if (e.kind === 'group') return c.groupId === e.id;
    return !c.groupId && c.characterId !== undefined && String(c.characterId) === String(e.idx);
}

// --- tags and folders

export function tagsOf(e) {
    const ids = st().tagMap?.[e.tagKey] ?? [];
    return Array.isArray(ids) ? ids : [];
}

export function allTags() {
    const list = (st().tags ?? []).filter((t) => t && t.id && t.name);
    return list.slice().sort((a, b) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || String(a.name).localeCompare(String(b.name)));
}

/** "Tags as folders" is SillyTavern's own setting. */
export const foldersOn = () => !!st().powerUserSettings?.bogus_folders;

export function folders() {
    if (!foldersOn()) return [];
    return allTags().filter((t) => t.folder_type === 'OPEN' || t.folder_type === 'CLOSED');
}

export function membersOf(tagId, list) {
    return list.filter((e) => tagsOf(e).includes(tagId));
}

// --- sorting and filtering

const byName = (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true, sensitivity: 'base' });

export function sortList(list, sort) {
    const out = list.slice();
    const cmp = {
        name: byName,
        'name-desc': (a, b) => byName(b, a),
        recent: (a, b) => b.last - a.last || byName(a, b),
        chats: (a, b) => b.size - a.size || byName(a, b),
        new: (a, b) => b.created - a.created || byName(a, b),
        old: (a, b) => a.created - b.created || byName(a, b),
    }[sort] ?? byName;
    return out.sort(cmp);
}

const searchCache = new Map();
function textOf(name) {
    let t = searchCache.get(name);
    if (t === undefined) {
        t = searchText(name);
        if (searchCache.size > 4000) searchCache.clear();
        searchCache.set(name, t);
    }
    return t;
}

export const matches = (name, query) => searchHit(textOf(name), searchText(query));

/**
 * What the list and grid show: folders first (when there are folders and
 * nothing narrows the list), then entries. Members of a closed folder show
 * only inside it, like SillyTavern's list.
 * @param {{query: string, fav: boolean, groups: boolean, onlyFolders: boolean, tagState: Record<string, 'on'|'out'>, sort: string, folder: string|null}} f
 */
export function view(f) {
    const all = entries();
    const tagState = f.tagState ?? {};
    const onTags = Object.keys(tagState).filter((k) => tagState[k] === 'on');
    const outTags = Object.keys(tagState).filter((k) => tagState[k] === 'out');
    const narrowed = !!(f.query || f.fav || f.groups || onTags.length || outTags.length);
    const fl = folders();
    let list = all;
    if (f.folder) list = membersOf(f.folder, list);
    if (f.query) list = list.filter((e) => matches(e.name, f.query));
    if (f.fav) list = list.filter((e) => e.fav);
    if (f.groups) list = list.filter((e) => e.kind === 'group');
    if (onTags.length) list = list.filter((e) => onTags.every((t) => tagsOf(e).includes(t)));
    if (outTags.length) list = list.filter((e) => !outTags.some((t) => tagsOf(e).includes(t)));
    let shownFolders = [];
    if (!f.folder && fl.length) {
        if (f.onlyFolders) {
            shownFolders = fl.filter((t) => !f.query || matches(t.name, f.query));
            list = [];
        } else if (!narrowed) {
            const closed = new Set(fl.filter((t) => t.folder_type === 'CLOSED').map((t) => t.id));
            list = list.filter((e) => !tagsOf(e).some((t) => closed.has(t)));
            // a folder with nothing to show stays hidden, like SillyTavern's list
            shownFolders = fl.filter((t) => membersOf(t.id, all).length);
        } else if (f.query) {
            shownFolders = fl.filter((t) => matches(t.name, f.query));
        }
    }
    return {
        folders: shownFolders.map((t) => ({ tag: t, members: membersOf(t.id, all) })),
        items: sortList(list, f.sort),
        total: all.length,
    };
}

const SHELF_ROW = 12;

/** The shelf: favorite faces, folders, and three rows to slide through. */
export function shelf() {
    const all = entries();
    const favs = sortList(all.filter((e) => e.fav), 'name');
    const talked = all.filter((e) => e.last > 0);
    const recent = sortList(talked, 'recent').slice(0, SHELF_ROW);
    const most = sortList(all.filter((e) => e.size > 0), 'chats').slice(0, SHELF_ROW);
    // the oldest end of the same list, minus what the first row already has
    const inRecent = new Set(recent.map((e) => e.key));
    const quiet = sortList(talked, 'recent').reverse().filter((e) => !inRecent.has(e.key)).slice(0, SHELF_ROW);
    const fl = folders().map((t) => ({ tag: t, members: membersOf(t.id, all) })).filter((x) => x.members.length);
    const rows = [];
    if (recent.length) rows.push({ id: 'recent', title: '최근에 이야기한', items: recent });
    if (most.length) rows.push({ id: 'most', title: '자주 이야기한', items: most });
    if (quiet.length) rows.push({ id: 'quiet', title: '한동안 안 본', items: quiet });
    const fresh = sortList(all.filter((e) => !e.last), 'new').slice(0, SHELF_ROW);
    if (fresh.length) rows.push({ id: 'fresh', title: '아직 이야기 안 한', items: fresh });
    return { favs, folders: fl, rows, total: all.length };
}

// --- time words

export function ago(ms) {
    if (!ms) return '대화 없음';
    const days = Math.floor((startOfDay(Date.now()) - startOfDay(ms)) / 86400000);
    if (days <= 0) return '오늘';
    if (days === 1) return '어제';
    if (days < 30) return `${days}일 전`;
    if (days < 365) return `${Math.floor(days / 30)}달 전`;
    return `${Math.floor(days / 365)}년 전`;
}

function startOfDay(ms) {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}

// --- doing things

/** Open the chat, the way SillyTavern's own list does. */
export async function openEntry(e) {
    if (isCurrent(e)) return;
    if (e.kind === 'char') {
        await st().selectCharacterById(String(e.idx));
        return;
    }
    // SillyTavern opens a group from a click on any .group_select (document handler)
    const el = document.createElement('div');
    el.className = 'group_select';
    el.dataset.grid = e.id;
    el.hidden = true;
    document.body.append(el);
    try {
        el.click();
    } finally {
        el.remove();
    }
}

async function post(url, body) {
    const res = await fetch(url, { method: 'POST', headers: st().getRequestHeaders(), body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`${url} ${res.status}`);
    return res;
}

/** Toggle a favorite, saved the way SillyTavern's own favorite menu does. */
export async function toggleFav(e) {
    const c = st();
    const next = !e.fav;
    if (e.kind === 'char') {
        const ch = c.characters[e.idx];
        if (!ch) return;
        await post('/api/characters/merge-attributes', { name: ch.name, avatar: ch.avatar, fav: next, data: { extensions: { fav: next } } });
        ch.fav = next;
        if (ch.data) {
            ch.data.extensions = ch.data.extensions ?? {};
            ch.data.extensions.fav = next;
        }
    } else {
        const g = c.groups.find((x) => x.id === e.id);
        if (!g) return;
        g.fav = next;
        try {
            await post('/api/groups/edit', g);
        } catch (err) {
            g.fav = !next;
            throw err;
        }
    }
    e.fav = next;
    redrawStList();
}

/** SillyTavern's list redraws itself on an input event in its search bar. */
export function redrawStList() {
    const bar = document.getElementById('character_search_bar');
    if (bar) bar.dispatchEvent(new Event('input', { bubbles: true }));
}

// --- info, copies, deleting

export const byKey = (key) => entries().find((e) => e.key === key) ?? null;

/** Card details for the info screen (loads a lazily loaded card first). */
export async function details(e) {
    const c = st();
    if (e.kind === 'group') {
        const g = c.groups.find((x) => x.id === e.id);
        const all = entries();
        const members = (g?.members ?? []).map((a) => all.find((x) => x.kind === 'char' && x.tagKey === a)).filter(Boolean);
        return { members, chats: g?.chats?.length ?? 0 };
    }
    try {
        await c.unshallowCharacter?.(e.idx);
    } catch { /* the short card is enough */ }
    const ch = c.characters[e.idx];
    return {
        creator: ch?.data?.creator ?? '',
        version: ch?.data?.character_version ?? '',
        notes: ch?.data?.creator_notes || ch?.creatorcomment || '',
        big: ch?.avatar && ch.avatar !== 'none' ? `/characters/${encodeURIComponent(ch.avatar)}` : '',
        chats: null,
    };
}

/** Number of chat files (names only, so the server does not read them). */
export async function chatCount(e) {
    if (e.kind !== 'char') return null;
    try {
        const res = await post('/api/characters/chats', { avatar_url: e.tagKey, simple: true });
        const list = await res.json();
        return Array.isArray(list) ? list.length : 0;
    } catch {
        return null;
    }
}

export async function duplicate(list) {
    let n = 0;
    for (const e of list) {
        if (e.kind !== 'char') continue;
        await post('/api/characters/duplicate', { avatar_url: e.tagKey });
        n++;
    }
    if (n) await st().getCharacters();
    return n;
}

/**
 * Delete characters that are not the open chat (SillyTavern's own delete
 * closes the open chat; this keeps it). Their tags go with them.
 */
export async function deleteChars(list, withChats) {
    const c = st();
    let n = 0;
    for (const e of list) {
        if (e.kind !== 'char' || isCurrent(e)) continue;
        await post('/api/characters/delete', { avatar_url: e.tagKey, delete_chats: !!withChats });
        delete c.tagMap[e.tagKey];
        n++;
    }
    if (n) {
        c.saveSettingsDebounced();
        await c.getCharacters();
    }
    return n;
}

/** Favorite on (or off, when all already are) for many. */
export async function favMany(list) {
    const on = !list.every((e) => e.fav);
    for (const e of list) if (e.fav !== on) await toggleFav(e);
    return on;
}
