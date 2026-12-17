// Preset folders (Chat Completion presets).
//
// Pressing the preset box (#settings_preset_openai) opens a list grouped in
// folders instead of the system picker; a button by the message box opens a
// shorter list (search and rows only). Picking a row sets the box and fires
// change, so SillyTavern loads the preset as usual. Preset files are never
// touched here.
//
// Views: "내 폴더" (folders the user made, can nest) and "이름별" (folders made
// from the names, see logic.js autoGroups). Favorites on top, "폴더 밖" at the
// end. Older versions of one preset fold into "지난 버전 n개". Search matches
// Korean initials (ㅊㄱ -> 책갈피).
//
// Saved data (module data), same shape as breeze's preset folders so it can be
// copied over once:
//   view 'mine'|'name', two, folders [{ id, name, parentId, color, memo }],
//   items { folderId: [names] }, favorites [names], notes { name: memo },
//   open { mine: [ids], name: [keys] }, nameFixed { name: key|'' }, nameOrder [keys],
//   nameItems { key: [names] }, nameLabels { key: label }, nameNotes { key: memo },
//   nameColors { key: color }, autoHues { id: color }, seen [names], imported
//
// Folder editing (make, move, rename presets, trash, memos) comes with the
// detail window in the next part.

import { createSelectPopup, takeSelect, POPUP_CSS } from '../../ui/select-popup.js';
import {
    nameView, folderTree, foldVersions, autoGroups, assignColors, emojiColor, searchText, searchHit,
} from './logic.js';

const SELECT_ID = 'settings_preset_openai';
const BTN_ID = 'mst-pf-button';
const FAV = ':fav';
const LOOSE = '';

/** @type {null | { ctx: any, popup: any, from: Element | null, query: string, olderOpen: Set<string>, forceOpen: Set<string>, texts: Map<string, string> }} */
let s = null;

const st = () => s.ctx.st();
const selectEl = () => /** @type {HTMLSelectElement | null} */ (document.getElementById(SELECT_ID));
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// --- data

function D() {
    const d = s.ctx.data();
    d.view = d.view === 'name' ? 'name' : 'mine';
    d.two = d.two === true;
    for (const k of ['folders', 'favorites', 'nameOrder', 'seen']) if (!Array.isArray(d[k])) d[k] = [];
    for (const k of ['items', 'notes', 'nameFixed', 'nameItems', 'nameLabels', 'nameNotes', 'nameColors', 'autoHues']) if (!isObj(d[k])) d[k] = {};
    if (!isObj(d.open)) d.open = {};
    for (const k of ['mine', 'name']) if (!Array.isArray(d.open[k])) d.open[k] = [];
    return d;
}
const save = () => s.ctx.saveData();

/** Copy breeze's preset folder data and options once. breeze's copy is only read. */
function importBreeze() {
    const d = s.ctx.data();
    if (d.imported) return;
    d.imported = true;
    try {
        const o = st().extensionSettings?.breeze?.options?.preset_folders;
        if (isObj(o)) {
            const keys = ['view', 'two', 'folders', 'items', 'favorites', 'notes', 'open', 'nameFixed', 'nameOrder', 'nameItems', 'nameLabels', 'nameNotes', 'nameColors', 'autoHues', 'seen'];
            for (const k of keys) if (o[k] !== undefined) d[k] = structuredClone(o[k]);
            if (typeof o.fold === 'boolean') s.ctx.setOption('fold', o.fold);
            if (typeof o.noIcon === 'boolean') s.ctx.setOption('folderIcon', !o.noIcon);
            if (typeof o.noColor === 'boolean') s.ctx.setOption('folderColor', !o.noColor);
            if (typeof o.quick === 'boolean') s.ctx.setOption('button', o.quick);
            if (typeof o.icon === 'string') s.ctx.setOption('icon', o.icon);
        }
    } catch (error) {
        s.ctx.log.warn('breeze import skipped', error);
    }
    D();
    save();
}

// --- SillyTavern presets

