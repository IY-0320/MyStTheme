// Character list window: the character button at the top opens a floating
// window in place of SillyTavern's right drawer. One window, three looks
// (shelf, list, grid), search, sorting, filters, favorites and tag folders;
// an info screen, SillyTavern's card editor lent into the window (editor.js),
// a folder manager (manage.js), a card text window that reads and saves any
// character's card without opening its chat (card.js), and picking many.
//
// The window draws from SillyTavern's data (data.js) and hands every real
// job back to SillyTavern: opening a chat, saving a favorite, the "new" and
// "import" buttons. While it is closed nothing watches or runs.
// A script that clicks the character button (SillyTavern does, for a pinned
// drawer) still opens SillyTavern's drawer: only a person's click is taken.

import * as D from './data.js';
import * as V from './view.js';
import * as T from './tags.js';
import * as E from './editor.js';
import * as M from './manage.js';
import * as C from './card.js';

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

/** Draw the whole window for the screen we are on (main, info, editor, manage). */
function render() {
    if (!s?.win) return;
    if (s.mode !== 'editor') E.giveBack();
    closeMenu();
    const d = D.D();
    const corner = '<span class="mst-cs-corner" data-frame="size" title="크기 바꾸기"></span>';
    s.win.dataset.mode = s.mode;
    if (s.mode === 'main') {
        const tag = folderTag();
        if (s.folder && !tag) s.folder = null;
        if (d.layout === 'shelf') s.picking = false;
        s.win.innerHTML = V.topHtml({ back: !!s.folder })
            + V.barHtml({ query: s.query, layout: d.layout, picking: s.picking })
            + '<div class="mst-cs-chipslot"></div><div class="mst-cs-body"></div><div class="mst-cs-pickslot"></div>' + corner;
        renderBody();
        return;
    }
    const back = true;
    const title = s.mode === 'manage' ? '' : (D.byKey(s.info)?.name ?? '');
    s.win.innerHTML = V.topHtml({ back, manage: false, title: s.mode === 'editor' || s.mode === 'card' ? title : '' }) + '<div class="mst-cs-body"></div>' + corner;
    renderBody();
}

/** Redraw what changes with a search, a filter or a tag, keeping the search box (and its keyboard). */
function renderBody({ keepScroll = false } = {}) {
    if (!s?.win) return;
    const body = s.win.querySelector('.mst-cs-body');
    if (!body) return;
    const top = body.scrollTop;
    if (s.mode === 'info') {
        const e = D.byKey(s.info);
        if (!e) {
            s.mode = 'main';
            render();
            return;
        }
        const tags = T.idsOf(e.tagKey).map((id) => T.byId(id)).filter(Boolean);
        body.innerHTML = V.infoHtml(e, { ...(s.infoData ?? {}), tags, current: D.isCurrent(e) });
        body.scrollTop = keepScroll ? top : 0;
        return;
    }
    if (s.mode === 'manage') {
        body.innerHTML = M.html(s.openTag, D.foldersOn());
        body.scrollTop = keepScroll ? top : 0;
        return;
    }
    if (s.mode === 'editor') {
        if (!body.querySelector('.mst-cs-host')) body.innerHTML = '<div class="mst-cs-host"></div>';
        return;
    }
    if (s.mode === 'card') {
        body.innerHTML = C.html({ ...s.card, others: cardOthers() });
        body.scrollTop = keepScroll ? top : 0;
        body.querySelectorAll('textarea[data-card]').forEach(grow);
        return;
    }
    const d = D.D();
    const slot = s.win.querySelector('.mst-cs-chipslot');
    const pickSlot = s.win.querySelector('.mst-cs-pickslot');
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
        s.shown = v.items.map((e) => e.key);
        // a shelf with a search shows the results as a grid
        const look = d.layout === 'shelf' ? 'grid' : d.layout;
        body.innerHTML = (tag ? V.folderHead(tag, D.membersOf(tag.id, D.entries()).length) : '') + V.listHtml(v, look, D.isCurrent, s.picking ? s.pick : null);
    }
    pickSlot.innerHTML = s.picking ? V.pickBarHtml(s.pick.size) : '';
    if (keepScroll) {
        body.scrollTop = top;
        body.querySelectorAll('.mst-cs-slide').forEach((x, i) => { x.scrollLeft = slides[i] ?? 0; });
    } else {
        body.scrollTop = 0;
    }
}

