// The new sky corridor: which buttons stand in the input's icon row, and in what order (option skyPut).
//
// Three kinds, one list:
//   ours          regen, more (continue), cont (→, send), quick (made by chat.js / index.js). → used to do both, and
//                 its id stays: extensions that arrange the input remember its place by that
//   SillyTavern's st (≡), wand; only shown, hidden and ordered, never replaced. Whether ≡ is seen is the option
//                 skyStMenu alone (its switch stands with the theme's own); the list keeps its place
//   tools         { key, label, fa }: anything ../tools.js can press, or a window of the theme ("go:<name>");
//                 these get a button of ours that presses the original
// Icons that other extensions put beside the input are always there unless the person takes them out
// (skyPut.off). The places are CSS `order`. When another extension orders the input itself, its order is kept.
// Our own buttons (class mst-sk-ib, id mst-in-*) are direct children of #leftSendForm, and also stand there in the
// chosen order: that is the order such an extension starts from. Such an extension keeps the two groups (left, right)
// apart: a button dragged past the border stops at it. Ours change the group then, so they stand where they were put.

import { runTool } from '../tools.js';
import { labelled } from './icons.js';
import { esc } from './shell.js';
import { TOOL_ICONS } from './tool-icons.js';

const START = ['regen', 'more', 'cont', 'quick', 'st', 'wand'];
export const PUT_V = 2; // skyPut.v: lists saved before "continue" had a button of its own have none
const START_ONE = ['quick', 'wand']; // option inputRows "single": the words need the room
export const OURS = {
    regen: ['다시 생성', '#mst-in-regen', 'again'],
    more: ['이어 쓰기', '#mst-in-more', 'goon'],
    cont: ['전송', '#mst-in-cont', 'go'],
    quick: ['퀵리플', '#mst-in-quick', 'bolt'],
    st: ['실리태번 메뉴 (≡)', '#options_button', 'menu'],
    wand: ['마법봉 (확장 기능)', '#extensionsMenuButton', 'star'],
};
export const PLACES = { 'go:lobby': ['로비', 'home', 'fa-house'], 'go:library': ['서재', 'book', 'fa-book'], 'go:preset': ['프리셋', 'list', 'fa-list'], 'go:tools': ['도구판', 'star', 'fa-star'] };
const KNOWN = '#options_button, #extensionsMenuButton, .mst-sk-ib, #mst-sk-menu, #send_but, .mes_stop, .stscript_btn, #mes_continue, #mes_impersonate, #dialogue_del_mes';

/** MST's buttons in the input, and the group each starts in. */
const LEFT = '.mst-sk-ib';
const RIGHT = '#mst-sk-menu, #mst-pf-button, #mst-cl-button';
const HALF = 20000; // the order numbers of the right group start here, those of the left one at 10; then the place in its list

export const keyOf = (it) => (typeof it === 'string' ? it : it?.key);

/** The saved choice, checked: { list: (string | {key,label,fa})[], off: string[] } */
export function readPut(options) {
    const raw = options.skyPut;
    const good = (it) => (typeof it === 'string' ? Object.hasOwn(OURS, it) : typeof it?.key === 'string');
    const seen = new Set();
    const st = options.skyStMenu === true;
    const list = (Array.isArray(raw?.list) ? raw.list : options.inputRows === 'single' ? START_ONE : START).filter((it) => good(it) && !seen.has(keyOf(it)) && seen.add(keyOf(it)) && (it !== 'st' || st));
    if (st && !seen.has('st')) list.push('st');
    // a list of the time when → did both: "continue" stands beside it, unless its tool is there already
    if (Array.isArray(raw?.list) && raw.v !== PUT_V && seen.has('cont') && !seen.has('more') && !seen.has('st:option_continue')) list.splice(list.indexOf('cont'), 0, 'more');
    return { list, off: Array.isArray(raw?.off) ? raw.off.filter((k) => typeof k === 'string') : [] };
}

