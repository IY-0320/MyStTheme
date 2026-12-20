// Preset folders: the detail window ("자세히 보기").
//
// Left: scopes (전체, 즐겨찾기, folders, 새 폴더, 폴더 밖). On a phone they are a
// row of chips on top, with a "폴더" chip that opens a grid of all folders.
// Right: the scope's head (name, memo, folder editing) and preset rows. A row
// opens in place: rename, folder, memo, favorite, use, trash. Questions are
// asked in place too (no extra dialogs).
// Top bar: view (내 폴더 / 이름별), search, pick many, trash, tools, close.
// Picking many: move to a folder, favorite, tidy names, trash.
// Drag: preset rows onto folders (into) or between rows (order); folders
// between folders. Mouse: after moving 6px. Finger: hold 0.4 s, then drag
// (moving before that scrolls as usual).
//
// Window: PC floats (drag the top bar, resize from the corner; place kept per
// screen width). Phone: a sheet from the top edge down (anchored from the top,
// see notes section 4), its height set by dragging the handle.

import * as M from './model.js';
import { foldVersions, memoHtml, renamePlan, olderVersions, FOLDER_COLORS } from './logic.js';

const ALL = ':all';
const DUP = ':dup';
const TRASH = ':trash';
const PROBLEM = { empty: '이름이 빈칸이 돼요', bad: '파일 이름으로 쓸 수 없는 글자가 있어요', taken: '같은 이름이 이미 있어요', clash: '고른 것끼리 이름이 겹쳐요' };
const HOLD_MS = 400;
const MOVE_PX = 6;
const NARROW_PX = 700;

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const narrow = () => window.innerWidth < NARROW_PX;
const toast = () => window.toastr;

/** @type {null | {
 *   ctx: any, win: HTMLElement, scope: string, openName: string | null, editFolder: boolean, selecting: boolean,
 *   checked: Set<string>, query: string, ask: any, renaming: boolean, olderOpen: Set<string>, picking: boolean,
 *   trash: any[], dups: string[][], memoTimer: number, offs: Function[], drag: any, menu: HTMLElement | null,
 * }} */
let w = null;

// --- open / close

export function open(ctx, { name = null } = {}) {
    close();
    M.placeNew();
    M.paintNew();
    const win = document.createElement('div');
    win.className = 'mst-pfw';
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-label', '프리셋 정리함');
    document.body.appendChild(win);
    w = {
        ctx, win, scope: ALL, openName: null, editFolder: false, selecting: false, checked: new Set(), query: '',
        ask: null, renaming: false, olderOpen: new Set(), picking: false, trash: [], dups: [], memoTimer: 0, offs: [], drag: null, menu: null,
    };
    const cur = name || M.current();
    const data = M.build();
    w.scope = data.favorites.includes(cur) && !data.folders.some((f) => f.items.includes(cur)) ? M.FAV : M.folderOf(cur, data);
    if (name) w.openName = name;
    render();
    place();
    const row = win.querySelector(name ? '.mst-pfw-openrow' : '.mst-pfw-prow.mst-pfw-cur');
    if (row) centerIn(win.querySelector('.mst-pfw-list'), row);

    // SillyTavern closes drawers on presses outside them: keep ours to ourselves
    for (const type of ['mousedown', 'touchstart', 'pointerdown']) win.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    listen(win, 'click', onClick);
    listen(win, 'input', onInput);
    listen(win, 'change', onFieldChange);
    listen(win, 'mousedown', onMouseDown);
    listen(win, 'touchstart', onTouchStart, { passive: true });
    listen(window, 'touchmove', onTouchMove, { passive: false });
    listen(window, 'touchend', onTouchEnd);
    listen(window, 'touchcancel', onTouchEnd);
    listen(window, 'mousemove', onMouseMove);
    listen(window, 'mouseup', onMouseUp);
    listen(document, 'keydown', onKey, true);
    listen(window, 'resize', place);
    if (window.visualViewport) listen(window.visualViewport, 'resize', place);
    w.offs.push(M.onChange(() => {
        // do not redraw while typing (memo, names) or dragging
        const typing = w?.win.contains(document.activeElement) && document.activeElement.matches('textarea, input:not([type="checkbox"])');
        if (w && !w.drag?.active && !typing) render();
    }));
}

export function close() {
    if (!w) return;
    flushMemo();
    endDrag();
    for (const off of w.offs.splice(0)) off();
    w.win.remove();
    w = null;
}

export const isOpen = () => !!w;

function listen(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    w.offs.push(() => target.removeEventListener(type, fn, opts));
}

