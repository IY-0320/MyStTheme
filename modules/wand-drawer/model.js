// Wand drawer: saved data and the arithmetic (order, folders, colors).
//
// Saved data (module data), the same shape as breeze's wand drawer so it can
// be copied over once:
//   look 'a' (glass, icon tiles) | 'b' (dark glass, round plain buttons)
//   tone 'theme' (theme color) | 'multi' (a color per icon)
//   color: window color or null (theme), clear 0..90 (see-through %), blur 0..20 (px)
//   icon (tile px), font (label px), pinned
//   order [keys and 'folder:<id>'], hidden [keys], names { key: name },
//   icons { key: { fa, color, img } }, folders [{ id, name, items: [keys] }],
//   dock { on, items: [keys], meta: { key: { label, fa } }, place: { x, y } },
//   place { <screen width bucket>: { x, y, w, h } }, tints { key: n }, nextTint

export const FOLDER = 'folder:';
export const DEFAULTS = { look: 'a', tone: 'theme', color: null, clear: 0, blur: 0, icon: 48, font: 10.5, pinned: false };
export const ICON_RANGE = [36, 72];
export const FONT_RANGE = [9, 14];

let ctx = null;
export function init(c) {
    ctx = c;
}
export function done() {
    ctx = null;
}

const num = (v, lo, hi, def) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : def);

