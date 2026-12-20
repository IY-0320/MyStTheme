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

const tools = () => `<button type="button" class="mst-cs-mini" data-act="tags" title="태그"><i class="fa-solid fa-tag"></i></button><button type="button" class="mst-cs-mini" data-act="info" title="정보"><i class="fa-solid fa-circle-info"></i></button>`;
const pickDot = (e, pick) => `<span class="mst-cs-pickdot${pick.has(e.key) ? ' mst-cs-on' : ''}"><i class="fa-solid fa-check"></i></span>`;
const picked = (e, pick) => (pick ? ` mst-cs-picking${pick.has(e.key) ? ' mst-cs-picked' : ''}` : '');

/** A card. pick = the picked keys while picking, else null. */
export function card(e, isCur, pick = null) {
    return `<div class="mst-cs-card${cur(e, isCur)}${picked(e, pick)}" role="button" tabindex="0" data-key="${esc(e.key)}">
        <span class="mst-cs-cover">${pic(e)}${pick ? pickDot(e, pick) : `${star(e)}<span class="mst-cs-minis">${tools()}</span>`}${groupMark(e)}</span>
        <span class="mst-cs-name">${esc(e.name)}</span>
        <small class="mst-cs-sub">${esc(ago(e.last))}</small>
    </div>`;
}

