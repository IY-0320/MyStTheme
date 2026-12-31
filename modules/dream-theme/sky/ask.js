// The new sky corridor: questions.
//
// SillyTavern asks with <dialog class="popup"> (scripts/popup.js). A short question is shown as words on a
// dark veil, or as a ticket with torn sides (option skyAsk). A popup that holds a whole window is left alone.
// Only classes, a drawing and two <span>s around the words are added: SillyTavern keeps its buttons, its
// focus, Enter and Escape. The look is chosen before the popup is first painted.

import { star } from './draw.js';

const f1 = (n) => +n.toFixed(1);

/* ---------- what kind of popup ---------- */

const WINDOW = '.wide_dialogue_popup, .wider_dialogue_popup, .large_dialogue_popup, .transparent_dialogue_popup, .horizontal_scrolling_dialogue_popup';
const HEAVY = 'img, video, audio, canvas, iframe, table, details, button, .menu_button, .inline-drawer, .list-group, [contenteditable="true"], .drag-handle';
const FIELD = 'input:not([type="checkbox"], [type="radio"], [type="hidden"]), textarea, select';
const TICK = 'input[type="checkbox"], input[type="radio"]';
const shown = (el) => el.getClientRects().length > 0;

const OFTEN = /지우|지울|지운|삭제|버리|버릴|초기화|비우|비울|폐기|없애|delete|remove|reset|clear|discard|purge|erase|wipe|destroy/i;
const NOT_REALLY = /지우지 않|삭제하지 않|버리지 않|don'?t|do not|keep/i;
const PLAIN_YES = /^(ok|okay|yes|confirm|continue|proceed|확인|네|예|응|좋아요|계속|진행)$/i;
const gone = (words) => OFTEN.test(words) && !NOT_REALLY.test(words);

/** Does pressing this button take something away? A plain "yes" means what the question says. */
const takesAway = (label, question) => gone(label) || (PLAIN_YES.test(label) && gone(question));

/* ---------- the ticket ---------- */

// the outline is walked around once; `marks` are round bites at a place on the side, `step` a row of small ones
function side(len, ux, uy, marks, step) {
    const go = (l) => (l > 0 ? `l${f1(ux * l)} ${f1(uy * l)}` : '');
    const bite = (r) => `a${r} ${r} 0 0 0 ${f1(ux * 2 * r)} ${f1(uy * 2 * r)}`;
    const run = (l) => {
        if (!step) return go(l);
        const n = Math.floor((l - 2) / step);
        const g = (l - n * step) / 2;
        return go(g) + (go((step - 7) / 2) + bite(3.5) + go((step - 7) / 2)).repeat(n) + go(g);
    };
    let d = '';
    let at = 0;
    for (const [c, r] of marks) {
        d += run(c - r - at) + bite(r);
        at = c + r;
    }
    return d + run(len - at);
}

function outline(w, h, s) {
    const r = 10;
    const corner = (a, b) => `a${r} ${r} 0 0 0 ${a * r} ${b * r}`;
    const top = [[s - r, 10], [w - s - r, 10]];
    const back = top.map(([c, q]) => [w - 2 * r - c, q]).reverse();
    return `M0 ${r}${corner(1, -1)}${side(w - 2 * r, 1, 0, top, 0)}${corner(1, 1)}${side(h - 2 * r, 0, 1, [], 12)}${corner(-1, 1)}${side(w - 2 * r, -1, 0, back, 0)}${corner(-1, -1)}${side(h - 2 * r, 0, -1, [], 12)}Z`;
}

let serial = 0;
function ticket(w, h, s) {
    const id = `mst-sk-tk${++serial}`;
    const dots = (x, cls) => `<path class="${cls}" d="M${x} 18V${h - 14}" fill="none" stroke-width="2.8" stroke-linecap="round" stroke-dasharray=".1 7"/>`;
    return `<svg class="mst-sk-tkart" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><clipPath id="${id}"><path d="${outline(w, h, s)}"/></clipPath><radialGradient id="${id}g" cx=".5" cy=".4" r=".75"><stop class="a" offset="0"/><stop class="b" offset="1"/></radialGradient></defs>`
        + `<g clip-path="url(#${id})"><rect width="${w}" height="${h}" fill="url(#${id}g)"/><rect class="stub" x="${w - s - 3}" width="${s + 3}" height="${h}"/></g>`
        + `${dots(s, 'dl')}${dots(w - s, 'dr')}<path class="edge" d="M${s + 14} 14H${w - s - 14}M${s + 14} ${h - 14}H${w - s - 14}" fill="none"/></svg>`;
}

/** The line with a star that stands between the question and the rest. */
const divider = `<svg class="mst-sk-qline" viewBox="0 0 300 26" aria-hidden="true"><path d="M14 13H121M179 13H286" fill="none"/>${star(130, 13, 4, '')}${star(170, 13, 4, '')}${star(150, 13, 11, '')}</svg>`;
const shortDivider = `<svg class="mst-sk-qline" viewBox="0 0 150 22" aria-hidden="true"><path d="M0 11H56M94 11H150" fill="none"/>${star(75, 11, 10, '')}</svg>`;