export function D() {
    const d = ctx.data();
    for (const [k, v] of Object.entries(DEFAULTS)) if (!(k in d)) d[k] = v;
    if (!['a', 'b'].includes(d.look)) d.look = 'a';
    if (!['theme', 'multi'].includes(d.tone)) d.tone = 'theme';
    d.clear = num(d.clear, 0, 90, 0);
    d.blur = num(d.blur, 0, 20, 0);
    d.icon = num(d.icon, ...ICON_RANGE, DEFAULTS.icon);
    d.font = num(d.font, ...FONT_RANGE, DEFAULTS.font);
    for (const k of ['order', 'hidden', 'folders']) if (!Array.isArray(d[k])) d[k] = [];
    for (const k of ['names', 'icons', 'place', 'tints']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = {};
    if (!d.dock || typeof d.dock !== 'object') d.dock = {};
    if (!Array.isArray(d.dock.items)) d.dock.items = [];
    if (!d.dock.meta || typeof d.dock.meta !== 'object') d.dock.meta = {};
    d.dock.on = !!d.dock.on;
    if (!Number.isInteger(d.nextTint)) d.nextTint = Object.keys(d.tints).length;
    return d;
}

let timer = 0;
export function save(now = false) {
    clearTimeout(timer);
    if (now) return ctx?.saveData();
    timer = setTimeout(() => ctx?.saveData(), 300);
}

export const token = (id) => `${FOLDER}${id}`;
export const folderOf = (key) => D().folders.find((f) => f.items.includes(key));
export const nameOf = (item) => D().names[item.key] || item.label;

/** What sits on the top grid, in order: keys and folder tokens. New rows go after, in menu order. */
export function topLevel(items) {
    const d = D();
    const live = new Set(items.map((i) => i.key));
    const inFolder = new Set(d.folders.flatMap((f) => f.items));
    const folders = new Set(d.folders.map((f) => token(f.id)));
    const hidden = new Set(d.hidden);
    const shows = (k) => folders.has(k) || (live.has(k) && !inFolder.has(k) && !hidden.has(k));
    const out = [...new Set(d.order)].filter(shows);
    const placed = new Set(out);
    for (const k of [...items.map((i) => i.key), ...folders]) {
        if (!placed.has(k) && shows(k)) {
            out.push(k);
            placed.add(k);
        }
    }
    return out;
}

/** Fix the shown order into the saved order before moving things (rows of extensions now off stay where they were). */
export function settle(items) {
    const d = D();
    const shown = topLevel(items);
    const set = new Set(shown);
    d.order = [...shown, ...d.order.filter((k) => !set.has(k))];
}

/** Put key before another key (null: at the end) in a list. */
export function moveIn(list, key, before) {
    const out = list.filter((k) => k !== key);
    const at = before ? out.indexOf(before) : -1;
    if (at < 0) out.push(key);
    else out.splice(at, 0, key);
    return out;
}

export function hide(key) {
    const d = D();
    for (const f of d.folders) f.items = f.items.filter((k) => k !== key);
    if (!d.hidden.includes(key)) d.hidden.push(key);
    d.dock.items = d.dock.items.filter((k) => k !== key);
    save();
}
export function unhide(key) {
    const d = D();
    d.hidden = d.hidden.filter((k) => k !== key);
    save();
}

/** Two icons dropped on each other: a new folder in the target's place. */
export function makeFolder(items, target, key) {
    const d = D();
    settle(items);
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    for (const f of d.folders) f.items = f.items.filter((k) => k !== key && k !== target);
    d.folders.push({ id, name: '새 폴더', items: [target, key] });
    d.order = d.order.map((k) => (k === target ? token(id) : k)).filter((k) => k !== key);
    save();
    return id;
}
export function addToFolder(id, key) {
    const d = D();
    const f = d.folders.find((x) => x.id === id);
    if (!f) return;
    for (const x of d.folders) x.items = x.items.filter((k) => k !== key);
    f.items.push(key);
    d.order = d.order.filter((k) => k !== key);
    save();
}
/** Take a key out of its folder and put it right after the folder. */
export function takeOut(items, key) {
    const d = D();
    const f = folderOf(key);
    settle(items);
    if (f) {
        f.items = f.items.filter((k) => k !== key);
        const at = d.order.indexOf(token(f.id));
        d.order = d.order.filter((k) => k !== key);
        d.order.splice(at < 0 ? d.order.length : at + 1, 0, key);
        if (!f.items.length) removeFolder(f.id);
    }
    save();
}
/** Undo a folder: its icons go back where the folder was. */
export function removeFolder(id) {
    const d = D();
    const f = d.folders.find((x) => x.id === id);
    if (!f) return;
    const at = d.order.indexOf(token(id));
    d.order = d.order.filter((k) => k !== token(id) && !f.items.includes(k));
    d.order.splice(at < 0 ? d.order.length : at, 0, ...f.items);
    d.folders = d.folders.filter((x) => x !== f);
    save();
}

// --- colors

/** A color pair per icon number: hue turns by the golden angle so neighbours differ; lightness steps too. */
const LEVELS = [[0.62, 0.15], [0.68, 0.17], [0.58, 0.17], [0.66, 0.14]];
export function tint(n) {
    const h = (n * 137.508) % 360;
    // yellows go muddy when dark: keep them light
    const [l, c] = h > 60 && h < 125 ? [0.7, 0.16] : LEVELS[n % LEVELS.length];
    return [`oklch(${l} ${c} ${h.toFixed(1)})`, `oklch(${(l + 0.03).toFixed(2)} ${(c - 0.02).toFixed(2)} ${((h + 35) % 360).toFixed(1)})`];
}
/** The icon's number stays once given, so moving or hiding others keeps its color. */
export function tintOf(key) {
    const d = D();
    if (!Number.isInteger(d.tints[key])) {
        d.tints[key] = d.nextTint++;
        save();
    }
    return tint(d.tints[key]);
}

// --- copy breeze's drawer once

export function importBreeze() {
    const d = ctx.data();
    if (d.imported) return false;
    d.imported = true;
    const b = SillyTavern.getContext().extensionSettings?.breeze?.options?.wand_window;
    if (!b || typeof b !== 'object') {
        save(true);
        return false;
    }
    const tone = b.tone === 'c4' ? 'multi' : b.tone === 'c3' ? 'theme' : undefined;
    Object.assign(d, {
        look: b.look === 'b' ? 'b' : 'a',
        ...(tone ? { tone } : {}),
        color: typeof b.color === 'string' ? b.color : null,
        clear: b.clear == null ? 0 : Number(b.clear),
        blur: b.blur == null ? 0 : Number(b.blur),
        icon: b.icon ?? DEFAULTS.icon,
        font: b.font ?? DEFAULTS.font,
        pinned: !!b.pinned,
        order: Array.isArray(b.order) ? b.order.filter((k) => typeof k === 'string') : [],
        hidden: Array.isArray(b.hidden) ? b.hidden.filter((k) => typeof k === 'string') : [],
        names: b.names && typeof b.names === 'object' ? { ...b.names } : {},
        icons: b.icons && typeof b.icons === 'object' ? structuredClone(b.icons) : {},
        folders: Array.isArray(b.folders)
            ? b.folders.filter((f) => f && f.id != null).map((f) => ({ id: String(f.id), name: String(f.name || '새 폴더').slice(0, 40), items: (f.items || []).filter((k) => typeof k === 'string') }))
            : [],
        dock: b.dock && typeof b.dock === 'object'
            ? { on: !!b.dock.on, items: Array.isArray(b.dock.items) ? [...b.dock.items] : [], meta: { ...(b.dock.meta || {}) }, place: b.dock.place ?? null }
            : { on: false, items: [], meta: {} },
        tints: b.tints && typeof b.tints === 'object' ? { ...b.tints } : {},
    });
    D();
    save(true);
    return true;
}
