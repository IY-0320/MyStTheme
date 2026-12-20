// Wand drawer: the wand button opens a see-through window of icons instead of
// SillyTavern's menu list. The window can be moved, resized and decorated;
// icons can be ordered, hidden, renamed, given other icons and put in folders.
//
// SillyTavern's menu stays where it is, only out of sight (style.css). Our
// icon presses the original row (menu.js). While the window is closed nothing
// watches: the menu is read when the window opens, and watched only while it
// is open. Editing lives in edit.js (loaded the first time it is used).
// An optional row of chosen icons can float on screen all the time (dock).

import * as M from './model.js';
import { readMenu, signature, press, endProbe, buttonEl, menuEl } from './menu.js';

/** @type {null | any} */
let s = null;

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const FA_NAME = /^[a-z0-9-]+$/;
const IMG_OK = /^(\/|https?:|data:image\/)/;
const toast = () => globalThis.toastr;

// --- drawing

export function iconInner(item) {
    const mine = M.D().icons[item.key] || {};
    if (mine.img && IMG_OK.test(mine.img)) return `<img class="mst-wd-img" alt="" src="${esc(mine.img)}">`;
    if (mine.fa && FA_NAME.test(mine.fa)) return `<i class="fa-solid fa-${mine.fa}"></i>`;
    if (item.icon.fa) return `<i class="${esc(item.icon.fa)}"></i>`;
    return '<span class="mst-wd-pic"></span>';
}

function colorVars(key) {
    const picked = M.D().icons[key]?.color;
    const [a, b] = picked ? [picked, picked] : M.tintOf(key);
    return `--wd-c1:${esc(a)};--wd-c2:${esc(b)}${picked ? `;--wd-own:${esc(picked)}` : ''}`;
}

export function appHtml(item) {
    const name = M.nameOf(item);
    const picked = s?.edit?.picked === item.key ? ' mst-wd-picked' : '';
    return `<div class="mst-wd-app${item.on ? ' mst-wd-on' : ''}${picked}" role="button" tabindex="0" data-key="${esc(item.key)}" aria-label="${esc(name)}">
        <span class="mst-wd-x" data-x aria-label="숨기기"><i class="fa-solid fa-minus"></i></span>
        <div class="mst-wd-ic" style="${colorVars(item.key)}">${iconInner(item)}</div>
        <div class="mst-wd-label">${esc(name)}</div></div>`;
}

function folderHtml(f, byKey) {
    const hidden = new Set(M.D().hidden);
    const minis = f.items.filter((k) => byKey.has(k) && !hidden.has(k)).slice(0, 4)
        .map((k) => `<div class="mst-wd-ic mst-wd-mini" data-key="${esc(k)}" style="${colorVars(k)}">${iconInner(byKey.get(k))}</div>`).join('');
    return `<div class="mst-wd-app mst-wd-folder" role="button" tabindex="0" data-key="${esc(M.token(f.id))}" data-folder="${esc(f.id)}" aria-label="${esc(f.name)}">
        <span class="mst-wd-x" data-x aria-label="폴더 풀기"><i class="fa-solid fa-minus"></i></span>
        <div class="mst-wd-ic mst-wd-fold">${minis}</div>
        <div class="mst-wd-label">${esc(f.name)}</div></div>`;
}

/** Copy pictures (svg/img rows) as nodes, not as text. */
export function fillPictures(box, byKey) {
    for (const slot of box.querySelectorAll('.mst-wd-pic')) {
        const node = byKey.get(slot.closest('[data-key]')?.dataset.key)?.icon.node;
        if (node) slot.replaceWith(node.cloneNode(true));
        else slot.replaceWith(Object.assign(document.createElement('i'), { className: 'fa-solid fa-cube' }));
    }
}

