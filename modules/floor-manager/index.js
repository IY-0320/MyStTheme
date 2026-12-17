// Floor manager: a window over the chat's messages ("floors").
//
// Part 1: the window (sheet from the bottom on phones, a movable window on
// PC), opened from the wand menu or an optional floating button, with three
// tabs:
//   - list: all / character / user / hidden, search by number or words
//     (Korean initials too), order, and per floor a screenshot, hide/unhide
//     (/hide, /unhide) and delete from that floor to the end (/cut).
//   - edit: shows the picked floor (rewriting comes in part 2).
//   - settings: default connection, context turns, display, floating button,
//     quick phrases, and the user's own extra instruction.
// Quick phrases saved in BaiBai's floor manager are copied once on first use
// (BaiBai's data is only read).

import * as L from './list.js';
import * as S from './settings.js';
import { shoot } from './shot.js';

/** @type {null | any} */
let s = null;

const toast = () => globalThis.toastr;
const NARROW = 700;
const narrow = () => window.innerWidth < NARROW;
const esc = L.esc;
const st = () => s.ctx.st();
const D = () => S.defaults(s.ctx.data());

function profiles() {
    const c = st();
    if (c.extensionSettings?.disabledExtensions?.includes('connection-manager')) return [];
    const list = c.extensionSettings?.connectionManager?.profiles;
    return Array.isArray(list) ? list.filter((p) => p?.id).map((p) => ({ id: p.id, name: String(p.name ?? p.id) })) : [];
}

function generating() {
    const stop = document.getElementById('mes_stop');
    return !!stop && getComputedStyle(stop).display !== 'none';
}

const hasChat = () => {
    const c = st();
    return c.characterId !== undefined || !!c.groupId;
};

/** SillyTavern's html transform shifts fixed elements: measure and correct. */
function fixTransform(el, left, top) {
    const r = el.getBoundingClientRect();
    const dx = r.left - left;
    const dy = r.top - top;
    if (Math.abs(dx) > 0.5) el.style.left = `${Math.round(left - dx)}px`;
    if (Math.abs(dy) > 0.5) el.style.top = `${Math.round(top - dy)}px`;
}

// ------------------------------------------------------------ window

function open(tab) {
    if (!s.win) build();
    if (tab) s.ui.tab = tab;
    s.win.hidden = false;
    place();
    paint();
}

function close() {
    if (!s?.win) return;
    s.win.hidden = true;
}

const isOpen = () => !!s?.win && !s.win.hidden;

function toggle() {
    if (isOpen()) close();
    else open();
}

function build() {
    const win = document.createElement('div');
    win.className = 'mst-fm';
    win.hidden = true;
    win.innerHTML = `
        <div class="mst-fm-grip" data-drag></div>
        <div class="mst-fm-head" data-drag>
            <b class="mst-fm-title">층 관리기</b>
            <span class="mst-fm-sub"></span>
            <span class="mst-fm-grow"></span>
            <button type="button" class="mst-fm-icon" data-act="close" title="닫기"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="mst-fm-body"></div>
        <nav class="mst-fm-tabs">
            <button type="button" data-tab="list" title="목록"><i class="fa-solid fa-list"></i><span>목록</span></button>
            <button type="button" data-tab="edit" title="고치기"><i class="fa-solid fa-pen"></i><span>고치기</span></button>
            <button type="button" data-tab="settings" title="설정"><i class="fa-solid fa-sliders"></i><span>설정</span></button>
        </nav>
        <div class="mst-fm-size" data-size></div>`;
    document.body.appendChild(win);
    s.win = win;
    win.addEventListener('click', onClick);
    win.addEventListener('input', onInput);
    win.addEventListener('change', onChange);
    win.addEventListener('keydown', onKeyIn);
    win.addEventListener('pointerdown', onWinPointer);
}

function bounds() {
    return { vw: window.innerWidth, vh: window.visualViewport?.height ?? window.innerHeight };
}

