// The new sky corridor: the quick replies, opened over the chat with the input still under them.
//
// Three shapes (option skyQuick): pills = one glass pill per folder, a tapped folder is shown alone;
// moon = the names lie along the edge of a big moon; cards = moon and folder name on glass, the list on
// a card below. What is shown is the same for all three:
//   - the sets SillyTavern shows on its bar; with more than one, their names stand in a row on top
//   - in a set: its folders (buttons with a context menu) and the buttons outside them
//   - in a folder: "이 버튼 실행" when the folder has a message, then the buttons of its linked sets
//   - long press edits (a button: SillyTavern's editor, a folder: our form); ⋯ edits the folder shown
// The moon and the cards always show one page: a folder, or the buttons outside folders. pills start with the list.
// The panel stays open after a button ran; the bolt button, the text box or Escape closes it.

import { esc, loadSheet } from './shell.js';
import { icon } from './icons.js';
import { star } from './draw.js';
import { api, barSets, face, folderParts, setNames, topItems, widthOf } from './quick-model.js';

const LONG_MS = 500;
const ROW = 44; // height of a name on the moon
const STEPS = 40; // points of the moon's edge a scrolling name passes
const SHAPES = ['pills', 'moon', 'cards'];
const LOOSE = 'loose'; // the page of the buttons outside folders
const f1 = (n) => +n.toFixed(1);

const STAR = `<svg class="mst-sk-qstar" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">${star(9, 9, 8, 'fill="currentColor"')}</svg>`;

/** The broken line and dots around the chosen pill. */
function pillLines(w, h) {
    const W = w + 18;
    const H = h + 18;
    const a = f1(W * 0.6);
    const b = f1(W * 0.37);
    const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
    return `<svg class="mst-sk-qlines" width="${W}" height="${H}" fill="none" stroke="currentColor" aria-hidden="true"><path d="M${a} 4h15M${f1(a + 23)} 4H${W - 46}Q${W - 9} 5 ${W - 3} ${f1(H * 0.45)}M${b} ${H - 4}h-15M${f1(b - 23)} ${H - 4}H46Q9 ${H - 5} 3 ${f1(H * 0.55)}"/>${dot(64, 4, 3.6)}${dot(75, 4, 2.2)}${dot(83, 4, 1.4)}${dot(W - 64, H - 4, 3.6)}${dot(W - 75, H - 4, 2.2)}${dot(W - 83, H - 4, 1.4)}</svg>`;
}

const pictureOf = (f) => (f.emoji ? `<em class="mst-sk-qe">${esc(f.emoji)}</em>` : f.fa ? `<i class="fa-solid fa-fw ${esc(f.fa)}"></i>` : '');
const words = (f) => `${f.name ? `<span class="${f.faint ? 'mst-sk-qfaint' : ''}">${esc(f.name)}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</span>` : ''}`;