const names = () => [...(selectEl()?.options ?? [])].map((o) => o.textContent);
const current = () => selectEl()?.selectedOptions?.[0]?.textContent ?? '';

function choose(name) {
    const sel = selectEl();
    const opt = sel && [...sel.options].find((o) => o.textContent === name);
    if (!opt) return;
    if (!opt.selected) $(sel).val(opt.value).trigger('change');
}

// --- building the view

/** { favorites, folders: [{ id, label, depth, parentId, items, color, memo }], loose } for presets that exist now */
function build(view = D().view) {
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
        f.color = f.own || f.emoji || d.autoHues[f.id] || '';
    }
    return { favorites, folders, loose };
}

/** Give new folders (both views) an automatic color, saved once. */
function paintNew() {
    if (!names().length) return;
    const d = D();
    let changed = false;
    for (const view of ['mine', 'name']) {
        const list = build(view).folders.map((f) => ({ id: f.id, ownColor: f.own || f.emoji }));
        changed = assignColors(list, d.autoHues) || changed;
    }
    if (changed) save();
}

/** New presets (not seen last time) go to the top of the folder that holds most of their family (mine view). */
function placeNew() {
    const d = D();
    const all = names();
    if (!all.length) return;
    const seen = new Set(d.seen);
    const fresh = d.seen.length ? all.filter((n) => !seen.has(n)) : [];
    let placed = 0;
    if (fresh.length && d.folders.length) {
        const { groups } = autoGroups(all);
        const data = build('mine');
        const folderOf = (n) => data.folders.find((f) => f.items.includes(n))?.id ?? '';
        for (const n of fresh) {
            if (folderOf(n)) continue;
            const mates = groups.find((g) => g.items.includes(n))?.items.filter((m) => m !== n) ?? [];
            const count = new Map();
            for (const m of mates) {
                const id = folderOf(m);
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
    if (placed || changed) save();
}

/** Folders on the way to a preset (opened while the list is open). */
function pathTo(data, name) {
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

const isOpenFolder = (id) => D().open[D().view].includes(id) || s.forceOpen.has(id);

function setOpenFolder(id, open) {
    const list = D().open[D().view];
    const i = list.indexOf(id);
    if (open && i < 0) list.push(id);
    if (!open && i >= 0) list.splice(i, 1);
    if (!open) s.forceOpen.delete(id);
    save();
}

// --- drawing

const folderIcon = (color, open, none = false) =>
    `<i class="mst-pf-ficon ${none ? 'fa-regular' : 'fa-solid'} fa-folder${open ? '-open' : ''}"${color ? ` style="--pf-color:${esc(color)}"` : ''}></i>`;

function presetRow(name, cur, hint = '') {
    const fav = D().favorites.includes(name);
    const memo = D().notes[name];
    return `<div class="mst-pf-row${name === cur ? ' mst-pf-cur' : ''}" role="option" tabindex="-1" aria-selected="${name === cur}" data-name="${esc(name)}">
        <span class="mst-pf-name" title="${esc(name)}">${esc(name)}${hint ? `<small class="mst-pf-hint">${esc(hint)}</small>` : ''}</span>
        ${memo ? '<button type="button" class="mst-pf-memo fa-solid fa-note-sticky" title="메모 보기"></button>' : ''}
        <button type="button" class="mst-pf-star fa-solid fa-star${fav ? ' mst-pf-on' : ''}" aria-pressed="${fav}" title="${fav ? '즐겨찾기에서 빼기' : '즐겨찾기'}"></button>
        ${name === cur ? '<i class="mst-pf-check fa-solid fa-check"></i>' : ''}
    </div>`;
}

function itemRows(items, folder, cur) {
    const parts = s.ctx.options.fold ? foldVersions(items, new Set([cur])) : items.map((name) => ({ name }));
    let html = '';
    for (const p of parts) {
        if (p.name) {
            html += presetRow(p.name, cur);
            continue;
        }
        const key = `${folder}::${p.family}`;
        const open = s.olderOpen.has(key);
        html += `<div class="mst-pf-older" role="button" tabindex="-1" aria-expanded="${open}" data-older="${esc(key)}">
            <i class="fa-solid fa-chevron-${open ? 'down' : 'right'}"></i><span>지난 버전 ${p.older.length}개</span></div>`;
        if (open) html += p.older.map((n) => presetRow(n, cur)).join('');
    }
    return html;
}

function folderHead({ id, label, count, open, color, kind = 'folder', memo = '' }) {
    const lead = kind === 'fav'
        ? '<i class="mst-pf-ficon mst-pf-favicon fa-solid fa-star"></i>'
        : folderIcon(color, open, kind === 'loose');
    return `<div class="mst-pf-fhead" role="button" tabindex="-1" aria-expanded="${open}" data-folder="${esc(id)}">
        <i class="mst-pf-caret fa-solid fa-chevron-${open ? 'down' : 'right'}"></i>${lead}
        <span class="mst-pf-name mst-pf-fname"${kind === 'folder' && color ? ` style="--pf-color:${esc(color)}"` : ''} title="${esc(label)}">${esc(label)}</span>
        ${memo ? `<i class="mst-pf-fmemo fa-solid fa-note-sticky" title="${esc(memo)}"></i>` : ''}
        <small class="mst-pf-count">${count}</small></div>`;
}

function treeHtml(data, cur) {
    const kids = new Map();
    for (const f of data.folders) {
        const p = f.parentId || '';
        if (!kids.has(p)) kids.set(p, []);
        kids.get(p).push(f);
    }
    const total = (f) => f.items.length + (kids.get(f.id) ?? []).reduce((n, c) => n + total(c), 0);
    const box = (open, inner, depth = 0) => `<div class="mst-pf-fold${open ? ' mst-pf-open' : ''}"${depth ? ` style="--pf-depth:${depth}"` : ''}>${inner}</div>`;
    let html = '';
    if (data.favorites.length) {
        const open = isOpenFolder(FAV);
        html += box(open, folderHead({ id: FAV, label: '즐겨찾기', count: data.favorites.length, open, kind: 'fav' })
            + (open ? data.favorites.map((n) => presetRow(n, cur)).join('') : ''));
    }
    const walk = (pid) => {
        let out = '';
        for (const f of kids.get(pid) ?? []) {
            const open = isOpenFolder(f.id);
            out += box(open, folderHead({ id: f.id, label: f.label, count: total(f), open, color: f.color, memo: f.memo })
                + (open ? walk(f.id) + itemRows(f.items, f.id, cur) : ''), f.depth);
        }
        return out;
    };
    html += walk('');
    if (data.loose.length) {
        const open = isOpenFolder(LOOSE) || !data.folders.length;
        html += box(open, folderHead({ id: LOOSE, label: '폴더 밖', count: data.loose.length, open, kind: 'loose' })
            + (open ? itemRows(data.loose, LOOSE, cur) : ''));
    }
    return html;
}

function textOf(name) {
    let t = s.texts.get(name);
    if (t === undefined) s.texts.set(name, (t = searchText(name)));
    return t;
}

function drawBody(box) {
    const body = box.querySelector('.mst-pf-body');
    if (!body) return;
    const cur = current();
    const data = build();
    const top = body.scrollTop;
    const q = searchText(s.query);
    if (q) {
        const where = (n) => (data.favorites.includes(n) ? '즐겨찾기' : data.folders.find((f) => f.items.includes(n))?.label ?? '');
        const hits = names().filter((n) => searchHit(textOf(n), q));
        body.innerHTML = hits.length
            ? hits.map((n) => presetRow(n, cur, where(n))).join('')
            : '<div class="mst-pf-empty">맞는 프리셋이 없어요</div>';
    } else {
        const html = treeHtml(data, cur);
        body.innerHTML = html || '<div class="mst-pf-empty">프리셋이 없어요</div>';
        body.classList.toggle('mst-pf-two', D().two && !s.from);
    }
    body.scrollTop = top;
}

function render(box) {
    const compact = !!s.from;
    box.classList.toggle('mst-pf-compact', compact);
    box.classList.toggle('mst-pf-noicon', !s.ctx.options.folderIcon);
    box.classList.toggle('mst-pf-nocolor', !s.ctx.options.folderColor);
    if (!box.querySelector('.mst-pf-body')) {
        const d = D();
        box.innerHTML = `<div class="mst-pf-head">
            ${compact ? '' : `<div class="mst-pf-hrow">
                <div class="mst-pf-chips" role="group" aria-label="보기">
                    <button type="button" class="mst-pf-chip" data-view="mine" aria-pressed="${d.view === 'mine'}">내 폴더</button>
                    <button type="button" class="mst-pf-chip" data-view="name" aria-pressed="${d.view === 'name'}">이름별</button>
                </div>
                <span class="mst-pf-grow"></span>
                <button type="button" class="mst-pf-tool fa-solid fa-angles-up" data-act="collapse" title="모두 접기"></button>
                <button type="button" class="mst-pf-tool fa-solid fa-table-columns" data-act="two" aria-pressed="${d.two}" title="두 단으로 보기"></button>
            </div>`}
            <label class="mst-pf-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" placeholder="프리셋 찾기" aria-label="프리셋 찾기" autocomplete="off"></label>
        </div><div class="mst-pf-body"></div>`;
        const input = box.querySelector('.mst-pf-search input');
        input.value = s.query;
        input.addEventListener('input', () => {
            s.query = input.value;
            box.querySelector('.mst-pf-body').scrollTop = 0;
            drawBody(box);
        });
    } else {
        const d = D();
        box.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === d.view)));
        box.querySelector('[data-act="two"]')?.setAttribute('aria-pressed', String(d.two));
    }
    drawBody(box);
}

function scrollToCurrent(box) {
    const body = box.querySelector('.mst-pf-body');
    const row = body?.querySelector('.mst-pf-cur');
    if (!row) return;
    const br = body.getBoundingClientRect();
    const rr = row.getBoundingClientRect();
    body.scrollTop += rr.top - br.top - (br.height - rr.height) / 2;
}

function open(from) {
    s.from = from?.id === BTN_ID ? from : null;
    s.query = '';
    s.olderOpen.clear();
    placeNew();
    paintNew();
    s.forceOpen = pathTo(build(), current());
    s.popup.open(from);
    const box = s.popup.element();
    if (!box) return;
    scrollToCurrent(box);
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) box.querySelector('.mst-pf-search input')?.focus({ preventScroll: true });
}