function place() {
    const win = s?.win;
    if (!win || win.hidden) return;
    const { vw, vh } = bounds();
    let x, y, w, h;
    if (narrow()) {
        // a sheet from the bottom, placed from the top (fixed + bottom breaks under SillyTavern's html transform)
        w = vw;
        h = Math.min(Math.round(vh * 0.88), vh - 8);
        x = 0;
        y = vh - h;
    } else {
        const p = D().place;
        w = Math.min(Math.max(Number(p.w) || 520, 380), vw - 16);
        h = Math.min(Math.max(Number(p.h) || Math.round(vh * 0.8), 360), vh - 16);
        x = Number.isFinite(p.x) ? p.x : Math.round(vw - w - 24);
        y = Number.isFinite(p.y) ? p.y : Math.round((vh - h) / 2);
        x = Math.min(Math.max(8, x), vw - w - 8);
        y = Math.min(Math.max(8, y), vh - h - 8);
    }
    win.classList.toggle('mst-fm-sheet', narrow());
    Object.assign(win.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    fixTransform(win, x, y);
}

function onWinPointer(e) {
    const t = e.target;
    const drag = t.closest('[data-drag]') && !t.closest('button');
    const size = t.closest('[data-size]');
    if ((!drag && !size) || e.button > 0) return;
    if (narrow()) {
        if (drag) sheetDrag(e);
        return;
    }
    e.preventDefault();
    const win = s.win;
    const r = win.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const p = D().place;
    const start = { x: parseFloat(win.style.left), y: parseFloat(win.style.top), w: r.width, h: r.height };
    const move = (ev) => {
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;
        if (drag) Object.assign(p, { x: start.x + dx, y: start.y + dy, w: start.w, h: start.h });
        else Object.assign(p, { w: start.w + dx, h: start.h + dy, x: start.x, y: start.y });
        place();
    };
    const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        s?.ctx.saveData();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
}

// Phone: pull the grip down to close.
function sheetDrag(e) {
    const win = s.win;
    const sy = e.clientY;
    let dy = 0;
    const move = (ev) => {
        dy = Math.max(0, ev.clientY - sy);
        win.style.transform = dy ? `translateY(${dy}px)` : '';
    };
    const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        win.style.transform = '';
        if (dy > 90) close();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
}

// ------------------------------------------------------------ paint

function opts() {
    const d = D();
    return { useTr: d.useTr, hideThinking: d.hideThinking };
}

function editHtml() {
    const c = st();
    const n = s.ui.floor;
    const m = n !== null ? c.chat[n] : null;
    if (!hasChat()) return '<p class="mst-fm-hint">먼저 채팅을 열어 주세요.</p>';
    if (!m) return '<p class="mst-fm-hint">목록에서 고칠 층을 눌러 주세요.</p>';
    const o = opts();
    let text = String((o.useTr && m.extra?.display_text) || m.mes || '');
    if (o.hideThinking) text = text.replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi, '').trim();
    return `<div class="mst-fm-floorhead"><span class="mst-fm-num">#${n}</span><b>${esc(m.name || '')}</b>${m.is_system ? '<i class="fa-solid fa-ghost mst-fm-ghost" title="숨긴 층"></i>' : ''}</div>
        <div class="mst-fm-note"><i class="fa-solid fa-circle-info"></i> 고쳐쓰기(표시·여러 개 고르기·직접 고치기)는 다음 판에서 생겨요.</div>
        <div class="mst-fm-text">${esc(text)}</div>`;
}

function paint() {
    if (!isOpen()) return;
    const c = st();
    const d = D();
    const body = s.win.querySelector('.mst-fm-body');
    const keep = s.ui.tab === s.painted ? body.scrollTop : 0;
    s.win.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === s.ui.tab));
    const sub = s.win.querySelector('.mst-fm-sub');
    sub.textContent = hasChat() ? `${c.name2 ?? ''}` : '';
    // keep the focused text box (search) while redrawing
    const focus = document.activeElement?.closest?.('.mst-fm') ? document.activeElement.dataset?.field : null;
    const caret = focus ? document.activeElement.selectionStart : null;
    if (s.ui.tab === 'list') {
        s.list = L.rows(c.chat ?? [], { filter: d.filter, order: d.order, query: s.ui.query }, opts(), s.cache);
        body.innerHTML = L.listHtml({ chat: c.chat ?? [], view: { filter: d.filter, order: d.order, query: s.ui.query }, opts: opts(), list: s.list, shown: s.ui.shown, shooting: s.shooting, hasChat: hasChat() });
    } else if (s.ui.tab === 'edit') {
        body.innerHTML = editHtml();
    } else {
        body.innerHTML = S.settingsHtml({ d, profiles: profiles(), ui: s.ui, hasBaibai: Array.isArray(c.extensionSettings?.baibai_pen?.phrases) });
    }
    if (focus) {
        const el = body.querySelector(`[data-field="${focus}"]`);
        if (el) {
            el.focus({ preventScroll: true });
            try { el.setSelectionRange(caret, caret); } catch { /* not a text box */ }
        }
    }
    body.scrollTop = keep;
    s.painted = s.ui.tab;
}

