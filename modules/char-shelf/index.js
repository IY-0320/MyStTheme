// Character list window: the character button at the top opens a floating
// window in place of SillyTavern's right drawer. One window, three looks
// (shelf, list, grid), search, sorting, filters, favorites and tag folders.
//
// The window draws from SillyTavern's data (data.js) and hands every real
// job back to SillyTavern: opening a chat, saving a favorite, the "new" and
// "import" buttons. While it is closed nothing watches or runs.
// A script that clicks the character button (SillyTavern does, for a pinned
// drawer) still opens SillyTavern's drawer: only a person's click is taken.

import * as D from './data.js';
import * as V from './view.js';

/** @type {null | any} */
let s = null;

const toast = () => globalThis.toastr;
const NARROW = 700;
const narrow = () => window.innerWidth < NARROW;
const isOpen = () => !!s?.win;

const buttonEl = () => document.getElementById('unimportantYes');
const stDrawer = () => document.getElementById('right-nav-panel');
const stDrawerOpen = () => !!stDrawer()?.classList.contains('openDrawer');

// --- drawing

function filters() {
    const d = D.D();
    return { query: s.query, fav: s.fav, groups: s.groups, onlyFolders: s.onlyFolders, tagState: s.tagState, sort: d.sort, folder: s.folder };
}

function folderTag() {
    return s.folder ? D.allTags().find((t) => t.id === s.folder) ?? null : null;
}

function render() {
    if (!s?.win) return;
    const d = D.D();
    const tag = folderTag();
    if (s.folder && !tag) s.folder = null;
    s.win.innerHTML = V.topHtml({ folderName: tag ? tag.name : null })
        + V.barHtml({ query: s.query, layout: d.layout })
        + '<div class="mst-cs-chipslot"></div><div class="mst-cs-body"></div>'
        + '<span class="mst-cs-corner" data-frame="size" title="크기 바꾸기"></span>';
    s.win.dataset.look = d.layout;
    renderBody();
}

