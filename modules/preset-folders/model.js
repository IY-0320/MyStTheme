// Preset folders: saved data and SillyTavern's preset list (the screens are
// list.js and detail.js).
//
// Saved data (module data), same shape as breeze's preset folders:
//   view 'mine'|'name', two, folders [{ id, name, parentId, color, memo }],
//   items { folderId: [names] }, favorites [names], notes { name: memo },
//   open { mine: [ids], name: [keys] }, nameFixed { name: key|'' }, nameOrder [keys],
//   nameItems { key: [names] }, nameLabels { key: label }, nameNotes { key: memo },
//   nameColors { key: color }, autoHues { id: color }, seen [names], imported,
//   trash [{ id, name, at, path }], win { [widthBucket]: { x, y, w, h } }
//
// Preset files are changed only through SillyTavern's own endpoints
// (/api/presets/save, /api/presets/delete) and the live list the preset
// manager hands out (getPresetManager('openai').getPresetList()).
// The trash keeps a copy of a preset as a file in the user's files folder
// (/api/files/upload) for TRASH_DAYS days.

import {
    nameView, folderTree, autoGroups, assignColors, emojiColor, searchText, searchHit, sameKey,
} from './logic.js';

export const SELECT_ID = 'settings_preset_openai';
export const FAV = ':fav';
export const LOOSE = '';
export const TRASH_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

let ctx = null;
const listeners = new Set();
const texts = new Map();

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const st = () => ctx.st();
export const select = () => /** @type {HTMLSelectElement | null} */ (document.getElementById(SELECT_ID));

export function init(c) {
    ctx = c;
}
export function done() {
    ctx = null;
    listeners.clear();
    texts.clear();
}

/** The live data object (repaired). */
export function D() {
    const d = ctx.data();
    d.view = d.view === 'name' ? 'name' : 'mine';
    d.two = d.two === true;
    for (const k of ['folders', 'favorites', 'nameOrder', 'seen', 'trash']) if (!Array.isArray(d[k])) d[k] = [];
    for (const k of ['items', 'notes', 'nameFixed', 'nameItems', 'nameLabels', 'nameNotes', 'nameColors', 'autoHues', 'win']) if (!isObj(d[k])) d[k] = {};
    if (!isObj(d.open)) d.open = {};
    for (const k of ['mine', 'name']) if (!Array.isArray(d.open[k])) d.open[k] = [];
    return d;
}

let batching = 0;
let pending = false;
/** Save, then tell the screens. Inside batch() it happens once at the end. */
export function save() {
    if (!ctx) return;
    if (batching) {
        pending = true;
        return;
    }
    ctx.saveData();
    for (const fn of [...listeners]) {
        try {
            fn();
        } catch (error) {
            ctx.log.error('preset folders listener failed', error);
        }
    }
}
export function batch(fn) {
    batching++;
    try {
        return fn();
    } finally {
        batching--;
        if (!batching && pending) {
            pending = false;
            save();
        }
    }
}
export function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

/** Copy breeze's preset folder data and options once. breeze's copy is only read. */
export function importBreeze() {
    const d = ctx.data();
    if (d.imported) return;
    d.imported = true;
    try {
        const o = st().extensionSettings?.breeze?.options?.preset_folders;
        if (isObj(o)) {
            const keys = ['view', 'two', 'folders', 'items', 'favorites', 'notes', 'open', 'nameFixed', 'nameOrder', 'nameItems', 'nameLabels', 'nameNotes', 'nameColors', 'autoHues', 'seen'];
            for (const k of keys) if (o[k] !== undefined) d[k] = structuredClone(o[k]);
            if (typeof o.fold === 'boolean') ctx.setOption('fold', o.fold);
            if (typeof o.noIcon === 'boolean') ctx.setOption('folderIcon', !o.noIcon);
            if (typeof o.noColor === 'boolean') ctx.setOption('folderColor', !o.noColor);
            if (typeof o.quick === 'boolean') ctx.setOption('button', o.quick);
            if (typeof o.icon === 'string') ctx.setOption('icon', o.icon);
        }
    } catch (error) {
        ctx.log.warn('breeze import skipped', error);
    }
    D();
    ctx.saveData();
}

// --- SillyTavern's presets

export const names = () => [...(select()?.options ?? [])].map((o) => o.textContent);
export const current = () => select()?.selectedOptions?.[0]?.textContent ?? '';

export function choose(name) {
    const sel = select();
    const opt = sel && [...sel.options].find((o) => o.textContent === name);
    if (opt && !opt.selected) $(sel).val(opt.value).trigger('change');
}