let soon = 0;
function paintSoon() {
    if (!isOpen()) return;
    clearTimeout(soon);
    soon = setTimeout(() => s && paint(), 120);
}

// ------------------------------------------------------------ floor actions

async function slash(cmd) {
    const c = st();
    const run = c.executeSlashCommandsWithOptions ?? null;
    if (run) return run(cmd, { handleParserErrors: true, handleExecutionErrors: true });
    return c.executeSlashCommands(cmd);
}

async function toggleHidden(n) {
    const m = st().chat[n];
    if (!m) return;
    if (generating()) return toast()?.warning('답을 받는 중에는 바꿀 수 없어요.');
    await slash(`/${m.is_system ? 'unhide' : 'hide'} ${n}`);
    paint();
}

async function cutFrom(n) {
    const c = st();
    const len = c.chat.length;
    if (!c.chat[n]) return;
    if (generating()) return toast()?.warning('답을 받는 중에는 지울 수 없어요.');
    const k = len - n;
    const text = k === 1
        ? `#${n} 층을 지울까요?`
        : `#${n} 층부터 맨 끝까지 <b>${k}개</b> 층을 지울까요?<br><small>바이바이처럼 그 층 뒤의 층도 모두 지워져요.</small>`;
    const ok = await c.callGenericPopup(text, c.POPUP_TYPE.CONFIRM, '', { okButton: '지우기', cancelButton: '취소' });
    if (!ok || !s) return;
    if (st().chat.length !== len) return toast()?.warning('그사이 채팅이 바뀌었어요. 다시 눌러 주세요.');
    await slash(`/cut ${n}-${len - 1}`);
    if (s.ui.floor !== null && s.ui.floor >= n) s.ui.floor = null;
    s.cache.clear();
    toast()?.success(k === 1 ? `#${n} 층을 지웠어요.` : `${k}개 층을 지웠어요.`);
    paint();
}

async function shotFloor(n) {
    if (s.shooting !== null) return;
    s.shooting = n;
    paint();
    toast()?.info(`#${n} 층 스크린샷을 만드는 중…`, '', { timeOut: 2500 });
    // let the toast and the spinner draw before the capture holds the page
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
    try {
        const r = await shoot(s.ctx, n);
        toast()?.success(`스크린샷을 저장했어요: ${r.file}`);
    } catch (error) {
        s?.ctx.log.error('screenshot failed', error);
        toast()?.error('스크린샷을 만들지 못했어요.');
    } finally {
        if (s) {
            s.shooting = null;
            paint();
        }
    }
}

// ------------------------------------------------------------ presses

function onClick(e) {
    const t = e.target;
    const tab = t.closest('[data-tab]')?.dataset.tab;
    if (tab) {
        s.ui.tab = tab;
        s.ui.phraseEdit = null;
        return paint();
    }
    const filter = t.closest('[data-filter]')?.dataset.filter;
    if (filter) {
        D().filter = filter;
        s.ctx.saveData();
        s.ui.shown = L.PAGE;
        return paint();
    }
    const act = t.closest('[data-act]')?.dataset.act;
    const cardEl = t.closest('.mst-fm-card');
    const n = cardEl ? Number(cardEl.dataset.floor) : null;
    if (act === 'close') return close();
    if (act === 'order') {
        D().order = D().order === 'asc' ? 'desc' : 'asc';
        s.ctx.saveData();
        return paint();
    }
    if (act === 'more') {
        s.ui.shown += L.PAGE;
        return paint();
    }
    if (act === 'shot' && n !== null) return void shotFloor(n);
    if (act === 'hide' && n !== null) return void toggleHidden(n);
    if (act === 'cut' && n !== null) return void cutFrom(n);
    if (cardEl && !act) {
        s.ui.floor = n;
        s.ui.tab = 'edit';
        return paint();
    }
    phraseAct(act, t);
}

