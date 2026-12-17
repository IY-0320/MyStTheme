// Character list window: HTML from plain values (no SillyTavern reads here).
// Pictures go straight into src with loading="lazy": the browser fetches
// what comes into view, and a redraw does not blink.

import { SORTS, ago } from './data.js';

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// a tag color is whatever the person typed into SillyTavern's color picker
const COLOR_OK = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\)|[a-z]{3,20})$/i;
export const safeColor = (c) => (c && COLOR_OK.test(String(c).trim()) ? String(c).trim() : '');

const HUES = [8, 28, 45, 95, 150, 175, 200, 220, 255, 285, 315, 340];
function initialPic(name) {
    const ch = [...String(name || '?').trim()][0] ?? '?';
    let h = 0;
    for (const c of String(name)) h = (h * 31 + c.codePointAt(0)) >>> 0;
    return `<span class="mst-cs-initial" style="--cs-hue:${HUES[h % HUES.length]}">${esc(ch)}</span>`;
}

/** The picture of an entry: its avatar, a group's member faces, or a letter. */
export function pic(e) {
    if (e.img) return `<img class="mst-cs-img" src="${esc(e.img)}" alt="" loading="lazy" decoding="async" draggable="false">`;
    if (e.kind === 'group' && e.imgs?.length) {
        return `<span class="mst-cs-collage mst-cs-n${Math.min(4, e.imgs.length)}">${e.imgs.map((u) => `<img src="${esc(u)}" alt="" loading="lazy" decoding="async" draggable="false">`).join('')}</span>`;
    }
    return initialPic(e.name);
}

const star = (e) => `<button type="button" class="mst-cs-star${e.fav ? ' mst-cs-on' : ''}" data-act="fav" aria-pressed="${e.fav}" title="${e.fav ? '즐겨찾기 빼기' : '즐겨찾기'}"><i class="fa-solid fa-star"></i></button>`;
const groupMark = (e) => (e.kind === 'group' ? '<i class="mst-cs-groupmark fa-solid fa-users" title="그룹"></i>' : '');
const cur = (e, isCur) => (isCur(e) ? ' mst-cs-cur' : '');

export function card(e, isCur) {
    return `<div class="mst-cs-card${cur(e, isCur)}" role="button" tabindex="0" data-key="${esc(e.key)}">
        <span class="mst-cs-cover">${pic(e)}${star(e)}${groupMark(e)}</span>
        <span class="mst-cs-name">${esc(e.name)}</span>
        <small class="mst-cs-sub">${esc(ago(e.last))}</small>
    </div>`;
}

export function line(e, isCur) {
    return `<div class="mst-cs-line${cur(e, isCur)}" role="button" tabindex="0" data-key="${esc(e.key)}">
        <span class="mst-cs-face-pic">${pic(e)}</span>
        <span class="mst-cs-text"><span class="mst-cs-name">${groupMark(e)}${esc(e.name)}</span><small class="mst-cs-sub">${esc(ago(e.last))}</small></span>
        ${star(e)}
    </div>`;
}

function folderPic(f) {
    const faces = f.members.filter((e) => e.img).slice(0, 4);
    if (!faces.length) return '<span class="mst-cs-folder-icon"><i class="fa-solid fa-folder"></i></span>';
    return `<span class="mst-cs-collage mst-cs-n${faces.length}">${faces.map((e) => `<img src="${esc(e.img)}" alt="" loading="lazy" decoding="async" draggable="false">`).join('')}</span>`;
}

export function folderTile(f, kind = 'card') {
    const color = safeColor(f.tag.color);
    const closed = f.tag.folder_type === 'CLOSED';
    const style = color ? ` style="--cs-tag:${esc(color)}"` : '';
    const lock = closed ? '<i class="mst-cs-lock fa-solid fa-eye-slash" title="닫힌 폴더"></i>' : '';
    if (kind === 'line') {
        return `<div class="mst-cs-line mst-cs-folder" role="button" tabindex="0" data-folder="${esc(f.tag.id)}"${style}>
            <span class="mst-cs-face-pic">${folderPic(f)}</span>
            <span class="mst-cs-text"><span class="mst-cs-name"><i class="mst-cs-fmark fa-solid fa-folder"></i>${esc(f.tag.name)}${lock}</span><small class="mst-cs-sub">${f.members.length}명</small></span>
            <i class="mst-cs-chev fa-solid fa-chevron-right"></i>
        </div>`;
    }
    return `<div class="mst-cs-card mst-cs-folder" role="button" tabindex="0" data-folder="${esc(f.tag.id)}"${style}>
        <span class="mst-cs-cover">${folderPic(f)}<i class="mst-cs-fbadge fa-solid fa-folder"></i></span>
        <span class="mst-cs-name">${esc(f.tag.name)}${lock}</span>
        <small class="mst-cs-sub">${f.members.length}명</small>
    </div>`;
}

// --- top

export function topHtml({ folderName }) {
    const back = folderName != null
        ? '<button type="button" class="mst-cs-tool fa-solid fa-chevron-left" data-act="back" title="뒤로"></button>'
        : '';
    return `<div class="mst-cs-top" data-frame="move">
        ${back}<span class="mst-cs-grow"></span><span class="mst-cs-handle"></span><span class="mst-cs-grow"></span>
        <button type="button" class="mst-cs-tool fa-solid fa-plus" data-act="add" title="새로 만들기·가져오기"></button>
        <button type="button" class="mst-cs-tool fa-solid fa-address-card" data-act="st" title="실리태번 캐릭터 화면"></button>
        <button type="button" class="mst-cs-tool fa-solid fa-xmark" data-act="close" title="닫기"></button>
    </div>`;
}

