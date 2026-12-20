// Wand drawer editing ("꾸미기"): hide icons, drag to reorder, drop one on
// another to make a folder, rename, pick another icon or color, choose the
// dock row, and the look panel (shape, color, see-through, blur, sizes).

import * as M from './model.js';
import { render, paintVars, syncDock, place } from './index.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const HOLD_MS = 250;
const MOVE_PX = 8;
const COLORS = ['#e06c75', '#d19a66', '#c9a227', '#7fb069', '#3fb8a0', '#3aa0d8', '#5b7fd6', '#8e7cc3', '#c678dd', '#e07ba7', '#7d8590', '#3d5a78'];
const ICONS = ['star', 'heart', 'book', 'book-open', 'image', 'palette', 'music', 'volume-high', 'microphone', 'language', 'note-sticky', 'pen', 'hammer', 'toolbox', 'wand-magic-sparkles', 'gear', 'sliders', 'folder', 'comment', 'comments', 'user', 'users', 'globe', 'bolt', 'flask', 'gamepad', 'camera', 'clock', 'calendar', 'bookmark', 'code', 'list', 'table-cells', 'dice', 'cloud', 'moon'];

// --- the panel under the grid

function lookTab(d) {
    const seg = (field, val, label) => `<button type="button" class="mst-wd-seg${d[field] === val ? ' mst-wd-on' : ''}" data-act="set" data-field="${field}" data-val="${val}">${label}</button>`;
    return `<div class="mst-wd-row"><span>모양</span><div class="mst-wd-segs">${seg('look', 'a', '색 아이콘')}${seg('look', 'b', '단색 버튼')}</div></div>
        <div class="mst-wd-row"><span>아이콘 색</span><div class="mst-wd-segs">${seg('tone', 'theme', '테마 색')}${seg('tone', 'multi', '여러 색')}</div></div>
        <label class="mst-wd-row"><span>투명하게</span><input type="range" min="0" max="90" step="1" value="${d.clear}" data-range="clear"></label>
        <label class="mst-wd-row"><span>뒤 흐리게</span><input type="range" min="0" max="20" step="1" value="${d.blur}" data-range="blur"></label>`;
}
function sizeTab(d) {
    return `<label class="mst-wd-row"><span>아이콘</span><input type="range" min="${M.ICON_RANGE[0]}" max="${M.ICON_RANGE[1]}" step="1" value="${d.icon}" data-range="icon"></label>
        <label class="mst-wd-row"><span>글자</span><input type="range" min="${M.FONT_RANGE[0]}" max="${M.FONT_RANGE[1]}" step="0.5" value="${d.font}" data-range="font"></label>`;
}
function hiddenTab(s, d) {
    const byKey = new Map(s.items.map((i) => [i.key, i]));
    const list = d.hidden.filter((k) => byKey.has(k));
    if (!list.length) return '<div class="mst-wd-note">숨긴 아이콘이 없어요.</div>';
    return `<div class="mst-wd-note">누르면 다시 보여요.</div><div class="mst-wd-hidden">${list.map((k) => `<button type="button" class="mst-wd-chip" data-act="unhide" data-key="${esc(k)}"><i class="fa-solid fa-eye"></i>${esc(M.nameOf(byKey.get(k)))}</button>`).join('')}</div>`;
}
function moreTab(d) {
    return `<label class="mst-wd-row"><span>아이콘 줄 늘 띄우기</span><input type="checkbox" class="mst-wd-switch" data-check="dock"${d.dock.on ? ' checked' : ''}></label>
        <div class="mst-wd-row"><span>창 색</span><span class="mst-wd-colorpick"><input type="color" data-color="win" value="${esc(d.color && /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#ffffff')}" aria-label="창 색">${d.color ? '<button type="button" class="mst-wd-mini-btn" data-act="wincolor-reset">테마 색</button>' : ''}</span></div>
        <div class="mst-wd-row"><span>처음 모습으로 되돌리기</span><button type="button" class="mst-wd-tool fa-solid fa-rotate-left" data-act="reset" title="되돌리기"></button></div>`;
}