function phraseAct(act, t) {
    const d = D();
    const pid = Number(t.closest('[data-pid]')?.dataset.pid);
    const ph = d.phrases.find((p) => p.id === pid);
    if (act === 'padd') s.ui.phraseEdit = { id: 0, name: '', text: '' };
    else if (act === 'pedit' && ph) s.ui.phraseEdit = { id: ph.id, name: ph.name, text: ph.text };
    else if (act === 'pcancel') s.ui.phraseEdit = null;
    else if (act === 'ppin' && ph) {
        ph.pin = !ph.pin;
        s.ctx.saveData();
    } else if (act === 'psave') {
        const e = s.ui.phraseEdit;
        const name = String(e?.name ?? '').trim();
        const text = String(e?.text ?? '').trim();
        if (!name || !text) return toast()?.warning('이름과 요구를 둘 다 적어 주세요.');
        const old = d.phrases.find((p) => p.id === e.id);
        if (old) Object.assign(old, { name, text });
        else d.phrases.push({ id: S.newId(), name, text, pin: false });
        s.ui.phraseEdit = null;
        s.ctx.saveData();
        toast()?.success('빠른 문구를 저장했어요.');
    } else if (act === 'pdel' && s.ui.phraseEdit?.id) {
        d.phrases = d.phrases.filter((p) => p.id !== s.ui.phraseEdit.id);
        s.ui.phraseEdit = null;
        s.ctx.saveData();
    } else if (act === 'pimport') {
        const k = S.importBaibai(st(), d);
        d.imported.phrases = true;
        s.ctx.saveData();
        toast()?.[k > 0 ? 'success' : 'info'](k > 0 ? `빠른 문구 ${k}개를 가져왔어요.` : '새로 가져올 문구가 없어요.');
    } else return;
    paint();
}

function onInput(e) {
    const t = e.target;
    const f = t.dataset.field;
    if (f === 'query') {
        s.ui.query = t.value;
        s.ui.shown = L.PAGE;
        clearTimeout(s.qTimer);
        s.qTimer = setTimeout(() => s && paint(), 150);
    } else if (f === 'phraseQuery') {
        s.ui.phraseQuery = t.value;
        paint();
    } else if (t.dataset.pf && s.ui.phraseEdit) {
        s.ui.phraseEdit[t.dataset.pf] = t.value;
    } else if (t.dataset.set === 'myPrompt') {
        D().myPrompt = t.value;
        clearTimeout(s.saveTimer);
        s.saveTimer = setTimeout(() => s?.ctx.saveData(), 500);
    } else if (t.type === 'range' && t.dataset.set) {
        setPath(t.dataset.set, Number(t.value));
        const small = t.closest('.mst-fm-row')?.querySelector('small');
        if (small) small.textContent = t.dataset.set === 'orb.size' ? `${t.value}px` : `${t.value}%`;
        placeOrb();
    }
}

function setPath(path, v) {
    const d = D();
    const [a, b] = path.split('.');
    if (b) d[a][b] = v;
    else d[a] = v;
}

function onChange(e) {
    const t = e.target;
    const k = t.dataset.set;
    if (!k || k === 'myPrompt') return;
    if (t.type === 'checkbox') setPath(k, t.checked);
    else if (t.type === 'number') setPath(k, Number(t.value));
    else if (t.type === 'range') setPath(k, Number(t.value));
    else setPath(k, t.value);
    S.defaults(s.ctx.data());
    s.ctx.saveData();
    if (k.startsWith('orb.')) placeOrb();
    if (k === 'useTr' || k === 'hideThinking' || k === 'rounds') paint();
}

function onKeyIn(e) {
    const card = e.target.closest?.('.mst-fm-card');
    if (card && e.key === 'Enter' && e.target === card) {
        e.preventDefault();
        card.click();
    }
}

function onKey(e) {
    if (e.key !== 'Escape' || !isOpen() || document.querySelector('dialog[open]')) return;
    if (s.ui.phraseEdit) {
        s.ui.phraseEdit = null;
        paint();
    } else close();
    e.preventDefault();
}

// ------------------------------------------------------------ wand menu and floating button

const WAND_ID = 'mst_fm_wand';