function gridHtml(byKey) {
    const d = M.D();
    if (s.folder) {
        const f = d.folders.find((x) => x.id === s.folder);
        if (!f) s.folder = null;
        else {
            const hidden = new Set(d.hidden);
            return f.items.filter((k) => byKey.has(k) && !hidden.has(k)).map((k) => appHtml(byKey.get(k))).join('')
                || '<div class="mst-wd-empty">폴더가 비었어요</div>';
        }
    }
    const html = M.topLevel(s.items).map((k) => {
        if (k.startsWith(M.FOLDER)) {
            const f = d.folders.find((x) => M.token(x.id) === k);
            return f ? folderHtml(f, byKey) : '';
        }
        return appHtml(byKey.get(k));
    }).join('');
    return html || '<div class="mst-wd-empty">요술봉 메뉴에 아무것도 없어요</div>';
}

function topHtml() {
    const d = M.D();
    const editing = !!s.edit;
    return `<div class="mst-wd-top" data-frame="move">
        ${editing ? '' : `<button type="button" class="mst-wd-tool fa-solid fa-thumbtack" data-act="pin" aria-pressed="${d.pinned}" title="창 고정"></button>
        <button type="button" class="mst-wd-tool fa-solid fa-ellipsis" data-act="dock" aria-pressed="${d.dock.on}" title="늘 떠 있는 줄"></button>`}
        <span class="mst-wd-grow"></span><span class="mst-wd-handle" data-frame="move"></span><span class="mst-wd-grow"></span>
        ${editing ? '<button type="button" class="mst-wd-done" data-act="edit">완료</button>' : '<button type="button" class="mst-wd-tool fa-solid fa-sliders" data-act="edit" title="꾸미기"></button>'}
    </div>`;
}

function folderBarHtml() {
    const f = M.D().folders.find((x) => x.id === s.folder);
    if (!f) return '';
    const name = s.edit
        ? `<input class="text_pole mst-wd-fname" data-field="fname" value="${esc(f.name)}" maxlength="40" aria-label="폴더 이름">`
        : `<b>${esc(f.name)}</b>`;
    return `<div class="mst-wd-fbar" data-drop="out"><button type="button" class="mst-wd-tool fa-solid fa-chevron-left" data-act="back" title="뒤로"></button>${name}</div>`;
}

export function render() {
    if (!s?.win) return;
    const d = M.D();
    s.items = readMenu();
    s.sig = signature(s.items);
    const byKey = new Map(s.items.map((i) => [i.key, i]));
    const keepScroll = s.win.querySelector('.mst-wd-grid')?.scrollTop ?? 0;
    const win = s.win;
    win.classList.toggle('mst-wd-b', d.look === 'b');
    win.classList.toggle('mst-wd-multi', d.tone === 'multi');
    win.classList.toggle('mst-wd-editing', !!s.edit);
    paintVars();
    win.innerHTML = `${topHtml()}${s.folder ? folderBarHtml() : ''}<div class="mst-wd-grid">${gridHtml(byKey)}</div>
        <div class="mst-wd-panel"></div><span class="mst-wd-corner" data-frame="size"></span>`;
    fillPictures(win, byKey);
    win.querySelector('.mst-wd-grid').scrollTop = keepScroll;
    if (s.edit) s.edit.mod.drawPanel(s);
}

/** Looks are CSS variables only, so moving a slider does not redraw. */
export function paintVars() {
    const d = M.D();
    const el = s.win;
    if (!el) return;
    el.style.setProperty('--wd-icon', `${d.icon}px`);
    el.style.setProperty('--wd-font', `${d.font}px`);
    el.style.setProperty('--wd-clear', `${d.clear}%`);
    el.style.setProperty('--wd-blur', `${d.blur}px`);
    if (d.color) el.style.setProperty('--wd-bg', d.color);
    else el.style.removeProperty('--wd-bg');
    for (const dock of document.querySelectorAll('.mst-wd-dock')) {
        dock.style.setProperty('--wd-icon', `${Math.round(d.icon * 0.75)}px`);
        if (d.color) dock.style.setProperty('--wd-bg', d.color);
        else dock.style.removeProperty('--wd-bg');
        dock.classList.toggle('mst-wd-multi', d.tone === 'multi');
        dock.classList.toggle('mst-wd-b', d.look === 'b');
    }
}

// --- place and size

