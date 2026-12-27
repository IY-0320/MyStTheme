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