/** Live preset list of Chat Completion ({ presets, preset_names: { name: index }, settings }). */
function liveList() {
    return st().getPresetManager?.('openai')?.getPresetList?.() ?? null;
}

/** Search: initials and half-typed syllables allowed. */
export function matcher(query) {
    const q = searchText(query);
    return (name) => {
        let t = texts.get(name);
        if (t === undefined) {
            if (texts.size > 3000) texts.clear();
            texts.set(name, (t = searchText(name)));
        }
        return searchHit(t, q);
    };
}
export const forgetTexts = () => texts.clear();

// --- the view

/** { favorites, folders: [{ id, label, depth, parentId, items, own, color, memo }], loose } for presets that exist now */
export function build(view = D().view) {
    const d = D();
    const all = names();
    const present = new Set(all);
    const favorites = d.favorites.filter((n) => present.has(n));
    let folders;
    let loose;
    if (view === 'name') {
        const v = nameView(all, { fixed: d.nameFixed, order: d.nameOrder, itemOrder: d.nameItems, labels: d.nameLabels });
        folders = v.groups.map((g) => ({ id: g.key, label: g.label, depth: 0, parentId: '', items: g.items, own: d.nameColors[g.key] || '', memo: d.nameNotes[g.key] || '' }));
        loose = v.loose;
    } else {
        const tree = folderTree(d.folders);
        const placed = new Set();
        folders = tree.ordered.map((f) => {
            const items = (d.items[f.id] ?? []).filter((n) => present.has(n) && !placed.has(n));
            for (const n of items) placed.add(n);
            return { id: f.id, label: f.name, depth: tree.depth.get(f.id), parentId: tree.parentOf.get(f.id), items, own: f.color || '', memo: f.memo || '' };
        });
        loose = all.filter((n) => !placed.has(n));
    }
    for (const f of folders) {
        f.emoji = emojiColor(f.label);
        f.auto = d.autoHues[f.id] || '';
        f.color = f.own || f.emoji || f.auto;
    }
    return { favorites, folders, loose };
}

export const folderOf = (name, data = build()) => data.folders.find((f) => f.items.includes(name))?.id ?? LOOSE;

/** Give new folders (both views) an automatic color, saved once. */
export function paintNew() {
    if (!names().length) return;
    const d = D();
    let changed = false;
    for (const view of ['mine', 'name']) {
        const list = build(view).folders.map((f) => ({ id: f.id, ownColor: f.own || f.emoji }));
        changed = assignColors(list, d.autoHues) || changed;
    }
    if (changed) ctx.saveData();
}

/** New presets (not seen last time) go to the top of the folder holding most of their family (mine view). */
export function placeNew() {
    const d = D();
    const all = names();
    if (!all.length) return;
    const seen = new Set(d.seen);
    const fresh = d.seen.length ? all.filter((n) => !seen.has(n)) : [];
    let placed = 0;
    if (fresh.length && d.folders.length) {
        const { groups } = autoGroups(all);
        const data = build('mine');
        for (const n of fresh) {
            if (folderOf(n, data)) continue;
            const mates = groups.find((g) => g.items.includes(n))?.items.filter((m) => m !== n) ?? [];
            const count = new Map();
            for (const m of mates) {
                const id = folderOf(m, data);
                if (id) count.set(id, (count.get(id) ?? 0) + 1);
            }
            const best = [...count].sort((a, b) => b[1] - a[1])[0];
            if (!best) continue;
            d.items[best[0]] = [n, ...(d.items[best[0]] ?? []).filter((x) => x !== n)];
            data.folders.find((f) => f.id === best[0])?.items.unshift(n);
            placed++;
        }
    }
    const changed = all.length !== seen.size || all.some((n) => !seen.has(n));
    d.seen = all;
    if (placed || changed) ctx.saveData();
}

/** Folders on the way to a preset. */
export function pathTo(data, name) {
    const out = new Set();
    if (!name || data.favorites.includes(name)) return out;
    const f = data.folders.find((x) => x.items.includes(name));
    if (!f) {
        if (data.loose.includes(name)) out.add(LOOSE);
        return out;
    }
    const byId = new Map(data.folders.map((x) => [x.id, x]));
    for (let cur = f; cur; cur = byId.get(cur.parentId)) out.add(cur.id);
    return out;
}

export function isOpen(id) {
    return D().open[D().view].includes(id);
}
export function setOpen(id, open) {
    const list = D().open[D().view];
    const i = list.indexOf(id);
    if (open && i < 0) list.push(id);
    if (!open && i >= 0) list.splice(i, 1);
    save();
}

// --- favorites, memos