function addWand() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById(WAND_ID)) return;
    const row = document.createElement('div');
    row.id = WAND_ID;
    row.className = 'list-group-item flex-container flexGap5 interactable';
    row.tabIndex = 0;
    row.innerHTML = '<div class="fa-solid fa-layer-group extensionsMenuExtensionButton"></div><span>층 관리기</span>';
    row.addEventListener('click', () => open());
    menu.appendChild(row);
}

function placeOrb() {
    const d = D();
    if (!d.orb.on) {
        s.orb?.remove();
        s.orb = null;
        return;
    }
    if (!s.orb) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mst-fm-orb';
        b.title = '층 관리기';
        b.innerHTML = '<i class="fa-solid fa-layer-group"></i>';
        b.addEventListener('pointerdown', orbPointer);
        b.addEventListener('click', (e) => {
            if (s.orbMoved) {
                s.orbMoved = false;
                e.preventDefault();
                return;
            }
            toggle();
        });
        document.body.appendChild(b);
        s.orb = b;
    }
    const size = d.orb.size;
    const { vw, vh } = bounds();
    let x = Number.isFinite(d.orb.x) ? d.orb.x : vw - size - 14;
    let y = Number.isFinite(d.orb.y) ? d.orb.y : Math.round(vh * 0.62);
    x = Math.min(Math.max(4, x), vw - size - 4);
    y = Math.min(Math.max(4, y), vh - size - 4);
    Object.assign(s.orb.style, { width: `${size}px`, height: `${size}px`, left: `${x}px`, top: `${y}px`, opacity: String(d.orb.opacity / 100), fontSize: `${Math.round(size * 0.4)}px` });
    fixTransform(s.orb, x, y);
}

function orbPointer(e) {
    if (e.button > 0) return;
    const d = D();
    const sx = e.clientX;
    const sy = e.clientY;
    const r = s.orb.getBoundingClientRect();
    const start = { x: Number.isFinite(d.orb.x) ? d.orb.x : r.left, y: Number.isFinite(d.orb.y) ? d.orb.y : r.top };
    s.orbMoved = false;
    const move = (ev) => {
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;
        if (!s.orbMoved && Math.hypot(dx, dy) < 6) return;
        s.orbMoved = true;
        d.orb.x = start.x + dx;
        d.orb.y = start.y + dy;
        placeOrb();
    };
    const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        if (s?.orbMoved) s.ctx.saveData();
    };
    s.orb.setPointerCapture?.(e.pointerId);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
}

// ------------------------------------------------------------ module

export async function enable(ctx) {
    s = {
        ctx, win: null, orb: null, orbMoved: false, list: [], cache: new Map(), shooting: null, painted: null,
        ui: { tab: 'list', query: '', shown: L.PAGE, floor: null, phraseEdit: null, phraseQuery: '' },
    };
    const d = D();
    if (!d.imported.phrases) {
        const k = S.importBaibai(ctx.st(), d);
        if (k >= 0) d.imported.phrases = true;
        if (k > 0) ctx.log.info(`imported ${k} quick phrases from BaiBai`);
    }
    ctx.saveData();

    addWand();
    placeOrb();
    const ev = ctx.st().eventTypes;
    ctx.on(ev.APP_READY, () => {
        addWand();
        placeOrb();
    });
    ctx.on(ev.CHAT_CHANGED, () => {
        s.ui.floor = null;
        s.ui.query = '';
        s.ui.shown = L.PAGE;
        s.cache.clear();
        paintSoon();
    });
    for (const k of ['MESSAGE_RECEIVED', 'MESSAGE_SENT', 'MESSAGE_DELETED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_SWIPED', 'MORE_MESSAGES_LOADED']) {
        if (ev[k]) ctx.on(ev[k], paintSoon);
    }
    ctx.listen(document, 'keydown', onKey);
    ctx.listen(window, 'resize', () => {
        place();
        placeOrb();
    });
    ctx.cleanup(() => {
        clearTimeout(soon);
        s?.win?.remove();
        s?.orb?.remove();
        document.getElementById(WAND_ID)?.remove();
    });
}

export async function disable() {
    s?.win?.remove();
    s?.orb?.remove();
    document.getElementById(WAND_ID)?.remove();
    s = null;
}

export function onOptionChange() {
    if (s) placeOrb();
}

export const state = () => s;
export const api = { open: (tab) => s && open(tab), close: () => s && close() };