/** Redraw what changes with a search or a filter, keeping the search box (and its keyboard). */
function renderBody({ keepScroll = false } = {}) {
    if (!s?.win) return;
    const d = D.D();
    const body = s.win.querySelector('.mst-cs-body');
    const slot = s.win.querySelector('.mst-cs-chipslot');
    if (!body || !slot) return;
    const top = body.scrollTop;
    const slides = keepScroll ? [...body.querySelectorAll('.mst-cs-slide')].map((x) => x.scrollLeft) : [];
    const chipsLeft = slot.firstElementChild?.scrollLeft ?? 0;
    const tag = folderTag();
    const shelfMode = d.layout === 'shelf' && !s.folder && !s.query;
    s.win.querySelectorAll('[data-layout]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layout === d.layout)));
    s.win.dataset.look = d.layout;
    if (shelfMode) {
        slot.innerHTML = '';
        body.innerHTML = V.shelfHtml(D.shelf(), D.isCurrent);
    } else {
        slot.innerHTML = V.chipsHtml({
            sort: d.sort, fav: s.fav, groups: s.groups, onlyFolders: s.onlyFolders,
            foldersOn: D.foldersOn() && !s.folder, tags: D.allTags().filter((t) => !D.folders().some((f) => f.id === t.id)), tagState: s.tagState,
        });
        if (slot.firstElementChild) slot.firstElementChild.scrollLeft = chipsLeft;
        const v = D.view(filters());
        // a shelf with a search shows the results as a grid
        const look = d.layout === 'shelf' ? 'grid' : d.layout;
        body.innerHTML = (tag ? V.folderHead(tag, D.membersOf(tag.id, D.entries()).length) : '') + V.listHtml(v, look, D.isCurrent);
    }
    if (keepScroll) {
        body.scrollTop = top;
        body.querySelectorAll('.mst-cs-slide').forEach((x, i) => { x.scrollLeft = slides[i] ?? 0; });
    } else {
        body.scrollTop = 0;
    }
}

// --- place and size

function bounds() {
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const topBar = document.getElementById('top-settings-holder') ?? document.getElementById('top-bar');
    const form = document.getElementById('send_form');
    const top = Math.max(8, Math.round((topBar?.getBoundingClientRect().bottom ?? 40) + 8));
    let bottom = Math.round(form?.getBoundingClientRect().top ?? vh) - 8;
    if (!(bottom > top + 240)) bottom = vh - 8;
    return { vw, vh, top, bottom };
}

function place() {
    if (!s?.win) return;
    const { vw, vh, top, bottom } = bounds();
    const saved = D.D().place[narrow() ? 'narrow' : 'wide'] ?? {};
    const win = s.win;
    win.classList.toggle('mst-cs-narrow', narrow());
    const minW = Math.min(300, vw - 16);
    const width = Math.round(Math.min(vw - 16, Math.max(minW, saved.w ?? (narrow() ? vw - 16 : Math.min(760, vw - 32)))));
    const height = Math.round(Math.min(vh - 16, Math.max(280, saved.h ?? (bottom - top))));
    const x = Math.round(Math.min(vw - width - 8, Math.max(8, saved.x ?? (vw - width) / 2)));
    const y = Math.round(Math.min(vh - height - 8, Math.max(8, saved.y ?? top)));
    Object.assign(win.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
    // SillyTavern can transform <html>; put the window where it was meant to be
    // (measured without the opening zoom, which moves the box a little)
    const was = [win.style.transition, win.style.transform];
    win.style.transition = 'none';
    win.style.transform = 'none';
    const got = win.getBoundingClientRect();
    [win.style.transition, win.style.transform] = was;
    if (Math.abs(got.left - x) > 1) win.style.left = `${Math.round(x * 2 - got.left)}px`;
    if (Math.abs(got.top - y) > 1) win.style.top = `${Math.round(y * 2 - got.top)}px`;
}

function remember(patch) {
    const d = D.D();
    const k = narrow() ? 'narrow' : 'wide';
    d.place[k] = { ...(d.place[k] ?? {}), ...patch };
    D.save();
}

function startFrame(kind, e) {
    const r = s.win.getBoundingClientRect();
    const left0 = parseFloat(s.win.style.left) || 0;
    const top0 = parseFloat(s.win.style.top) || 0;
    const x0 = e.clientX;
    const y0 = e.clientY;
    s.win.classList.add('mst-cs-moving');
    const move = (ev) => {
        const dx = ev.clientX - x0;
        const dy = ev.clientY - y0;
        if (kind === 'move') {
            s.win.style.left = `${Math.round(left0 + dx)}px`;
            s.win.style.top = `${Math.round(Math.max(0, top0 + dy))}px`;
        } else {
            s.win.style.width = `${Math.round(Math.max(280, r.width + dx))}px`;
            s.win.style.height = `${Math.round(Math.max(260, r.height + dy))}px`;
        }
    };
    const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (!s?.win) return;
        s.win.classList.remove('mst-cs-moving');
        const now = s.win.getBoundingClientRect();
        // the size is kept only when it was changed by hand
        if (kind === 'move') remember({ x: Math.round(now.left), y: Math.round(now.top) });
        else remember({ w: Math.round(now.width), h: Math.round(now.height) });
        place();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
}

// --- open and close

function open() {
    if (isOpen()) return;
    const win = document.createElement('div');
    win.className = 'mst-cs';
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-label', '캐릭터 목록');
    s.win = win;
    paintSolid(win);
    s.folder = null;
    s.menu = null;
    document.body.append(win);
    render();
    place();
    win.addEventListener('click', onClick);
    win.addEventListener('input', onInput);
    win.addEventListener('keydown', onKeyIn);
    win.addEventListener('pointerdown', onPointerDown);
    document.documentElement.classList.add('mst-cs-open');
    requestAnimationFrame(() => win.classList.add('mst-cs-show'));
}

/** The theme's panel tint without its see-through part (read once per opening). */
function paintSolid(win) {
    const probe = document.createElement('span');
    probe.style.color = 'var(--SmartThemeBlurTintColor, #222)';
    document.body.append(probe);
    const got = getComputedStyle(probe).color;
    probe.remove();
    const m = got.startsWith('rgb') ? got.match(/[\d.]+/g) : null;
    if (m && m.length >= 3) win.style.setProperty('--cs-solid', `rgb(${m[0]} ${m[1]} ${m[2]})`);
}

function close() {
    if (!s?.win) return;
    clearTimeout(s.typing);
    s.win.remove();
    s.win = null;
    s.menu = null;
    document.documentElement.classList.remove('mst-cs-open');
}

// --- menus

function closeMenu() {
    s.menu?.remove();
    s.menu = null;
}

function openMenu(kind, anchor) {
    closeMenu();
    const box = document.createElement('div');
    box.innerHTML = V.menuHtml(kind, D.D().sort);
    const menu = box.firstElementChild;
    s.win.append(menu);
    const wr = s.win.getBoundingClientRect();
    const ar = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth;
    let left = ar.left - wr.left;
    if (left + mw > wr.width - 8) left = Math.max(8, ar.right - wr.left - mw);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(ar.bottom - wr.top + 6)}px`;
    s.menu = menu;
}

/** The + menu presses SillyTavern's own buttons above its character list. */
async function addThing(id) {
    const ids = { create: 'rm_button_create', file: 'character_import_button', url: 'external_import_button', group: 'rm_button_group_chats' };
    const btn = document.getElementById(ids[id]);
    if (!btn) return;
    close();
    // a file picker opens only inside the press itself (Safari), so no waiting
    if (id === 'file' || id === 'url') {
        btn.click();
        return;
    }
    if (!stDrawerOpen()) buttonEl()?.click();
    await new Promise((r) => setTimeout(r, 60));
    btn.click();
}

// --- presses

function entryOf(el) {
    const key = el?.closest('[data-key]')?.dataset.key;
    return key ? D.entries().find((e) => e.key === key) ?? null : null;
}

async function onClick(e) {
    const t = e.target;
    if (s.dragged) {
        s.dragged = false;
        e.preventDefault();
        return;
    }
    const mi = t.closest('[data-add], [data-sort]');
    if (mi) {
        closeMenu();
        if (mi.dataset.add) {
            addThing(mi.dataset.add);
        } else {
            D.D().sort = mi.dataset.sort;
            D.save();
            renderBody();
        }
        return;
    }
    if (s.menu && !t.closest('.mst-cs-menu')) closeMenu();
    const act = t.closest('[data-act]')?.dataset.act;
    if (act === 'fav') {
        const ent = entryOf(t);
        if (!ent) return;
        try {
            await D.toggleFav(ent);
            renderBody({ keepScroll: true });
        } catch (err) {
            s.ctx.log.warn('favorite failed', err);
            toast()?.error('즐겨찾기를 저장하지 못했어요');
        }
        return;
    }
    if (act) {
        doAct(act, t.closest('[data-act]'));
        return;
    }
    const lay = t.closest('[data-layout]')?.dataset.layout;
    if (lay) {
        D.D().layout = lay;
        D.save();
        renderBody();
        return;
    }
    const tag = t.closest('[data-tag]')?.dataset.tag;
    if (tag) {
        const now = s.tagState[tag];
        if (!now) s.tagState[tag] = 'on';
        else if (now === 'on') s.tagState[tag] = 'out';
        else delete s.tagState[tag];
        renderBody();
        return;
    }
    const folder = t.closest('[data-folder]')?.dataset.folder;
    if (folder) {
        s.folder = folder;
        s.query = '';
        render();
        return;
    }
    const ent = entryOf(t);
    if (ent) {
        close();
        try {
            await D.openEntry(ent);
        } catch (err) {
            s?.ctx.log.warn('open failed', err);
        }
    }
}

function doAct(act, el) {
    if (act === 'close') close();
    else if (act === 'back') {
        s.folder = null;
        render();
    } else if (act === 'st') {
        close();
        // an untrusted click goes through to SillyTavern's drawer
        buttonEl()?.click();
    } else if (act === 'add') {
        if (s.menu?.dataset.menu === 'add') closeMenu();
        else openMenu('add', el);
    } else if (act === 'sort') {
        if (s.menu?.dataset.menu === 'sort') closeMenu();
        else openMenu('sort', el);
    } else if (act === 'onlyfav' || act === 'groups' || act === 'onlyfolders') {
        const k = { onlyfav: 'fav', groups: 'groups', onlyfolders: 'onlyFolders' }[act];
        s[k] = !s[k];
        renderBody();
    }
}

function onInput(e) {
    if (e.target.dataset?.field !== 'query') return;
    s.query = e.target.value;
    clearTimeout(s.typing);
    // Korean comes one jamo at a time: draw once the typing pauses
    s.typing = setTimeout(() => s?.win && renderBody(), 160);
}

function onKeyIn(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role="button"]')) {
        e.preventDefault();
        e.target.click();
    }
}

// mouse users drag a shelf row sideways
function onPointerDown(e) {
    const frame = e.target.closest('[data-frame]');
    if (frame && !e.target.closest('button, input')) {
        e.preventDefault();
        startFrame(frame.dataset.frame, e);
        return;
    }
    const slide = e.target.closest('.mst-cs-slide, .mst-cs-faces, .mst-cs-chips');
    if (!slide || e.pointerType !== 'mouse' || e.button !== 0) return;
    const x0 = e.clientX;
    const left0 = slide.scrollLeft;
    let moved = false;
    const move = (ev) => {
        const dx = ev.clientX - x0;
        if (!moved && Math.abs(dx) < 6) return;
        moved = true;
        slide.scrollLeft = left0 - dx;
    };
    const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        if (moved && s) s.dragged = true;
        setTimeout(() => { if (s) s.dragged = false; }, 0);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
}

// --- outside

function onButton(e) {
    const btn = buttonEl();
    if (!s || !btn || !e.isTrusted || !btn.contains(e.target)) return;
    // SillyTavern's drawer is open (pinned, or opened from our window): let it close
    if (stDrawerOpen()) {
        close();
        return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (isOpen()) close();
    else open();
}

function onOutside(e) {
    if (!isOpen()) return;
    const t = e.target;
    if (s.win.contains(t) || buttonEl()?.contains(t) || t.closest?.('dialog, .popup, #toast-container, #shadow_popup, .mst-wd, .mst-wd-dock')) return;
    close();
}

function onKey(e) {
    if (e.key !== 'Escape' || !isOpen() || document.querySelector('dialog[open]')) return;
    if (s.menu) closeMenu();
    else if (s.folder) {
        s.folder = null;
        render();
    } else close();
    e.preventDefault();
}

let redrawTimer = 0;
function redrawSoon() {
    if (!isOpen()) return;
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(() => isOpen() && renderBody({ keepScroll: true }), 120);
}

export async function enable(ctx) {
    s = { ctx, win: null, folder: null, query: '', fav: false, groups: false, onlyFolders: false, tagState: {}, menu: null, typing: 0, dragged: false };
    D.init(ctx);
    if (D.importBreeze()) ctx.log.info('copied breeze character window place');
    ctx.listen(window, 'click', onButton, true);
    ctx.listen(document, 'pointerdown', onOutside, true);
    ctx.listen(document, 'keydown', onKey, true);
    ctx.listen(window, 'resize', () => s?.win && place());
    const t = ctx.st().eventTypes;
    for (const name of ['CHARACTER_EDITED', 'CHARACTER_DELETED', 'CHARACTER_RENAMED', 'GROUP_UPDATED', 'CHAT_CHANGED', 'CHARACTER_PAGE_LOADED']) {
        if (t[name]) ctx.on(t[name], redrawSoon);
    }
    ctx.cleanup(() => clearTimeout(redrawTimer));
}

export async function disable() {
    close();
    D.done();
    s = null;
}

/** For tests. */
export const state = () => s;