export function toggleFav(name, on = !D().favorites.includes(name)) {
    const d = D();
    d.favorites = d.favorites.filter((n) => n !== name);
    if (on) d.favorites.push(name);
    save();
}
export const noteOf = (name) => D().notes[name] || '';
export function setNote(name, text) {
    if (String(text ?? '').trim()) D().notes[name] = String(text);
    else delete D().notes[name];
    save();
}

// --- moving presets

/** Name view: the key a preset gets from its name alone. */
function autoKeyOf() {
    const key = new Map();
    for (const g of autoGroups(names()).groups) for (const n of g.items) key.set(n, g.key);
    return (n) => key.get(n) ?? LOOSE;
}

/**
 * Move a preset to a folder id, LOOSE or FAV, before `before` (a preset name) or
 * at the start / end. FAV only changes the favorites (the folder stays).
 */
export function movePreset(name, to, before = null, atStart = false, keyOf = null) {
    const d = D();
    const insert = (list) => {
        const rest = list.filter((n) => n !== name);
        const at = before ? rest.indexOf(before) : atStart ? 0 : rest.length;
        rest.splice(at < 0 ? rest.length : at, 0, name);
        return rest;
    };
    if (to === FAV) {
        d.favorites = insert(d.favorites);
        return save();
    }
    const data = build();
    if (d.view === 'name') {
        const from = folderOf(name, data);
        if (to !== from) {
            const auto = (keyOf ?? autoKeyOf())(name);
            if (to === auto) delete d.nameFixed[name];
            else d.nameFixed[name] = to;
        }
        for (const k of Object.keys(d.nameItems)) {
            if (k === to) continue;
            d.nameItems[k] = d.nameItems[k].filter((n) => n !== name);
            if (!d.nameItems[k].length) delete d.nameItems[k];
        }
        if (to !== LOOSE) d.nameItems[to] = insert(data.folders.find((f) => f.id === to)?.items ?? []);
        return save();
    }
    for (const id of Object.keys(d.items)) d.items[id] = d.items[id].filter((n) => n !== name);
    if (to !== LOOSE) {
        const shown = insert(data.folders.find((f) => f.id === to)?.items ?? []);
        // keep the places of presets that are gone for now (in the trash)
        const gone = (d.items[to] ?? []).filter((n) => !shown.includes(n));
        d.items[to] = [...shown, ...gone];
    }
    save();
}

export function movePresets(list, to) {
    const keyOf = D().view === 'name' ? autoKeyOf() : null;
    batch(() => {
        for (const n of list.slice().reverse()) movePreset(n, to, null, true, keyOf);
    });
}

// --- folders