const narrow = () => window.innerWidth < 700;
const bucket = () => (narrow() ? 'phone' : `w${Math.round(window.innerWidth / 200)}`);
/** First size: three across and three rows down. */
function firstSize() {
    const d = M.D();
    const col = Math.max(d.icon + 34, 88);
    const row = d.icon + d.font * 2.6 + 26;
    return { w: Math.round(col * 3 + 36), h: Math.round(48 + row * 3 + 16) };
}

export function place() {
    if (!s?.win) return;
    const win = s.win;
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const saved = M.D().place[bucket()] ?? {};
    const first = firstSize();
    let w = Math.min(vw - 12, Math.max(220, saved.w ?? first.w));
    let h = Math.min(vh - 12, Math.max(200, saved.h ?? first.h));
    if (s.edit) h = Math.min(vh - 12, Math.max(h, 560));
    let x = saved.x;
    let y = saved.y;
    if (x == null || y == null) {
        // above the wand button
        const b = buttonEl()?.getBoundingClientRect();
        x = b ? b.left : 8;
        y = b ? b.top - h - 8 : vh - h - 60;
    }
    x = Math.round(Math.min(vw - w - 6, Math.max(6, x)));
    y = Math.round(Math.min(vh - h - 6, Math.max(6, y)));
    w = Math.round(w);
    h = Math.round(h);
    Object.assign(win.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    // SillyTavern can transform <html>: put it where it was meant to be
    const got = win.getBoundingClientRect();
    if (Math.abs(got.left - x) > 1) win.style.left = `${Math.round(x * 2 - got.left)}px`;
    if (Math.abs(got.top - y) > 1) win.style.top = `${Math.round(y * 2 - got.top)}px`;
}

function remember(patch) {
    const d = M.D();
    d.place[bucket()] = { ...(d.place[bucket()] ?? {}), ...patch };
    M.save();
}

function frameDrag(kind, x0, y0) {
    const r = s.win.getBoundingClientRect();
    const box = { x: parseFloat(s.win.style.left), y: parseFloat(s.win.style.top) };
    return {
        move(x, y) {
            const dx = x - x0;
            const dy = y - y0;
            if (kind === 'move') {
                s.win.style.left = `${Math.round(box.x + dx)}px`;
                s.win.style.top = `${Math.round(box.y + dy)}px`;
            } else {
                s.win.style.width = `${Math.round(Math.max(220, r.width + dx))}px`;
                s.win.style.height = `${Math.round(Math.max(200, r.height + dy))}px`;
            }
        },
        end() {
            const now = s.win.getBoundingClientRect();
            if (kind === 'move') remember({ x: Math.round(now.left), y: Math.round(now.top) });
            else if (!s.edit) remember({ w: Math.round(now.width), h: Math.round(now.height) });
            place();
        },
    };
}

// --- open and close

export function open() {
    if (!s || s.win) return;
    const win = document.createElement('div');
    win.className = 'mst-wd';
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-label', '요술봉 앱 서랍');
    document.body.appendChild(win);
    s.win = win;
    s.folder = null;
    render();
    place();
    requestAnimationFrame(() => win.classList.add('mst-wd-show'));
    // SillyTavern closes drawers on presses outside them: keep ours to ourselves
    for (const type of ['mousedown', 'touchstart', 'pointerdown']) win.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    win.addEventListener('click', onClick);
    win.addEventListener('keydown', onKeyIn);
    win.addEventListener('pointerdown', onPointerDown);
    // the menu may change while open (an extension adds a row, a switch flips)
    s.menuWatch = new MutationObserver(() => {
        if (!s?.win || s.drag) return;
        const now = signature(readMenu());
        if (now !== s.sig && !s.win.contains(document.activeElement)) render();
    });
    const root = menuEl();
    if (root) s.menuWatch.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
}

export function close() {
    if (!s?.win) return;
    if (s.edit) s.edit.mod.finish(s);
    s.menuWatch?.disconnect();
    s.menuWatch = null;
    s.win.remove();
    s.win = null;
    s.folder = null;
    endProbe();
}

const isOpen = () => !!s?.win;

function pressItem(key, el) {
    const r = el?.querySelector('.mst-wd-ic')?.getBoundingClientRect() ?? el?.getBoundingClientRect();
    const ok = press(key, r ? { left: r.left, top: r.top } : null);
    if (!ok) toast()?.warning('그 메뉴를 찾지 못했어요. 확장이 꺼졌을 수 있어요.');
    return ok;
}

async function startEdit() {
    if (!s.editMod) s.editMod = await import('./edit.js');
    if (!s?.win) return;
    s.edit = { mod: s.editMod, tab: 'look', picked: null };
    s.folder = s.folder ?? null;
    render();
    place();
}

function onClick(e) {
    if (!s?.win || s.drag?.justDropped) return;
    const t = e.target;
    const act = t.closest('[data-act]')?.dataset.act;
    if (act) {
        e.preventDefault();
        const d = M.D();
        switch (act) {
            case 'pin':
                d.pinned = !d.pinned;
                M.save();
                toast()?.info(d.pinned ? '창 고정: 아이콘이나 바깥을 눌러도 닫히지 않아요' : '창 고정을 풀었어요', '', { timeOut: 1800 });
                return render();
            case 'dock':
                d.dock.on = !d.dock.on;
                M.save();
                syncDock();
                if (d.dock.on && !d.dock.items.length) toast()?.info('꾸미기에서 아이콘을 눌러 "늘 떠 있는 줄에 두기"를 고르면 줄에 나와요', '', { timeOut: 3500 });
                else toast()?.info(d.dock.on ? '늘 떠 있는 줄을 켰어요' : '늘 떠 있는 줄을 껐어요', '', { timeOut: 1500 });
                return render();
            case 'edit':
                if (s.edit) {
                    s.edit.mod.finish(s);
                    s.edit = null;
                    render();
                    return place();
                }
                return void startEdit();
            case 'back':
                s.folder = null;
                if (s.edit) s.edit.picked = null;
                return render();
            default:
                if (s.edit) return s.edit.mod.onAct(s, act, t.closest('[data-act]'), e);
                return undefined;
        }
    }
    if (s.edit) return s.edit.mod.onClick(s, e);
    const app = t.closest('.mst-wd-app');
    if (!app) return;
    if (app.dataset.folder) {
        s.folder = app.dataset.folder;
        return render();
    }
    if (pressItem(app.dataset.key, app) && !M.D().pinned) close();
}

function onKeyIn(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.mst-wd-app')) {
        e.preventDefault();
        e.target.click();
    }
}