// --- screens

function goMain() {
    s.mode = 'main';
    s.info = null;
    render();
}

async function goInfo(e) {
    s.mode = 'info';
    s.info = e.key;
    s.infoData = null;
    render();
    const key = e.key;
    const data = await D.details(e);
    if (!s?.win || s.info !== key || s.mode !== 'info') return;
    s.infoData = data;
    renderBody({ keepScroll: true });
    if (e.kind === 'char') {
        const n = await D.chatCount(e);
        if (!s?.win || s.info !== key || s.mode !== 'info') return;
        s.infoData = { ...s.infoData, chats: n };
        renderBody({ keepScroll: true });
    } else {
        s.infoData = { ...s.infoData };
    }
}

/** The open chat's card (or group) editor inside the window. */
async function goEditor(e, from = 'main') {
    s.mode = 'editor';
    s.info = e.key;
    s.backTo = from;
    render();
    const host = s.win.querySelector('.mst-cs-host');
    const ok = await E.lend(host, e.kind, () => {
        if (s?.win && s.mode === 'editor') goBack();
    });
    if (!ok && s?.win && s.mode === 'editor') {
        toast()?.warning('편집 칸을 열지 못했어요');
        goMain();
    }
}

// --- card text window

/** Characters for the card picker, by name. */
function cardOthers() {
    return D.sortList(D.entries().filter((e) => e.kind === 'char'), 'name').map((e) => ({ avatar: e.tagKey, name: e.name }));
}

