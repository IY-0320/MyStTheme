// The new sky corridor: what every full-screen window of the theme shares.
//
// loadSheet(ctx, name)   sky/<name>.css, once, only when the window is first needed
// makeWindow(ctx, opt)   a full-screen window: title row with ✕, one scrolling body, an optional bottom bar
// esc(text)              text that goes into innerHTML
//
// The box is fixed with a real height: SillyTavern puts a transform on <html>, so `bottom` and
// `inset: 0` would leave the screen on fixed boxes.

import { icon } from './icons.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const sheets = new Map();

/** Load sky/<name>.css and wait for it, so a window never shows without its look. */
export function loadSheet(ctx, name) {
    const had = sheets.get(name);
    if (had?.link.isConnected) return had.ready;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL(`./${name}.css`, import.meta.url).href;
    link.dataset.mstModule = 'dream-theme';
    const ready = new Promise((done) => { link.onload = done; link.onerror = done; });
    document.head.append(link);
    sheets.set(name, { link, ready });
    ctx.cleanup(() => { link.remove(); sheets.delete(name); });
    return ready;
}

/** Move a fixed box to (left, top) of the screen whatever transform its parents have. */
export function pin(el, left = 0, top = 0) {
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    const r = el.getBoundingClientRect();
    if (Math.abs(r.left - left) > 0.5) el.style.left = `${2 * left - r.left}px`;
    if (Math.abs(r.top - top) > 0.5) el.style.top = `${2 * top - r.top}px`;
}

/**
 * @param {any} ctx
 * @param {{ id: string, title: string, open: 'dial'|'qr'|'preset', tools?: string, onClose?: () => void }} opt
 *   open: which html class (mst-<open>-open) says a window is up; tuck.js looks for these three
 *   tools: extra HTML between the title and the ✕
 */
export function makeWindow(ctx, opt) {
    const root = document.documentElement;
    const flag = `mst-${opt.open}-open`;
    const el = document.createElement('section');
    el.id = opt.id;
    el.className = 'mst-sk-win';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', opt.title);
    el.innerHTML = `<header class="mst-sk-head"><b>${esc(opt.title)}</b><span class="mst-sk-headtools">${opt.tools ?? ''}</span><button type="button" class="mst-sk-x" aria-label="닫기">${icon('x', 22)}</button></header>
        <div class="mst-sk-body"></div><footer class="mst-sk-foot" hidden></footer>`;
    document.body.append(el);
    const body = el.querySelector('.mst-sk-body');
    const foot = el.querySelector('.mst-sk-foot');

    const isOpen = () => !el.hidden;
    function close() {
        if (!isOpen()) return;
        el.hidden = true;
        root.classList.remove(flag);
        opt.onClose?.();
    }
    function open() {
        if (isOpen()) return;
        document.activeElement?.blur?.();
        $('#options').hide();
        el.hidden = false;
        root.classList.add(flag);
        pin(el);
    }
    ctx.cleanup(() => { el.remove(); root.classList.remove(flag); });

    // SillyTavern closes its drawers on a touch outside them: a touch in this window is not one
    for (const type of ['touchstart', 'mousedown']) ctx.listen(el, type, (e) => e.stopPropagation(), { passive: true });
    ctx.listen(el.querySelector('.mst-sk-x'), 'click', close);
    ctx.listen(document, 'keydown', (e) => { if (e.key === 'Escape' && isOpen() && !document.querySelector('dialog[open]')) close(); });
    ctx.on(ctx.st().eventTypes.CHAT_CHANGED, close);
    const again = () => { if (isOpen()) requestAnimationFrame(() => pin(el)); };
    ctx.listen(window, 'resize', again);
    if (window.visualViewport) ctx.listen(window.visualViewport, 'resize', again);

    return { el, body, foot, open, close, isOpen, toggle: () => (isOpen() ? close() : open()) };
}
