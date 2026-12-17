// Character list window: tag jobs (put on, take off, make, rename, color,
// folder kind, delete, order, "tags as folders"). SillyTavern's own `tags`
// array and `tagMap` are changed in place and saved with its settings, so
// its list and tag manager show the same.

import { redrawStList } from './data.js';

let ctx = null;

export function init(c) {
    ctx = c;
}

export function done() {
    ctx = null;
}

const st = () => ctx.st();
export const TYPES = [
    { id: 'NONE', label: '태그로만' },
    { id: 'OPEN', label: '열린 폴더' },
    { id: 'CLOSED', label: '닫힌 폴더' },
];
export const COLORS = ['', '#c0504d', '#d9822b', '#d4b02a', '#6aa84f', '#3d9e8f', '#3d85c6', '#6a5acd', '#a64d79', '#7f7f7f'];

function saved() {
    st().saveSettingsDebounced();
    redrawStList();
}

export const byId = (id) => (st().tags ?? []).find((t) => t.id === id) ?? null;
export const byName = (name) => (st().tags ?? []).find((t) => String(t.name).toLowerCase() === String(name).trim().toLowerCase()) ?? null;

export function idsOf(key) {
    const v = st().tagMap?.[key];
    return Array.isArray(v) ? v : [];
}

/** How many of these keys carry the tag: 'all', 'some' or 'none'. */
export function share(keys, id) {
    const n = keys.filter((k) => idsOf(k).includes(id)).length;
    return n === 0 ? 'none' : n === keys.length ? 'all' : 'some';
}

export function setTag(keys, id, on) {
    const map = st().tagMap;
    for (const k of keys) {
        const list = idsOf(k).filter((x) => x !== id);
        if (on) list.push(id);
        map[k] = list;
    }
    saved();
}

export function create(name, folderType = 'NONE') {
    const clean = String(name ?? '').trim();
    if (!clean) return null;
    const have = byName(clean);
    if (have) return have;
    const list = st().tags;
    const tag = {
        id: st().uuidv4(),
        name: clean,
        folder_type: folderType,
        filter_state: 'UNDEFINED',
        sort_order: Math.max(0, ...list.map((t) => Number(t.sort_order) || 0)) + 1,
        is_hidden_on_character_card: false,
        color: '',
        color2: '',
        create_date: Date.now(),
    };
    list.push(tag);
    saved();
    return tag;
}

export function rename(id, name) {
    const t = byId(id);
    const clean = String(name ?? '').trim();
    if (!t || !clean || clean === t.name) return false;
    const other = byName(clean);
    if (other && other.id !== id) return false;
    t.name = clean;
    saved();
    return true;
}

export function setColor(id, color) {
    const t = byId(id);
    if (!t) return;
    t.color = color;
    saved();
}

export function setType(id, type) {
    const t = byId(id);
    if (!t || !TYPES.some((x) => x.id === type)) return;
    t.folder_type = type;
    saved();
}

export function remove(id) {
    const c = st();
    const i = c.tags.findIndex((t) => t.id === id);
    if (i < 0) return;
    c.tags.splice(i, 1);
    for (const k of Object.keys(c.tagMap)) {
        if (Array.isArray(c.tagMap[k]) && c.tagMap[k].includes(id)) c.tagMap[k] = c.tagMap[k].filter((x) => x !== id);
    }
    saved();
}

/** Put the tags in this order (SillyTavern sorts tags by sort_order). */
export function reorder(ids) {
    ids.forEach((id, i) => {
        const t = byId(id);
        if (t) t.sort_order = i;
    });
    saved();
}

export function uses(id) {
    const map = st().tagMap ?? {};
    return Object.keys(map).filter((k) => Array.isArray(map[k]) && map[k].includes(id));
}

/** SillyTavern's "tags as folders" box does the saving and the redraw itself. */
export function setFoldersOn(on) {
    const box = document.getElementById('bogus_folders');
    if (box) {
        box.checked = on;
        box.dispatchEvent(new Event('input', { bubbles: true }));
        return;
    }
    st().powerUserSettings.bogus_folders = on;
    saved();
}