function onKey(e) {
    if (!w || e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    e.stopPropagation();
    if (w.menu) return closeMenu();
    if (w.drag) return endDrag();
    if (w.ask) {
        w.ask = null;
        return render();
    }
    if (w.renaming) {
        w.renaming = false;
        return render();
    }
    close();
}

// --- window place and size

function bucket() {
    return `w${Math.round(window.innerWidth / 200)}`;
}

function place() {
    if (!w) return;
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const win = w.win;
    const saved = M.D().win[narrow() ? 'phone' : bucket()];
    win.classList.toggle('mst-pfw-narrow', narrow());
    let x;
    let y;
    let width;
    let height;
    if (narrow()) {
        height = Math.round(Math.min(vh - 40, Math.max(260, saved?.h ?? vh * 0.85)));
        width = vw;
        x = 0;
        y = vh - height;
    } else {
        width = Math.round(Math.min(vw - 16, Math.max(480, saved?.w ?? Math.min(900, vw - 80))));
        height = Math.round(Math.min(vh - 16, Math.max(320, saved?.h ?? Math.min(640, vh - 80))));
        x = Math.round(Math.min(vw - width - 8, Math.max(8, saved?.x ?? (vw - width) / 2)));
        y = Math.round(Math.min(vh - height - 8, Math.max(8, saved?.y ?? (vh - height) / 2)));
    }
    Object.assign(win.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
    // SillyTavern can transform <html>; put the window where it was meant to be
    const got = win.getBoundingClientRect();
    if (Math.abs(got.left - x) > 1) win.style.left = `${Math.round(x * 2 - got.left)}px`;
    if (Math.abs(got.top - y) > 1) win.style.top = `${Math.round(y * 2 - got.top)}px`;
}

function remember(patch) {
    const key = narrow() ? 'phone' : bucket();
    const d = M.D();
    d.win[key] = { ...(d.win[key] ?? {}), ...patch };
    w.ctx.saveData();
}

/** Drag the top bar (move, PC), the corner (size, PC) or the handle (height, phone). */
function frameDrag(kind, startX, startY) {
    const r = w.win.getBoundingClientRect();
    const vh = window.visualViewport?.height ?? window.innerHeight;
    return {
        move(x, y) {
            const dx = x - startX;
            const dy = y - startY;
            if (kind === 'move') {
                w.win.style.left = `${Math.round(r.left + dx)}px`;
                w.win.style.top = `${Math.round(Math.max(0, r.top + dy))}px`;
            } else if (kind === 'size') {
                w.win.style.width = `${Math.round(Math.max(480, r.width + dx))}px`;
                w.win.style.height = `${Math.round(Math.max(320, r.height + dy))}px`;
            } else {
                const h = Math.min(vh - 40, Math.max(260, r.height - dy));
                w.win.style.height = `${Math.round(h)}px`;
                w.win.style.top = `${Math.round(r.top + r.height - h)}px`;
            }
        },
        end() {
            const now = w.win.getBoundingClientRect();
            if (kind === 'move') remember({ x: Math.round(now.left), y: Math.round(now.top) });
            else if (kind === 'size') remember({ w: Math.round(now.width), h: Math.round(now.height) });
            else remember({ h: Math.round(now.height) });
            place();
        },
    };
}

// --- drawing helpers

const folderIcon = (color, none = false) =>
    `<i class="mst-pfw-ficon ${none ? 'fa-regular' : 'fa-solid'} fa-folder"${color ? ` style="--pf-color:${esc(color)}"` : ''}></i>`;
const STAR = '<i class="mst-pfw-ficon mst-pfw-favicon fa-solid fa-star"></i>';

function scopeItems(data) {
    if (w.scope === ALL) return M.names();
    if (w.scope === M.FAV) return data.favorites;
    if (w.scope === M.LOOSE) return data.loose;
    return data.folders.find((f) => f.id === w.scope)?.items ?? [];
}

function scopeRow(id, label, count, lead, { depth = 0, drop = 'zone', drag = false, color = '' } = {}) {
    return `<div class="mst-pfw-srow${w.scope === id ? ' mst-pfw-on' : ''}" role="button" tabindex="0" data-scope="${esc(id)}" data-drop="${drop}" data-id="${esc(id)}"${drag ? ' data-drag="folder"' : ''} style="--pf-depth:${depth}">
        ${lead}<span class="mst-pfw-name"${color ? ` style="--pf-color:${esc(color)}"` : ''}>${esc(label)}</span><small class="mst-pfw-count">${count}</small></div>`;
}

function sideHtml(data) {
    const mine = M.D().view === 'mine';
    let html = scopeRow(ALL, '전체', M.names().length, '<i class="mst-pfw-ficon fa-solid fa-layer-group"></i>')
        + scopeRow(M.FAV, '즐겨찾기', data.favorites.length, STAR);
    if (data.folders.length) html += '<div class="mst-pfw-cap">폴더</div>';
    for (const f of data.folders) html += scopeRow(f.id, f.label, f.items.length, folderIcon(f.color), { depth: f.depth, drop: 'folder', drag: true, color: f.color });
    if (mine) html += '<div class="mst-pfw-srow mst-pfw-add" role="button" tabindex="0" data-act="newfolder"><i class="mst-pfw-ficon fa-solid fa-plus"></i><span class="mst-pfw-name">새 폴더</span></div>';
    html += '<div class="mst-pfw-sep"></div>' + scopeRow(M.LOOSE, '폴더 밖', data.loose.length, folderIcon('', true));
    return html;
}

const chip = (id, label, count, lead = '', extra = '') =>
    `<button type="button" class="mst-pfw-chip${extra}${w.scope === id ? ' mst-pfw-on' : ''}" data-scope="${esc(id)}" data-drop="zone" data-id="${esc(id)}">${lead}<span>${esc(label)}</span><small>${count}</small></button>`;

function chipsHtml(data) {
    // every folder sits in this row too, so a held row can be dropped on one
    const folders = data.folders.map((f) => chip(f.id, f.label, f.items.length, folderIcon(f.color))).join('');
    return chip(ALL, '전체', M.names().length) + chip(M.FAV, '즐겨찾기', data.favorites.length, STAR)
        + `<button type="button" class="mst-pfw-chip${w.picking ? ' mst-pfw-on' : ''}" data-act="pickfolder" aria-expanded="${w.picking}">폴더 <small>${data.folders.length}</small><i class="fa-solid fa-chevron-${w.picking ? 'up' : 'down'}"></i></button>`
        + folders + chip(M.LOOSE, '폴더 밖', data.loose.length, folderIcon('', true));
}

function folderGrid(data) {
    const cells = data.folders.map((f) => chip(f.id, f.label, f.items.length, folderIcon(f.color), ' mst-pfw-cell')).join('');
    const add = M.D().view === 'mine' ? '<button type="button" class="mst-pfw-chip mst-pfw-cell" data-act="newfolder"><i class="fa-solid fa-plus"></i><span>새 폴더</span></button>' : '';
    return `<div class="mst-pfw-grid">${cells}${chip(M.LOOSE, '폴더 밖', data.loose.length, folderIcon('', true), ' mst-pfw-cell')}${add}</div>`;
}

function topHtml() {
    const d = M.D();
    return `<div class="mst-pfw-top" data-frame="move">
        <span class="mst-pfw-handle" data-frame="height"></span>
        <strong class="mst-pfw-title">프리셋 정리함</strong>
        <div class="mst-pfw-views" role="group" aria-label="보기">
            <button type="button" class="mst-pfw-view" data-view="mine" aria-pressed="${d.view === 'mine'}">내 폴더</button>
            <button type="button" class="mst-pfw-view" data-view="name" aria-pressed="${d.view === 'name'}">이름별</button>
        </div>
        <label class="mst-pfw-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-field="query" placeholder="프리셋 찾기" value="${esc(w.query)}" autocomplete="off"></label>
        <span class="mst-pfw-grow"></span>
        <button type="button" class="mst-pfw-tool fa-solid fa-square-check" data-act="select" aria-pressed="${w.selecting}" title="여러 개 고르기"></button>
        <button type="button" class="mst-pfw-tool fa-solid fa-trash-can" data-act="trashview" aria-pressed="${w.scope === TRASH}" title="휴지통"></button>
        <button type="button" class="mst-pfw-tool fa-solid fa-ellipsis" data-act="tools" title="정리 도구"></button>
        <button type="button" class="mst-pfw-tool fa-solid fa-xmark" data-act="close" title="닫기"></button>
    </div>`;
}

const askHtml = (text, yes, yesLabel) => `<div class="mst-pfw-ask"><span>${text}</span><span class="mst-pfw-grow"></span>
    <button type="button" class="mst-pfw-btn" data-act="askno">그만두기</button>
    <button type="button" class="mst-pfw-btn mst-pfw-danger-fill" data-act="${yes}">${yesLabel}</button></div>`;

function headHtml(data) {
    const d = M.D();
    if (w.scope === TRASH) {
        const purgeAll = w.ask?.kind === 'purge' && w.ask.all
            ? askHtml(`휴지통의 ${w.trash.length}개를 아주 지울까요? 되살릴 수 없어요.`, 'purgeyes', '지우기')
            : w.trash.length ? '<div class="mst-pfw-acts"><span class="mst-pfw-grow"></span><button type="button" class="mst-pfw-btn mst-pfw-danger" data-act="purgeall"><i class="fa-solid fa-trash-can"></i>휴지통 비우기</button></div>' : '';
        return `<div class="mst-pfw-head"><div class="mst-pfw-hline"><i class="fa-solid fa-trash-can"></i><b>휴지통</b><small class="mst-pfw-count">${w.trash.length}개</small></div>
            <div class="mst-pfw-memo">옮긴 지 ${M.TRASH_DAYS}일이 지나면 완전히 지워져요.</div>${purgeAll}</div>`;
    }
    if (w.scope === DUP) {
        return `<div class="mst-pfw-head"><div class="mst-pfw-hline"><i class="fa-solid fa-clone"></i><b>같은 내용</b><small class="mst-pfw-count">${w.dups.length}묶음</small></div>
            <div class="mst-pfw-memo">묶음에서 하나씩만 두고 나머지를 선택해 뒀어요.</div></div>`;
    }
    if (w.scope === ALL || w.scope === M.FAV || w.scope === M.LOOSE) {
        const label = w.scope === ALL ? '전체' : w.scope === M.FAV ? '즐겨찾기' : '폴더 밖';
        const lead = w.scope === M.FAV ? STAR : w.scope === M.LOOSE ? folderIcon('', true) : '';
        return `<div class="mst-pfw-head"><div class="mst-pfw-hline">${lead}<b>${label}</b><small class="mst-pfw-count">${scopeItems(data).length}개</small></div></div>`;
    }
    const f = data.folders.find((x) => x.id === w.scope);
    if (!f) return '';
    const line = `<div class="mst-pfw-hline">${folderIcon(f.color)}<b>${esc(f.label)}</b><small class="mst-pfw-count">${f.items.length}개</small><span class="mst-pfw-grow"></span>
        <button type="button" class="mst-pfw-tool fa-solid fa-pen" data-act="editfolder" aria-pressed="${w.editFolder}" title="폴더 고치기"></button></div>`;
    if (!w.editFolder) return `<div class="mst-pfw-head">${line}${f.memo ? `<div class="mst-pfw-memo">${memoHtml(f.memo, esc)}</div>` : ''}</div>`;
    const mine = d.view === 'mine';
    const parent = data.folders.find((x) => x.id === f.parentId);
    const swatches = ['', ...FOLDER_COLORS].map((c) => `<button type="button" class="mst-pfw-swatch${f.own === c ? ' mst-pfw-on' : ''}" data-color="${c}" style="--pf-color:${c || f.emoji || f.auto || 'transparent'}" title="${c ? c : '자동 색'}">${c ? '' : '<i class="fa-solid fa-wand-magic-sparkles"></i>'}</button>`).join('');
    const del = w.ask?.kind === 'delfolder'
        ? askHtml(`'${esc(f.label)}' 폴더를 지울까요? ${f.items.length ? `폴더만 지우고, 안의 프리셋 ${f.items.length}개는 폴더 밖에 남겨요.` : '빈 폴더예요.'}`, 'delfolderyes', '지우기')
        : mine ? '<div class="mst-pfw-acts"><span class="mst-pfw-grow"></span><button type="button" class="mst-pfw-btn mst-pfw-danger" data-act="delfolder"><i class="fa-solid fa-trash-can"></i>폴더 지우기</button></div>' : '';
    return `<div class="mst-pfw-head mst-pfw-editing">${line}
        <div class="mst-pfw-kv"><span class="mst-pfw-k">이름</span><input class="text_pole mst-pfw-inp" data-field="fname" value="${esc(f.label)}" aria-label="폴더 이름"></div>
        ${mine ? `<div class="mst-pfw-kv"><span class="mst-pfw-k">위 폴더</span><button type="button" class="mst-pfw-pick" data-act="parent">${parent ? folderIcon(parent.color) + esc(parent.label) : '맨 위'}<i class="fa-solid fa-chevron-down"></i></button></div>`
            : '<div class="mst-pfw-kv"><span class="mst-pfw-k"></span><small class="mst-pfw-hint">이름별 폴더는 보이는 이름만 바뀌어요</small></div>'}
        <div class="mst-pfw-kv"><span class="mst-pfw-k">색</span><span class="mst-pfw-swatches">${swatches}</span></div>
        <div class="mst-pfw-kv mst-pfw-kv-top"><span class="mst-pfw-k">메모</span><textarea class="text_pole mst-pfw-ta" data-field="fmemo" rows="2" maxlength="4000" placeholder="메모를 적을 수 있어요">${esc(f.memo)}</textarea></div>
        ${del}</div>`;
}

function prow(name, cur, folder, hint = '') {
    const fav = M.D().favorites.includes(name);
    const note = M.noteOf(name);
    const opened = w.openName === name && !w.selecting;
    const desc = name === cur ? `지금 쓰는 프리셋${hint ? ` · ${hint}` : ''}` : hint || (note ? note.split('\n')[0] : '');
    const lead = w.selecting
        ? `<span class="mst-pfw-ck${w.checked.has(name) ? ' mst-pfw-on' : ''}">${w.checked.has(name) ? '<i class="fa-solid fa-check"></i>' : ''}</span>`
        : `<button type="button" class="mst-pfw-star fa-solid fa-star${fav ? ' mst-pfw-on' : ''}" data-nodrag aria-pressed="${fav}" title="${fav ? '즐겨찾기에서 빼기' : '즐겨찾기'}"></button>`;
    const row = `<div class="mst-pfw-prow${name === cur ? ' mst-pfw-cur' : ''}" role="${w.selecting ? 'checkbox' : 'button'}" tabindex="0"${w.selecting ? ` aria-checked="${w.checked.has(name)}"` : ` aria-expanded="${opened}"`}
        data-drag="preset" data-drop="preset" data-name="${esc(name)}" data-folder="${esc(folder)}">
        ${lead}<span class="mst-pfw-txt"><span class="mst-pfw-n">${esc(name)}</span>${desc ? `<span class="mst-pfw-d">${esc(desc)}</span>` : ''}</span>
        ${w.selecting ? '' : `<i class="mst-pfw-more fa-solid fa-chevron-${opened ? 'up' : 'down'}"></i>`}</div>`;
    return opened ? `<div class="mst-pfw-openrow">${row}${openBody(name, cur)}</div>` : row;
}

function openBody(name, cur) {
    const data = M.build();
    const fid = M.folderOf(name, data);
    const f = data.folders.find((x) => x.id === fid);
    const where = f ? folderIcon(f.color) + esc(f.label) : folderIcon('', true) + '폴더 밖';
    const fav = M.D().favorites.includes(name);
    const acts = w.ask?.kind === 'trash' && w.ask.single === name
        ? askHtml(`휴지통으로 옮길까요? ${M.TRASH_DAYS}일 안에는 위의 휴지통 버튼에서 되살릴 수 있어요.`, 'trashyes', '옮기기')
        : `<div class="mst-pfw-acts">
            <button type="button" class="mst-pfw-btn" data-act="fav" aria-pressed="${fav}"><i class="fa-solid fa-star"></i>즐겨찾기</button>
            ${name === cur ? '' : '<button type="button" class="mst-pfw-btn" data-act="use"><i class="fa-solid fa-check"></i>이 프리셋 쓰기</button>'}
            <span class="mst-pfw-grow"></span>
            ${name === cur ? '<small class="mst-pfw-hint">지금 쓰는 프리셋은 휴지통으로 옮길 수 없어요</small>' : '<button type="button" class="mst-pfw-btn mst-pfw-danger" data-act="trash1"><i class="fa-solid fa-trash-can"></i>휴지통으로</button>'}
        </div>`;
    const note = M.noteOf(name);
    return `<div class="mst-pfw-obody">
        <div class="mst-pfw-kv"><span class="mst-pfw-k">이름</span><input class="text_pole mst-pfw-inp" data-field="pname" value="${esc(name)}" aria-label="새 이름"><button type="button" class="mst-pfw-btn" data-act="rename1">바꾸기</button></div>
        <div class="mst-pfw-kv"><span class="mst-pfw-k">폴더</span><button type="button" class="mst-pfw-pick" data-act="move1">${where}<i class="fa-solid fa-chevron-down"></i></button></div>
        <div class="mst-pfw-kv mst-pfw-kv-top"><span class="mst-pfw-k">메모</span><textarea class="text_pole mst-pfw-ta" data-field="pmemo" rows="3" maxlength="4000" placeholder="메모를 적을 수 있어요 (쓰는 대로 저장돼요)">${esc(note)}</textarea></div>
        ${note && /https?:\/\//.test(note) ? `<div class="mst-pfw-kv"><span class="mst-pfw-k"></span><div class="mst-pfw-memoview">${memoHtml(note, esc)}</div></div>` : ''}
        ${acts}</div>`;
}

function listHtml(data, cur) {
    if (w.scope === TRASH) {
        if (!w.trash.length) return '<div class="mst-pfw-empty">휴지통이 비었어요</div>';
        return w.trash.map((t) => {
            const asking = w.ask?.kind === 'purge' && w.ask.id === t.id;
            const btns = asking
                ? '<span class="mst-pfw-hint">되살릴 수 없어요</span><button type="button" class="mst-pfw-btn" data-act="askno">그만두기</button><button type="button" class="mst-pfw-btn mst-pfw-danger-fill" data-act="purgeyes">지우기</button>'
                : `<button type="button" class="mst-pfw-btn" data-restore="${esc(t.id)}">되살리기</button><button type="button" class="mst-pfw-btn mst-pfw-danger" data-purge="${esc(t.id)}">지우기</button>`;
            return `<div class="mst-pfw-prow mst-pfw-static"><span class="mst-pfw-txt"><span class="mst-pfw-n">${esc(t.name)}</span>
                <span class="mst-pfw-d">${new Date(t.at).toLocaleDateString()} 옮김 · ${new Date(t.until).toLocaleDateString()}까지 되살릴 수 있어요</span></span>${btns}</div>`;
        }).join('');
    }
    if (w.scope === DUP) {
        if (!w.dups.length) return '<div class="mst-pfw-empty">내용이 똑같은 프리셋이 없어요</div>';
        return w.dups.map((g, i) => `<div class="mst-pfw-cap">같은 내용 ${i + 1}</div>${g.map((n) => prow(n, cur, M.folderOf(n, data))).join('')}`).join('');
    }
    let items = scopeItems(data);
    if (w.query.trim()) items = items.filter(M.matcher(w.query));
    if (!items.length) {
        const why = w.query.trim() ? '맞는 프리셋이 없어요' : w.scope === M.FAV ? '별표한 프리셋이 여기 모여요' : '비어 있어요. 프리셋 줄을 끌어 넣을 수 있어요';
        return `<div class="mst-pfw-empty">${why}</div>`;
    }
    const where = (n) => data.folders.find((f) => f.items.includes(n))?.label ?? '';
    if (w.scope === ALL || w.scope === M.FAV || w.query.trim()) {
        return items.map((n) => prow(n, cur, w.scope === M.FAV ? M.FAV : M.folderOf(n, data), w.scope === M.FAV ? '' : where(n))).join('');
    }
    const parts = w.ctx.options.fold && !w.selecting ? foldVersions(items, new Set([cur, w.openName].filter(Boolean))) : items.map((name) => ({ name }));
    let html = '';
    for (const p of parts) {
        if (p.name) {
            html += prow(p.name, cur, w.scope);
            continue;
        }
        const key = `${w.scope}::${p.family}`;
        const opened = w.olderOpen.has(key);
        html += `<div class="mst-pfw-older" role="button" tabindex="0" aria-expanded="${opened}" data-older="${esc(key)}"><i class="fa-solid fa-chevron-${opened ? 'down' : 'right'}"></i><span>지난 버전 ${p.older.length}개</span></div>`;
        if (opened) html += p.older.map((n) => prow(n, cur, w.scope)).join('');
    }
    return html;
}

function barHtml() {
    if (!w.selecting) return '';
    const n = w.checked.size;
    if (w.ask?.kind === 'trash' && !w.ask.single) {
        return `<div class="mst-pfw-bar">${askHtml(`${w.ask.names.length}개를 휴지통으로 옮길까요? ${M.TRASH_DAYS}일 안에는 되살릴 수 있어요.${w.ask.skipped ? ` 지금 쓰는 '${esc(w.ask.skipped)}'은 그대로 둬요.` : ''}`, 'trashyes', '옮기기')}</div>`;
    }
    const rename = w.renaming ? `<div class="mst-pfw-rename">
        <div class="mst-pfw-rules">
            <label><input type="checkbox" data-r="emoji"> 이모지 지우기</label>
            <label><input type="checkbox" data-r="underscore"> 밑줄(_)을 띄어쓰기로</label>
            <label><input type="checkbox" data-r="copy"> 끝에 붙은 (1) 없애기</label>
            <span class="mst-pfw-find"><input class="text_pole mst-pfw-inp" data-r="find" placeholder="찾을 글자"><i class="fa-solid fa-arrow-right"></i><input class="text_pole mst-pfw-inp" data-r="replace" placeholder="바꿀 글자"></span>
        </div>
        <div class="mst-pfw-preview"></div>
        <div class="mst-pfw-acts"><small class="mst-pfw-hint">이름만 바뀌고 내용은 그대로예요</small><span class="mst-pfw-grow"></span>
            <button type="button" class="mst-pfw-btn" data-act="renameno">그만두기</button><button type="button" class="mst-pfw-btn mst-pfw-pri" data-act="renameyes">바꾸기</button></div>
    </div>` : '';
    return `${rename}<div class="mst-pfw-bar">
        <b>${n}개 고름</b><button type="button" class="mst-pfw-btn" data-act="all">${n ? '모두 풀기' : '모두 고르기'}</button><span class="mst-pfw-grow"></span>
        <button type="button" class="mst-pfw-btn" data-act="moveto"><i class="fa-solid fa-folder"></i><span>폴더로</span></button>
        <button type="button" class="mst-pfw-btn" data-act="favall"><i class="fa-solid fa-star"></i><span>즐겨찾기</span></button>
        <button type="button" class="mst-pfw-btn" data-act="rename" aria-pressed="${w.renaming}"><i class="fa-solid fa-i-cursor"></i><span>이름 다듬기</span></button>
        <button type="button" class="mst-pfw-btn mst-pfw-danger" data-act="trash"><i class="fa-solid fa-trash-can"></i><span>휴지통</span></button>
    </div>`;
}

function render() {
    if (!w) return;
    const data = M.build();
    const cur = M.current();
    if (![ALL, DUP, TRASH, M.FAV, M.LOOSE].includes(w.scope) && !data.folders.some((f) => f.id === w.scope)) w.scope = ALL;
    if (w.picking && !narrow()) w.picking = false;
    const keepSide = w.win.querySelector('.mst-pfw-side')?.scrollTop ?? 0;
    const keepList = w.win.querySelector('.mst-pfw-list')?.scrollTop ?? 0;
    const keepChips = w.win.querySelector('.mst-pfw-chips')?.scrollLeft ?? 0;
    const focusField = document.activeElement?.dataset?.field === 'query';
    closeMenu();
    w.win.classList.toggle('mst-pfw-noicon', !w.ctx.options.folderIcon);
    w.win.classList.toggle('mst-pfw-nocolor', !w.ctx.options.folderColor);
    w.win.innerHTML = `${topHtml()}
        <div class="mst-pfw-chips">${chipsHtml(data)}</div>
        <div class="mst-pfw-main">
            <div class="mst-pfw-side">${sideHtml(data)}</div>
            <div class="mst-pfw-pane">${headHtml(data)}<div class="mst-pfw-list">${w.picking ? folderGrid(data) : listHtml(data, cur)}</div>${barHtml()}</div>
        </div>
        <span class="mst-pfw-corner" data-frame="size"></span>`;
    w.win.querySelector('.mst-pfw-side').scrollTop = keepSide;
    w.win.querySelector('.mst-pfw-list').scrollTop = keepList;
    w.win.querySelector('.mst-pfw-chips').scrollLeft = keepChips;
    if (focusField) {
        const q = w.win.querySelector('[data-field="query"]');
        q.focus();
        q.setSelectionRange(q.value.length, q.value.length);
    }
    drawRename();
}

function centerIn(scroller, el) {
    if (!scroller || !el) return;
    const sr = scroller.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    scroller.scrollTop += er.top - sr.top - (sr.height - er.height) / 2;
}

// --- presses

function onClick(e) {
    if (!w || w.drag?.justDropped) return;
    const t = e.target;
    if (t.closest('a[href]')) return;
    const item = t.closest('[data-menu]');
    if (item) {
        const run = item._run;
        closeMenu();
        return run?.();
    }
    if (w.menu) {
        const from = w.menu._anchor;
        closeMenu();
        if (from && from === t.closest('button')) return; // the same button closes its menu
    }
    const view = t.closest('[data-view]');
    if (view) {
        flushMemo();
        M.D().view = view.dataset.view === 'name' ? 'name' : 'mine';
        Object.assign(w, { scope: ALL, openName: null, editFolder: false, ask: null });
        M.paintNew();
        return M.save();
    }
    const restore = t.closest('[data-restore]');
    if (restore) return doRestore(restore.dataset.restore);
    const purge = t.closest('[data-purge]');
    if (purge) {
        w.ask = { kind: 'purge', id: purge.dataset.purge };
        return render();
    }
    const sw = t.closest('[data-color]');
    if (sw) return M.editFolder(w.scope, { color: sw.dataset.color });
    const act = t.closest('[data-act]');
    if (act) return action(act.dataset.act, act);
    const star = t.closest('.mst-pfw-star');
    if (star) return M.toggleFav(star.closest('[data-name]').dataset.name);
    const older = t.closest('[data-older]');
    if (older) {
        const k = older.dataset.older;
        if (w.olderOpen.has(k)) w.olderOpen.delete(k);
        else w.olderOpen.add(k);
        return render();
    }
    const sc = t.closest('[data-scope]');
    if (sc) {
        flushMemo();
        Object.assign(w, { scope: sc.dataset.scope, query: '', openName: null, editFolder: false, ask: null, picking: false });
        render();
        w.win.querySelector('.mst-pfw-list').scrollTop = 0;
        return;
    }
    const row = t.closest('.mst-pfw-prow[data-name]');
    if (!row || t.closest('.mst-pfw-obody')) return;
    const n = row.dataset.name;
    if (w.selecting) {
        if (w.checked.has(n)) w.checked.delete(n);
        else w.checked.add(n);
        return render();
    }
    flushMemo();
    w.openName = w.openName === n ? null : n;
    w.ask = null;
    render();
}

function onInput(e) {
    const el = e.target;
    if (el.dataset.field === 'query') {
        w.query = el.value;
        const list = w.win.querySelector('.mst-pfw-list');
        list.innerHTML = listHtml(M.build(), M.current());
        list.scrollTop = 0;
        return;
    }
    if (el.dataset.field === 'pmemo' || el.dataset.field === 'fmemo') {
        clearTimeout(w.memoTimer);
        w.memoTimer = setTimeout(flushMemo, 600);
        return;
    }
    if (el.closest('.mst-pfw-rename')) drawRename();
}

function onFieldChange(e) {
    const el = e.target;
    if (el.dataset.field === 'fname') M.editFolder(w.scope, { name: el.value });
    if (el.closest('.mst-pfw-rename')) drawRename();
}

/** Memos save as you type (and when leaving the row or closing). */
function flushMemo() {
    if (!w) return;
    clearTimeout(w.memoTimer);
    const p = w.win.querySelector('[data-field="pmemo"]');
    if (p && w.openName && p.value !== M.noteOf(w.openName)) M.setNote(w.openName, p.value);
    const f = w.win.querySelector('[data-field="fmemo"]');
    const fo = M.build().folders.find((x) => x.id === w.scope);
    if (f && fo && f.value !== (fo.memo || '')) M.editFolder(w.scope, { memo: f.value });
}

function moveTargets(data, list) {
    const items = data.folders.map((f) => ({ label: `${'\u3000'.repeat(f.depth)}${f.label}`, color: f.color, folder: true, run: () => { M.movePresets(list, f.id); w.checked.clear(); } }));
    items.push({ label: '폴더 밖', none: true, run: () => { M.movePresets(list, M.LOOSE); w.checked.clear(); } });
    return items;
}

async function action(act, el) {
    const data = M.build();
    switch (act) {
        case 'close':
            return close();
        case 'select':
            Object.assign(w, { selecting: !w.selecting, renaming: false, ask: null, openName: null });
            w.checked.clear();
            return render();
        case 'tools':
            return menu(el, tools());
        case 'pickfolder':
            w.picking = !w.picking;
            return render();
        case 'trashview':
            if (w.scope === TRASH) {
                Object.assign(w, { scope: ALL, ask: null });
                return render();
            }
            return showTrash();
        case 'purgeall':
            w.ask = { kind: 'purge', all: true };
            return render();
        case 'purgeyes':
            return doPurge();
        case 'all':
            if (w.checked.size) w.checked.clear();
            else for (const r of w.win.querySelectorAll('.mst-pfw-list [data-name]')) w.checked.add(r.dataset.name);
            return render();
        case 'newfolder': {
            const parent = data.folders.some((f) => f.id === w.scope) ? w.scope : '';
            const id = M.addFolder('새 폴더', parent);
            Object.assign(w, { scope: id, editFolder: true, openName: null, picking: false });
            render();
            const input = w.win.querySelector('[data-field="fname"]');
            input?.focus();
            input?.select();
            return;
        }
        case 'editfolder':
            flushMemo();
            w.editFolder = !w.editFolder;
            w.ask = null;
            return render();
        case 'parent': {
            const items = [{ label: '맨 위', run: () => M.editFolder(w.scope, { parentId: '' }) }];
            for (const f of data.folders) if (f.id !== w.scope) items.push({ label: `${'\u3000'.repeat(f.depth)}${f.label}`, color: f.color, folder: true, run: () => M.editFolder(w.scope, { parentId: f.id }) });
            return menu(el, items);
        }
        case 'delfolder':
            w.ask = { kind: 'delfolder' };
            return render();
        case 'delfolderyes':
            M.removeFolder(w.scope);
            Object.assign(w, { scope: ALL, editFolder: false, ask: null });
            return render();
        case 'askno':
            w.ask = null;
            return render();
        case 'use':
            M.choose(w.openName);
            return setTimeout(render, 300);
        case 'fav':
            return M.toggleFav(w.openName);
        case 'move1':
            return menu(el, moveTargets(data, [w.openName]));
        case 'rename1': {
            const to = (w.win.querySelector('[data-field="pname"]')?.value ?? '').replace(/\s+/g, ' ').trim();
            if (to === w.openName) return;
            return runRename(renamePlan([w.openName], M.names(), {}, to));
        }
        case 'trash1':
            w.ask = { kind: 'trash', names: [w.openName], single: w.openName };
            return render();
        case 'trash': {
            if (!w.checked.size) return toast()?.info('고른 프리셋이 없어요');
            const cur = M.current();
            const list = [...w.checked].filter((n) => n !== cur);
            if (!list.length) return toast()?.info('지금 쓰는 프리셋은 휴지통으로 옮길 수 없어요');
            w.ask = { kind: 'trash', names: list, skipped: w.checked.has(cur) ? cur : null };
            return render();
        }
        case 'trashyes':
            return doTrash(w.ask?.names ?? []);
        case 'moveto':
            if (!w.checked.size) return toast()?.info('고른 프리셋이 없어요');
            return menu(el, moveTargets(data, [...w.checked]));
        case 'favall':
            return M.batch(() => { for (const n of w.checked) M.toggleFav(n, true); });
        case 'rename':
            w.renaming = !w.renaming;
            render();
            w.win.querySelector('[data-r="find"]')?.focus();
            return;
        case 'renameno':
            w.renaming = false;
            return render();
        case 'renameyes':
            return runRename(renameRows().filter((x) => x.to !== x.from));
        default:
            return undefined;
    }
}

function tools() {
    const list = [
        { label: '같은 내용 찾기', icon: 'clone', run: findDuplicates },
        { label: '옛 버전 한꺼번에 선택', icon: 'clock-rotate-left', run: pickOlder },
        { label: '휴지통', icon: 'trash-can-arrow-up', run: showTrash },
    ];
    if (M.D().view === 'mine') {
        list.push({
            label: '폴더 밖 프리셋을 이름별로 폴더 만들기', icon: 'wand-magic-sparkles',
            run: () => {
                const n = M.folderizeLoose();
                toast()?.info(n ? `폴더 ${n}개를 만들었어요` : '같은 계열인 폴더 밖 프리셋이 없어요');
            },
        });
    }
    return list;
}

function menu(anchor, items) {
    closeMenu();
    const m = document.createElement('div');
    m.className = 'mst-pfw-menu';
    m.setAttribute('role', 'menu');
    m._anchor = anchor;
    for (const it of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mst-pfw-mitem';
        b.dataset.menu = '1';
        b.setAttribute('role', 'menuitem');
        const lead = it.icon ? `<i class="fa-solid fa-${it.icon}"></i>` : it.folder || it.none ? folderIcon(it.color, !!it.none) : '';
        b.innerHTML = `${lead}<span>${esc(it.label)}</span>`;
        b._run = it.run;
        m.appendChild(b);
    }
    w.win.appendChild(m);
    w.menu = m;
    const a = anchor.getBoundingClientRect();
    const box = w.win.getBoundingClientRect();
    const width = Math.min(280, box.width - 16);
    m.style.width = `${width}px`;
    m.style.left = `${Math.max(8, Math.min(a.left - box.left, box.width - width - 8))}px`;
    const below = a.bottom - box.top + 4;
    m.style.maxHeight = `${Math.max(120, box.height - 16)}px`;
    m.style.top = below + m.offsetHeight > box.height - 8 ? `${Math.max(8, a.top - box.top - m.offsetHeight - 4)}px` : `${below}px`;
}

function closeMenu() {
    w?.menu?.remove();
    if (w) w.menu = null;
}

// --- rename, trash, tools

function renameRows() {
    const v = (k) => w.win.querySelector(`[data-r="${k}"]`);
    if (!v('find')) return [];
    return renamePlan([...w.checked], M.names(), {
        emoji: v('emoji').checked, underscore: v('underscore').checked, copy: v('copy').checked, find: v('find').value, replace: v('replace').value,
    });
}

function drawRename() {
    const box = w?.win.querySelector('.mst-pfw-preview');
    if (!box) return;
    if (!w.checked.size) {
        box.innerHTML = '<span class="mst-pfw-hint">이름을 바꿀 프리셋을 먼저 골라 주세요</span>';
        return;
    }
    const changed = renameRows().filter((x) => x.to !== x.from);
    box.innerHTML = changed.length
        ? changed.map((x) => `<div class="mst-pfw-pv${x.problem ? ' mst-pfw-bad' : ''}"><span>${esc(x.from)}</span><i class="fa-solid fa-arrow-right"></i><span>${esc(x.to || '(빈 이름)')}</span>${x.problem ? `<small>${PROBLEM[x.problem]}</small>` : ''}</div>`).join('')
        : '<span class="mst-pfw-hint">위 규칙을 고르면 바뀔 이름이 여기에 보여요</span>';
}

async function runRename(plan) {
    if (!plan.length) return toast()?.info('바뀌는 이름이 없어요');
    const bad = plan.filter((x) => x.problem);
    if (bad.length) return toast()?.warning(`${bad.length}개는 바꿀 수 없어요: ${PROBLEM[bad[0].problem]}`);
    try {
        const results = await M.renamePresets(plan.map((x) => ({ from: x.from, to: x.to })));
        if (!w) return;
        const ok = results.filter((x) => x.ok);
        const fail = results.filter((x) => !x.ok);
        if (ok.length) toast()?.success(`${ok.length}개 이름을 바꿨어요`);
        if (fail.length) toast()?.warning(`${fail.length}개는 바꾸지 못했어요 (${fail[0].error})`);
        for (const x of ok) {
            if (w.checked.delete(x.from)) w.checked.add(x.to);
            if (w.openName === x.from) w.openName = x.to;
        }
        w.renaming = false;
        document.activeElement?.blur?.();
        render();
    } catch (error) {
        toast()?.error(error.message);
    }
}

async function doTrash(list) {
    w.ask = null;
    if (!list.length) return render();
    try {
        const out = await M.trashPresets(list);
        if (!w) return;
        const ok = out.filter((r) => r.ok);
        if (ok.length) toast()?.success(`${ok.length}개를 휴지통으로 옮겼어요`);
        if (out.length > ok.length) toast()?.warning(`${out.length - ok.length}개는 옮기지 못했어요`);
        for (const r of ok) {
            w.checked.delete(r.name);
            if (w.openName === r.name) w.openName = null;
        }
        if (w.scope === DUP) w.dups = w.dups.map((g) => g.filter((n) => M.names().includes(n))).filter((g) => g.length > 1);
    } catch (error) {
        toast()?.error(error.message);
    }
    render();
}

function findDuplicates() {
    w.dups = M.duplicateGroups();
    Object.assign(w, { scope: DUP, selecting: true, openName: null, ask: null });
    w.checked.clear();
    for (const g of w.dups) for (const n of g.slice(1)) w.checked.add(n);
    render();
}

function pickOlder() {
    Object.assign(w, { scope: ALL, query: '', selecting: true, openName: null, ask: null });
    w.checked.clear();
    const cur = M.current();
    for (const n of olderVersions(M.names())) if (n !== cur) w.checked.add(n);
    render();
    toast()?.info(w.checked.size ? `지난 버전 ${w.checked.size}개를 골랐어요. 아래 줄에서 옮기거나 지울 수 있어요` : '지난 버전이 없어요');
}

async function showTrash() {
    try {
        w.trash = await M.trashList();
    } catch (error) {
        return toast()?.error(error.message);
    }
    Object.assign(w, { scope: TRASH, selecting: false, openName: null, ask: null });
    w.checked.clear();
    render();
}

async function doPurge() {
    const one = w.ask?.all ? null : w.ask?.id;
    w.ask = null;
    try {
        const n = await M.purge(one ? [one] : null);
        if (n) toast()?.success(one ? '아주 지웠어요' : `휴지통에서 ${n}개를 지웠어요`);
        if (w) w.trash = await M.trashList();
    } catch (error) {
        toast()?.error(error.message);
    }
    render();
}

async function doRestore(id) {
    try {
        const name = await M.restore(id);
        toast()?.success(`'${name}' 프리셋을 되살렸어요`);
        if (w) w.trash = await M.trashList();
    } catch (error) {
        toast()?.warning(error.message);
    }
    render();
}

// --- dragging (rows and the window frame)

const NO_DRAG = 'button, input, textarea, select, a, label, [data-nodrag], .mst-pfw-obody';

function pressStart(target, x, y, touch) {
    if (!w) return;
    const frame = target.closest?.('[data-frame]');
    if (frame && !target.closest('button, input, label')) {
        const kind = frame.dataset.frame;
        const ok = narrow() ? kind === 'height' || kind === 'move' : kind === 'move' || kind === 'size';
        if (ok) {
            w.drag = { frame: frameDrag(narrow() ? 'height' : kind, x, y), active: true, touch };
            return true;
        }
    }
    const row = target.closest?.('[data-drag]');
    if (!row || target.closest(NO_DRAG) || w.selecting || w.scope === TRASH) return false;
    w.drag = { row, x, y, touch, active: false, timer: 0 };
    if (touch) w.drag.timer = setTimeout(() => startRowDrag(), HOLD_MS);
    return false;
}

function startRowDrag() {
    const d = w?.drag;
    if (!d || d.active || !d.row.isConnected) return;
    d.active = true;
    d.row.classList.add('mst-pfw-dragging');
    const ghost = document.createElement('div');
    ghost.className = 'mst-pfw-ghost';
    ghost.textContent = d.row.querySelector('.mst-pfw-n, .mst-pfw-name')?.textContent ?? '';
    document.body.appendChild(ghost);
    d.ghost = ghost;
    navigator.vibrate?.(15);
    pressMove(d.x, d.y);
}

function pressMove(x, y) {
    const d = w?.drag;
    if (!d) return;
    if (d.frame) return d.frame.move(x, y);
    if (!d.active) {
        const far = Math.hypot(x - d.x, y - d.y) > MOVE_PX;
        if (!far) return;
        if (d.touch) {
            // moved before the hold: a scroll, not a drag
            clearTimeout(d.timer);
            w.drag = null;
            return;
        }
        startRowDrag();
    }
    d.ghost.style.left = `${x + 12}px`;
    d.ghost.style.top = `${y + 8}px`;
    // scroll near the edges
    for (const sc of w.win.querySelectorAll('.mst-pfw-side, .mst-pfw-list, .mst-pfw-chips')) {
        const r = sc.getBoundingClientRect();
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
        if (sc.classList.contains('mst-pfw-chips')) {
            if (x < r.left + 36) sc.scrollLeft -= 10;
            else if (x > r.right - 36) sc.scrollLeft += 10;
        } else if (y < r.top + 28) sc.scrollTop -= 10;
        else if (y > r.bottom - 28) sc.scrollTop += 10;
    }
    markDrop(x, y);
}

function dropAt(x, y) {
    const el = document.elementFromPoint(x, y);
    const target = el?.closest?.('[data-drop]');
    if (!target || !w.win.contains(target) || target === w.drag.row) return null;
    const kind = w.drag.row.dataset.drag;
    const r = target.getBoundingClientRect();
    const half = y < r.top + r.height / 2 ? 'before' : 'after';
    if (kind === 'folder') {
        if (target.dataset.drop !== 'folder') return null;
        return { target, where: half };
    }
    // preset
    if (target.dataset.drop === 'preset') {
        const scope = w.scope;
        if (w.query.trim() || ![M.FAV].includes(scope) && !M.build().folders.some((f) => f.id === scope)) return null;
        return { target, where: half };
    }
    const id = target.dataset.id;
    if (id === ALL || id === DUP || id === TRASH) return null;
    return { target, where: 'into' };
}

function markDrop(x, y) {
    for (const el of w.win.querySelectorAll('.mst-pfw-drop-before, .mst-pfw-drop-after, .mst-pfw-drop-into')) {
        el.classList.remove('mst-pfw-drop-before', 'mst-pfw-drop-after', 'mst-pfw-drop-into');
    }
    const at = dropAt(x, y);
    w.drag.at = at;
    if (at) at.target.classList.add(`mst-pfw-drop-${at.where}`);
}

function pressEnd() {
    const d = w?.drag;
    if (!d) return;
    if (d.frame) {
        d.frame.end();
        w.drag = null;
        return;
    }
    clearTimeout(d.timer);
    if (!d.active) {
        w.drag = null;
        return;
    }
    const at = d.at;
    endDrag();
    // a click follows a mouse drag: ignore it
    w.drag = { justDropped: true };
    setTimeout(() => { if (w?.drag?.justDropped) w.drag = null; }, 50);
    if (at) dropped(d.row, at.target, at.where);
}

function endDrag() {
    const d = w?.drag;
    if (!d) return;
    clearTimeout(d.timer);
    d.ghost?.remove();
    d.row?.classList.remove('mst-pfw-dragging');
    for (const el of w.win.querySelectorAll('.mst-pfw-drop-before, .mst-pfw-drop-after, .mst-pfw-drop-into')) {
        el.classList.remove('mst-pfw-drop-before', 'mst-pfw-drop-after', 'mst-pfw-drop-into');
    }
    w.drag = null;
}

function dropped(row, target, where) {
    if (row.dataset.drag === 'folder') {
        M.moveFolderRel(row.dataset.id, target.dataset.id, where);
        return;
    }
    const name = row.dataset.name;
    if (where === 'into') {
        M.movePreset(name, target.dataset.id, null, true);
        toast()?.info(target.dataset.id === M.FAV ? '즐겨찾기에 넣었어요' : '옮겼어요', '', { timeOut: 1200 });
        return;
    }
    const to = w.scope;
    let before = target.dataset.name;
    if (where === 'after') {
        let next = target.nextElementSibling;
        while (next && !next.dataset?.name) next = next.nextElementSibling;
        if (next?.classList.contains('mst-pfw-openrow')) next = next.querySelector('[data-name]');
        before = next && next.dataset.name !== name ? next.dataset.name : null;
    }
    if (before === name) return;
    M.movePreset(name, to, before);
}

function onMouseDown(e) {
    if (e.button !== 0) return;
    if (pressStart(e.target, e.clientX, e.clientY, false)) e.preventDefault();
}
function onMouseMove(e) {
    if (w?.drag && !w.drag.touch && !w.drag.justDropped) pressMove(e.clientX, e.clientY);
}
function onMouseUp() {
    if (w?.drag && !w.drag.touch && !w.drag.justDropped) pressEnd();
}
function onTouchStart(e) {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    pressStart(e.target, t.clientX, t.clientY, true);
}
function onTouchMove(e) {
    const d = w?.drag;
    if (!d || !d.touch) return;
    const t = e.touches[0];
    if (d.active || d.frame) e.preventDefault(); // no scrolling while dragging
    pressMove(t.clientX, t.clientY);
}
function onTouchEnd() {
    const d = w?.drag;
    if (!d || !d.touch) return;
    pressEnd();
}