function iconEditor(s, d) {
    const item = s.items.find((i) => i.key === s.edit.picked);
    if (!item) return '';
    const mine = d.icons[item.key] || {};
    const icons = ICONS.map((n) => `<button type="button" class="mst-wd-pick${mine.fa === n ? ' mst-wd-on' : ''}" data-act="fa" data-val="${n}" title="${n}"><i class="fa-solid fa-${n}"></i></button>`).join('');
    const colors = COLORS.map((c) => `<button type="button" class="mst-wd-sw${mine.color === c ? ' mst-wd-on' : ''}" data-act="color" data-val="${c}" style="background:${c}" title="${c}"></button>`).join('');
    return `<div class="mst-wd-editor">
        <div class="mst-wd-row"><span>이름</span><input class="text_pole mst-wd-inp" data-field="name" value="${esc(d.names[item.key] || '')}" placeholder="${esc(item.label)}" maxlength="40"></div>
        <div class="mst-wd-sub">아이콘 <button type="button" class="mst-wd-mini-btn" data-act="fa" data-val="">원래대로</button></div>
        <div class="mst-wd-picks">${icons}</div>
        <div class="mst-wd-sub">색 <button type="button" class="mst-wd-mini-btn" data-act="color" data-val="">자동</button></div>
        <div class="mst-wd-picks">${colors}</div>
        <label class="mst-wd-row"><span>늘 떠 있는 줄에 두기</span><input type="checkbox" class="mst-wd-switch" data-check="indock"${d.dock.items.includes(item.key) ? ' checked' : ''}></label>
    </div>`;
}

export function drawPanel(s) {
    const panel = s.win.querySelector('.mst-wd-panel');
    if (!panel) return;
    const d = M.D();
    const tab = s.edit.tab;
    const tabs = [['look', '모양'], ['size', '크기'], ['hidden', `숨긴 것 ${d.hidden.filter((k) => s.items.some((i) => i.key === k)).length}`], ['more', '더 보기']]
        .map(([k, l]) => `<button type="button" class="mst-wd-tab${tab === k ? ' mst-wd-on' : ''}" data-act="tab" data-val="${k}">${esc(l)}</button>`).join('');
    const body = { look: lookTab, size: sizeTab, hidden: (x) => hiddenTab(s, x), more: moreTab }[tab](d);
    panel.innerHTML = `${iconEditor(s, d)}<div class="mst-wd-hint">끌어서 옮기고, 겹쳐서 폴더로 묶을 수 있어요. 아이콘을 누르면 이름·그림을 바꿔요.</div>
        <div class="mst-wd-tabs">${tabs}</div><div class="mst-wd-tabbody">${body}</div>`;
    panel.oninput = (e) => onInput(s, e);
    panel.onchange = (e) => onChange(s, e);
}

function onInput(s, e) {
    const el = e.target;
    const d = M.D();
    if (el.dataset.range) {
        d[el.dataset.range] = Number(el.value);
        M.save();
        paintVars();
        return;
    }
    if (el.dataset.field === 'name') {
        const v = el.value.replace(/\s+/g, ' ').trim();
        if (v) d.names[s.edit.picked] = v;
        else delete d.names[s.edit.picked];
        M.save();
        const label = s.win.querySelector(`.mst-wd-grid [data-key="${CSS.escape(s.edit.picked)}"] .mst-wd-label`);
        if (label) label.textContent = v || s.items.find((i) => i.key === s.edit.picked)?.label || '';
        return;
    }
    if (el.dataset.color === 'win') {
        d.color = el.value;
        M.save();
        paintVars();
    }
}

function onChange(s, e) {
    const el = e.target;
    const d = M.D();
    if (el.dataset.check === 'dock') {
        d.dock.on = el.checked;
        M.save();
        syncDock();
        return render();
    }
    if (el.dataset.check === 'indock') {
        const key = s.edit.picked;
        const item = s.items.find((i) => i.key === key);
        d.dock.items = d.dock.items.filter((k) => k !== key);
        if (el.checked) {
            d.dock.items.push(key);
            d.dock.meta[key] = { label: item ? M.nameOf(item) : key, fa: item?.icon.fa || 'fa-solid fa-cube' };
            d.dock.on = true;
        } else delete d.dock.meta[key];
        M.save();
        syncDock();
        return undefined;
    }
    if (el.dataset.color === 'win') render();
    return undefined;
}