export function line(e, isCur, pick = null) {
    return `<div class="mst-cs-line${cur(e, isCur)}${picked(e, pick)}" role="button" tabindex="0" data-key="${esc(e.key)}">
        ${pick ? pickDot(e, pick) : ''}<span class="mst-cs-face-pic">${pic(e)}</span>
        <span class="mst-cs-text"><span class="mst-cs-name">${groupMark(e)}${esc(e.name)}</span><small class="mst-cs-sub">${esc(ago(e.last))}</small></span>
        ${pick ? '' : `${star(e)}${tools()}`}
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

/** The top row. back = show a back button; manage = show the folder button. */
export function topHtml({ back = false, manage = true, title = '' }) {
    return `<div class="mst-cs-top" data-frame="move">
        ${back ? '<button type="button" class="mst-cs-tool fa-solid fa-chevron-left" data-act="back" title="뒤로"></button>' : ''}
        ${title ? `<strong class="mst-cs-toptitle">${esc(title)}</strong>` : ''}
        <span class="mst-cs-grow"></span><span class="mst-cs-handle"></span><span class="mst-cs-grow"></span>
        ${manage ? '<button type="button" class="mst-cs-tool fa-solid fa-plus" data-act="add" title="새로 만들기·가져오기"></button><button type="button" class="mst-cs-tool fa-solid fa-folder-tree" data-act="manage" title="폴더 관리"></button>' : ''}
        <button type="button" class="mst-cs-tool fa-solid fa-address-card" data-act="st" title="실리태번 캐릭터 화면"></button>
        <button type="button" class="mst-cs-tool fa-solid fa-xmark" data-act="close" title="닫기"></button>
    </div>`;
}

const LAYOUT_BTNS = [
    { id: 'shelf', icon: 'fa-layer-group', label: '선반' },
    { id: 'list', icon: 'fa-list-ul', label: '목록' },
    { id: 'grid', icon: 'fa-table-cells-large', label: '격자' },
];

export function barHtml({ query, layout, picking }) {
    const pickBtn = layout === 'shelf' ? '' : `<button type="button" class="mst-cs-pickbtn${picking ? ' mst-cs-on' : ''}" data-act="pick" aria-pressed="${picking}"><i class="fa-solid fa-check-double"></i><span>${picking ? '끝내기' : '고르기'}</span></button>`;
    return `<div class="mst-cs-bar">
        <label class="mst-cs-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-field="query" placeholder="이름으로 찾기" value="${esc(query)}" autocomplete="off" enterkeyhint="search"></label>
        <div class="mst-cs-layouts" role="group" aria-label="보기">${LAYOUT_BTNS.map((b) => `<button type="button" class="mst-cs-layout fa-solid ${b.icon}" data-layout="${b.id}" aria-pressed="${layout === b.id}" title="${b.label}"></button>`).join('')}</div>
        ${pickBtn}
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

export function listHtml(v, layout, isCur, pick = null) {
    if (!v.folders.length && !v.items.length) return emptyHtml('맞는 캐릭터가 없어요', '찾는 글이나 고른 칸을 바꿔 봐요');
    // folders are not picked
    const fl = pick ? [] : v.folders;
    if (layout === 'list') {
        return `<div class="mst-cs-lines">${fl.map((f) => folderTile(f, 'line')).join('')}${v.items.map((e) => line(e, isCur, pick)).join('')}</div>`;
    }
    return `<div class="mst-cs-grid">${fl.map((f) => folderTile(f)).join('')}${v.items.map((e) => card(e, isCur, pick)).join('')}</div>`;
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

// --- picking

export function pickBarHtml(n) {
    const b = (act, icon, label, extra = '') => `<button type="button" class="mst-cs-bulk${extra}" data-bulk="${act}"${n ? '' : ' disabled'}><i class="fa-solid ${icon}"></i><span>${label}</span></button>`;
    return `<div class="mst-cs-pickbar">
        <div class="mst-cs-pickhead"><span><b>${n}</b>명 고름</span><button type="button" class="mst-cs-link" data-act="pickall">모두 고르기</button></div>
        <div class="mst-cs-bulks">${b('fav', 'fa-star', '즐겨찾기')}${b('tags', 'fa-tags', '태그')}${b('dupe', 'fa-clone', '복제')}${b('delete', 'fa-trash-can', '삭제', ' mst-cs-danger')}</div>
    </div>`;
}

// --- tag menu

/** Tags with a check for the given share state, and a box to make a new one. */
export function tagMenuHtml(tags, shareOf) {
    const rows = tags.map((t) => {
        const st = shareOf(t.id);
        const color = safeColor(t.color);
        const icon = st === 'all' ? 'fa-square-check' : st === 'some' ? 'fa-square-minus' : 'fa-square';
        const kind = t.folder_type === 'OPEN' || t.folder_type === 'CLOSED' ? '<i class="fa-solid fa-folder mst-cs-dim"></i>' : '';
        return `<button type="button" role="menuitemcheckbox" aria-checked="${st === 'all'}" class="mst-cs-mi mst-cs-tagrow" data-tagpick="${esc(t.id)}"${color ? ` style="--cs-tag:${esc(color)}"` : ''}>
            <i class="fa-regular ${icon}"></i><span class="mst-cs-tagname">${esc(t.name)}</span>${kind}</button>`;
    }).join('');
    return `<div class="mst-cs-menu mst-cs-tagmenu" role="menu" data-menu="tags">
        <div class="mst-cs-tagnew"><input type="text" data-field="newtag" placeholder="새 태그 이름" autocomplete="off" enterkeyhint="done"><button type="button" class="mst-cs-tool fa-solid fa-plus" data-act="newtag" title="만들기"></button></div>
        <div class="mst-cs-taglist">${rows || '<small class="mst-cs-dim mst-cs-pad">태그가 아직 없어요</small>'}</div>
    </div>`;
}

// --- info

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB'];
export function bytes(n) {
    let v = Number(n) || 0;
    let i = 0;
    while (v >= 1024 && i < SIZE_UNITS.length - 1) {
        v /= 1024;
        i++;
    }
    return `${i ? v.toFixed(1) : v} ${SIZE_UNITS[i]}`;
}

const textHtml = (t) => esc(String(t ?? '').replace(/\r\n?/g, '\n')).replace(/\n/g, '<br>');

/**
 * @param {any} e entry
 * @param {{creator?: string, version?: string, notes?: string, chats?: number|null, big?: string, members?: any[], tags: any[], current: boolean}} x
 */
export function infoHtml(e, x) {
    const group = e.kind === 'group';
    const chips = x.tags.map((t) => {
        const color = safeColor(t.color);
        return `<span class="mst-cs-tagchip2"${color ? ` style="--cs-tag:${esc(color)}"` : ''}><i class="fa-solid ${t.folder_type === 'OPEN' || t.folder_type === 'CLOSED' ? 'fa-folder' : 'fa-tag'}"></i>${esc(t.name)}<button type="button" class="mst-cs-x" data-untag="${esc(t.id)}" title="떼기"><i class="fa-solid fa-xmark"></i></button></span>`;
    }).join('');
    const facts = [
        ['대화', x.chats == null ? '…' : `${x.chats}개`],
        ['마지막 대화', ago(e.last)],
        ['대화 용량', bytes(e.size)],
    ].map(([k, v]) => `<div class="mst-cs-fact"><small>${k}</small><b>${esc(v)}</b></div>`).join('');
    const who = [x.creator ? `만든 사람 ${esc(x.creator)}` : '', x.version ? `버전 ${esc(x.version)}` : ''].filter(Boolean).join(' · ');
    const members = group && x.members?.length
        ? `<div class="mst-cs-members">${x.members.map((m) => `<span class="mst-cs-member"><span class="mst-cs-face-pic">${pic(m)}</span><small>${esc(m.name)}</small></span>`).join('')}</div>` : '';
    const big = x.big ? `<img class="mst-cs-img" src="${esc(x.big)}" alt="" decoding="async" draggable="false">` : pic(e);
    return `<div class="mst-cs-info" data-key="${esc(e.key)}">
        <div class="mst-cs-ihead">
            <span class="mst-cs-icover">${big}</span>
            <div class="mst-cs-iname">
                <h3>${group ? '<i class="fa-solid fa-users mst-cs-dim"></i> ' : ''}${esc(e.name)}${x.current ? ' <small class="mst-cs-nowbadge">지금 채팅</small>' : ''}</h3>
                ${who ? `<small class="mst-cs-dim">${who}</small>` : ''}
                <div class="mst-cs-facts">${facts}</div>
            </div>
        </div>
        <div class="mst-cs-iacts">
            <button type="button" class="mst-cs-btn mst-cs-primary" data-act="openchat"><i class="fa-solid fa-comments"></i>${x.current ? '대화로 가기' : '대화 열기'}</button>
            <button type="button" class="mst-cs-btn" data-act="edit"><i class="fa-solid fa-pen"></i>${group ? '그룹 편집' : '카드 편집'}</button>
            ${group || x.current ? '' : '<button type="button" class="mst-cs-btn" data-act="card"><i class="fa-solid fa-file-lines"></i>디스크립션 보기</button>'}
            <button type="button" class="mst-cs-btn${e.fav ? ' mst-cs-on' : ''}" data-act="fav" aria-pressed="${e.fav}"><i class="fa-solid fa-star"></i>즐겨찾기</button>
            ${group ? '' : '<button type="button" class="mst-cs-btn" data-act="dupe"><i class="fa-solid fa-clone"></i>복제</button>'}
            ${group || x.current ? '' : '<button type="button" class="mst-cs-btn mst-cs-danger" data-act="delete"><i class="fa-solid fa-trash-can"></i>삭제</button>'}
        </div>
        ${x.current || group ? '' : '<small class="mst-cs-dim mst-cs-pad">디스크립션 보기는 대화를 바꾸지 않고 카드 글을 보고 고쳐요. 카드 편집은 이 대화를 연 다음 실리태번 편집 칸을 보여 줘요.</small>'}
        ${members}
        <div class="mst-cs-isec"><h4>태그</h4><div class="mst-cs-tagchips">${chips}<button type="button" class="mst-cs-chip" data-act="tags"><i class="fa-solid fa-plus"></i>태그</button></div></div>
        ${x.notes ? `<div class="mst-cs-isec"><h4>제작자 메모</h4><div class="mst-cs-notes">${textHtml(x.notes)}</div></div>` : ''}
    </div>`;
}

// --- folder management

export function manageHtml(rows, { foldersOn, open, types, colors }) {
    const list = rows.map((r) => {
        const color = safeColor(r.tag.color);
        const type = types.find((t) => t.id === (r.tag.folder_type || 'NONE')) ?? types[0];
        const face = r.face ? `<span class="mst-cs-face-pic">${pic(r.face)}</span>` : '<span class="mst-cs-face-pic"><span class="mst-cs-folder-icon"><i class="fa-solid fa-folder"></i></span></span>';
        const body = open === r.tag.id ? `<div class="mst-cs-medit">
            <label class="mst-cs-mfield"><small>이름</small><input type="text" data-field="tname" value="${esc(r.tag.name)}" autocomplete="off"></label>
            <div class="mst-cs-mfield"><small>색</small><div class="mst-cs-swatches">${colors.map((c) => `<button type="button" class="mst-cs-swatch${(safeColor(r.tag.color) || '') === c ? ' mst-cs-on' : ''}" data-color="${esc(c)}" ${c ? `style="--cs-sw:${esc(c)}"` : ''} title="${c || '색 없음'}">${c ? '' : '<i class="fa-solid fa-ban"></i>'}</button>`).join('')}</div></div>
            <div class="mst-cs-mfield"><small>종류</small><div class="mst-cs-segs">${types.map((t) => `<button type="button" class="mst-cs-seg${t.id === type.id ? ' mst-cs-on' : ''}" data-ttype="${t.id}">${t.label}</button>`).join('')}</div></div>
            <div class="mst-cs-mfoot2"><button type="button" class="mst-cs-btn mst-cs-danger" data-act="tdelete"><i class="fa-solid fa-trash-can"></i>이 태그 지우기</button></div>
        </div>` : '';
        return `<div class="mst-cs-mrow${open === r.tag.id ? ' mst-cs-open' : ''}" data-tagrow="${esc(r.tag.id)}"${color ? ` style="--cs-tag:${esc(color)}"` : ''}>
            <div class="mst-cs-mline">
                <span class="mst-cs-grip" data-grip title="끌어서 순서 바꾸기"><i class="fa-solid fa-grip-vertical"></i></span>
                ${face}
                <span class="mst-cs-text" data-act="texpand"><span class="mst-cs-name">${color ? '<i class="fa-solid fa-circle mst-cs-dot"></i>' : ''}${esc(r.tag.name)}</span><small class="mst-cs-sub">${r.count ? `${r.count}명` : '비어 있음'}</small></span>
                <span class="mst-cs-typechip">${type.label}</span>
                <button type="button" class="mst-cs-tool fa-solid fa-chevron-${open === r.tag.id ? 'up' : 'down'}" data-act="texpand" title="고치기"></button>
            </div>${body}
        </div>`;
    }).join('');
    return `<div class="mst-cs-manage">
        <div class="mst-cs-mhead"><h3>폴더 관리</h3><button type="button" class="mst-cs-btn mst-cs-primary" data-act="newfolder"><i class="fa-solid fa-folder-plus"></i>새 폴더</button></div>
        <div class="mst-cs-mcap"><small>태그 ${rows.length}</small><small>끌어서 순서 바꾸기</small></div>
        <div class="mst-cs-mlist">${list || '<div class="mst-cs-empty"><small>태그가 아직 없어요</small></div>'}</div>
        <label class="mst-cs-switchrow"><span><b>태그를 폴더로 쓰기</b><small>끄면 폴더 없이 모든 캐릭터가 목록에 나와요</small></span><input type="checkbox" class="mst-cs-switch" data-field="bogus"${foldersOn ? ' checked' : ''}></label>
    </div>`;
}