/** Icons other extensions put into the input: [{ key, label, el }] */
export function foreignIcons() {
    const out = [];
    for (const el of document.querySelectorAll('#leftSendForm > *, #rightSendForm > *')) {
        if (el.matches(KNOWN) || el.matches('script, style, input[type="file"], [hidden]')) continue;
        const name = el.id || [...el.classList].find((c) => !/^(fa|interactable$|mst-)/.test(c));
        if (!name) continue;
        const words = el.title || el.getAttribute('aria-label') || el.querySelector('[title]')?.title || el.textContent.trim() || name;
        out.push({ key: `ext:${name}`, label: words.split('\n')[0].trim().slice(0, 40), el });
    }
    return out;
}

/** True while another extension lays the input out and decides its order. */
export const orderedByOthers = () => [...(document.getElementById('nonQRFormItems')?.attributes ?? [])].some((a) => /-input-layout$/.test(a.name) && a.value && a.value !== 'default');

export function startInputRow(ctx, go) {
    const holder = document.getElementById('nonQRFormItems');
    const forms = ['leftSendForm', 'rightSendForm'].map((id) => document.getElementById(id));
    const left = forms[0];
    const form = document.getElementById('send_form');
    const touched = new Map(); // element -> the order written on it
    let made = [];

    function put(el, at, off) {
        if (!el) return;
        el.classList.toggle('mst-sk-put-off', off);
        const now = touched.get(el);
        if (!orderedByOthers()) {
            el.style.order = String(at);
            touched.set(el, String(at));
        } else if (now !== undefined) { // give the place back, unless it was set by someone else since
            if (el.style.order === now) el.style.order = '';
            touched.delete(el);
        }
    }

    function makeButton(it) {
        const place = PLACES[it.key];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mst-dc-round mst-sk-ib mst-sk-tool';
        b.id = `mst-in-${it.key.replace(/[^\w-]+/g, '-')}`;
        b.dataset.put = it.key;
        b.title = place?.[0] ?? it.label ?? it.key;
        b.setAttribute('aria-label', b.title);
        const line = place?.[1] ?? TOOL_ICONS[it.key];
        const fa = esc(place ? `fa-solid ${place[2]}` : it.fa || 'fa-solid fa-cube');
        b.innerHTML = line ? labelled(line, 21, fa) : `<i class="${fa}" aria-hidden="true"></i>`;
        return b;
    }

    function draw() {
        const { list, off } = readPut(ctx.options);
        made.forEach((b) => b.remove());
        made = [];
        // far below zero: an extension that lays both groups out as one row starts from these numbers, and
        // SillyTavern's own (2, 4) and the other icons' (0, 60) must come after ours there
        const at = new Map(list.map((it, i) => [keyOf(it), i - 100]));
        for (const [key, [, sel]] of Object.entries(OURS)) put(document.querySelector(sel), at.get(key) ?? 0, !at.has(key));
        for (const it of list) {
            if (typeof it === 'string') continue;
            const b = makeButton(it);
            b.style.order = String(at.get(it.key));
            made.push(b);
        }
        // and in the page in the same order (moved only when it is not so already: others watch this group)
        const byKey = new Map([...['regen', 'more', 'cont', 'quick'].map((k) => [k, document.querySelector(OURS[k][1])]), ...made.map((b) => [b.dataset.put, b])]);
        const want = [...new Set([...list.map((it) => byKey.get(keyOf(it))), ...byKey.values()])].filter(Boolean);
        const now = [...(left?.children ?? [])].filter((el) => el.matches(LEFT));
        if (orderedByOthers()) left?.append(...want.filter((el) => !el.isConnected)); // the others stand where share() put them
        else {
            if (want.some((el, i) => el !== now[i])) left?.prepend(...want);
            goHome();
        }
        for (const { key, el } of foreignIcons()) {
            // on the right they stay before the menu button (order 1 in input.css)
            put(el, el.parentElement.id === 'rightSendForm' ? 0 : 60, off.includes(key));
        }
    }
    // ---------- past the border between the two groups ----------
    const moved = new WeakSet();
    const waiting = new Set(); // moved, and not numbered for the new group yet: until then the numbers say nothing
    let moves = 0; // a brake, should someone else keep moving them back
    const move = (els, form, how) => { if (!els.length) return; els.forEach((el) => moved.add(el)); form[how](...els); };

    /** The buttons that start on the right go back there (before the send button, as they were made). */
    function goHome() {
        const away = [...(left?.querySelectorAll(`:scope > :is(${RIGHT})`) ?? [])];
        const menu = away.filter((el) => el.id === 'mst-sk-menu');
        move(away.filter((el) => el.id !== 'mst-sk-menu'), forms[1], 'prepend');
        const send = document.getElementById('send_but');
        if (menu.length) { moved.add(menu[0]); if (send) send.before(menu[0]); else forms[1]?.append(menu[0]); }
    }

    /**
     * "Continue" is newer than a list the person made over there, and what such a list does not hold goes to its very
     * end: past a → they had put last, where a thumb expects "send". Until the list holds it, it stands before the →.
     */
    function beside() {
        const [more, cont] = ['#mst-in-more', '#mst-in-cont'].map((sel) => document.querySelector(sel));
        if (!more || !cont || !form) return;
        let on = false;
        if (orderedByOthers()) {
            try {
                const list = window.__ST_TAILOR__?.getSettings?.()?.areas?.input?.order;
                on = Array.isArray(list) && list.includes('id:mst-in-cont') && !list.includes('id:mst-in-more');
            } catch { /* no list to read: it stays where it is put */ }
        }
        if (more.classList.contains('mst-sk-beside') !== on) more.classList.toggle('mst-sk-beside', on);
        if (!on) return;
        const at = getComputedStyle(cont).order;
        if (form.style.getPropertyValue('--sk-beside') !== at) form.style.setProperty('--sk-beside', at);
        // the same number: the one that is first in the page stands first
        if (more.parentElement === cont.parentElement && more.compareDocumentPosition(cont) & Node.DOCUMENT_POSITION_PRECEDING) { moved.add(more); cont.before(more); }
    }

    let orders = ''; // the numbers that extension gave last: they are in its style sheet, not on the buttons
    function share() {
        if (!forms[0] || !forms[1] || moves > 6 || !orderedByOthers() || document.body.dataset.generating === 'true') return;
        beside();
        const all = forms.flatMap((f, side) => [...f.children].filter((el) => !el.matches('.mes_stop, .mst-sk-gap') && el.getClientRects().length).map((el) => {
            const n = Number(getComputedStyle(el).order) || 0;
            const right = n >= HALF ? 1 : 0;
            // a side chosen for this very button in that extension stays as chosen
            return { el, side, right, at: right ? n - HALF : n - 10, home: el.matches(LEFT) ? 0 : el.matches(RIGHT) ? 1 : -1, free: right === side && el.matches(`${LEFT}, ${RIGHT}`) };
        })).sort((a, b) => a.at - b.at);
        orders = all.map((x) => x.at).join();
        if (!all.some((x) => x.right)) return; // it gives no order
        for (const x of all) if (x.right === x.side) waiting.delete(x.el);
        if (waiting.size) return;
        // ours before the cut go left, the rest right: the cut with the fewest buttons out of the chosen order,
        // then the one that leaves most of ours in the group they start in
        const goes = (x, i, cut) => (x.free ? Number(i >= cut) : x.right);
        let best = null;
        for (let cut = 0; cut <= all.length; cut++) {
            let wrong = 0; let rights = 0; let away = 0;
            all.forEach((x, i) => {
                const to = goes(x, i, cut);
                if (to) rights++; else wrong += rights;
                if (x.free && to !== x.home) away++;
            });
            if (!best || wrong < best.wrong || (wrong === best.wrong && away < best.away)) best = { cut, wrong, away };
        }
        const go = (side) => all.filter((x, i) => x.free && x.side !== side && goes(x, i, best.cut) === side).map((x) => x.el);
        const [toLeft, toRight] = [go(0), go(1)];
        if (!toLeft.length && !toRight.length) return;
        moves++;
        for (const el of [...toLeft, ...toRight]) waiting.add(el);
        ctx.timeout(() => { waiting.clear(); }, 1200); // never numbered anew: its side was chosen over there, leave it
        ctx.timeout(() => { moves = 0; }, 3000);
        // at the border side of the new group: buttons that extension does not know yet keep their place in its list
        move(toLeft, forms[0], 'append');
        move(toRight, forms[1], 'prepend');
    }

    // ---------- all icons on one line ----------
    const words = document.getElementById('send_textarea');
    const SMALLEST = 24;
    const WORDS = 130; // option inputRows "single": less than this is no place to type in, the words get their own line
    let wait = 0;
    const LOOKS = ['mst-sk-tight', 'mst-sk-busy', 'mst-sk-two', 'mst-sk-lines', 'mst-sk-words'];
    // Finding the size takes about ten layouts of the page, and other extensions' rules can make each one
    // expensive (seconds in all on a slow phone, just as a reply starts). The row only knows a few states
    // (idle, a reply coming ...), so each is measured once and then put back from here.
    /** @type {Map<string, { looks: string[], iw: string, order: string, basis: string }>} */
    const known = new Map();
    const forget = () => { known.clear(); shown = ''; fitSoon(); };
    /** All that decides the outcome, without asking for a layout. */
    const state = (room) => [room, document.body.dataset.generating, document.documentElement.classList.contains('mst-dream-in1'), form.style.getPropertyValue('--sk-beside'), orders,
        ...[...holder.attributes].map((a) => `${a.name}=${a.value}`), ...forms.map((f) => f?.outerHTML)].join('\n').replace(/ ?mst-sk-wide/g, '');
    let lastWidth = holder?.clientWidth ?? 0;
    let shown = ''; // the state on the screen

    function fit() {
        wait = 0;
        const room = lastWidth; // known from the observer below: asking would be a layout
        if (!form || !words || !room) return; // put away (a message is being edited): keep what fitted
        const now = state(room);
        if (now === shown) return;
        const old = known.get(now);
        if (old) {
            for (const k of LOOKS) if (form.classList.contains(k) !== old.looks.includes(k)) form.classList.toggle(k, old.looks.includes(k));
            if (form.style.getPropertyValue('--sk-iw') !== old.iw) form.style.setProperty('--sk-iw', old.iw);
            gap.style.order = old.order;
            gap.style.flexBasis = old.basis;
        } else {
            measure(room);
            if (known.size > 20) known.clear();
            known.set(now, { looks: LOOKS.filter((k) => form.classList.contains(k)), iw: form.style.getPropertyValue('--sk-iw'), order: gap.style.order, basis: gap.style.flexBasis });
        }
        shown = now;
    }

    function measure(room) {
        form.classList.remove(...LOOKS);
        // a class on the box, never on <html>: that would restyle the whole page
        if (words.offsetWidth < WORDS && !orderedByOthers()) form.classList.add('mst-sk-words');
        if (words.offsetWidth < room * 0.9) return; // the words share the line: it is not ours to fill
        const icons = () => forms.flatMap((f) => (f ? [...f.children] : [])).filter((el) => el.getClientRects().length);
        /** Measured, not added up: gaps and margins belong to whoever laid the line out. */
        const over = () => {
            const at = icons().map((el) => el.getBoundingClientRect()).filter((r) => r.width);
            const end = holder.getBoundingClientRect().right + 1;
            const mid = at.map((r) => r.top + r.height / 2);
            return Math.max(...mid) - Math.min(...mid) > 14 || at.some((r) => r.right > end);
        };
        if (!over()) return;
        // while a reply comes there is a stop button too, and "again" and "continue" cannot be used
        if (document.body.dataset.generating === 'true') { form.classList.add('mst-sk-busy'); if (!over()) return; }
        // a box with several buttons in it keeps its width; written only on a change (the row is being watched)
        for (const el of icons()) {
            const wide = el.getBoundingClientRect().width > 50;
            if (el.classList.contains('mst-sk-wide') !== wide) el.classList.toggle('mst-sk-wide', wide);
        }
        form.classList.add('mst-sk-tight');
        let low = SMALLEST;
        let high = 38;
        const set = (w) => form.style.setProperty('--sk-iw', `${w}px`);
        while (high - low > 1) { // the widest that still fits
            const w = (low + high) / 2;
            set(w);
            if (over()) high = w; else low = w;
        }
        set(low);
        if (!over()) return;
        form.classList.remove('mst-sk-tight'); // no use: two lines, but in full size
        // two groups: each takes a line, or the left one would be squeezed into a column beside the right one
        if (getComputedStyle(forms[0]).display !== 'contents') form.classList.add('mst-sk-lines');
        else lastToEdge(icons());
    }
    /** Two lines after all, both groups laid out as one row by another extension: a line fills from the left, so a send
     *  button put last would stand at the lower left. An empty box just before the last button takes it
     *  to the right edge (margins are written on each button by such an extension, and it keeps ::before away). */
    const gap = document.createElement('span');
    gap.className = 'mst-sk-gap';
    gap.setAttribute('aria-hidden', 'true');
    holder?.prepend(gap); // first in the page: with the same order it stands before the button
    function lastToEdge(els) {
        const at = els.map((el) => ({ el, r: el.getBoundingClientRect() })).filter((x) => x.r.width);
        const mid = (x) => x.r.top + x.r.height / 2;
        const low = Math.max(...at.map(mid));
        const lower = at.filter((x) => low - mid(x) < 14);
        const last = lower.reduce((a, x) => (x.r.right > a.r.right ? x : a));
        if (holder.getBoundingClientRect().right - last.r.right < 8) return; // there already
        gap.style.order = getComputedStyle(last.el).order;
        // alone on the lower line: as wide as the button, or the box would stay behind on the line above
        gap.style.flexBasis = lower.length > 1 ? '0px' : `${Math.ceil(last.r.width)}px`;
        form.classList.add('mst-sk-two');
    }
    const fitSoon = () => { wait ||= requestAnimationFrame(fit); };
    const size = new ResizeObserver(() => { if (holder.clientWidth !== lastWidth) { lastWidth = holder.clientWidth; fitSoon(); } });
    if (holder) size.observe(holder);
    const seen = { attributes: true, attributeFilter: ['style', 'class', 'hidden'], childList: true, subtree: true };
    // these already run once a frame, before it is painted: fit at once, so two lines are never seen
    for (const f of forms) if (f) ctx.observe(f, () => { share(); fit(); }, seen);
    let others = orderedByOthers();
    if (holder) ctx.observe(holder, () => {
        if (others !== orderedByOthers()) { others = !others; draw(); } // an extension took the order over, or gave it back
        fit();
    }, { attributes: true });
    ctx.observe(document.body, fit, { attributes: true, attributeFilter: ['data-generating'] });
    ctx.cleanup(() => {
        cancelAnimationFrame(wait);
        size.disconnect();
        form?.classList.remove(...LOOKS);
        form?.style.removeProperty('--sk-iw');
        form?.style.removeProperty('--sk-beside');
        gap.remove();
        for (const el of document.querySelectorAll('.mst-sk-wide')) el.classList.remove('mst-sk-wide');
    });

    draw();
    share();
    fitSoon();
    // style sheets and fonts of other extensions that arrive after the first look
    ctx.timeout(forget, 5000);
    ctx.timeout(forget, 20000);

    for (const form of forms) {
        if (form) ctx.listen(form, 'click', (e) => {
            const key = e.target.closest('[data-put]')?.dataset.put;
            if (!key) return;
            e.stopPropagation();
            // after this tap is over: SillyTavern closes drawers on a tap outside them
            requestAnimationFrame(() => {
                if (key === 'go:lobby') $('#option_close_chat').trigger('click');
                else if (key.startsWith('go:')) go[key.slice(3)]?.();
                else if (!runTool(ctx.st(), key)) toastr.info('지금은 쓸 수 없는 기능이에요.');
            });
        });
    }
    // icons that arrive later
    for (const side of forms) {
        if (!side) continue;
        ctx.observe(side, (records) => {
            if (records.some((r) => [...r.addedNodes].some((n) => n.nodeType === 1 && !n.matches(LEFT) && !moved.delete(n)))) draw();
        }, { childList: true });
    }
    ctx.watchOption((key) => { if (key === 'skyPut' || key === 'skyStMenu' || key === 'inputRows' || key === 'sendBtn') { draw(); forget(); } });
    ctx.cleanup(() => {
        made.forEach((b) => b.remove());
        goHome();
        for (const [el, at] of touched) if (el.style.order === at) el.style.order = '';
        for (const el of document.querySelectorAll('.mst-sk-put-off')) el.classList.remove('mst-sk-put-off');
    });
}