/* ---------- the words ---------- */

const HEAD = /^(H[1-6])$/;

/** The box that really holds the words: SillyTavern and extensions wrap them in one or two empty boxes. */
function inner(content) {
    let el = content;
    for (let i = 0; i < 4; i++) {
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
        if (own || el.childElementCount !== 1 || HEAD.test(el.firstElementChild.tagName)) break;
        if (el.firstElementChild.matches('b, strong, label, input, textarea, select')) break;
        el = el.firstElementChild;
    }
    return el;
}

/** Put the first sentence of one run of words into its own span. The words stay the same. */
function splitText(node) {
    const all = node.data;
    const lead = all.length - all.trimStart().length;
    const m = all.trimStart().match(/^[^\n]*?[.?!。？！…](?=\s|$)|^[^\n]+/);
    const first = m ? m[0] : all.trim();
    if (!first || first.length > 48) return null;
    const mid = lead ? node.splitText(lead) : node;
    if (first.length < mid.data.length) mid.splitText(first.length);
    const span = document.createElement('span');
    mid.replaceWith(span);
    span.append(mid);
    return span;
}

/** Find (or make) the title of the question; null when the words are one long text. */
function findTitle(content) {
    const box = inner(content);
    const first = [...box.childNodes].find((n) => (n.nodeType === 3 ? n.data.trim() : n.nodeType === 1 && n.textContent.trim()));
    if (!first) return null;
    if (first.nodeType === 3) {
        // only when nothing but a line break or a new paragraph follows on the same line
        const next = first.nextSibling;
        if (next && next.nodeType === 1 && !next.matches('br, p, div, ul, ol, hr, label, small, span.mst-sk-q') && !/[.?!…]\s/.test(first.data)) return null;
        return splitText(first);
    }
    if (first.querySelector(`${FIELD}, ${TICK}`) || first.matches('label, ul, ol')) return null;
    if (HEAD.test(first.tagName) || first.matches('b, strong')) return first.textContent.trim().length <= 90 ? first : null;
    // <p>/<div> with one run of words
    if (first.childNodes.length === 1 && first.firstChild.nodeType === 3) return splitText(first.firstChild);
    return null;
}

/* ---------- start ---------- */