// --- presses

function onClick(e) {
    const box = s.popup.element();
    if (!box || !box.contains(e.target)) return;
    const t = e.target;
    const view = t.closest('[data-view]');
    if (view) {
        D().view = view.dataset.view === 'name' ? 'name' : 'mine';
        save();
        paintNew();
        s.forceOpen = pathTo(build(), current());
        s.popup.refresh();
        return;
    }
    const act = t.closest('[data-act]')?.dataset.act;
    if (act === 'collapse') {
        D().open[D().view] = [];
        s.forceOpen.clear();
        s.olderOpen.clear();
        save();
        s.popup.refresh();
        return;
    }
    if (act === 'two') {
        D().two = !D().two;
        save();
        s.popup.refresh();
        return;
    }
    const star = t.closest('.mst-pf-star');
    if (star) {
        const name = star.closest('[data-name]').dataset.name;
        const d = D();
        const on = !d.favorites.includes(name);
        d.favorites = d.favorites.filter((n) => n !== name);
        if (on) d.favorites.push(name);
        save();
        s.popup.refresh();
        return;
    }
    const memo = t.closest('.mst-pf-memo');
    if (memo) {
        const name = memo.closest('[data-name]').dataset.name;
        toastr.info(esc(D().notes[name] ?? '').replace(/\n/g, '<br>'), name, { escapeHtml: false, timeOut: 8000 });
        return;
    }
    const older = t.closest('[data-older]');
    if (older) {
        const k = older.dataset.older;
        if (s.olderOpen.has(k)) s.olderOpen.delete(k);
        else s.olderOpen.add(k);
        s.popup.refresh();
        return;
    }
    const head = t.closest('[data-folder]');
    if (head) {
        setOpenFolder(head.dataset.folder, head.getAttribute('aria-expanded') !== 'true');
        s.popup.refresh();
        return;
    }
    const row = t.closest('.mst-pf-row');
    if (row) {
        choose(row.dataset.name);
        s.popup.close();
    }
}

