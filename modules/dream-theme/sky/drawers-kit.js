// The new sky corridor: small helpers the shapes on SillyTavern's windows share (drawers-*.js).
//
// The rule for all of them: SillyTavern's own control keeps the value. A shape reads it, and a tap on the
// shape presses or fills that control, so SillyTavern (and extensions listening to it) saves it as always.

import { star } from './draw.js';
import { icon } from './icons.js';
import { esc } from './shell.js';

export { esc, icon, star };

/** Stars as small pictures: filled with the mark colour, or an outline over the page. */
export const fullStar = (r) => `<svg class="mst-sk-st full" width="${r * 2 + 2}" height="${r * 2 + 2}" aria-hidden="true">${star(r + 1, r + 1, r, '')}</svg>`;
export const lineStar = (r) => `<svg class="mst-sk-st line" width="${r * 2 + 2}" height="${r * 2 + 2}" aria-hidden="true">${star(r + 1, r + 1, r, '')}</svg>`;

/** Fill one of SillyTavern's fields the way a hand would. */
export function fill(el, value) {
    if (!el) return;
    if (el.type === 'checkbox') {
        if (el.checked !== !!value) el.click();
        return;
    }
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Is it on the page, or did SillyTavern hide it for the chosen API? Looks at the parents, not at the layout. */
export function shown(el, root = document.body) {
    for (let n = el; n && n !== root; n = n.parentElement) {
        if (n.hidden || getComputedStyle(n).display === 'none') return false;
    }
    return !!el;
}

/** Does it belong to the chosen API? The same, but a box the person can unfold counts as open (jump() unfolds it). */
export function offered(el, root = document.body) {
    for (let n = el; n && n !== root; n = n.parentElement) {
        if (n.hidden || (!n.matches('.inline-drawer-content') && getComputedStyle(n).display === 'none')) return false;
    }
    return !!el;
}

/** Scroll to one of SillyTavern's own controls and mark it for a moment. */
export function jump(el, { focus = false } = {}) {
    if (!el) return;
    // inside a folded box: open that first, by its own header
    for (let box = el.closest('.inline-drawer-content'); box; box = box.parentElement?.closest('.inline-drawer-content')) {
        if (getComputedStyle(box).display === 'none') box.closest('.inline-drawer')?.querySelector('.inline-drawer-toggle')?.click();
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const go = () => el.scrollIntoView({ block: el.offsetHeight > 400 ? 'start' : 'center', behavior: still ? 'auto' : 'smooth' });
    requestAnimationFrame(go);
    el.classList.remove('mst-sk-hit');
    requestAnimationFrame(() => el.classList.add('mst-sk-hit'));
    setTimeout(() => el.classList.remove('mst-sk-hit'), 1600);
    if (focus) el.focus({ preventScroll: true });
}

/** Open a select's own list where the browser can, else scroll to it. */
export function pick(select) {
    if (!select) return;
    try {
        if (!shown(select)) throw new Error('hidden');
        select.showPicker();
    } catch {
        jump(select, { focus: true });
    }
}

export const chosen = (select) => select?.selectedOptions?.[0]?.textContent?.trim() ?? '';

/** Write only what changed, so a redraw that changes nothing leaves the page alone. */
const written = new WeakMap();
export function put(box, html) {
    if (written.get(box) === html) return false;
    written.set(box, html);
    box.innerHTML = html;
    return true;
}
export const forget = (box) => written.delete(box);

/** A line: words left, a value right. kind 'go' = arrow, 'sw' = switch. */
export const row = (act, label, value = '', kind = 'go', on = false) => (kind === 'sw'
    ? `<button type="button" class="mst-sk-row" role="switch" aria-checked="${!!on}" data-act="${act}"><span>${esc(label)}</span><i class="mst-sk-sw"></i></button>`
    : `<button type="button" class="mst-sk-row" data-act="${act}"><span>${esc(label)}</span><em>${esc(value)}</em>${icon('r', 17)}</button>`);

/**
 * Draw while the window is open: at once when it opens, and soon after anything `later()` is told about.
 * Never under a finger (the scroll would die).
 * @returns {{ later: () => void, isOpen: () => boolean }}
 */
export function keepDrawn(ctx, content, box, draw) {
    let asked = 0;
    let touching = false;
    let missed = false;
    const isOpen = () => content.classList.contains('openDrawer');
    function run() {
        asked = 0;
        if (!isOpen()) return;
        if (touching) { missed = true; return; }
        draw();
    }
    const later = () => { if (!asked && isOpen()) asked = requestAnimationFrame(run); };
    ctx.listen(box, 'pointerdown', () => { touching = true; }, true);
    for (const type of ['pointerup', 'pointercancel']) {
        ctx.listen(window, type, () => {
            if (!touching) return;
            touching = false;
            if (missed) { missed = false; setTimeout(later, 60); }
        }, true);
    }
    const watch = new MutationObserver(later);
    watch.observe(content, { attributes: true, attributeFilter: ['class'] });
    ctx.cleanup(() => { watch.disconnect(); cancelAnimationFrame(asked); });
    return { later, isOpen };
}

/** SillyTavern moves its fields with jQuery's own events, which addEventListener does not hear. */
export function hear(ctx, target, events, selector, fn) {
    $(target).on(events, selector, fn);
    ctx.cleanup(() => $(target).off(events, selector, fn));
}

export function hearAll(ctx, names, fn) {
    const types = ctx.st().eventTypes;
    for (const name of names) if (types[name]) ctx.on(types[name], fn);
}

/** A summary at the head of a drawer. Keep the original controls alive below it. */
export function overview(ctx, content, kind, render, extra = {}) {
    const box = document.createElement('section');
    box.className = 'mst-sk-face mst-sk-paged mst-sk-' + kind;
    content.querySelector(':scope > .mst-dx').after(box);
    const at = id => document.getElementById(id);
    const { later } = keepDrawn(ctx, content, box, draw);
    function draw() {
        const page = render(at);
        const cut = page.lastIndexOf('<div class="mst-sk-bar'); // the bar stays last: it sticks to the bottom
        const all = '<button type="button" class="mst-sk-link mst-sk-all" data-act="all"><span>세부 설정 모두 보기</span></button>';
        put(box, cut < 0 ? page + all : page.slice(0, cut) + all + page.slice(cut));
    }
    ctx.listen(box, 'click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        const act = b.dataset.act;
        if (act === 'all') {
            let el = box.nextElementSibling;
            while (el && !el.getClientRects().length) el = el.nextElementSibling;
            jump(el);
        }
        else if (extra.click?.(b, at, later)) return;
        else {
            const target = at(act);
            if (!target) return;
            if (b.matches('[role=switch],[data-press]')) target.click();
            else if (target.matches('select') && !target.multiple) pick(target);
            else jump(target, { focus: target.matches('input,textarea') });
        }
        later();
    });
    hear(ctx, content, 'change input', 'input,select,textarea', later);
    hearAll(ctx, ['CHAT_CHANGED', 'CONNECTION_PROFILE_LOADED', 'ONLINE_STATUS_CHANGED', 'WORLDINFO_UPDATED', 'PERSONA_CHANGED'], later);
    for (const selector of extra.watch ?? []) {
        const el = content.querySelector(selector);
        if (el) ctx.observe(el, later, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'src'] });
    }
    ctx.cleanup(() => box.remove());
    draw();
    return box;
}

export const action = (id, label, pic = '') => `<button type="button" class="mst-sk-link" data-act="${id}" data-press>${pic ? icon(pic, 20) : ''}<span>${esc(label)}</span></button>`;
/** The buttons at the bottom of a window: [act, name, picture]. A name without a picture is a filled pill. */
export const bar = (...list) => `<div class="mst-sk-bar">${list.filter(Boolean).map(([act, name, pic]) => `<button type="button" data-act="${act}" data-press class="${pic ? '' : 'pr'}">${pic ? icon(pic, 20) : ''}<span>${esc(name)}</span></button>`).join('')}</div>`;
export const toggle = (id, label) => row(id, label, '', 'sw', document.getElementById(id)?.checked);
export const edgeStar = (x, y, r) => star(x, y, r, 'fill="var(--dw-page)" stroke="currentColor"');
export const art = (w, h, svg, cls = '') => `<svg aria-hidden="true" viewBox="0 0 ${w} ${h}" fill="none" stroke="currentColor" class="mst-sk-art ${cls}">${svg}</svg>`;