export function startAsk(ctx) {
    /** @type {Set<{ dlg: HTMLElement, place: () => void }>} the dressed popups that are open */
    const open = new Set();

    /** null when this popup is more than a question. */
    function read(dlg) {
        const content = dlg.querySelector('.popup-content');
        const controls = dlg.querySelector('.popup-controls');
        if (!content || !controls || dlg.matches(WINDOW) || !shown(controls)) return null;
        const crop = dlg.querySelector('.popup-crop-wrap');
        if (crop && shown(crop)) return null;
        if (content.querySelector(HEAVY)) return null;
        const words = content.textContent.trim();
        if (words.length > 700 || content.querySelectorAll('li').length > 8) return null;
        const fields = [...dlg.querySelectorAll(FIELD)].filter(shown);
        const ticks = [...dlg.querySelectorAll(TICK)].filter(shown);
        if (fields.length > 3 || ticks.length > 4) return null;
        const buttons = [...controls.querySelectorAll('.menu_button')].filter(shown);
        if (!buttons.length || (!words && !fields.length)) return null;
        return { content, controls, words, fields, ticks, buttons };
    }

    function dress(dlg) {
        const q = read(dlg);
        if (!q) { dlg.classList.add('mst-sk-pop'); return; }
        const no = q.buttons.find((b) => b.classList.contains('popup-button-cancel')) ?? q.buttons.find((b) => b.dataset.result === '0' || b.dataset.result === 'null');
        const label = (b) => b.textContent.trim();
        for (const b of q.buttons) b.classList.toggle('mst-sk-rose', b !== no && takesAway(label(b), q.words));
        no?.classList.add('mst-sk-no');

        dlg.classList.add('mst-sk-ask');
        const title = findTitle(q.content);
        if (title) {
            const n = title.textContent.trim().length;
            title.classList.add('mst-sk-q');
            title.dataset.long = n <= 12 ? '0' : n <= 26 ? '1' : n <= 48 ? '2' : '3';
            title.insertAdjacentHTML('afterend', divider);
        } else q.content.classList.add('mst-sk-onlywords');
        if (q.fields.length) dlg.classList.add('mst-sk-hasfield');

        // two short answers stand side by side, the way out on the left; anything else goes under each other
        const two = q.buttons.length === 2 && no && q.buttons.every((b) => label(b).length <= 8);
        dlg.classList.toggle('mst-sk-two', !!two);

        const simple = two && title && !q.fields.length && !q.ticks.length && q.buttons.every((b) => label(b).length <= 4 && !b.querySelector('i'));
        if (ctx.options.skyAsk === 'ticket' && simple && asTicket(dlg, q, title)) return;

        // no field: the keyboard of the page below goes away
        const a = document.activeElement;
        if (!q.fields.length && a instanceof HTMLElement && !dlg.contains(a) && a.matches('input, textarea')) a.blur();
        follow(dlg, q);
    }

    /** @returns {boolean} false when the words do not fit a ticket (then nothing of it is left) */
    function asTicket(dlg, q, title) {
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const w = Math.min(366, vw - 12);
        const h = 232;
        const s = vw < 360 ? 66 : 74;
        dlg.classList.add('mst-sk-ticket');
        dlg.style.setProperty('--tk-w', `${w}px`);
        dlg.style.setProperty('--tk-h', `${h}px`);
        dlg.style.setProperty('--tk-s', `${s}px`);
        dlg.querySelector('.mst-sk-qline').outerHTML = shortDivider;
        const lines = (el) => {
            const r = document.createRange();
            r.selectNodeContents(el);
            return new Set([...r.getClientRects()].filter((x) => x.width > 2).map((x) => Math.round(x.bottom))).size;
        };
        const box = q.content;
        const line = parseFloat(getComputedStyle(title).lineHeight) || 36;
        const rest = [...box.querySelectorAll('.mst-sk-qline ~ *')].filter(shown);
        const after = document.createRange();
        after.setStartAfter(dlg.querySelector('.mst-sk-qline'));
        after.setEndAfter(box.lastChild);
        const words = after.toString().trim();
        const rects = words ? [...after.getClientRects()].filter((x) => x.width > 2 && x.height < 40) : [];
        const tall = rects.length ? Math.max(...rects.map((x) => x.bottom)) - Math.min(...rects.map((x) => x.top)) : 0;
        const fits = title.offsetHeight <= line * 2.3 && title.scrollWidth <= title.clientWidth + 1 && tall <= 52 && rest.length <= 4
            && box.scrollWidth <= box.clientWidth + 1 && lines(title) <= 2;
        if (!fits) {
            dlg.classList.remove('mst-sk-ticket');
            for (const k of ['w', 'h', 's']) dlg.style.removeProperty(`--tk-${k}`);
            dlg.querySelector('.mst-sk-qline').outerHTML = divider;
            return false;
        }
        dlg.querySelector('.popup-body').insertAdjacentHTML('afterbegin', ticket(w, h, s));
        dlg.classList.toggle('mst-sk-takes', !!dlg.querySelector('.menu_button.mst-sk-rose'));
        for (const b of q.buttons) if (/^[\x20-\x7e]+$/.test(b.textContent.trim())) b.classList.add('mst-sk-latin');
        follow(dlg, q);
        return true;
    }

    /** The popup is as large as what can be seen: above the keyboard, so its words stand in the middle of that. */
    function follow(dlg, q) {
        const vv = window.visualViewport;
        const place = () => {
            dlg.style.setProperty('--ask-h', `${Math.round(vv?.height ?? window.innerHeight)}px`);
            dlg.style.setProperty('--ask-y', `${Math.round(vv?.offsetTop ?? 0)}px`);
        };
        place();
        // a popup that is filled after it opened may turn out to be a whole window
        const later = new MutationObserver(() => {
            if (!q.content.querySelector(HEAVY) && q.content.textContent.length < 900) return;
            later.disconnect();
            undress(dlg);
            dlg.classList.add('mst-sk-pop');
        });
        later.observe(q.content, { childList: true, subtree: true });
        open.add({ dlg, place, later });
    }

    // a closed popup is let go of at once, watcher and all
    const drop = (o) => { o.later.disconnect(); open.delete(o); };

    function undress(dlg) {
        for (const o of open) if (o.dlg === dlg) drop(o);
        dlg.classList.remove('mst-sk-ask', 'mst-sk-pop', 'mst-sk-ticket', 'mst-sk-two', 'mst-sk-takes', 'mst-sk-hasfield');
        for (const k of ['--ask-h', '--ask-y', '--tk-w', '--tk-h', '--tk-s']) dlg.style.removeProperty(k);
        dlg.querySelectorAll('.mst-sk-tkart, .mst-sk-qline').forEach((el) => el.remove());
    }
    const placeAll = () => {
        for (const o of open) if (o.dlg.isConnected) o.place(); else drop(o);
    };
    ctx.listen(window, 'resize', placeAll);
    if (window.visualViewport) {
        ctx.listen(window.visualViewport, 'resize', placeAll);
        ctx.listen(window.visualViewport, 'scroll', placeAll);
    }

    const tryDress = (dlg) => {
        if (dlg.dataset.mstAsk) return;
        dlg.dataset.mstAsk = '1';
        try { dress(dlg); } catch (err) {
            ctx.log.error('A question could not be dressed', err);
            undress(dlg);
        }
    };
    const seen = new MutationObserver((records) => {
        for (const r of records) {
            for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches('dialog.popup')) tryDress(n);
            if (r.removedNodes.length) placeAll();
        }
    });
    seen.observe(document.body, { childList: true });
    ctx.cleanup(() => {
        seen.disconnect();
        for (const o of open) drop(o);
        for (const d of document.querySelectorAll('dialog.popup')) {
            undress(d);
            delete d.dataset.mstAsk;
        }
    });
}