const newId = () => `pf${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function addFolder(name, parentId = '') {
    const f = { id: newId(), name: String(name ?? '').trim() || '새 폴더', parentId };
    D().folders.push(f);
    save();
    return f.id;
}

export function editFolder(id, patch) {
    const d = D();
    if (d.view === 'name') {
        if ('name' in patch) {
            const v = String(patch.name ?? '').trim();
            if (v) d.nameLabels[id] = v;
            else delete d.nameLabels[id];
        }
        if ('memo' in patch) {
            if (String(patch.memo ?? '').trim()) d.nameNotes[id] = patch.memo;
            else delete d.nameNotes[id];
        }
        if ('color' in patch) {
            if (patch.color) d.nameColors[id] = patch.color;
            else delete d.nameColors[id];
        }
        return save();
    }
    const f = d.folders.find((x) => x.id === id);
    if (!f) return;
    if ('name' in patch) f.name = String(patch.name ?? '').trim() || f.name;
    if ('parentId' in patch) {
        const tree = folderTree(d.folders);
        let ok = patch.parentId !== id;
        for (let p = patch.parentId; ok && p; p = tree.parentOf.get(p)) if (p === id) ok = false;
        if (ok) f.parentId = patch.parentId || '';
    }
    if ('color' in patch) {
        if (patch.color) f.color = patch.color;
        else delete f.color;
    }
    if ('memo' in patch) {
        if (String(patch.memo ?? '').trim()) f.memo = patch.memo;
        else delete f.memo;
    }
    save();
}

/** Delete a folder: its presets go loose, its sub folders move up one level. Preset files stay. */
export function removeFolder(id) {
    const d = D();
    const f = d.folders.find((x) => x.id === id);
    if (!f) return;
    for (const c of d.folders) if (c.parentId === id) c.parentId = f.parentId || '';
    d.folders = d.folders.filter((x) => x !== f);
    delete d.items[id];
    delete d.autoHues[id];
    d.open.mine = d.open.mine.filter((x) => x !== id);
    save();
}

/** Move folder `id` before folder `before` (same parent as it), or to the end when before is null. */
export function moveFolder(id, before) {
    if (id === before) return;
    const d = D();
    if (d.view === 'name') {
        const order = build('name').folders.map((f) => f.id).filter((k) => k !== id);
        const at = before ? order.indexOf(before) : order.length;
        order.splice(at < 0 ? order.length : at, 0, id);
        d.nameOrder = order;
        return save();
    }
    const f = d.folders.find((x) => x.id === id);
    const target = before ? d.folders.find((x) => x.id === before) : null;
    if (!f) return;
    if (target) {
        // not under itself
        const tree = folderTree(d.folders);
        for (let p = target.parentId; p; p = tree.parentOf.get(p)) if (p === id) return;
    }
    const list = d.folders.filter((x) => x !== f);
    f.parentId = target ? target.parentId || '' : f.parentId || '';
    list.splice(target ? list.indexOf(target) : list.length, 0, f);
    d.folders = list;
    save();
}

/** Folder before / after another folder row. */
export function moveFolderRel(id, targetId, where) {
    if (where === 'before') return moveFolder(id, targetId);
    const data = build();
    const target = data.folders.find((f) => f.id === targetId);
    if (!target) return;
    const sibs = data.folders.filter((f) => f.parentId === target.parentId && f.id !== id);
    const next = sibs[sibs.indexOf(target) + 1];
    if (next) return moveFolder(id, next.id);
    if (D().view === 'name') return moveFolder(id, null);
    const d = D();
    const f = d.folders.find((x) => x.id === id);
    if (!f) return;
    // not under itself
    const tree = folderTree(d.folders);
    for (let p = target.parentId; p; p = tree.parentOf.get(p)) if (p === id) return;
    f.parentId = target.parentId || '';
    d.folders = [...d.folders.filter((x) => x !== f), f];
    save();
}

/** Loose presets grouped by name into new folders. Returns how many folders were made. */
export function folderizeLoose() {
    const { groups } = autoGroups(build('mine').loose);
    batch(() => {
        for (const g of groups) {
            const id = addFolder(g.label);
            D().items[id] = g.items.slice();
        }
    });
    return groups.length;
}

// --- preset files

function headers() {
    return st().getRequestHeaders();
}

async function post(url, body) {
    const res = await fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`서버가 거절했어요 (${res.status})`);
    const type = res.headers.get('content-type') ?? '';
    return type.includes('json') ? res.json() : res.text();
}

/** Content of a preset by name (a copy). */
function contentOf(name) {
    const live = liveList();
    const i = live?.preset_names?.[name];
    const p = i === undefined ? undefined : live.presets[i];
    return p === undefined ? null : structuredClone(p);
}

function swapName(from, to) {
    const d = D();
    const swap = (list) => list.map((n) => (n === from ? to : n));
    for (const id of Object.keys(d.items)) d.items[id] = swap(d.items[id]);
    for (const k of Object.keys(d.nameItems)) d.nameItems[k] = swap(d.nameItems[k]);
    d.favorites = swap(d.favorites);
    d.seen = swap(d.seen);
    if (from in d.notes) {
        d.notes[to] = d.notes[from];
        delete d.notes[from];
    }
    if (from in d.nameFixed) {
        d.nameFixed[to] = d.nameFixed[from];
        delete d.nameFixed[from];
    }
}

/**
 * Rename presets: save the content under the new name, delete the old file,
 * then fix SillyTavern's live list, the box, connection profiles and our data.
 * Returns [{ from, to, ok, error }].
 */
export async function renamePresets(pairs) {
    const out = [];
    const live = liveList();
    if (!live) throw new Error('프리셋 목록을 읽지 못했어요');
    const { eventSource, eventTypes } = st();
    for (const { from, to } of pairs) {
        if (from === to) continue;
        const content = contentOf(from);
        if (!content) {
            out.push({ from, to, ok: false, error: '그 프리셋을 찾지 못했어요' });
            continue;
        }
        if (Object.keys(live.preset_names).some((n) => n !== from && sameKey(n) === sameKey(to))) {
            out.push({ from, to, ok: false, error: '같은 이름이 이미 있어요' });
            continue;
        }
        try {
            const saved = await post('/api/presets/save', { apiId: 'openai', name: to, preset: content });
            const real = saved?.name ?? to;
            await eventSource.emit(eventTypes.PRESET_RENAMED_BEFORE, { apiId: 'openai', oldName: from, newName: real });
            await post('/api/presets/delete', { apiId: 'openai', name: from });
            const idx = live.preset_names[from];
            delete live.preset_names[from];
            live.preset_names[real] = idx;
            const opt = select()?.querySelector(`option[value="${idx}"]`);
            if (opt) opt.textContent = real;
            if (live.settings?.preset_settings_openai === from) live.settings.preset_settings_openai = real;
            for (const p of st().extensionSettings?.connectionManager?.profiles ?? []) if (p?.preset === from) p.preset = real;
            swapName(from, real);
            await eventSource.emit(eventTypes.PRESET_RENAMED, { apiId: 'openai', oldName: from, newName: real });
            out.push({ from, to: real, ok: true });
        } catch (error) {
            out.push({ from, to, ok: false, error: error.message });
        }
    }
    texts.clear();
    st().saveSettingsDebounced();
    save();
    return out;
}

const b64 = (text) => {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
};

/** Move presets to the trash (a copy file, then delete). The current preset is skipped. Returns [{ name, ok, error }]. */
export async function trashPresets(list) {
    const live = liveList();
    if (!live) throw new Error('프리셋 목록을 읽지 못했어요');
    const now = current();
    const d = D();
    const { eventSource, eventTypes } = st();
    const out = [];
    for (const name of list) {
        if (name === now) {
            out.push({ name, ok: false, error: '지금 쓰는 프리셋' });
            continue;
        }
        const content = contentOf(name);
        if (!content) {
            out.push({ name, ok: false, error: '그 프리셋을 찾지 못했어요' });
            continue;
        }
        try {
            const id = newId();
            const file = `mst-preset-trash-${id}.json`;
            const up = await post('/api/files/upload', { name: file, data: b64(JSON.stringify({ name, at: Date.now(), preset: content })) });
            const path = up?.path ?? `user/files/${file}`;
            await post('/api/presets/delete', { apiId: 'openai', name });
            const idx = live.preset_names[name];
            if (idx !== undefined) {
                select()?.querySelector(`option[value="${idx}"]`)?.remove();
                delete live.preset_names[name];
            }
            d.trash.push({ id, name, at: Date.now(), path });
            await eventSource.emit(eventTypes.PRESET_DELETED, { apiId: 'openai', name });
            out.push({ name, ok: true });
        } catch (error) {
            out.push({ name, ok: false, error: error.message });
        }
    }
    texts.clear();
    st().saveSettingsDebounced();
    save();
    return out;
}

/** Trash entries, newest first. Entries past TRASH_DAYS are removed (with their files). */
export async function trashList() {
    const d = D();
    const now = Date.now();
    const old = d.trash.filter((t) => now - t.at > TRASH_DAYS * DAY);
    if (old.length) await purge(old.map((t) => t.id));
    return d.trash.slice().sort((a, b) => b.at - a.at).map((t) => ({ ...t, until: t.at + TRASH_DAYS * DAY }));
}

/** Delete trash entries for good (ids), or all when ids is null. Returns how many went. */
export async function purge(ids = null) {
    const d = D();
    const go = d.trash.filter((t) => !ids || ids.includes(t.id));
    let n = 0;
    for (const t of go) {
        try {
            await post('/api/files/delete', { path: t.path });
        } catch {
            // the file may already be gone; drop the entry anyway
        }
        d.trash = d.trash.filter((x) => x !== t);
        n++;
    }
    save();
    return n;
}

/** Bring a preset back from the trash. Its folder place is still in the data, so it returns there. */
export async function restore(id) {
    const d = D();
    const t = d.trash.find((x) => x.id === id);
    if (!t) throw new Error('휴지통에 없어요');
    const live = liveList();
    if (!live) throw new Error('프리셋 목록을 읽지 못했어요');
    if (Object.keys(live.preset_names).some((n) => sameKey(n) === sameKey(t.name))) throw new Error(`'${t.name}' 이름의 프리셋이 이미 있어요`);
    const res = await fetch(`/${t.path.replace(/^\/+/, '')}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('보관한 사본을 찾지 못했어요');
    const copy = await res.json();
    const saved = await post('/api/presets/save', { apiId: 'openai', name: t.name, preset: copy.preset });
    const name = saved?.name ?? t.name;
    live.presets.push(copy.preset);
    const idx = live.presets.length - 1;
    live.preset_names[name] = idx;
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = name;
    select()?.append(opt);
    d.seen = [...new Set([...d.seen, name])];
    await purge([id]);
    texts.clear();
    return name;
}

/** Groups of presets with exactly the same content. */
export function duplicateGroups() {
    const byText = new Map();
    for (const n of names()) {
        const c = contentOf(n);
        if (!c) continue;
        const key = JSON.stringify(c);
        if (!byText.has(key)) byText.set(key, []);
        byText.get(key).push(n);
    }
    return [...byText.values()].filter((g) => g.length > 1);
}