export function onAct(s, act, el) {
    const d = M.D();
    switch (act) {
        case 'tab':
            s.edit.tab = el.dataset.val;
            return drawPanel(s);
        case 'set':
            d[el.dataset.field] = el.dataset.val;
            M.save();
            render();
            return syncDock();
        case 'unhide':
            M.unhide(el.dataset.key);
            return render();
        case 'wincolor-reset':
            d.color = null;
            M.save();
            paintVars();
            return render();
        case 'reset':
            Object.assign(d, M.DEFAULTS, { pinned: d.pinned });
            d.place = {};
            M.save();
            render();
            place();
            return syncDock();
        case 'fa': {
            const key = s.edit.picked;
            const mine = { ...(d.icons[key] || {}) };
            if (el.dataset.val) mine.fa = el.dataset.val;
            else delete mine.fa;
            delete mine.img;
            d.icons[key] = mine;
            M.save();
            render();
            return syncDock();
        }
        case 'color': {
            const key = s.edit.picked;
            const mine = { ...(d.icons[key] || {}) };
            if (el.dataset.val) mine.color = el.dataset.val;
            else delete mine.color;
            d.icons[key] = mine;
            M.save();
            render();
            return syncDock();
        }
        default:
            return undefined;
    }
}

export function onClick(s, e) {
    const t = e.target;
    const x = t.closest('[data-x]');
    const app = t.closest('.mst-wd-grid .mst-wd-app');
    if (x && app) {
        e.preventDefault();
        if (app.dataset.folder) M.removeFolder(app.dataset.folder);
        else {
            M.hide(app.dataset.key);
            syncDock();
        }
        if (s.edit.picked === app.dataset.key) s.edit.picked = null;
        return render();
    }
    if (!app) return;
    if (app.dataset.folder) {
        s.folder = app.dataset.folder;
        s.edit.picked = null;
        return render();
    }
    s.edit.picked = s.edit.picked === app.dataset.key ? null : app.dataset.key;
    render();
    if (s.edit.picked) s.win.querySelector('.mst-wd-panel')?.scrollTo?.({ top: 0 });
}

export function finish(s) {
    const input = s.win?.querySelector('[data-field="fname"]');
    if (input && s.folder) renameFolder(s.folder, input.value);
    endDrag(s);
    M.save(true);
}

function renameFolder(id, name) {
    const f = M.D().folders.find((x) => x.id === id);
    const v = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (f && v && f.name !== v) {
        f.name = v;
        M.save();
    }
}

// --- dragging icons

export function onPointerDown(s, e) {
    if (e.button !== 0) return;
    const fname = e.target.closest('[data-field="fname"]');
    if (fname) {
        fname.onchange = () => renameFolder(s.folder, fname.value);
        return;
    }
    const app = e.target.closest('.mst-wd-grid .mst-wd-app');
    if (!app || e.target.closest('[data-x]')) return;
    const touch = e.pointerType !== 'mouse';
    s.drag = { app, key: app.dataset.key, x: e.clientX, y: e.clientY, touch, active: false, timer: 0 };
    if (touch) s.drag.timer = setTimeout(() => begin(s), HOLD_MS);
    const move = (ev) => onMove(s, ev);
    const up = (ev) => onUp(s, ev);
    const tmove = (ev) => { if (s.drag?.active) ev.preventDefault(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('touchmove', tmove, { passive: false });
    s.drag.off = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        window.removeEventListener('touchmove', tmove);
    };
}

function begin(s) {
    const d = s.drag;
    if (!d || d.active || !d.app.isConnected) return;
    d.active = true;
    d.app.classList.add('mst-wd-lifted');
    const ghost = d.app.cloneNode(true);
    ghost.classList.add('mst-wd-ghost');
    ghost.style.width = `${d.app.offsetWidth}px`;
    s.win.appendChild(ghost);
    d.ghost = ghost;
    navigator.vibrate?.(12);
    follow(s, d.x, d.y);
}

function onMove(s, e) {
    const d = s.drag;
    if (!d) return;
    if (!d.active) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < MOVE_PX) return;
        if (d.touch) return endDrag(s); // moved before the hold: a scroll
        begin(s);
    }
    follow(s, e.clientX, e.clientY);
}

