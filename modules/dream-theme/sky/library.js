// The new sky corridor: the library (characters and groups) as a full-screen window.
//
// Four views of the same list (option skyShelf): photo, names, window, strip. The four buttons in the title row
// switch at once and the choice is kept. A tap opens the chat; holding a row (or ⓘ in the photo view) shows a small
// sheet with the favourite and the card's own page. What is read and done is in library-data.js.
//
// 300 and more characters: the list is drawn a piece at a time as it is scrolled, and pictures, chat counts and
// sharp pictures are only asked for rows on the screen.

import { flowers } from './flowers.js';
import { searchHit, searchText } from '../../../core/search.js';
import { openDrawer } from '../tools.js';
import { star } from './draw.js';
import { icon } from './icons.js';
import { SORTS, chatCounts, dayWord, entries, isCurrent, openEntry, sharpPictures, sorted, toggleFav, withParticle } from './library-data.js';
import { esc, loadSheet, makeWindow } from './shell.js';

const VIEWS = [['photo', '사진 목록'], ['names', '이름 목록'], ['window', '창문'], ['strip', '네 컷 사진']];
const FILTERS = { fav: ['즐겨찾기', '즐겨찾기만'], group: ['그룹', '그룹만'] };
const PIECE = 30;
const HOLD = 480;