function onKey(e) {
    const box = s.popup.element();
    if (!box || !box.contains(e.target)) return;
    const rows = [...box.querySelectorAll('.mst-pf-row, .mst-pf-fhead, .mst-pf-older')];
    const at = rows.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const next = e.key === 'ArrowDown' ? rows[Math.min(rows.length - 1, at + 1)] : rows[Math.max(0, at - 1)];
        next?.focus();
    } else if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        (at >= 0 ? rows[at] : box.querySelector('.mst-pf-row'))?.click();
    }
}

// --- message box button

function syncButton() {
    let btn = document.getElementById(BTN_ID);
    if (!s.ctx.options.button) {
        btn?.remove();
        return;
    }
    const form = document.getElementById('rightSendForm');
    if (!form) return;
    if (!btn) {
        btn = document.createElement('div');
        btn.id = BTN_ID;
        btn.tabIndex = 0;
        btn.setAttribute('role', 'button');
        // left of the "전개지시" button when it is there, else first in the row
        const dm = form.querySelector(':scope > .dm-compact--button');
        if (dm) dm.before(btn);
        else form.prepend(btn);
    }
    btn.className = `mst-pf-button interactable fa-solid ${s.ctx.options.icon}`;
    btn.title = `프리셋: ${current() || '없음'}`;
}