function follow(s, x, y) {
    const d = s.drag;
    const box = s.win.getBoundingClientRect();
    d.ghost.style.left = `${x - box.left - d.ghost.offsetWidth / 2}px`;
    d.ghost.style.top = `${y - box.top - d.ghost.offsetHeight / 2}px`;
    const grid = s.win.querySelector('.mst-wd-grid');
    const g = grid.getBoundingClientRect();
    if (y < g.top + 24) grid.scrollTop -= 8;
    else if (y > g.bottom - 24) grid.scrollTop += 8;
    for (const el of s.win.querySelectorAll('.mst-wd-before, .mst-wd-after, .mst-wd-into')) el.classList.remove('mst-wd-before', 'mst-wd-after', 'mst-wd-into');
    d.at = where(s, x, y);
    if (d.at) d.at.el.classList.add(`mst-wd-${d.at.how}`);
}

function where(s, x, y) {
    const d = s.drag;
    const el = document.elementFromPoint(x, y);
    if (!el || !s.win.contains(el)) return null;
    const out = el.closest('[data-drop="out"]');
    if (out && s.folder) return { el: out, how: 'into', out: true };
    const app = el.closest('.mst-wd-grid .mst-wd-app');
    if (!app || app === d.app || app.classList.contains('mst-wd-ghost')) return null;
    const r = app.getBoundingClientRect();
    const fx = (x - r.left) / r.width;
    const fy = (y - r.top) / r.height;
    const middle = fx > 0.28 && fx < 0.72 && fy > 0.15 && fy < 0.75;
    const movingFolder = d.key.startsWith(M.FOLDER);
    if (middle && !s.folder && !movingFolder) return { el: app, how: 'into' };
    return { el: app, how: fx < 0.5 ? 'before' : 'after' };
}

function onUp(s) {
    const d = s.drag;
    if (!d) return;
    clearTimeout(d.timer);
    if (!d.active) {
        endDrag(s);
        return;
    }
    const at = d.at;
    const key = d.key;
    endDrag(s);
    // the click after a drop is not a press
    s.drag = { justDropped: true };
    setTimeout(() => { if (s.drag?.justDropped) s.drag = null; }, 60);
    if (at) dropped(s, key, at);
}

export function endDrag(s) {
    const d = s.drag;
    if (!d) return;
    clearTimeout(d.timer);
    d.off?.();
    d.ghost?.remove();
    d.app?.classList.remove('mst-wd-lifted');
    for (const el of s.win?.querySelectorAll('.mst-wd-before, .mst-wd-after, .mst-wd-into') ?? []) el.classList.remove('mst-wd-before', 'mst-wd-after', 'mst-wd-into');
    s.drag = null;
}

function nextKey(el) {
    let n = el.nextElementSibling;
    while (n && !n.dataset?.key) n = n.nextElementSibling;
    return n?.dataset.key ?? null;
}

function dropped(s, key, at) {
    const d = M.D();
    if (at.out) {
        M.takeOut(s.items, key);
        return render();
    }
    const target = at.el.dataset.key;
    if (at.how === 'into') {
        if (at.el.dataset.folder) M.addToFolder(at.el.dataset.folder, key);
        else M.makeFolder(s.items, target, key);
        return render();
    }
    const before = at.how === 'before' ? target : nextKey(at.el);
    if (s.folder) {
        const f = d.folders.find((x) => x.id === s.folder);
        if (f) f.items = M.moveIn(f.items, key, before === key ? null : before);
    } else {
        M.settle(s.items);
        d.order = M.moveIn(d.order, key, before === key ? null : before);
    }
    M.save();
    render();
}