const LAYOUT_BTNS = [
    { id: 'shelf', icon: 'fa-layer-group', label: '선반' },
    { id: 'list', icon: 'fa-list-ul', label: '목록' },
    { id: 'grid', icon: 'fa-table-cells-large', label: '격자' },
];

export function barHtml({ query, layout }) {
    return `<div class="mst-cs-bar">
        <label class="mst-cs-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-field="query" placeholder="이름으로 찾기" value="${esc(query)}" autocomplete="off" enterkeyhint="search"></label>
        <div class="mst-cs-layouts" role="group" aria-label="보기">${LAYOUT_BTNS.map((b) => `<button type="button" class="mst-cs-layout fa-solid ${b.icon}" data-layout="${b.id}" aria-pressed="${layout === b.id}" title="${b.label}"></button>`).join('')}</div>
    </div>`;
}

export function chipsHtml({ sort, fav, groups, onlyFolders, foldersOn, tags, tagState }) {
    const s = SORTS.find((x) => x.id === sort) ?? SORTS[0];
    const chip = (act, on, icon, label) => `<button type="button" class="mst-cs-chip${on ? ' mst-cs-on' : ''}" data-act="${act}" aria-pressed="${on}"><i class="fa-solid ${icon}"></i>${label}</button>`;
    let html = `<button type="button" class="mst-cs-chip mst-cs-sortchip" data-act="sort"><i class="fa-solid ${s.icon}"></i>${s.label}</button>`
        + chip('onlyfav', fav, 'fa-star', '즐겨찾기만')
        + chip('groups', groups, 'fa-users', '그룹만');
    if (foldersOn) html += chip('onlyfolders', onlyFolders, 'fa-folder', '폴더만');
    for (const t of tags) {
        const st = tagState[t.id];
        const color = safeColor(t.color);
        html += `<button type="button" class="mst-cs-chip mst-cs-tagchip${st === 'on' ? ' mst-cs-on' : ''}${st === 'out' ? ' mst-cs-out' : ''}" data-tag="${esc(t.id)}"${color ? ` style="--cs-tag:${esc(color)}"` : ''} title="${st === 'on' ? '이 태그만' : st === 'out' ? '이 태그 빼고' : '누르면 이 태그만'}"><i class="fa-solid fa-tag"></i>${esc(t.name)}</button>`;
    }
    return `<div class="mst-cs-chips">${html}</div>`;
}

// --- bodies

export function shelfHtml(sh, isCur) {
    if (!sh.total) return emptyHtml('캐릭터가 아직 없어요', '위쪽 + 버튼으로 새로 만들거나 가져와요');
    let html = '';
    if (sh.favs.length) {
        html += `<div class="mst-cs-faces">${sh.favs.map((e) => `<div class="mst-cs-face${cur(e, isCur)}" role="button" tabindex="0" data-key="${esc(e.key)}" title="${esc(e.name)}">
            <span class="mst-cs-face-pic">${pic(e)}</span><span class="mst-cs-name">${esc(e.name)}</span></div>`).join('')}</div>`;
    }
    if (sh.folders.length) {
        html += `<section class="mst-cs-sec"><h4 class="mst-cs-title">폴더</h4><div class="mst-cs-slide">${sh.folders.map((f) => folderTile(f)).join('')}</div></section>`;
    }
    for (const r of sh.rows) {
        html += `<section class="mst-cs-sec" data-row="${r.id}"><h4 class="mst-cs-title">${esc(r.title)}</h4><div class="mst-cs-slide">${r.items.map((e) => card(e, isCur)).join('')}</div></section>`;
    }
    return html;
}

export function listHtml(v, layout, isCur) {
    if (!v.folders.length && !v.items.length) return emptyHtml('맞는 캐릭터가 없어요', '찾는 글이나 고른 칸을 바꿔 봐요');
    if (layout === 'list') {
        return `<div class="mst-cs-lines">${v.folders.map((f) => folderTile(f, 'line')).join('')}${v.items.map((e) => line(e, isCur)).join('')}</div>`;
    }
    return `<div class="mst-cs-grid">${v.folders.map((f) => folderTile(f)).join('')}${v.items.map((e) => card(e, isCur)).join('')}</div>`;
}

export function folderHead(tag, count) {
    const color = safeColor(tag.color);
    return `<div class="mst-cs-fhead"${color ? ` style="--cs-tag:${esc(color)}"` : ''}><i class="fa-solid fa-folder-open"></i><strong>${esc(tag.name)}</strong><small>${count}명</small></div>`;
}

const emptyHtml = (a, b) => `<div class="mst-cs-empty"><i class="fa-regular fa-face-meh-blank"></i><strong>${esc(a)}</strong><small>${esc(b)}</small></div>`;

// --- small menus

export const ADD_ITEMS = [
    { id: 'create', icon: 'fa-user-plus', label: '새 캐릭터' },
    { id: 'file', icon: 'fa-file-import', label: '파일로 가져오기' },
    { id: 'url', icon: 'fa-cloud-arrow-down', label: '주소로 가져오기' },
    { id: 'group', icon: 'fa-users-gear', label: '새 그룹' },
];

export function menuHtml(kind, current) {
    const items = kind === 'add' ? ADD_ITEMS : SORTS;
    return `<div class="mst-cs-menu" role="menu" data-menu="${kind}">${items.map((x) => `<button type="button" role="menuitem" class="mst-cs-mi${x.id === current ? ' mst-cs-on' : ''}" data-${kind === 'add' ? 'add' : 'sort'}="${x.id}"><i class="fa-solid ${x.icon}"></i>${esc(x.label)}</button>`).join('')}</div>`;
}