function onButton(e) {
    const btn = e.target.closest?.(`#${BTN_ID}`);
    if (!btn) return;
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (s.popup.isOpen() && s.popup.anchor() === btn) s.popup.close();
    else open(btn);
}

// --- module

export async function enable(ctx) {
    s = { ctx, popup: null, from: null, query: '', olderOpen: new Set(), forceOpen: new Set(), texts: new Map() };
    importBreeze();
    ctx.addStyle(POPUP_CSS);
    s.popup = createSelectPopup({
        className: 'mst-pf-pop',
        render,
        width: (a) => (a.id === BTN_ID ? 300 : Math.max(a.getBoundingClientRect().width, D().two ? 460 : 320)),
        onClose: () => { if (s) { s.query = ''; s.from = null; } },
    });
    const undo = takeSelect(selectEl, (sel) => {
        if (s.popup.isOpen() && s.popup.anchor() === sel) s.popup.close();
        else open(sel);
    });
    ctx.cleanup(undo);
    ctx.listen(document, 'click', onClick, true);
    ctx.listen(document, 'keydown', onKey, true);
    ctx.listen(document, 'click', onButton);
    ctx.listen(document, 'keydown', onButton);
    const t = ctx.st().eventTypes;
    const changed = () => {
        if (!s) return;
        syncButton();
        if (s.popup.isOpen()) s.popup.refresh();
    };
    if (t.OAI_PRESET_CHANGED_AFTER) ctx.on(t.OAI_PRESET_CHANGED_AFTER, changed);
    // presets added, renamed or deleted rebuild the box's options
    const sel = selectEl();
    if (sel) {
        ctx.observe(sel, () => { if (s) { s.texts.clear(); changed(); } }, { childList: true, subtree: true, characterData: true });
    }
    syncButton();
    ctx.interval(() => { if (s?.ctx.options.button && !document.getElementById(BTN_ID)) syncButton(); }, 2000);
    ctx.cleanup(() => document.getElementById(BTN_ID)?.remove());
}

export async function disable() {
    s?.popup.close();
    s = null;
}

export function onOptionChange() {
    if (!s) return;
    syncButton();
    if (s.popup.isOpen()) s.popup.refresh();
}