export function startQuick(ctx) {
    const st = () => ctx.st();
    const root = document.documentElement;
    const sheld = document.getElementById('sheld');
    const form = document.getElementById('form_sheld');
    if (!sheld || !form) return null;

    /** Our memory. set: the set last shown; folder: { set name: id of the folder last opened in it }. */
    const memory = () => {
        const data = ctx.data();
        if (!data.qr || typeof data.qr !== 'object') data.qr = {};
        return data.qr;
    };

    const layer = document.createElement('section');
    layer.id = 'mst-sk-qr';
    layer.hidden = true;
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-label', '퀵리플');
    layer.innerHTML = '<div class="mst-sk-qin"></div>';
    sheld.append(layer);
    const inner = layer.firstElementChild;
    ctx.cleanup(() => { layer.remove(); root.classList.remove('mst-qr-open'); });

    const shape = () => (SHAPES.includes(ctx.options.skyQuick) ? ctx.options.skyQuick : 'pills');

    let path = []; // the folders entered, outermost first
    let loose = false; // moon, cards: the page of the buttons outside folders is chosen
    let draft = null; // the folder form while it is open
    let acts = []; // what the drawn buttons do, by their data-i
    let width = 0;
    let height = 0;
    let shown = ''; // which page is drawn: the same page keeps its scroll position

    /* ---------- place ---------- */

    /** The room above the input. Returns whether it changed. */
    function fit() {
        const box = sheld.getBoundingClientRect();
        const h = Math.max(120, Math.round(form.getBoundingClientRect().top - box.top));
        const w = Math.round(box.width);
        if (h === height && w === width) return false;
        height = h;
        width = w;
        inner.style.height = `${h}px`;
        return true;
    }
    const refit = () => {
        if (!isOpen()) return;
        const w = width;
        const h = height;
        if (!fit()) return;
        // the form keeps its fields while the keyboard moves; a page is drawn again when its layout may change
        if (!draft && (w !== width || Math.abs(h - height) > 40)) later();
        else if (moon) moonPlace();
    };
    const size = new ResizeObserver(refit);
    ctx.cleanup(() => size.disconnect());
    ctx.observe(root, refit, { attributes: true, attributeFilter: ['data-mst-kb'] });
    ctx.listen(window, 'resize', refit);

    // never swap the buttons under a finger: the phone would drop the touch
    let touching = false;
    let pending = false;
    function later() {
        if (touching) pending = true;
        else if (isOpen()) render();
    }
    ctx.listen(layer, 'pointerdown', () => { touching = true; }, true);
    for (const type of ['pointerup', 'pointercancel']) {
        ctx.listen(window, type, () => {
            touching = false;
            if (!pending) return;
            pending = false;
            setTimeout(later, 60);
        }, true);
    }

    /* ---------- open and close ---------- */

    const isOpen = () => !layer.hidden;
    let opening = null;
    async function open() {
        if (isOpen() || opening) return;
        if (!api()) {
            toastr.info('퀵리플 확장이 꺼져 있어요. 확장 관리에서 Quick Reply를 켜 주세요.');
            return;
        }
        opening = loadSheet(ctx, 'quick');
        await opening;
        opening = null;
        if (!layer.isConnected) return;
        if (document.activeElement?.id === 'send_textarea') document.activeElement.blur();
        $('#options').hide();
        if (root.classList.contains('mst-tuck')) document.getElementById('mst-tuck-handle')?.click();
        path = [];
        draft = null;
        loose = false;
        shown = '';
        layer.hidden = false;
        root.classList.add('mst-qr-open');
        bolt(true);
        fit();
        render();
        size.observe(form);
    }
    function close() {
        if (!isOpen()) return;
        layer.hidden = true;
        inner.innerHTML = '';
        moon = null;
        draft = null;
        root.classList.remove('mst-qr-open');
        size.disconnect();
        bolt(false);
    }
    const toggle = () => (isOpen() ? close() : open());

    /** The bolt in the input is a cross while the glass shapes are open (the moon keeps the bolt). */
    function bolt(on) {
        const b = document.querySelector('.mst-sk-quick');
        if (!b) return;
        // only the drawing: the <i> around it is what other extensions dress (icons.js labelled())
        (b.querySelector('.mst-sk-fi') ?? b).innerHTML = icon(on && shape() !== 'moon' ? 'x' : 'bolt', 21);
        b.setAttribute('aria-expanded', String(on));
    }
    ctx.cleanup(() => bolt(false));

    // Buttons by the input that show SillyTavern's own quick reply bar (ST Tailor, ST-QuickActions,
    // SimpleQRBarToggle): that bar is hidden here, so they open this panel.
    ctx.listen(document, 'click', (e) => {
        if (!(e.target instanceof Element) || !e.target.closest('#stt-qr-toggle, #stqa_qr_arrow, #qr_toggle_button')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        toggle();
    }, true);
    ctx.listen(document, 'focusin', (e) => { if (e.target?.id === 'send_textarea') close(); });
    ctx.listen(document, 'keydown', (e) => { if (e.key === 'Escape' && isOpen() && !document.querySelector('dialog[open]')) close(); });
    ctx.on(st().eventTypes.CHAT_CHANGED, () => {
        if (!isOpen()) return;
        path = [];
        draft = null;
        later();
    });
    ctx.watchOption?.((key) => {
        if (!isOpen() || !['skyQuick', 'skyTime', 'skyColor'].includes(key)) return;
        shown = '';
        path = [];
        bolt(true);
        render();
    });

    /* ---------- what to show ---------- */

    const current = (sets) => sets.find((s) => s.name === memory().set) ?? sets[0] ?? null;

    /** Everything the drawing needs, read fresh from SillyTavern each time. */
    function read() {
        const sets = barSets();
        const set = current(sets);
        const top = topItems(set);
        const folders = top.filter((x) => x.folder);
        const plain = top.filter((x) => !x.folder);
        // the folders entered may have changed or gone meanwhile
        const good = [];
        let level = folders;
        for (const p of path) {
            const same = level.find((x) => x.qr === p.qr && x.set === p.set);
            if (!same) break;
            good.push(same);
            level = folderParts(same).flatMap((x) => x.items).filter((x) => x.folder);
        }
        path = good;
        const last = folders.find((x) => x.qr.id === memory().folder?.[set?.name]) ?? folders[0] ?? null;
        return { sets, set, folders, plain, last };
    }

    /** The rows of a folder: { self } | { head } | { note } | an item. */
    function rowsOf(folder) {
        const rows = [];
        if (folder.message) rows.push({ self: folder });
        const parts = folderParts(folder);
        for (const p of parts) {
            if (parts.length > 1) rows.push({ head: p.name });
            if (p.items.length) rows.push(...p.items);
            else rows.push({ note: '이 세트에 보이는 버튼이 없어요.' });
        }
        if (!parts.length) rows.push({ note: '아직 비어 있어요.' });
        return rows;
    }
    const countOf = (folder) => folderParts(folder).reduce((n, p) => n + p.items.length, 0);

    const act = (x) => acts.push(x) - 1;
    const chosenSet = (s, set) => `<button type="button" class="${s === set ? 'on' : ''}" data-set="${esc(s.name)}" aria-pressed="${s === set}">${esc(s.name)}</button>`;
    /** The row of set names: only when there is something to choose. */
    const setRow = (sets, set) => (sets.length > 1 ? `<nav class="mst-sk-qsets" aria-label="세트">${sets.map((s) => chosenSet(s, set)).join('')}</nav>` : '');

    /** One row as a button (or a heading, a note). */
    function row(r, cls = '') {
        if (r.head) return `<div class="mst-sk-qsub ${cls}">${esc(r.head)}</div>`;
        if (r.note) return `<div class="mst-sk-qnote ${cls}">${esc(r.note)}</div>`;
        if (!r.qr) return `<button type="button" class="mst-sk-qb mst-sk-qrun ${cls}" data-i="${act({ ...r.self, folder: false, self: r.self })}">${STAR}<span>이 버튼 실행</span></button>`;
        const f = face(r.qr);
        return `<button type="button" class="mst-sk-qb ${cls}" data-i="${act(r)}" title="${esc(r.qr.title || r.qr.label || '')}">${pictureOf(f)}${words(f)}${r.folder ? icon('r', 17) : ''}</button>`;
    }

    /** The buttons outside folders, as outlined pills. */
    const outline = (x) => {
        const f = face(x.qr);
        return `<button type="button" class="mst-sk-qout" data-i="${act(x)}" title="${esc(x.qr.title || x.qr.label || '')}">${pictureOf(f)}${words(f)}</button>`;
    };
    const addSmall = (n = 38) => `<button type="button" class="mst-sk-qadd" data-act="make"><i style="width:${n}px;height:${n}px">${icon('plus', 20)}</i>폴더 만들기</button>`;

    const nothing = () => `<div class="mst-sk-qempty"><p>보이는 퀵리플 세트가 없어요.<br>확장의 퀵리플에서 세트를 켜 주세요.</p>${addSmall()}</div>`;

    /* ---------- shape 1: pills ---------- */

    function pill(x, on, lines) {
        const f = face(x.qr);
        return `<div class="mst-sk-qpill ${on ? 'on' : ''}">${lines ? pillLines(width - 40, 78) : ''}<button type="button" class="mst-sk-qname" data-i="${act(x)}"><i>${pictureOf(f) || STAR}</i><b>${esc(f.name || x.qr.label)}</b><small>${countOf(x)}개</small></button><button type="button" class="mst-sk-qmore" data-edit="${act(x)}" aria-label="${esc(f.name)} 고치기">${icon('more', 22)}</button></div>`;
    }

    /** Two columns; a long name takes the whole line. */
    function grid(rows) {
        const half = (width - 40 - 36 - 12) / 2 - 4;
        let col = 0;
        let line = 0;
        return `<div class="mst-sk-qgrid">${rows.map((r) => {
            const wide = !r.qr || widthOf(face(r.qr)) + (r.folder ? 23 : 0) > half;
            if (wide && col) { col = 0; line++; }
            const cls = `${wide ? 'wide' : ''}${line ? ' ruled' : ''}`;
            if (wide || col) { col = 0; line++; } else col = 1;
            return row(r, cls);
        }).join('')}</div>`;
    }

    function drawPills({ sets, set, folders, plain, last }) {
        const top = setRow(sets, set);
        const taps = '<p class="mst-sk-qhint">버튼을 꾹 누르면 고치기</p>';
        const inside = path.at(-1);
        if (inside) {
            const f = face(inside.qr);
            const rows = rowsOf(inside);
            const low = rows.length > 14 || height < 560;
            return `<div class="mst-sk-qone ${low ? 'low' : ''}"><div class="mst-sk-qpill on">${pillLines(width - 40, 78)}<button type="button" class="mst-sk-qmore" data-act="back" aria-label="뒤로">${icon('l', 24)}</button><button type="button" class="mst-sk-qname" data-act="back"><b>${pictureOf(f)}${esc(f.name || inside.qr.label)}</b><small>${countOf(inside)}개</small></button><button type="button" class="mst-sk-qmore" data-edit="${act(inside)}" aria-label="${esc(f.name)} 고치기">${icon('more', 22)}</button></div>
                <div class="mst-sk-qbox"><div class="mst-sk-qscroll">${grid(rows)}</div></div>${taps}</div>`;
        }
        if (!folders.length) {
            const name = sets.length > 1 ? '' : `<div class="mst-sk-qpill on">${pillLines(width - 40, 78)}<div class="mst-sk-qname"><b>${esc(set.name)}</b><small>${plain.length}개</small></div></div>`;
            return `${top}<div class="mst-sk-qone ${plain.length > 14 || top ? 'low' : ''} plain">${name}<div class="mst-sk-qbox"><div class="mst-sk-qscroll">${grid(plain.length ? plain : [{ note: '이 세트에는 버튼이 아직 없어요.' }])}</div></div><div class="mst-sk-qfoot"><p class="mst-sk-qhint">꾹 누르면 고치기</p>${addSmall()}</div></div>`;
        }
        // big pills while they fit, else lower ones in a list that scrolls over a fixed foot
        const room = height - (top ? 52 : 0) - 24;
        const roomy = folders.length * 90 + 8 + Math.ceil(plain.length / 2) * 56 + 110 <= room;
        if (roomy) {
            return `${top}<div class="mst-sk-qlist ${top || room < folders.length * 90 + Math.ceil(plain.length / 2) * 56 + 180 ? 'low' : ''}">${folders.map((x) => pill(x, x === last, x === last)).join('')}${plain.length ? `<div class="mst-sk-qouts">${plain.map(outline).join('')}</div>` : ''}<button type="button" class="mst-sk-qbig" data-act="make"><i>${icon('plus', 24)}</i>폴더 만들기</button></div>`;
        }
        const few = plain.length <= 2;
        return `${top}<div class="mst-sk-qlist many ${top ? 'low' : ''}"><div class="mst-sk-qscroll">${folders.map((x) => pill(x, x === last, false)).join('')}${few ? '' : `<div class="mst-sk-qouts">${plain.map(outline).join('')}</div>`}</div><div class="mst-sk-qfoot">${few ? `<div class="mst-sk-qstrip">${plain.map(outline).join('')}</div>` : ''}${addSmall()}</div></div>`;
    }

    /* ---------- the one page of the moon and the cards ---------- */

    /** Which page: a folder, the loose buttons, or (no folder at all) the set itself. */
    function page({ sets, set, folders, plain, last }, looseTab) {
        const tabs = folders.map((x) => ({ key: String(x.qr.id), face: face(x.qr), label: x.qr.label, folder: x }));
        if (folders.length && looseTab) tabs.push({ key: LOOSE, face: { emoji: '', fa: '', name: '폴더 밖' }, label: '폴더 밖' });
        if (!folders.length) {
            return { tabs: sets.map((s) => ({ key: s.name, set: s, face: { emoji: '', fa: '', name: s.name }, label: s.name })), at: sets.indexOf(set), rows: plain.length ? plain : [{ note: '이 세트에는 버튼이 아직 없어요.' }], count: plain.length, title: set.name, nested: false, folder: null };
        }
        if (loose && looseTab) return { tabs, at: tabs.length - 1, rows: plain, count: plain.length, title: '폴더 밖', nested: false, folder: null };
        if (!path.length) path = [last];
        const folder = path.at(-1);
        const at = tabs.findIndex((t) => t.folder?.qr === path[0].qr);
        return { tabs, at, rows: rowsOf(folder), count: countOf(folder), title: folder.qr.label, face: face(folder.qr), nested: path.length > 1, folder };
    }
    const nameOf = (f, label) => esc(f.name || label);

    /* ---------- shape 2: the big moon ---------- */

    let moon = null; // { box, rows, reach, cx, cy, free, h, self }
    let bends = []; // the animations that keep the names on the edge while the list scrolls

    function drawMoon(d) {
        const p = page(d, d.plain.length > 0);
        const tab = (t, i) => {
            const on = i === p.at;
            const pic = pictureOf(t.face);
            const long = [...t.label].length > 7 ? ' long' : '';
            return `<button type="button" class="${on ? `on${long}` : ''}" ${t.set ? `data-set="${esc(t.set.name)}"` : `data-tab="${esc(t.key)}"`} ${t.folder ? `data-hold="${act(t.folder)}"` : ''}>${t.face.name ? '' : pic}${t.face.name ? esc(t.face.name) : pic ? '' : esc(t.label)}</button>`;
        };
        const head = p.nested
            ? `<nav class="mst-sk-qtabs"><button type="button" class="on ${[...p.title].length > 6 ? 'long' : ''}" data-act="back" data-hold="${act(p.folder)}">${icon('l', 26)}<span>${nameOf(p.face, p.title)}</span></button></nav>`
            : `<nav class="mst-sk-qtabs">${p.tabs.map(tab).join('')}</nav>`;
        return `${d.folders.length ? setRow(d.sets, d.set) : ''}${head}<div class="mst-sk-qsky"><div class="mst-sk-qorb" aria-hidden="true"><i></i><svg fill="none" stroke="currentColor"></svg></div><div class="mst-sk-qnames"><div class="mst-sk-qpad">${p.rows.map((r) => row(r, 'mst-sk-qm')).join('')}</div></div></div>
            <div class="mst-sk-qfoot"><p class="mst-sk-qhint">꾹 누르면 고치기</p><button type="button" class="mst-sk-qadd" data-act="make">${icon('plus', 18)}폴더 만들기</button></div>`;
    }

    /** Size the moon for the room and put every visible name on its edge. */
    function moonPlace() {
        const box = inner.querySelector('.mst-sk-qnames');
        const orb = inner.querySelector('.mst-sk-qorb');
        bends.forEach((a) => a.cancel());
        bends = [];
        if (!box) { moon = null; return; }
        const h = box.clientHeight;
        const rows = [...box.firstElementChild.children];
        const r = Math.max(150, Math.min(300, h * 0.482));
        const cx = Math.round(width * 0.338) - r;
        const cy = h / 2;
        const free = Math.max(8, (h - rows.length * ROW) / 2);
        box.firstElementChild.style.paddingTop = `${free}px`;
        box.firstElementChild.style.setProperty('--room', `${Math.round(width - (cx + r + 34) - 16)}px`);
        orb.innerHTML = `<i style="left:${f1(cx - r)}px;top:${f1(cy - r)}px;width:${f1(r * 2)}px;height:${f1(r * 2)}px"></i><svg width="${width}" height="${h}" fill="none" stroke="currentColor"><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r + 12)}" opacity=".8"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r + 20)}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray=".1 9" opacity=".8"/></svg>`;
        moon = { box, rows, reach: (r + 34) ** 2, cx, cy, free, h, self: false };
        moonNames();
        // A fast flick scrolls before the script can answer, and the names ran into the moon. Tied to the scroll
        // itself they move together with it; browsers without view timelines keep the script.
        if (typeof ViewTimeline !== 'function' || box.scrollHeight <= box.clientHeight + 1) return;
        const transform = Array.from({ length: STEPS + 1 }, (_, i) => onEdge((h + ROW) * (0.5 - i / STEPS)));
        try {
            bends = rows.map((el) => el.animate({ transform }, { timeline: new ViewTimeline({ subject: el, axis: 'block' }), fill: 'both' }));
            moon.self = true;
        } catch {
            bends.forEach((a) => a.cancel());
            bends = [];
        }
    }
    /** Where a name stands whose middle is y below the middle of the moon. */
    const onEdge = (y) => `translate3d(${f1(Math.max(26, moon.cx + Math.sqrt(Math.max(0, moon.reach - y * y))))}px,0,0)`;
    let frame = 0;
    /** Only scrollTop is read and only transforms are written: nothing is laid out while scrolling. */
    function moonNames() {
        frame = 0;
        if (!moon) return;
        const top = moon.box.scrollTop;
        const from = Math.max(0, Math.floor((top - moon.free) / ROW) - 1);
        const to = Math.min(moon.rows.length - 1, Math.ceil((top + moon.h - moon.free) / ROW));
        for (let i = from; i <= to; i++) {
            moon.rows[i].style.transform = onEdge(moon.free + i * ROW + ROW / 2 - top - moon.cy);
        }
    }
    ctx.listen(layer, 'scroll', (e) => {
        if (moon && !moon.self && e.target === moon.box && !frame) frame = requestAnimationFrame(moonNames);
    }, { capture: true, passive: true });
    ctx.cleanup(() => cancelAnimationFrame(frame));

    /* ---------- shape 3: two cards ---------- */

    function drawCards(d) {
        const strip = d.folders.length > 0 && d.plain.length > 0 && d.plain.length <= 4;
        const p = page(d, d.plain.length > 4);
        const n = p.tabs.length;
        const side = (i) => {
            const t = p.tabs[(i + n) % n];
            return { t, attr: t.set ? `data-set="${esc(t.set.name)}"` : `data-tab="${esc(t.key)}"` };
        };
        let prev = n > 2 || (n === 2 && p.at === 1) ? side(p.at - 1) : null;
        let next = n > 2 || (n === 2 && p.at === 0) ? side(p.at + 1) : null;
        if (p.nested) {
            const up = path.at(-2);
            prev = { t: { face: face(up.qr), label: up.qr.label }, attr: 'data-act="back"' };
            next = null;
        }
        const pic = p.face ? pictureOf(p.face) : '';
        const f = p.face ?? { name: p.title };
        const word = (s, cls) => (s ? `<button type="button" class="${cls}" ${s.attr}>${nameOf(s.t.face, s.t.label)}</button>` : '<span></span>');
        const long = [...(f.name || p.title)].length > 5 ? 'long' : '';
        return `${d.folders.length ? setRow(d.sets, d.set) : ''}<div class="mst-sk-qcard"><div class="mst-sk-qup">
                <div class="mst-sk-qturn">${prev ? `<button type="button" ${prev.attr} aria-label="${p.nested ? '뒤로' : '앞 폴더'}">${icon('l', 24)}</button>` : '<span></span>'}<i class="mst-sk-qmoon"></i>${next ? `<button type="button" ${next.attr} aria-label="다음 폴더">${icon('r', 24)}</button>` : '<span></span>'}</div>
                <div class="mst-sk-qwho">${word(prev, '')}<b class="${long}" ${p.folder ? `data-hold="${act(p.folder)}"` : ''}>${f.name ? esc(f.name) : pic || esc(p.title)}</b>${word(next, '')}</div></div>
            <div class="mst-sk-qlow">${p.folder ? `<button type="button" class="mst-sk-qseam" data-edit="${act(p.folder)}" aria-label="${esc(p.title)} 고치기">${icon('more', 24)}</button>` : ''}<p class="mst-sk-qhint">버튼 ${p.count}개, 꾹 누르면 고치기</p>
                <div class="mst-sk-qscroll">${p.rows.map((r) => row(r)).join('')}</div>
                <div class="mst-sk-qfoot">${strip ? `<div class="mst-sk-qstrip ${d.plain.length > 2 ? 'slide' : ''}">${d.plain.map(outline).join('')}</div>` : ''}${addSmall()}</div></div></div>`;
    }

    /* ---------- the folder form (all shapes) ---------- */

    function checks() {
        const names = setNames().filter((n) => n !== draft.home);
        return names.map((n) => `<button type="button" class="mst-sk-qcheck" role="checkbox" aria-checked="${draft.in.has(n)}" data-in="${esc(n)}"><i>${icon('check', 15)}</i><span>${esc(n)}</span></button>`).join('')
            || '<div class="mst-sk-qnote">담을 세트가 없어요. 확장의 퀵리플에서 세트를 먼저 만들어 주세요.</div>';
    }
    function drawForm() {
        const making = !draft.item;
        const empty = !making && !String(draft.item.qr.message ?? '').trim();
        return `<div class="mst-sk-qform"><header><button type="button" class="mst-sk-qmore" data-act="leave" aria-label="뒤로">${icon('l', 24)}</button><b>${making ? '폴더 만들기' : esc(draft.item.qr.label)}</b></header>
            <div class="mst-sk-qbox"><div class="mst-sk-qscroll">
                ${making ? `<label class="mst-sk-qfield"><span>폴더 이름</span><input type="text" class="mst-sk-qinput" data-field="label" value="${esc(draft.label)}" placeholder="예: 장면 모음" autocomplete="off" enterkeyhint="done"></label>
                <label class="mst-sk-qfield"><span>어느 세트에 둘까요?</span><select class="mst-sk-qinput" data-field="home">${setNames().map((n) => `<option value="${esc(n)}" ${n === draft.home ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : `<p class="mst-sk-qwhere">${esc(draft.home)} 세트에 있어요.</p>`}
                <div class="mst-sk-qfield"><span>안에 담을 세트</span></div><div class="mst-sk-qchecks">${checks()}</div>
                ${making ? '' : `<div class="mst-sk-qextra"><button type="button" data-act="editor">${icon('pen', 20)}실리태번 편집기로 열기</button><button type="button" class="bad" data-act="release">${icon(empty ? 'bin' : 'folder', 20)}${empty ? '폴더 지우기' : '폴더 풀기'}</button></div>`}
            </div></div>
            <button type="button" class="mst-sk-qsave" data-act="save">${making ? '만들기' : '저장'}</button></div>`;
    }

    /* ---------- drawing ---------- */

    function render() {
        acts = [];
        moon = null;
        const kind = shape();
        layer.className = `mst-sk-q-${kind}`;
        const old = inner.querySelector('.mst-sk-qscroll, .mst-sk-qnames');
        const oldTop = old?.scrollTop ?? 0;
        const oldRow = inner.querySelector('.mst-sk-qsets')?.scrollLeft ?? 0;
        const d = read();
        if (draft) inner.innerHTML = drawForm();
        else if (!d.set) inner.innerHTML = nothing();
        else inner.innerHTML = (kind === 'moon' ? drawMoon : kind === 'cards' ? drawCards : drawPills)(d);

        const now = [kind, draft ? 'form' : '', d.set?.name, loose, ...path.map((p) => p.qr.id)].join('/');
        if (kind === 'moon' && !draft) moonPlace();
        if (now === shown) {
            const box = inner.querySelector('.mst-sk-qscroll, .mst-sk-qnames');
            if (box) box.scrollTop = oldTop;
            if (moon) moonNames();
        }
        shown = now;
        const row0 = inner.querySelector('.mst-sk-qsets');
        if (row0) { row0.scrollLeft = oldRow; toView(row0); }
        const tabs = inner.querySelector('.mst-sk-qtabs');
        if (tabs) toView(tabs);
    }
    /** Bring the chosen name of a sideways row into view. */
    function toView(box) {
        const on = box.querySelector('.on');
        if (!on) return;
        const l = on.offsetLeft - box.offsetLeft;
        if (l < box.scrollLeft + 20 || l + on.offsetWidth > box.scrollLeft + box.clientWidth - 40) box.scrollLeft = l - 24;
    }

    /* ---------- doing ---------- */

    function safely(fn) {
        const fail = (err) => {
            ctx.log.error('Quick reply failed', err);
            toastr.warning(String(err?.message ?? err), '퀵리플');
        };
        try {
            const out = fn();
            if (out?.catch) out.catch(fail);
        } catch (err) {
            fail(err);
        }
    }

    function remember(set, folder) {
        const mem = memory();
        const was = JSON.stringify([mem.set, mem.folder]);
        if (set) mem.set = set;
        if (folder) mem.folder = { ...(mem.folder && typeof mem.folder === 'object' ? mem.folder : {}), [folder.set.name]: folder.qr.id };
        if (JSON.stringify([mem.set, mem.folder]) !== was) ctx.saveData();
    }

    function enter(folder) {
        if (!path.length) remember(null, folder);
        path = [...path, folder];
        render();
    }

    /** SillyTavern's own editor; what was changed there shows when it closes. */
    function editor(qr) {
        safely(async () => {
            await qr.showEditor();
            qr.editorPopup?.dlg?.addEventListener('close', () => setTimeout(later, 50), { once: true });
        });
    }

    function edit(x) {
        if (!x) return;
        if (x.self) x = x.self;
        else if (!x.folder) return editor(x.qr);
        draft = { item: x, home: x.set.name, label: x.qr.label, in: new Set((x.qr.contextList ?? []).filter((l) => l.set).map((l) => l.set.name)) };
        render();
    }

    function make() {
        const names = setNames();
        draft = { item: null, home: current(barSets())?.name ?? names[0] ?? '', label: '', in: new Set() };
        render();
    }

    function save() {
        const a = api();
        const have = (qr) => new Set((qr.contextList ?? []).filter((l) => l.set).map((l) => l.set.name));
        try {
            if (draft.item) {
                const { qr } = draft.item;
                const old = have(qr);
                for (const name of old) if (!draft.in.has(name)) a.deleteContextItem(draft.home, qr.id, name);
                for (const name of draft.in) if (!old.has(name)) a.createContextItem(draft.home, qr.id, name, false);
            } else {
                const label = draft.label.trim();
                if (!label) return toastr.info('폴더 이름을 적어 주세요.');
                if (!draft.home) return toastr.info('폴더를 둘 세트를 골라 주세요.');
                if (!draft.in.size) return toastr.info('안에 담을 세트를 하나 이상 골라 주세요.');
                let qr = a.getQrByLabel(draft.home, label);
                if (qr) toastr.info(`"${label}" 버튼이 이미 있어서 거기에 담았어요.`);
                else qr = a.createQuickReply(draft.home, label, { message: '' });
                const old = have(qr);
                for (const name of draft.in) if (!old.has(name)) a.createContextItem(draft.home, qr.id, name, false);
                path = [];
                loose = false;
                remember(draft.home, { qr, set: { name: draft.home } });
            }
        } catch (err) {
            ctx.log.error('Saving a folder failed', err);
            toastr.warning(String(err?.message ?? err), '폴더를 저장하지 못했어요');
            return;
        }
        draft = null;
        render();
    }

    async function release() {
        const a = api();
        const { qr } = draft.item;
        const home = draft.home;
        const empty = !String(qr.message ?? '').trim();
        const what = empty ? `"${esc(qr.label)}" 폴더를 지울까요?<br>안에 담긴 세트와 버튼은 그대로 있어요.` : `"${esc(qr.label)}" 버튼에서 폴더만 풀까요?<br>버튼과 안에 담긴 세트는 그대로 있어요.`;
        const c = st();
        const yes = c.callGenericPopup ? await c.callGenericPopup(what, c.POPUP_TYPE.CONFIRM) : window.confirm(what);
        if (!yes) return;
        try {
            if (empty) a.deleteQuickReply(home, qr.id);
            else a.clearContextMenu(home, qr.id);
        } catch (err) {
            ctx.log.error('Removing a folder failed', err);
            toastr.warning(String(err?.message ?? err), '폴더를 풀지 못했어요');
        }
        draft = null;
        if (isOpen()) render();
    }

    /* ---------- fingers ---------- */

    let press = null;
    let skipClick = false;
    ctx.listen(layer, 'pointerdown', (e) => {
        skipClick = false;
        clearTimeout(press?.timer);
        press = null;
        const b = e.target.closest?.('[data-i], [data-hold]');
        if (!b) return;
        const x = acts[Number(b.dataset.hold ?? b.dataset.i)];
        press = { x: e.clientX, y: e.clientY, timer: setTimeout(() => {
            press = null;
            skipClick = true;
            touching = false; // the page it was on goes away
            edit(x);
        }, LONG_MS) };
    });
    const drop = (e) => {
        if (!press) return;
        if (e.type === 'pointermove' && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10) return;
        clearTimeout(press.timer);
        press = null;
    };
    for (const t of ['pointermove', 'pointerup', 'pointercancel', 'pointerleave']) ctx.listen(layer, t, drop);
    ctx.cleanup(() => clearTimeout(press?.timer));
    ctx.listen(layer, 'contextmenu', (e) => { if (e.target.closest('button')) e.preventDefault(); });

    ctx.listen(layer, 'input', (e) => {
        const field = e.target.dataset?.field;
        if (!draft || !field) return;
        draft[field] = e.target.value;
        if (field === 'home') {
            draft.in.delete(draft.home); // a set cannot hold itself
            inner.querySelector('.mst-sk-qchecks').innerHTML = checks();
        }
    });
    ctx.listen(layer, 'keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.field === 'label' && !e.isComposing) e.target.blur(); });

    ctx.listen(layer, 'click', (e) => {
        if (skipClick) {
            skipClick = false;
            e.preventDefault();
            return;
        }
        const b = e.target.closest('button');
        if (!b) return;
        const { i, edit: ed, set, tab, in: name, act: what } = b.dataset;
        if (ed !== undefined) return edit(acts[Number(ed)]);
        if (name !== undefined) {
            if (!draft.in.delete(name)) draft.in.add(name);
            b.setAttribute('aria-checked', String(draft.in.has(name)));
            return;
        }
        if (set !== undefined) {
            path = [];
            loose = false;
            remember(set);
            return render();
        }
        if (tab !== undefined) {
            loose = tab === LOOSE;
            path = loose ? [] : topItems(current(barSets())).filter((x) => x.folder && String(x.qr.id) === tab);
            if (path[0]) remember(null, path[0]);
            return render();
        }
        if (i !== undefined) {
            const x = acts[Number(i)];
            if (x?.folder) enter(x);
            else if (x) safely(x.run);
            return;
        }
        if (what === 'back') {
            path = path.slice(0, -1);
            render();
        } else if (what === 'make') make();
        else if (what === 'leave') { draft = null; render(); }
        else if (what === 'save') save();
        else if (what === 'editor') { const { qr } = draft.item; draft = null; render(); editor(qr); }
        else if (what === 'release') release().catch((err) => ctx.log.error('Removing a folder failed', err));
    });

    return { open, close, toggle, isOpen };
}
