// Dreamcore theme: tap an empty part of the chat to tuck the bottom away.
//
// A tap on the chat's empty space (not on a message, a button or a link) slides
// the input and the row of round buttons down, leaving a thin handle at the
// bottom; the chat grows into the freed room. Tapping the handle (or the empty
// space again) brings them back. Nothing happens while the keyboard or the
// dial is open, or when the tap only closed a drawer or a menu.

const SKIP = '.mes, #show_more_messages, button, a, input, textarea, select, label, [contenteditable], .menu_button, '
    + '.drawer-content, .mst-side, #mst-side, #mst-dial, .popup, dialog, #toast-container';
const HANDLE = 14;

/** The on-screen keyboard is up (kb.js keeps its height in --mst-kb; else the visual viewport shrinks). */
function keyboardUp() {
    const kb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mst-kb')) || 0;
    const vv = window.visualViewport;
    return kb > 60 || (!!vv && window.innerHeight - vv.height > 120);
}

export function startTuck(ctx) {
    const root = document.documentElement;
    const form = document.getElementById('form_sheld');
    const chat = document.getElementById('chat');
    if (!form || !chat) return;

    const handle = document.createElement('div');
    handle.id = 'mst-tuck-handle';
    handle.setAttribute('role', 'button');
    handle.title = '입력창 다시 보이기';
    form.append(handle);
    ctx.cleanup(() => handle.remove());

    let busyAtDown = false;
    let untuckTimer = 0;

    function set(on) {
        if (on === root.classList.contains('mst-tuck')) return;
        const stick = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 40;
        if (on) root.style.setProperty('--mst-tuck-h', `${Math.max(0, form.offsetHeight - HANDLE)}px`);
        root.classList.toggle('mst-tuck', on);
        root.classList.toggle('mst-untuck', !on);
        clearTimeout(untuckTimer);
        if (!on) untuckTimer = setTimeout(() => root.classList.remove('mst-untuck'), 300);
        if (stick) requestAnimationFrame(() => { chat.scrollTop = chat.scrollHeight; });
    }
    ctx.cleanup(() => {
        clearTimeout(untuckTimer);
        root.classList.remove('mst-tuck', 'mst-untuck');
        root.style.removeProperty('--mst-tuck-h');
    });

    // Whether something (a drawer, a menu, the keyboard) was open when the finger went down:
    // that tap is for closing it, not for tucking.
    ctx.listen(document, 'pointerdown', () => {
        busyAtDown = keyboardUp()
            || root.classList.contains('mst-dial-open')
            || !!document.querySelector('.drawer-content.openDrawer, #options:not([style*="display: none"]):is([style*="display: block"], [style*="display:block"])');
    }, true);

    ctx.listen(handle, 'click', (e) => {
        e.stopPropagation();
        set(false);
    });

    ctx.listen(document, 'click', (e) => {
        if (ctx.options.tapHide === false) return;
        const t = e.target;
        if (!(t instanceof Element) || !chat.contains(t) && t !== chat) return;
        if (t.closest(SKIP)) return;
        if (busyAtDown) return;
        set(!root.classList.contains('mst-tuck'));
    });

    // Bring it back whenever it is needed: typing, the dial, a new chat, the option turned off.
    ctx.listen(document, 'focusin', (e) => { if (form.contains(e.target)) set(false); });
    ctx.on(ctx.st().eventTypes.CHAT_CHANGED, () => set(false));
    return { reset: () => set(false) };
}