function onPointerDown(e) {
    const frame = e.target.closest('[data-frame]');
    if (frame && !e.target.closest('button, input')) {
        e.preventDefault();
        startFrame(frame.dataset.frame, e);
        return;
    }
    if (s.edit) s.edit.mod.onPointerDown(s, e);
}

function startFrame(kind, e) {
    const drag = frameDrag(kind === 'size' ? 'size' : 'move', e.clientX, e.clientY);
    s.drag = { frame: true };
    const move = (ev) => drag.move(ev.clientX, ev.clientY);
    const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        drag.end();
        if (s) s.drag = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
}

// the wand button opens ours instead of the list
function onButton(e) {
    const btn = buttonEl();
    if (!s || !btn || !btn.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    if (isOpen()) close();
    else open();
}

function onOutside(e) {
    if (!isOpen() || M.D().pinned) return;
    const t = e.target;
    if (s.win.contains(t) || buttonEl()?.contains(t) || t.closest?.('.mst-wd-dock, dialog, .popup, #toast-container, .mst-pfw, .mst-popup')) return;
    // a small menu an extension opened from our icon
    if (menuEl()?.contains(t)) return;
    close();
}

function onKey(e) {
    if (e.key !== 'Escape' || !isOpen() || document.querySelector('dialog[open]')) return;
    if (s.edit) {
        s.edit.mod.finish(s);
        s.edit = null;
        render();
        place();
        return;
    }
    close();
}

// --- dock: a row of chosen icons that floats all the time

export function syncDock() {
    const d = M.D();
    let dock = document.getElementById('mst-wd-dock');
    if (!s || !d.dock.on || !d.dock.items.length) {
        dock?.remove();
        return;
    }
    const live = new Map(readMenu().map((i) => [i.key, i]));
    // rows of late extensions are not in the menu yet: use what was noted when placed
    const items = d.dock.items.map((k) => live.get(k) || { key: k, label: d.dock.meta[k]?.label || k, icon: { fa: d.dock.meta[k]?.fa || 'fa-solid fa-cube' }, on: false });
    if (!dock) {
        dock = document.createElement('div');
        dock.id = 'mst-wd-dock';
        dock.className = 'mst-wd-dock';
        for (const type of ['mousedown', 'touchstart', 'pointerdown']) dock.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
        dock.addEventListener('click', (e) => {
            const app = e.target.closest('[data-key]');
            if (app && !dock.dataset.moved) pressItem(app.dataset.key, app);
        });
        dock.addEventListener('pointerdown', (e) => {
            if (!e.target.closest('.mst-wd-grip')) return;
            e.preventDefault();
            const r = dock.getBoundingClientRect();
            const x0 = e.clientX;
            const y0 = e.clientY;
            const move = (ev) => {
                dock.style.left = `${Math.round(r.left + ev.clientX - x0)}px`;
                dock.style.top = `${Math.round(r.top + ev.clientY - y0)}px`;
            };
            const up = () => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
                const now = dock.getBoundingClientRect();
                M.D().dock.place = { x: Math.round(now.left), y: Math.round(now.top) };
                M.save();
                placeDock(dock);
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
        });
        document.body.appendChild(dock);
    }
    const byKey = new Map(items.map((i) => [i.key, i]));
    dock.innerHTML = `<span class="mst-wd-grip" title="끌어서 옮기기"><i class="fa-solid fa-grip-vertical"></i></span>${items.map((i) => `<div class="mst-wd-dapp" role="button" tabindex="0" data-key="${esc(i.key)}" title="${esc(M.nameOf(i))}"><div class="mst-wd-ic" style="${colorVars(i.key)}">${iconInner(i)}</div></div>`).join('')}`;
    fillPictures(dock, byKey);
    paintVars();
    placeDock(dock);
}

function placeDock(dock) {
    const p = M.D().dock.place;
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const r = dock.getBoundingClientRect();
    const b = buttonEl()?.getBoundingClientRect();
    let x = p?.x ?? 8;
    let y = p?.y ?? (b ? b.top - r.height - 12 : vh - r.height - 70);
    x = Math.round(Math.min(vw - r.width - 4, Math.max(4, x)));
    y = Math.round(Math.min(vh - r.height - 4, Math.max(4, y)));
    dock.style.left = `${x}px`;
    dock.style.top = `${y}px`;
    const got = dock.getBoundingClientRect();
    if (Math.abs(got.left - x) > 1) dock.style.left = `${Math.round(x * 2 - got.left)}px`;
    if (Math.abs(got.top - y) > 1) dock.style.top = `${Math.round(y * 2 - got.top)}px`;
}

// --- module

export async function enable(ctx) {
    s = { ctx, win: null, items: [], sig: '', folder: null, edit: null, editMod: null, drag: null, menuWatch: null };
    M.init(ctx);
    if (M.importBreeze()) ctx.log.info('copied breeze wand drawer settings');
    document.documentElement.classList.add('mst-wd-on');
    ctx.cleanup(() => document.documentElement.classList.remove('mst-wd-on'));
    ctx.listen(window, 'click', onButton, true);
    ctx.listen(document, 'pointerdown', onOutside, true);
    ctx.listen(document, 'keydown', onKey, true);
    ctx.listen(window, 'resize', () => {
        if (s?.win) place();
        const dock = document.getElementById('mst-wd-dock');
        if (dock) placeDock(dock);
    });
    // the dock waits for extensions that add their rows late
    setTimeout(() => s && syncDock(), 1500);
    const t = ctx.st().eventTypes;
    if (t.APP_READY) ctx.on(t.APP_READY, () => s && syncDock());
    ctx.cleanup(() => document.getElementById('mst-wd-dock')?.remove());
}

export async function disable() {
    close();
    M.save(true);
    M.done();
    s = null;
}

export const state = () => s;
