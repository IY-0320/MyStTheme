// Dreamcore theme: tap the chat to tuck the bottom away (user 2026-12-19: "our own way").
//
// A tap anywhere on the chat (a message or the empty space, but not a button, a link or a
// menu) slides the input and the row of round buttons down, leaving a thin handle at the
// bottom; the chat grows into the freed room. Tapping the handle or the chat again brings
// them back. Nothing happens while the keyboard or the dial is open, when the tap only closed
// a drawer or a menu, or when text is being selected. The option tapHide turns it off.

// Things inside the chat that do their own job when tapped.
const SKIP = 'button, a, input, textarea, select, label, summary, details, [contenteditable="true"], [role="button"], '
    + '.menu_button, .mes_button, .mes_buttons, .extraMesButtons, .mes_edit_buttons, .swipe_left, .swipe_right, '
    + '.swipes-counter, .avatar, .mes_img_container, .mes_reasoning_actions, .interactable, .fa-solid, .fa-regular, '
    + '#show_more_messages, .code-copy, #toast-container, .popup, dialog';
const HANDLE = 14;

/** The on-screen keyboard is up (kb.js keeps its height in --mst-kb; else the visual viewport shrinks). */
function keyboardUp() {
    const kb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mst-kb')) || 0;
    const vv = window.visualViewport;
    return kb > 60 || (!!vv && window.innerHeight - vv.height > 120);
}

/** A tap that counts: on the chat or on the bare background around it. */
function onChat(t, chat) {
    if (chat.contains(t)) return !t.closest(SKIP);
    return t === document.body || t === document.documentElement
        || t.id === 'sheld' || t.id === 'bg1' || t.id === 'bg_custom';
}

export function startTuck(ctx) {
    const root = document.documentElement;
    const form = document.getElementById('form_sheld');
    const chat = document.getElementById('chat');
    if (!form || !chat) return { reset() {} };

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
            || /\bmst-(dial|qr|preset)-open\b/.test(root.className)
            || !!document.querySelector('.drawer-content.openDrawer, dialog[open]')
            || !!document.querySelector('#options:not([style*="display: none"]):is([style*="display: block"], [style*="display:block"])');
    }, true);

    ctx.listen(handle, 'click', (e) => {
        e.stopPropagation();
        set(false);
    });

    ctx.listen(document, 'click', (e) => {
        if (ctx.options.tapHide === false || busyAtDown) return;
        const t = e.target;
        if (!(t instanceof Element) || form.contains(t) || !onChat(t, chat)) return;
        // A long press that selected words is not a tap.
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && String(sel).trim()) return;
        set(!root.classList.contains('mst-tuck'));
    });

    // Bring it back whenever it is needed: typing, a new chat.
    ctx.listen(document, 'focusin', (e) => { if (form.contains(e.target)) set(false); });
    ctx.on(ctx.st().eventTypes.CHAT_CHANGED, () => set(false));
    return { reset: () => set(false) };
}
