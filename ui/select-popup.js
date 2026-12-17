// A floating list opened from a SillyTavern <select> or a button, instead of
// the system picker. Shared by the connection profile list and preset folders.
//
// - Opening: the select's own press is taken in the window capture phase so
//   the system picker never opens (mouse: mousedown; finger: a tap that did
//   not move, on touchend). Keyboard use of the select is left alone.
// - Placing: position: fixed from the top (never bottom: SillyTavern's html
//   transform moves bottom-anchored boxes off screen, see notes section 4).
//   After placing, the real position is measured and corrected, for themes
//   whose transformed html box is not the screen.
// - Under the anchor if there is room, else above it (buttons by the message box).
// - Presses inside the popup are not passed up: SillyTavern closes its drawers
//   on any mousedown / touchstart outside them.
// - Closes on a press outside, Escape, or when the anchor leaves the screen.

const TAP_PX = 10;

/**
 * @param {object} cfg
 * @param {string} cfg.className extra class for the popup box
 * @param {(box: HTMLElement) => void} cfg.render fill the popup (called on open and by refresh())
 * @param {(anchor: HTMLElement) => number} [cfg.width] wanted width in px
 * @param {() => void} [cfg.onClose]
 */
export function createSelectPopup(cfg) {
    let box = null;
    let anchor = null;
    const offs = [];

    const isOpen = () => !!box;

    function place() {
        if (!box || !anchor) return;
        const r = anchor.getBoundingClientRect();
        if (!r.width && !r.height) return close();
        const vw = window.innerWidth;
        const vh = window.visualViewport?.height ?? window.innerHeight;
        const w = Math.min(Math.max(cfg.width?.(anchor) ?? r.width, 200), vw - 16);
        box.style.width = `${w}px`;
        box.style.maxHeight = '';
        const below = vh - r.bottom - 8;
        const above = r.top - 8;
        const natural = box.scrollHeight;
        const down = below >= Math.min(natural, 260) || below >= above;
        const room = Math.max(120, (down ? below : above) - 4);
        const h = Math.min(natural, room, Math.round(vh * 0.6));
        box.style.maxHeight = `${h}px`;
        let left = r.left;
        if (left + w > vw - 8) left = Math.max(8, r.right - w);
        let top = down ? r.bottom + 4 : r.top - 4 - h;
        box.style.left = `${Math.round(left)}px`;
        box.style.top = `${Math.round(top)}px`;
        // correct for a transformed html box
        const got = box.getBoundingClientRect();
        const dx = left - got.left, dy = top - got.top;
        if (Math.abs(dx) > 1) box.style.left = `${Math.round(left + dx)}px`;
        if (Math.abs(dy) > 1) box.style.top = `${Math.round(top + dy)}px`;
    }

    function onOutside(e) {
        if (!box) return;
        const t = e.target;
        if (box.contains(t) || anchor?.contains(t)) return;
        // SillyTavern dialogs opened from the list (rename, confirm) keep it open
        if (t instanceof Element && t.closest('dialog, .popup, #toast-container')) return;
        close();
    }

    function onKey(e) {
        if (e.key === 'Escape' && box && !document.querySelector('dialog[open]')) { e.stopPropagation(); close(); anchor?.focus?.(); }
    }

    function listen(target, type, fn, opts) {
        target.addEventListener(type, fn, opts);
        offs.push(() => target.removeEventListener(type, fn, opts));
    }

    function open(from) {
        if (box && anchor === from) return close();
        close();
        anchor = from;
        box = document.createElement('div');
        box.className = `mst-popup ${cfg.className || ''}`;
        box.setAttribute('role', 'listbox');
        // keep SillyTavern from closing its drawer
        for (const type of ['mousedown', 'touchstart', 'pointerdown']) box.addEventListener(type, (e) => e.stopPropagation());
        document.body.appendChild(box);
        cfg.render(box);
        place();
        listen(document, 'pointerdown', onOutside, true);
        listen(document, 'keydown', onKey, true);
        listen(window, 'resize', place);
        window.visualViewport && listen(window.visualViewport, 'resize', place);
        listen(document, 'scroll', (e) => { if (box && !box.contains(e.target)) place(); }, true);
    }

    function close() {
        if (!box) return;
        box.remove();
        box = null;
        anchor = null;
        while (offs.length) offs.pop()();
        cfg.onClose?.();
    }

    /** Draw again (keeps the scroll position). */
    function refresh() {
        if (!box) return;
        const top = box.scrollTop;
        cfg.render(box);
        place();
        box.scrollTop = top;
    }

    return { open, close, refresh, place, isOpen, element: () => box, anchor: () => anchor };
}

/**
 * Take presses on a <select> so the system picker does not open; call onOpen instead.
 * @param {() => HTMLSelectElement | null} getSelect
 * @param {(select: HTMLSelectElement) => void} onOpen
 * @returns {() => void} undo
 */
export function takeSelect(getSelect, onOpen) {
    let touch = null;
    const ours = (t) => {
        const sel = getSelect();
        return sel && (t === sel || sel.contains(t)) ? sel : null;
    };
    const onMouseDown = (e) => {
        if (e.button !== 0) return;
        const sel = ours(e.target);
        if (!sel || sel.disabled) return;
        if (e.sourceCapabilities?.firesTouchEvents) return; // the touch path handles it
        e.preventDefault();
        e.stopPropagation();
        sel.focus({ preventScroll: true });
        onOpen(sel);
    };
    const onTouchStart = (e) => {
        const sel = ours(e.target);
        touch = sel && e.touches.length === 1 ? { sel, x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false } : null;
    };
    const onTouchMove = (e) => {
        if (!touch) return;
        const t = e.touches[0];
        if (Math.hypot(t.clientX - touch.x, t.clientY - touch.y) > TAP_PX) touch.moved = true;
    };
    const onTouchEnd = (e) => {
        const t = touch;
        touch = null;
        if (!t || t.moved || t.sel.disabled) return;
        e.preventDefault(); // no click, no system picker
        e.stopPropagation();
        onOpen(t.sel);
    };
    // a click that still arrives (some browsers) must not open the picker either
    const onClick = (e) => { if (ours(e.target)) e.preventDefault(); };
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    window.addEventListener('touchmove', onTouchMove, { capture: true, passive: true });
    window.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
    window.addEventListener('click', onClick, true);
    return () => {
        window.removeEventListener('mousedown', onMouseDown, true);
        window.removeEventListener('touchstart', onTouchStart, { capture: true });
        window.removeEventListener('touchmove', onTouchMove, { capture: true });
        window.removeEventListener('touchend', onTouchEnd, { capture: true });
        window.removeEventListener('click', onClick, true);
    };
}

/** Base look for popups made here (a module adds its own CSS on top). */
export const POPUP_CSS = `
.mst-popup {
    position: fixed;
    z-index: 9500;
    overflow: auto;
    overscroll-behavior: contain;
    padding: 4px;
    border: 1px solid var(--SmartThemeBorderColor, #555);
    border-radius: 10px;
    background: var(--SmartThemeBlurTintColor, #222);
    -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength, 10px));
    backdrop-filter: blur(var(--SmartThemeBlurStrength, 10px));
    color: var(--SmartThemeBodyColor, #ddd);
    box-shadow: 0 8px 28px rgb(0 0 0 / 30%);
    font-size: var(--mainFontSize, 15px);
    -webkit-tap-highlight-color: transparent;
}
`;