function grow(ta) {
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight + 2, Math.round(window.innerHeight * 0.7))}px`;
}

/** Any character's card text, without opening its chat (the open chat's card uses the full editor). */
async function goCard(e, from = 'main') {
    if (e.kind !== 'char') return;
    if (D.isCurrent(e)) {
        await editEntry(e);
        return;
    }
    leaveCard();
    s.mode = 'card';
    s.info = e.key;
    s.backTo = from;
    s.card = { avatar: e.tagKey, name: e.name, values: null, open: new Set(), saving: false, error: '' };
    render();
    const avatar = e.tagKey;
    try {
        const got = await C.load(avatar);
        if (!s?.win || s.mode !== 'card' || s.card.avatar !== avatar) return;
        s.card.values = got.values;
        if (got.name) s.card.name = got.name;
        // fields with a draft open as text boxes again
        for (const id of Object.keys(C.draftOf(avatar))) s.card.open.add(id);
    } catch (err) {
        s.ctx.log.warn('card load failed', err);
        if (!s?.win || s.mode !== 'card' || s.card.avatar !== avatar) return;
        s.card.error = '카드를 불러오지 못했어요';
    }
    renderBody();
}

/** Leaving the card screen keeps its drafts; say so once. */
function leaveCard() {
    if (s?.mode === 'card' && s.card && C.dirty(s.card.avatar)) {
        toast()?.info('저장하지 않은 고침은 다시 열면 그대로 있어요');
    }
}

/** After typing: the field's mark, its length and the save bar, without redrawing the text boxes. */
function cardTyped(ta) {
    const c = s.card;
    if (!c?.values) return;
    const id = ta.dataset.card;
    C.setDraft(c.avatar, id, ta.value, c.values[id]);
    grow(ta);
    const sec = ta.closest('[data-sec]');
    const changed = id in C.draftOf(c.avatar);
    sec?.classList.toggle('mst-cs-changed', changed);
    const h = sec?.querySelector('h4');
    if (h) {
        const label = C.FIELDS.find((f) => f.id === id)?.label ?? '';
        h.innerHTML = `${label}${changed ? ' <small class="mst-cs-changedmark">고침</small>' : ''}<span class="mst-cs-grow"></span><small class="mst-cs-dim">${ta.value.length.toLocaleString()}자</small>`;
    }
    const n = Object.keys(C.draftOf(c.avatar)).length;
    const foot = s.win.querySelector('.mst-cs-cardfoot');
    if (foot) {
        foot.classList.toggle('mst-cs-show', n > 0);
        foot.querySelector('small').textContent = n ? `고친 칸 ${n}개` : '';
        foot.querySelectorAll('button').forEach((b) => { b.disabled = !n || c.saving; });
    }
}

async function cardSave() {
    const c = s.card;
    const changes = C.draftOf(c.avatar);
    if (!c?.values || !Object.keys(changes).length || c.saving) return;
    c.saving = true;
    renderBody({ keepScroll: true });
    try {
        await C.save(c.avatar, c.name, changes);
        if (!s?.card || s.card.avatar !== c.avatar) return;
        Object.assign(c.values, changes);
        c.open = new Set();
        toast()?.success('카드를 저장했어요');
    } catch (err) {
        s.ctx.log.warn('card save failed', err);
        toast()?.error('카드를 저장하지 못했어요');
    } finally {
        c.saving = false;
        if (s?.win && s.mode === 'card') renderBody({ keepScroll: true });
    }
}

function goBack() {
    if (s.mode === 'card') {
        leaveCard();
        const e = s.backTo === 'info' && s.info ? D.byKey(s.info) : null;
        if (e) {
            goInfo(e);
            return;
        }
        goMain();
        return;
    }
    if (s.mode === 'editor' && s.backTo === 'info' && s.info) {
        const e = D.byKey(s.info);
        E.giveBack();
        if (e) {
            goInfo(e);
            return;
        }
    }
    if (s.mode === 'main' && s.folder) s.folder = null;
    goMain();
}

/** The entry of the open chat, if any. */
function currentEntry() {
    return D.entries().find((e) => D.isCurrent(e)) ?? null;
}

async function editEntry(e) {
    if (!D.isCurrent(e)) {
        s.lending = true;
        try {
            await D.openEntry(e);
            for (let i = 0; i < 100 && !D.isCurrent(e); i++) await new Promise((r) => setTimeout(r, 50));
        } finally {
            if (s) s.lending = false;
        }
        if (!s?.win) return;
        if (!D.isCurrent(e)) {
            toast()?.warning('대화를 열지 못했어요');
            return;
        }
    }
    goEditor(D.byKey(e.key) ?? e, s.mode === 'info' ? 'info' : 'main');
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
    s.picking = false;
    s.pick = new Set();
    document.body.append(win);
    win.addEventListener('click', onClick);
    win.addEventListener('input', onInput);
    win.addEventListener('change', onChange);
    win.addEventListener('keydown', onKeyIn);
    win.addEventListener('pointerdown', onPointerDown);
    document.documentElement.classList.add('mst-cs-open');
    // with a chat open, its card comes first (like SillyTavern's drawer)
    const cur = currentEntry();
    if (cur) goEditor(cur, 'main');
    else goMain();
    place();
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
    leaveCard();
    clearTimeout(s.typing);
    // the editor goes back to the drawer before the window goes
    E.giveBack();
    s.win.remove();
    s.win = null;
    s.menu = null;
    s.mode = 'main';
    document.documentElement.classList.remove('mst-cs-open');
}

// --- menus

function closeMenu() {
    s.menu?.remove();
    s.menu = null;
    s.tagKeys = null;
}

function showMenu(html, anchor) {
    closeMenu();
    const box = document.createElement('div');
    box.innerHTML = html;
    const menu = box.firstElementChild;
    s.win.append(menu);
    s.menu = menu;
    s.anchor = anchor;
    placeMenu();
    return menu;
}

function placeMenu() {
    const menu = s.menu;
    const anchor = s.anchor;
    if (!menu || !anchor?.isConnected) return;
    const wr = s.win.getBoundingClientRect();
    const ar = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    let left = ar.left - wr.left;
    if (left + mw > wr.width - 8) left = Math.max(8, ar.right - wr.left - mw);
    let top = ar.bottom - wr.top + 6;
    // no room below (the pick bar): open upward
    if (top + mh > wr.height - 8) top = Math.max(8, ar.top - wr.top - mh - 6);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
}

function openTagMenu(keys, anchor) {
    showMenu(V.tagMenuHtml(D.allTags(), (id) => T.share(keys, id)), anchor);
    s.tagKeys = keys;
}

function refreshTagMenu() {
    if (!s.menu || !s.tagKeys) return;
    const keys = s.tagKeys;
    const list = s.menu.querySelector('.mst-cs-taglist');
    const scroll = list?.scrollTop ?? 0;
    const box = document.createElement('div');
    box.innerHTML = V.tagMenuHtml(D.allTags(), (id) => T.share(keys, id));
    const fresh = box.firstElementChild.querySelector('.mst-cs-taglist');
    if (list && fresh) {
        list.replaceWith(fresh);
        fresh.scrollTop = scroll;
    }
}

function newTagFromMenu() {
    const input = s.menu?.querySelector('[data-field="newtag"]');
    const name = input?.value.trim();
    if (!name || !s.tagKeys) return;
    const tag = T.create(name);
    if (tag) T.setTag(s.tagKeys, tag.id, true);
    input.value = '';
    refreshTagMenu();
    renderBody({ keepScroll: true });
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

// --- asking

async function askDelete(n) {
    const c = s.ctx.st();
    const text = `<h3>캐릭터 ${n}명을 지울까요?</h3><p>지운 캐릭터는 되돌릴 수 없어요.</p>`;
    try {
        const popup = new c.Popup(text, c.POPUP_TYPE.CONFIRM, '', {
            okButton: '지우기', cancelButton: '그만두기',
            customInputs: [{ id: 'mst-cs-delchats', label: '채팅 파일도 같이 지우기', type: 'checkbox', defaultState: false }],
        });
        const ok = await popup.show();
        return { ok: ok === c.POPUP_RESULT.AFFIRMATIVE, chats: !!popup.inputResults?.get('mst-cs-delchats') };
    } catch {
        return { ok: !!(await c.Popup.show.confirm(`캐릭터 ${n}명을 지울까요?`, '지운 캐릭터는 되돌릴 수 없어요.')), chats: false };
    }
}

// --- presses

function entryOf(el) {
    const key = el?.closest('[data-key]')?.dataset.key;
    return key ? D.byKey(key) : null;
}

const inHost = (t) => !!t.closest?.('.mst-cs-host');

async function onClick(e) {
    const t = e.target;
    // inside the lent editor everything is SillyTavern's
    if (inHost(t)) return;
    if (s.dragged) {
        s.dragged = false;
        e.preventDefault();
        return;
    }
    const mi = t.closest('[data-add], [data-sort], [data-tagpick]');
    if (mi) {
        if (mi.dataset.tagpick) {
            const id = mi.dataset.tagpick;
            T.setTag(s.tagKeys, id, T.share(s.tagKeys, id) !== 'all');
            refreshTagMenu();
            renderBody({ keepScroll: true });
            return;
        }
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
    if (t.closest('.mst-cs-menu')) {
        if (t.closest('[data-act="newtag"]')) newTagFromMenu();
        return;
    }
    if (s.menu) closeMenu();
    const actEl = t.closest('[data-act]');
    const act = actEl?.dataset.act;
    if (act) {
        await doAct(act, actEl, t);
        return;
    }
    const bulk = t.closest('[data-bulk]')?.dataset.bulk;
    if (bulk) {
        await doBulk(bulk, t.closest('[data-bulk]'));
        return;
    }
    const untag = t.closest('[data-untag]')?.dataset.untag;
    if (untag) {
        const ent = entryOf(t);
        if (ent) T.setTag([ent.tagKey], untag, false);
        renderBody({ keepScroll: true });
        return;
    }
    if (s.mode === 'manage') {
        onManageClick(t);
        return;
    }
    const cardOpen = t.closest('[data-cardopen]')?.dataset.cardopen;
    if (cardOpen && s.mode === 'card') {
        openCardField(cardOpen);
        return;
    }
    const lay = t.closest('[data-layout]')?.dataset.layout;
    if (lay) {
        D.D().layout = lay;
        D.save();
        render();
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
    const ent = s.mode === 'main' ? entryOf(t) : null;
    if (!ent) return;
    if (s.picking) {
        if (s.pick.has(ent.key)) s.pick.delete(ent.key);
        else s.pick.add(ent.key);
        renderBody({ keepScroll: true });
        return;
    }
    close();
    try {
        await D.openEntry(ent);
    } catch (err) {
        s?.ctx.log.warn('open failed', err);
    }
}

async function doAct(act, el, t) {
    const ent = entryOf(t);
    switch (act) {
        case 'close': close(); return;
        case 'back': goBack(); return;
        case 'st':
            close();
            // an untrusted click goes through to SillyTavern's drawer
            buttonEl()?.click();
            return;
        case 'add':
            if (s.menu?.dataset.menu === 'add') closeMenu();
            else showMenu(V.menuHtml('add'), el);
            return;
        case 'sort':
            if (s.menu?.dataset.menu === 'sort') closeMenu();
            else showMenu(V.menuHtml('sort', D.D().sort), el);
            return;
        case 'manage':
            s.mode = 'manage';
            s.openTag = null;
            render();
            return;
        case 'onlyfav': case 'groups': case 'onlyfolders': {
            const k = { onlyfav: 'fav', groups: 'groups', onlyfolders: 'onlyFolders' }[act];
            s[k] = !s[k];
            renderBody();
            return;
        }
        case 'pick':
            s.picking = !s.picking;
            s.pick = new Set();
            render();
            return;
        case 'pickall': {
            const all = s.shown ?? [];
            if (all.every((k) => s.pick.has(k))) s.pick = new Set();
            else s.pick = new Set(all);
            renderBody({ keepScroll: true });
            return;
        }
        case 'fav':
            if (!ent) return;
            try {
                await D.toggleFav(ent);
                renderBody({ keepScroll: true });
            } catch (err) {
                s.ctx.log.warn('favorite failed', err);
                toast()?.error('즐겨찾기를 저장하지 못했어요');
            }
            return;
        case 'tags':
            if (ent) openTagMenu([ent.tagKey], el);
            return;
        case 'info':
            if (ent) goInfo(ent);
            return;
        case 'openchat':
            if (!ent) return;
            close();
            await D.openEntry(ent);
            return;
        case 'edit':
            if (ent) await editEntry(ent);
            return;
        case 'card':
            if (ent) await goCard(ent, s.mode === 'info' ? 'info' : 'main');
            return;
        case 'cardall': {
            const c = s.card;
            if (!c?.values) return;
            c.open = c.open.size ? new Set(Object.keys(C.draftOf(c.avatar))) : new Set(C.FIELDS.map((f) => f.id));
            renderBody({ keepScroll: true });
            return;
        }
        case 'cardsave':
            await cardSave();
            return;
        case 'carddrop':
            if (!s.card) return;
            C.dropDraft(s.card.avatar);
            s.card.open = new Set();
            renderBody({ keepScroll: true });
            return;
        case 'dupe':
            if (!ent) return;
            await runJob(async () => {
                const n = await D.duplicate([ent]);
                toast()?.success(`${n}명을 복제했어요`);
            });
            return;
        case 'delete': {
            if (!ent) return;
            const ask = await askDelete(1);
            if (!ask.ok) return;
            await runJob(async () => {
                await D.deleteChars([ent], ask.chats);
                toast()?.success('지웠어요');
                goMain();
            });
            return;
        }
        case 'newfolder': {
            const c = s.ctx.st();
            const name = await c.Popup.show.input('새 폴더', '폴더 이름을 적어 주세요', '');
            if (!name || !String(name).trim()) return;
            if (T.byName(name)) {
                toast()?.warning('같은 이름의 태그가 이미 있어요');
                return;
            }
            const tag = T.create(name, 'OPEN');
            s.openTag = tag?.id ?? null;
            renderBody({ keepScroll: true });
            return;
        }
        case 'texpand': {
            const id = t.closest('[data-tagrow]')?.dataset.tagrow;
            s.openTag = s.openTag === id ? null : id;
            renderBody({ keepScroll: true });
            return;
        }
        case 'tdelete': {
            const id = t.closest('[data-tagrow]')?.dataset.tagrow;
            const tag = id ? T.byId(id) : null;
            if (!tag) return;
            const ok = await s.ctx.st().Popup.show.confirm(`'${tag.name}' 태그를 지울까요?`, `붙어 있는 ${T.uses(id).length}명에게서도 떼어져요.`);
            if (!ok) return;
            T.remove(id);
            s.openTag = null;
            renderBody({ keepScroll: true });
            return;
        }
        default:
    }
}

function onManageClick(t) {
    const id = t.closest('[data-tagrow]')?.dataset.tagrow;
    if (!id) return;
    const color = t.closest('[data-color]');
    if (color) {
        T.setColor(id, color.dataset.color);
        renderBody({ keepScroll: true });
        return;
    }
    const type = t.closest('[data-ttype]')?.dataset.ttype;
    if (type) {
        T.setType(id, type);
        renderBody({ keepScroll: true });
    }
}

async function doBulk(kind, el) {
    const list = [...s.pick].map((k) => D.byKey(k)).filter(Boolean);
    if (!list.length) return;
    if (kind === 'tags') {
        openTagMenu(list.map((e) => e.tagKey), el);
        return;
    }
    await runJob(async () => {
        if (kind === 'fav') {
            const on = await D.favMany(list);
            toast()?.success(on ? '즐겨찾기에 넣었어요' : '즐겨찾기에서 뺐어요');
        } else if (kind === 'dupe') {
            const n = await D.duplicate(list);
            toast()?.success(n ? `${n}명을 복제했어요` : '그룹은 복제하지 않아요');
            s.pick = new Set();
        } else if (kind === 'delete') {
            const chars = list.filter((e) => e.kind === 'char' && !D.isCurrent(e));
            const skipped = list.length - chars.length;
            if (!chars.length) {
                toast()?.info('지금 대화 중인 캐릭터와 그룹은 여기서 지우지 않아요');
                return;
            }
            const ask = await askDelete(chars.length);
            if (!ask.ok) return;
            const n = await D.deleteChars(chars, ask.chats);
            toast()?.success(`${n}명을 지웠어요${skipped ? ` (지금 대화 중인 캐릭터·그룹 ${skipped}개는 뺐어요)` : ''}`);
            s.pick = new Set();
        }
    });
}

async function runJob(fn) {
    if (s.busy) return;
    s.busy = true;
    s.win?.classList.add('mst-cs-busy');
    try {
        await fn();
    } catch (err) {
        s.ctx.log.warn('job failed', err);
        toast()?.error('하지 못했어요. 잠시 뒤에 다시 해 주세요');
    } finally {
        if (s) {
            s.busy = false;
            s.win?.classList.remove('mst-cs-busy');
            renderBody({ keepScroll: true });
        }
    }
}

function openCardField(id) {
    s.card.open.add(id);
    renderBody({ keepScroll: true });
    const ta = s.win.querySelector(`textarea[data-card="${id}"]`);
    ta?.focus({ preventScroll: true });
}

function onInput(e) {
    if (inHost(e.target)) return;
    if (e.target.dataset?.card) {
        cardTyped(e.target);
        return;
    }
    if (e.target.dataset?.field !== 'query') return;
    s.query = e.target.value;
    clearTimeout(s.typing);
    // Korean comes one jamo at a time: draw once the typing pauses
    s.typing = setTimeout(() => s?.win && renderBody(), 160);
}

function onChange(e) {
    const t = e.target;
    if (inHost(t)) return;
    const f = t.dataset?.field;
    if (f === 'tname') {
        const id = t.closest('[data-tagrow]')?.dataset.tagrow;
        if (id && !T.rename(id, t.value)) {
            if (String(t.value).trim()) toast()?.warning('같은 이름의 태그가 이미 있어요');
            t.value = T.byId(id)?.name ?? '';
        }
    } else if (f === 'bogus') {
        T.setFoldersOn(t.checked);
    } else if (f === 'cardpick') {
        const next = D.entries().find((x) => x.kind === 'char' && x.tagKey === t.value);
        if (next) goCard(next, s.backTo);
    }
}

function onKeyIn(e) {
    if (inHost(e.target)) return;
    if (e.key === 'Enter' && e.target.dataset?.field === 'newtag') {
        e.preventDefault();
        newTagFromMenu();
        return;
    }
    if (e.key === 'Enter' && e.target.dataset?.field === 'tname') {
        e.preventDefault();
        e.target.blur();
        return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.cardopen) {
        e.preventDefault();
        openCardField(e.target.dataset.cardopen);
        return;
    }
    if ((e.key === 's' || e.key === 'S') && (e.ctrlKey || e.metaKey) && s.mode === 'card') {
        e.preventDefault();
        cardSave();
        return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role="button"]')) {
        e.preventDefault();
        e.target.click();
    }
}

function onPointerDown(e) {
    if (inHost(e.target)) return;
    const frame = e.target.closest('[data-frame]');
    if (frame && !e.target.closest('button, input')) {
        e.preventDefault();
        startFrame(frame.dataset.frame, e);
        return;
    }
    if (e.target.closest('[data-grip]')) {
        M.dragRow(e, s.win.querySelector('.mst-cs-mlist'), (order) => {
            T.reorder(order);
            renderBody({ keepScroll: true });
        });
        return;
    }
    // mouse users drag a shelf row sideways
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

// windows SillyTavern opens from the editor sit outside ours
const OURS_TOO = 'dialog, .popup, #toast-container, #shadow_popup, .mst-wd, .mst-wd-dock, #character_popup, .ui-autocomplete, .select2-container, .select2-dropdown, #export_format_popup, .list-group, .ctx-menu, #dialogue_popup';

function onOutside(e) {
    if (!isOpen()) return;
    const t = e.target;
    if (s.win.contains(t) || buttonEl()?.contains(t) || t.closest?.(OURS_TOO)) return;
    close();
}

function onKey(e) {
    if (e.key !== 'Escape' || !isOpen() || document.querySelector('dialog[open]')) return;
    // Escape in the lent editor's fields stays with SillyTavern's own handling
    if (s.menu) closeMenu();
    else if (s.mode !== 'main' || s.folder) goBack();
    else close();
    e.preventDefault();
}

let redrawTimer = 0;
function redrawSoon() {
    // the editor is SillyTavern's own and the card screen holds text boxes: neither is redrawn
    if (!isOpen() || s.mode === 'editor' || s.mode === 'card') return;
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(() => isOpen() && s.mode !== 'editor' && s.mode !== 'card' && renderBody({ keepScroll: true }), 120);
}

function onChatChanged() {
    if (!isOpen() || s.mode !== 'editor' || s.lending) {
        redrawSoon();
        return;
    }
    // the chat finished loading for the card we show: fill it again; another chat: back to the list
    const cur = currentEntry();
    if (cur && cur.key === s.info) goEditor(cur, s.backTo);
    else goMain();
}

export async function enable(ctx) {
    s = {
        ctx, win: null, mode: 'main', info: null, infoData: null, backTo: 'main', openTag: null,
        folder: null, query: '', fav: false, groups: false, onlyFolders: false, tagState: {},
        card: null, menu: null, anchor: null, tagKeys: null, typing: 0, dragged: false, picking: false, pick: new Set(), shown: [], busy: false, lending: false,
    };
    D.init(ctx);
    T.init(ctx);
    C.init(ctx);
    if (D.importBreeze()) ctx.log.info('copied breeze character window place');
    ctx.listen(window, 'click', onButton, true);
    // the dream theme's half moon ("서재") asks for this window
    ctx.listen(window, 'mst:char-shelf-open', (e) => {
        if (e.detail) e.detail.handled = true;
        if (!isOpen()) open();
    });
    ctx.listen(document, 'pointerdown', onOutside, true);
    ctx.listen(document, 'keydown', onKey, true);
    ctx.listen(window, 'resize', () => {
        if (!s?.win) return;
        place();
        placeMenu();
    });
    const t = ctx.st().eventTypes;
    for (const name of ['CHARACTER_EDITED', 'CHARACTER_DELETED', 'CHARACTER_RENAMED', 'GROUP_UPDATED', 'CHARACTER_PAGE_LOADED']) {
        if (t[name]) ctx.on(t[name], redrawSoon);
    }
    if (t.CHAT_CHANGED) ctx.on(t.CHAT_CHANGED, onChatChanged);
    ctx.cleanup(() => clearTimeout(redrawTimer));
}

export async function disable() {
    close();
    E.giveBack();
    T.done();
    C.done();
    D.done();
    s = null;
}

/** For tests. */
export const state = () => s;