export function startLibrary(ctx, trail) {
    const win = makeWindow(ctx, {
        id: 'mst-sk-library', title: '서재', open: 'dial', onClose: leave,
        tools: VIEWS.map(([v, name]) => `<button type="button" data-view="${v}" aria-label="${name}" title="${name}">${icon(`view${v}`, 21)}</button>`).join(''),
    });
    const { el, body, foot } = win;
    foot.hidden = false;
    const sheet = document.createElement('div');
    sheet.className = 'mst-sk-shsheet';
    sheet.hidden = true;
    el.append(sheet);

    let all = [];
    let shown = [];
    let drawn = 0;
    let filter = 'all';
    let query = '';
    let list = null; // the box the rows go into
    let more = null; // the mark under the list: when it comes near, the next piece is drawn
    let map = new Map(); // key -> entry

    const st = () => ctx.st();
    const view = () => (VIEWS.some(([v]) => v === ctx.options.skyShelf) ? ctx.options.skyShelf : 'photo');
    const sortBy = () => (SORTS.some(([s]) => s === ctx.data().shelfSort) ? ctx.data().shelfSort : 'name');
    const countWord = (n) => (n === null || n === undefined ? '' : n ? `대화 ${n}개` : '대화 없음');

    /* ---------- counts and pictures of the rows on the screen ---------- */

    const counts = chatCounts(st, (key, n) => {
        for (const spot of el.querySelectorAll('[data-count]')) if (spot.dataset.count === key) spot.textContent = countWord(n) + (spot.dataset.after ?? '');
    });
    const sharp = sharpPictures();
    const later = new Map(); // row -> timer: a row that only flies by asks for nothing
    ctx.cleanup(() => { counts.stop(); sharp.stop(); seen.disconnect(); near.disconnect(); for (const t of later.values()) clearTimeout(t); });

    const seen = new IntersectionObserver((found) => {
        for (const { target, isIntersecting } of found) {
            clearTimeout(later.get(target));
            later.delete(target);
            const e = map.get(target.dataset.key);
            if (!e) continue;
            const img = target.querySelector('img[data-big]');
            if (!isIntersecting) {
                counts.drop(e.key);
                if (img) sharp.drop(img);
                continue;
            }
            later.set(target, setTimeout(() => {
                later.delete(target);
                if (!target.isConnected) return;
                const spot = target.querySelector('[data-count]');
                if (spot && !spot.textContent) spot.textContent = countWord(counts.ask(e));
                if (img) sharp.ask(img, img.dataset.big, Math.min(640, Math.round(img.clientWidth * devicePixelRatio)));
            }, 180));
        }
    }, { root: body, rootMargin: '60px 0px' });
    const near = new IntersectionObserver((found) => { if (found.some((x) => x.isIntersecting)) drawPiece(); }, { root: body, rootMargin: '1200px 0px' });

    /* ---------- drawing ---------- */

    /** The picture of an entry: one, up to four of a group's members, or the first letter when there is none. */
    function face(e, big = false) {
        const n = e.faces.length;
        const first = `<b>${esc([...e.name][0] ?? '')}</b>`;
        const imgs = e.faces.map((src) => `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" draggable="false"${big && n === 1 && e.big ? ` data-big="${esc(e.big)}"` : ''}>`).join('');
        return `<i class="mst-sk-face" data-n="${n}" aria-hidden="true">${first}${imgs}</i>`;
    }
    const RING = `<svg class="mst-sk-ringstars" viewBox="0 0 44 40" aria-hidden="true">${star(27, 26, 12, '')}${star(9, 9, 6, '')}</svg>`;

    function row(e, v) {
        const on = isCurrent(st(), e);
        const key = `data-key="${esc(e.key)}"`;
        const cls = on ? ' class="on" aria-current="true"' : '';
        const count = `<small data-count="${esc(e.key)}"></small>`;
        if (v === 'photo') {
            return `<div ${key}${cls}><button type="button" data-open>${face(e)}<span><b>${esc(e.name)}</b>${count}</span></button><button type="button" data-fav aria-pressed="${e.fav}" aria-label="즐겨찾기">${icon('star', 21)}</button><button type="button" data-info aria-label="${esc(e.name)} 정보">${icon('info', 21)}</button></div>`;
        }
        if (v === 'names') return `<button type="button" ${key}${cls} data-open><b>${esc(e.name)}</b>${count}</button>`;
        if (v === 'window') return `<button type="button" ${key}${cls} data-open><span class="mst-sk-pane">${face(e, true)}${on ? RING : ''}</span><b>${esc(e.name)}</b>${count}</button>`;
        return `<button type="button" ${key}${cls} data-open>${face(e, true)}<b>${esc(e.name)}</b></button>`;
    }

    function drawPiece() {
        if (!list || drawn >= shown.length) return;
        const v = view();
        const piece = shown.slice(drawn, drawn + PIECE);
        const columns = v === 'strip' ? [...list.children] : [list];
        const html = columns.map(() => '');
        piece.forEach((e, i) => { html[(drawn + i) % columns.length] += row(e, v); });
        columns.forEach((col, i) => {
            const from = col.children.length;
            col.insertAdjacentHTML('beforeend', html[i]);
            for (const child of [...col.children].slice(from)) seen.observe(child);
        });
        drawn += piece.length;
        more.hidden = drawn >= shown.length;
        // the mark may still be near after a short piece: look again
        near.unobserve(more);
        if (!more.hidden) near.observe(more);
    }

    function pick() {
        const q = searchText(query);
        let out = all;
        if (filter === 'fav') out = out.filter((e) => e.fav);
        if (filter === 'group') out = out.filter((e) => e.group);
        if (q) out = out.filter((e) => searchHit(searchText(e.name), q));
        shown = sorted(out, sortBy());
    }

    function emptyWord() {
        if (query.trim()) return '찾는 이름이 없어요. 첫소리만 적어도 찾을 수 있어요.';
        if (filter === 'fav') return '즐겨찾기한 캐릭터가 없어요. 이름을 꾹 누르면 넣을 수 있어요.';
        if (filter === 'group') return '아직 그룹이 없어요.';
        return '아직 캐릭터가 없어요. 새로 만들거나 가져와 보세요.';
    }

    function drawList() {
        const v = view();
        seen.disconnect();
        near.disconnect();
        pick();
        const box = body.querySelector('.mst-sk-shelfbox');
        box.innerHTML = shown.length
            ? `<div class="mst-sk-shelf" data-shape="${v}">${v === 'strip' ? '<div></div><div></div><div></div>' : ''}</div><div class="mst-sk-shmore"></div>`
            : `<p class="mst-sk-note">${flowers()}${emptyWord()}</p>`;
        list = box.querySelector('.mst-sk-shelf');
        more = box.querySelector('.mst-sk-shmore');
        drawn = 0;
        drawPiece();
    }

    function drawTabs() {
        const photo = view() === 'photo';
        const names = [['all', SORTS.find(([s]) => s === sortBy())[1]], ...Object.entries(FILTERS).map(([k, w]) => [k, w[photo ? 1 : 0]])];
        body.querySelector('.mst-sk-shtabs').innerHTML = `${names.map(([k, w]) => `<button type="button" data-filter="${k}" aria-pressed="${k === filter}"><span>${w}</span></button>`).join('')}
            <button type="button" data-more aria-label="정렬과 더 많은 기능">${icon('more', 20)}</button>`;
    }

    /** Whose chat the big button goes back to: the open one, or the last one talked to. */
    const goer = () => all.find((e) => isCurrent(st(), e)) ?? all.filter((e) => e.last).sort((a, b) => b.last - a.last)[0] ?? null;

    function drawFrame() {
        const v = view();
        const photo = v === 'photo';
        el.dataset.view = v;
        for (const b of el.querySelectorAll('.mst-sk-headtools [data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === v));
        const e = goer();
        const make = `<button type="button" data-do="create">${icon('plus', 18)}<span>새 캐릭터</span></button>`;
        const words = e ? ([...e.name].length <= 6 && withParticle(e.name) ? `${withParticle(e.name)} 이어서 대화` : '이어서 대화') : '';
        const find = `<label class="mst-sk-find">${icon('find', 19)}<input type="search" placeholder="이름으로 찾기" aria-label="이름으로 찾기" autocomplete="off" enterkeyhint="search"></label><div class="mst-sk-shtabs"></div><div class="mst-sk-shelfbox"></div>`;
        if (photo) {
            const last = e?.last ? `, 마지막은 ${dayWord(e.last)}` : '';
            body.innerHTML = `${e ? `<div class="mst-sk-hero" data-key="${esc(e.key)}">${face(e)}<p><b>${esc(e.name)}</b><small data-count="${esc(e.key)}" data-after="${esc(last)}"></small></p></div>` : ''}
                <div class="mst-sk-shpaper${e ? '' : ' alone'}">${e ? `<button type="button" class="mst-sk-shgo" data-go aria-label="${esc(e.name)}, 이어서 대화하기">${icon('send', 22)}</button>` : ''}${find}
                <div class="mst-sk-shtwo">${make}<button type="button" data-do="file">가져오기</button></div></div>`;
            if (e) {
                const n = counts.ask(e);
                if (n !== null) body.querySelector('.mst-sk-hero small').textContent = countWord(n) + last;
                const img = body.querySelector('.mst-sk-hero img');
                if (e.big && e.faces.length === 1) { img.src = e.big; img.loading = 'eager'; }
            }
            foot.innerHTML = '';
        } else {
            body.innerHTML = find;
            foot.innerHTML = `${e ? `<button type="button" class="main" data-go>${esc(words)}</button>` : ''}${make}`;
        }
        body.querySelector('input').value = query;
        drawTabs();
        drawList();
        body.scrollTop = 0;
    }

    function refresh() {
        all = entries(st());
        map = new Map(all.map((e) => [e.key, e]));
        const now = all.find((e) => isCurrent(st(), e));
        if (now) counts.forget(now.key); // the open one may have a new chat since
        drawFrame();
    }

    /* ---------- the small sheet ---------- */

    function closeSheet() {
        sheet.hidden = true;
        sheet.innerHTML = '';
    }

    function openSheet(html, label) {
        sheet.innerHTML = `<div class="mst-sk-shveil" data-shut></div><section role="dialog" aria-label="${esc(label)}">${html}</section>`;
        sheet.hidden = false;
    }

    function entrySheet(e) {
        const ch = e.group ? null : st().characters[e.index];
        const note = String(ch?.data?.creator_notes || ch?.creatorcomment || '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        const n = counts.ask(e);
        const last = e.last ? `, 마지막은 ${dayWord(e.last)}` : '';
        openSheet(`<header>${face(e)}<p><b>${esc(e.name)}</b><small data-count="${esc(e.key)}" data-after="${esc(last)}">${n === null ? '' : countWord(n) + last}</small></p></header>
            ${note ? `<p class="mst-sk-shnote">${esc(note.slice(0, 260))}</p>` : ''}
            <button type="button" class="mst-sk-row" data-act="open">${icon('send', 21)}<span>${isCurrent(st(), e) ? '대화로 돌아가기' : '대화 열기'}</span></button>
            <button type="button" class="mst-sk-row" data-act="fav">${icon('star', 21)}<span>${e.fav ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기'}</span></button>
            <button type="button" class="mst-sk-row" data-act="edit">${icon('pen', 21)}<span>정보와 고치기${isCurrent(st(), e) ? '' : '<small>이 대화를 연 다음 보여 줘요</small>'}</span></button>`, e.name);
        sheet.dataset.key = e.key;
    }

    function moreSheet() {
        const by = sortBy();
        openSheet(`<h3>보는 순서</h3><div class="mst-sk-shsort">${SORTS.map(([s, w]) => `<button type="button" data-sort="${s}" aria-pressed="${s === by}">${w}</button>`).join('')}</div>
            <button type="button" class="mst-sk-row" data-do="file">${icon('get', 21)}<span>파일에서 가져오기</span></button>
            <button type="button" class="mst-sk-row" data-do="url">${icon('globe', 21)}<span>주소로 가져오기</span></button>
            <button type="button" class="mst-sk-row" data-do="group">${icon('many', 21)}<span>그룹 만들기</span></button>
            <button type="button" class="mst-sk-row" data-do="folders">${icon('folder', 21)}<span>폴더와 태그로 보기<small>여러 명을 한꺼번에 정리할 수도 있어요</small></span></button>
            <p class="mst-sk-note">이름을 꾹 누르면 즐겨찾기와 정보가 나와요.</p>`, '정렬과 더 많은 기능');
    }

    /* ---------- doing things ---------- */

    const frame = (fn) => requestAnimationFrame(async () => {
        try { await fn(); } catch (err) { ctx.log.error('A library action failed', err); }
    });

    function goTo(e, then) {
        win.close();
        frame(async () => {
            const there = await openEntry(st, e);
            if (!there) toastr.info('지금은 옮길 수 없어요. 답을 다 받은 뒤에 다시 눌러 주세요.');
            else then?.();
        });
    }

    const card = () => {
        trail.leave(open);
        openDrawer('rightNavHolder');
        $('#rm_button_selected_ch').trigger('click');
    };

    function doThing(what) {
        // a file picker only opens inside the tap itself: no waiting for these
        if (what === 'file' || what === 'url') {
            win.close();
            document.getElementById(what === 'file' ? 'character_import_button' : 'external_import_button')?.click();
            return;
        }
        win.close();
        trail.leave(open);
        frame(() => {
            if (what === 'folders') {
                const ask = new CustomEvent('mst:char-shelf-open', { detail: { handled: false } });
                window.dispatchEvent(ask);
                if (ask.detail.handled) return;
            }
            openDrawer('rightNavHolder');
            $({ create: '#rm_button_create', group: '#rm_button_group_chats' }[what] ?? '#rm_button_characters').trigger('click');
        });
    }

    async function flipFav(e) {
        try {
            await toggleFav(st(), e);
        } catch (err) {
            ctx.log.error('The favourite was not saved', err);
            toastr.warning('즐겨찾기를 저장하지 못했어요. 다시 눌러 주세요.');
            return;
        }
        for (const b of body.querySelectorAll('[data-fav]')) if (b.parentElement.dataset.key === e.key) b.setAttribute('aria-pressed', String(e.fav));
        if (filter === 'fav') drawList();
    }

    let held = false; // the hold already did its work: the click that follows is not a tap
    let timer = 0;
    let from = [0, 0];
    const letGo = () => { clearTimeout(timer); timer = 0; };
    const rowAt = (target) => map.get(target.closest?.('.mst-sk-shelf [data-key]')?.dataset.key);
    ctx.cleanup(letGo);
    ctx.listen(body, 'pointerdown', (e) => {
        held = false;
        letGo();
        const it = rowAt(e.target);
        if (!it || e.button) return;
        from = [e.clientX, e.clientY];
        timer = setTimeout(() => { held = true; entrySheet(it); }, HOLD);
    });
    ctx.listen(body, 'pointermove', (e) => { if (timer && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 9) letGo(); }, { passive: true });
    for (const type of ['pointerup', 'pointercancel']) ctx.listen(body, type, letGo);
    ctx.listen(body, 'contextmenu', (e) => {
        const it = rowAt(e.target);
        if (!it) return;
        e.preventDefault();
        letGo();
        if (sheet.hidden) { held = e.pointerType !== 'mouse'; entrySheet(it); }
    });

    ctx.listen(el, 'click', (e) => {
        const at = (sel) => e.target.closest(sel);
        const v = at('[data-view]');
        if (v && el.contains(v) && v !== el) {
            if (v.dataset.view !== view()) ctx.setOption('skyShelf', v.dataset.view);
            if (el.dataset.view !== v.dataset.view) drawFrame();
            return;
        }
        if (at('[data-go]')) { const to = goer(); if (to) goTo(to); return; }
        const d = at('[data-do]');
        if (d) { doThing(d.dataset.do); return; }
        const f = at('[data-filter]');
        if (f) {
            if (f.dataset.filter === filter && filter === 'all') { moreSheet(); return; }
            filter = f.dataset.filter;
            for (const b of body.querySelectorAll('[data-filter]')) b.setAttribute('aria-pressed', String(b === f));
            drawList();
            return;
        }
        if (at('[data-more]')) { moreSheet(); return; }
        const r = rowAt(e.target);
        if (!r) return;
        if (held) { held = false; return; }
        if (at('[data-fav]')) flipFav(r);
        else if (at('[data-info]')) entrySheet(r);
        else goTo(r);
    });

    ctx.listen(sheet, 'click', (e) => {
        if (e.target.closest('[data-shut]')) { closeSheet(); return; }
        const s = e.target.closest('[data-sort]');
        if (s) {
            ctx.data().shelfSort = s.dataset.sort;
            ctx.saveData();
            closeSheet();
            drawTabs();
            drawList();
            return;
        }
        const act = e.target.closest('[data-act]')?.dataset.act;
        const it = map.get(sheet.dataset.key);
        if (!act || !it) return;
        closeSheet();
        if (act === 'open') goTo(it);
        if (act === 'fav') flipFav(it);
        if (act === 'edit') goTo(it, card);
    });
    // Escape shuts the sheet first, then the window
    ctx.listen(document, 'keydown', (e) => {
        if (e.key !== 'Escape' || sheet.hidden || !win.isOpen()) return;
        e.stopPropagation();
        closeSheet();
    }, true);

    let typing = 0;
    ctx.cleanup(() => clearTimeout(typing));
    ctx.listen(body, 'input', (e) => {
        if (!e.target.matches('.mst-sk-find input')) return;
        query = e.target.value;
        clearTimeout(typing);
        typing = setTimeout(() => { if (win.isOpen()) drawList(); }, 90);
    });
    // a picture that cannot be loaded gives way to the first letter
    ctx.listen(el, 'error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

    const events = st().eventTypes;
    if (events.CHARACTER_EDITED) ctx.on(events.CHARACTER_EDITED, sharp.forget); // its picture may be a new one
    if (events.CHAT_CHANGED) ctx.on(events.CHAT_CHANGED, () => { for (const e of all) if (isCurrent(st(), e)) counts.forget(e.key); });
    ctx.watchOption((key) => { if (key === 'skyShelf' && win.isOpen() && el.dataset.view !== view()) drawFrame(); });

    /** Nothing is kept while the window is shut: 300 rows with pictures are not left in the page. */
    function leave() {
        letGo();
        closeSheet();
        seen.disconnect();
        near.disconnect();
        for (const t of later.values()) clearTimeout(t);
        later.clear();
        body.innerHTML = '';
        list = null;
        query = '';
        filter = 'all';
    }

    let want = false; // a second tap while the sheet is still loading cancels the opening
    async function open() {
        want = true;
        await loadSheet(ctx, 'library');
        if (!want || win.isOpen()) return;
        win.open();
        refresh();
    }
    const close = () => { want = false; win.close(); };
    return { open, close, isOpen: win.isOpen, toggle: () => (win.isOpen() ? close() : open()) };
}
