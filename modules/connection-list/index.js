// Connection profile list.
//
// Pressing the connection profile box (#connection_profiles) opens a list in
// place of the system picker; an optional button by the message box opens the
// same list. A row press picks that profile (the select's own change handler
// does the loading, so SillyTavern stays in charge of applying it).
//
// "편집" mode: drag rows (by the grip) to reorder, add / rename / delete
// separators, rename, copy or delete a profile.
//
// Saved data (module data): { order: [{ p: profileId } | { s: id, label }], imported }
// Profiles not in the order are added at the end, by name. Entries for deleted
// profiles are dropped when the list is drawn.
//
// On first start, breeze's saved order / button / icon are copied once
// (extensionSettings.breeze.options.connection_list); breeze's data is only read.

import { createSelectPopup, takeSelect, POPUP_CSS } from '../../ui/select-popup.js';

const BTN_ID = 'mst-cl-button';

/** @type {null | { ctx: any, popup: any, editing: boolean, undoSelect: Function | null, drag: any }} */
let s = null;

const st = () => s.ctx.st();
const cm = () => st().extensionSettings.connectionManager ?? { profiles: [], selectedProfile: null };
const selectEl = () => /** @type {HTMLSelectElement | null} */ (document.getElementById('connection_profiles'));
const uid = () => (st().uuidv4?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function data() {
    const d = s.ctx.data();
    if (!Array.isArray(d.order)) d.order = [];
    return d;
}

// --- order

/** Saved order merged with the live profiles. */
function rows() {
    const profiles = cm().profiles ?? [];
    const byId = new Map(profiles.map((p) => [p.id, p]));
    const seen = new Set();
    const out = [];
    for (const e of data().order) {
        if (e?.p && byId.has(e.p) && !seen.has(e.p)) {
            seen.add(e.p);
            out.push({ p: e.p });
        } else if (e?.s) {
            out.push({ s: String(e.s), label: String(e.label ?? '') });
        }
    }
    const rest = profiles.filter((p) => !seen.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
    for (const p of rest) out.push({ p: p.id });
    return out;
}

function saveOrder(list) {
    data().order = list.map((e) => (e.p ? { p: e.p } : { s: e.s, label: e.label }));
    s.ctx.saveData();
}

// --- breeze import (once)

function importBreeze() {
    const d = data();
    if (d.imported) return;
    d.imported = true;
    try {
        const o = st().extensionSettings?.breeze?.options;
        const cl = o?.connection_list;
        if (cl && Array.isArray(cl.order) && !d.order.length) {
            d.order = cl.order
                .map((e) => (e?.p ? { p: String(e.p) } : e?.s ? { s: String(e.s), label: String(e.label ?? '') } : null))
                .filter(Boolean);
        }
        if (cl && typeof cl.quick === 'boolean') s.ctx.setOption('button', cl.quick);
        if (cl && typeof cl.icon === 'string' && /^fa-[a-z0-9-]+$/.test(cl.icon)) s.ctx.setOption('icon', cl.icon);
    } catch (error) {
        s.ctx.log.warn('breeze import skipped', error);
    }
    s.ctx.saveData();
}

// --- picking

function pick(id) {
    const sel = selectEl();
    if (!sel) return;
    s.popup.close();
    if ((cm().selectedProfile ?? '') === id) return;
    if (![...sel.options].some((o) => o.value === id)) return;
    sel.value = id;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
}

// --- profile actions (edit mode)

async function renameProfile(id) {
    const p = cm().profiles.find((x) => x.id === id);
    if (!p) return;
    const name = await askText('프로필 새 이름 짓기', p.name);
    if (!name || name === p.name) return;
    if (cm().profiles.some((x) => x.id !== id && x.name === name)) {
        toastr.warning('같은 이름의 프로필이 이미 있어요.');
        return;
    }
    const old = structuredClone(p);
    p.name = name;
    st().saveSettingsDebounced();
    const opt = [...(selectEl()?.options ?? [])].find((o) => o.value === id);
    if (opt) opt.textContent = name;
    await st().eventSource.emit(st().eventTypes.CONNECTION_PROFILE_UPDATED, old, p);
    s.popup.refresh();
}

async function copyProfile(id) {
    const p = cm().profiles.find((x) => x.id === id);
    if (!p) return;
    let name = `${p.name} 복사`;
    for (let n = 2; cm().profiles.some((x) => x.name === name); n++) name = `${p.name} 복사 ${n}`;
    const copy = { ...structuredClone(p), id: uid(), name };
    cm().profiles.push(copy);
    st().saveSettingsDebounced();
    const sel = selectEl();
    if (sel) {
        const opt = document.createElement('option');
        opt.value = copy.id;
        opt.textContent = copy.name;
        sel.appendChild(opt);
    }
    // place the copy right under the original
    const list = rows();
    const from = list.findIndex((e) => e.p === copy.id);
    const [entry] = list.splice(from, 1);
    list.splice(list.findIndex((e) => e.p === id) + 1, 0, entry);
    saveOrder(list);
    await st().eventSource.emit(st().eventTypes.CONNECTION_PROFILE_CREATED, copy);
    s.popup.refresh();
}

async function deleteProfile(id) {
    const c = cm();
    const index = c.profiles.findIndex((x) => x.id === id);
    if (index < 0) return;
    const p = c.profiles[index];
    const ok = await st().Popup.show.confirm('이 연결 프로필을 지울까요?', p.name);
    if (!ok) return;
    c.profiles.splice(index, 1);
    const wasCurrent = c.selectedProfile === id;
    st().saveSettingsDebounced();
    const sel = selectEl();
    [...(sel?.options ?? [])].find((o) => o.value === id)?.remove();
    saveOrder(rows());
    await st().eventSource.emit(st().eventTypes.CONNECTION_PROFILE_DELETED, p);
    if (wasCurrent && sel) {
        sel.value = '';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    s.popup.refresh();
}

async function askText(title, value) {
    const Popup = st().Popup;
    // keep our list open while SillyTavern's dialog is up
    const text = await Popup.show.input(title, '', value ?? '');
    return typeof text === 'string' ? text.trim() : null;
}

async function addSeparator() {
    const label = await askText('구분선 이름 (비워도 돼요)', '');
    if (label === null) return;
    const list = rows();
    list.push({ s: uid(), label });
    saveOrder(list);
    s.popup.refresh();
    const box = s.popup.element();
    if (box) box.scrollTop = box.scrollHeight;
}

async function renameSeparator(sid) {
    const list = rows();
    const e = list.find((x) => x.s === sid);
    if (!e) return;
    const label = await askText('구분선 이름', e.label);
    if (label === null) return;
    e.label = label;
    saveOrder(list);
    s.popup.refresh();
}

function deleteSeparator(sid) {
    saveOrder(rows().filter((x) => x.s !== sid));
    s.popup.refresh();
}

// --- drawing

function render(box) {
    const c = cm();
    const byId = new Map((c.profiles ?? []).map((p) => [p.id, p]));
    const current = c.selectedProfile ?? '';
    const ed = s.editing;
    box.classList.toggle('mst-cl-editing', ed);
    const parts = [];
    parts.push(`<div class="mst-cl-head">
        <span class="mst-cl-title">연결 프로필</span>
        ${ed ? '<button type="button" class="mst-cl-tool" data-act="add-sep" title="구분선 넣기"><i class="fa-solid fa-grip-lines"></i> 구분선</button>' : ''}
        <button type="button" class="mst-cl-tool" data-act="edit">${ed ? '끝' : '편집'}</button>
    </div>`);
    if (!ed) {
        parts.push(`<div class="mst-cl-row${current ? '' : ' mst-cl-on'}" role="option" data-p="">
            <span class="mst-cl-name mst-cl-none">선택 안 함</span></div>`);
    }
    const list = rows();
    for (const e of list) {
        if (e.s) {
            parts.push(`<div class="mst-cl-sep" data-s="${esc(e.s)}">
                ${ed ? '<i class="mst-cl-grip fa-solid fa-grip-vertical" title="끌어서 옮기기"></i>' : ''}
                <span class="mst-cl-sep-label">${esc(e.label)}</span>
                ${ed ? `<button type="button" class="mst-cl-ic" data-act="sep-rename" title="이름 바꾸기"><i class="fa-solid fa-pen"></i></button>
                <button type="button" class="mst-cl-ic" data-act="sep-del" title="구분선 지우기"><i class="fa-solid fa-xmark"></i></button>` : ''}
            </div>`);
            continue;
        }
        const p = byId.get(e.p);
        const on = p.id === current;
        const sub = [p.api, p.model].filter(Boolean).join(' · ');
        parts.push(`<div class="mst-cl-row${on ? ' mst-cl-on' : ''}" role="option" aria-selected="${on}" data-p="${esc(p.id)}">
            ${ed ? '<i class="mst-cl-grip fa-solid fa-grip-vertical" title="끌어서 옮기기"></i>' : ''}
            <span class="mst-cl-text"><span class="mst-cl-name">${esc(p.name)}</span>${sub ? `<span class="mst-cl-sub">${esc(sub)}</span>` : ''}</span>
            ${ed ? `<button type="button" class="mst-cl-ic" data-act="rename" title="이름 바꾸기"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="mst-cl-ic" data-act="copy" title="복사"><i class="fa-solid fa-copy"></i></button>
            <button type="button" class="mst-cl-ic mst-cl-danger" data-act="delete" title="지우기"><i class="fa-solid fa-trash-can"></i></button>`
                : on ? '<i class="mst-cl-check fa-solid fa-check"></i>' : ''}
        </div>`);
    }
    if (!list.length) parts.push('<div class="mst-cl-empty">저장된 연결 프로필이 없어요.</div>');
    box.innerHTML = parts.join('');
}

function onBoxClick(e) {
    const box = s.popup.element();
    if (!box || !box.contains(e.target) || s.drag?.moved) return;
    const t = e.target.closest('[data-act], .mst-cl-row');
    if (!t) return;
    const row = t.closest('[data-p], [data-s]');
    const act = t.dataset.act;
    if (act === 'edit') {
        s.editing = !s.editing;
        s.popup.refresh();
    } else if (act === 'add-sep') void addSeparator();
    else if (act === 'sep-rename') void renameSeparator(row.dataset.s);
    else if (act === 'sep-del') deleteSeparator(row.dataset.s);
    else if (act === 'rename') void renameProfile(row.dataset.p);
    else if (act === 'copy') void copyProfile(row.dataset.p);
    else if (act === 'delete') void deleteProfile(row.dataset.p);
    else if (!s.editing && row?.dataset.p !== undefined) pick(row.dataset.p);
}

// --- drag (edit mode, by the grip; mouse and finger)

function onGripDown(e) {
    const grip = e.target.closest?.('.mst-cl-grip');
    const box = s.popup.element();
    if (!grip || !box?.contains(grip)) return;
    const row = grip.closest('[data-p], [data-s]');
    e.preventDefault();
    grip.setPointerCapture?.(e.pointerId);
    row.classList.add('mst-cl-dragging');
    s.drag = { row, id: e.pointerId, y: e.clientY, moved: false };
}

function onGripMove(e) {
    const d = s.drag;
    if (!d || e.pointerId !== d.id) return;
    const box = s.popup.element();
    if (!box) return;
    if (Math.abs(e.clientY - d.y) > 4) d.moved = true;
    // scroll near the edges
    const r = box.getBoundingClientRect();
    if (e.clientY < r.top + 30) box.scrollTop -= 8;
    else if (e.clientY > r.bottom - 30) box.scrollTop += 8;
    const items = [...box.querySelectorAll('[data-p], [data-s]')].filter((x) => x !== d.row);
    let before = null;
    for (const it of items) {
        const ir = it.getBoundingClientRect();
        if (e.clientY < ir.top + ir.height / 2) { before = it; break; }
    }
    if (before) {
        if (d.row.nextSibling !== before) box.insertBefore(d.row, before);
    } else {
        const last = items[items.length - 1];
        if (last && last.nextSibling !== d.row) last.after(d.row);
    }
}

function onGripUp(e) {
    const d = s.drag;
    if (!d || e.pointerId !== d.id) return;
    d.row.classList.remove('mst-cl-dragging');
    const box = s.popup.element();
    if (box && d.moved) {
        const old = rows();
        const seps = new Map(old.filter((x) => x.s).map((x) => [x.s, x]));
        const list = [...box.querySelectorAll('[data-p], [data-s]')]
            .map((el) => (el.dataset.s ? seps.get(el.dataset.s) : { p: el.dataset.p }))
            .filter(Boolean);
        saveOrder(list);
    }
    // let the click that follows see `moved`, then forget the drag
    setTimeout(() => { if (s) s.drag = null; }, 0);
}

// --- message box button

function syncButton() {
    const want = s.ctx.options.button;
    let btn = document.getElementById(BTN_ID);
    if (!want) {
        btn?.remove();
        return;
    }
    const form = document.getElementById('rightSendForm') ?? document.getElementById('leftSendForm');
    if (!form) return;
    if (!btn) {
        btn = document.createElement('div');
        btn.id = BTN_ID;
        btn.className = 'mst-cl-button interactable';
        btn.tabIndex = 0;
        btn.title = '연결 프로필';
        btn.setAttribute('role', 'button');
        form.prepend(btn);
    }
    btn.className = `mst-cl-button interactable fa-solid ${s.ctx.options.icon}`;
    btn.classList.toggle('mst-cl-unset', !cm().selectedProfile);
}

function onButton(e) {
    const btn = e.target.closest?.(`#${BTN_ID}`);
    if (!btn) return;
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    s.editing = false;
    s.popup.open(btn);
}

// --- module

const CSS_TEXT = POPUP_CSS;

export async function enable(ctx) {
    s = { ctx, popup: null, editing: false, undoSelect: null, drag: null };
    importBreeze();
    ctx.addStyle(CSS_TEXT);
    s.popup = createSelectPopup({
        className: 'mst-cl-pop',
        render,
        width: (a) => (a.id === BTN_ID ? 300 : a.getBoundingClientRect().width),
        onClose: () => { if (s) { s.editing = false; s.drag = null; } },
    });
    ctx.cleanup(() => s?.popup.close());
    s.undoSelect = takeSelect(selectEl, (sel) => { s.editing = false; s.popup.open(sel); });
    ctx.cleanup(() => s?.undoSelect?.());
    ctx.listen(document, 'click', onBoxClick, true);
    ctx.listen(document, 'pointerdown', onGripDown, true);
    ctx.listen(document, 'pointermove', onGripMove, true);
    ctx.listen(document, 'pointerup', onGripUp, true);
    ctx.listen(document, 'pointercancel', onGripUp, true);
    ctx.listen(document, 'click', onButton);
    ctx.listen(document, 'keydown', onButton);
    const t = ctx.st().eventTypes;
    for (const ev of [t.CONNECTION_PROFILE_LOADED, t.CONNECTION_PROFILE_CREATED, t.CONNECTION_PROFILE_UPDATED, t.CONNECTION_PROFILE_DELETED]) {
        if (ev) ctx.on(ev, () => { syncButton(); s?.popup.refresh(); });
    }
    syncButton();
    // the message box can be rebuilt by themes or other extensions
    ctx.interval(() => { if (s && s.ctx.options.button && !document.getElementById(BTN_ID)) syncButton(); }, 2000);
    ctx.cleanup(() => document.getElementById(BTN_ID)?.remove());
}

export async function disable() {
    s?.popup.close();
    s?.undoSelect?.();
    s = null;
}

export function onOptionChange() {
    if (s) syncButton();
}
