// Dreamcore theme: a tap outside the input tucks the bottom away (user 2026-12-19: "our own way").
//
// A tap anywhere on the chat (a message, a button in it, or the empty space) slides the input
// and the row of round buttons down, leaving a thin handle at the bottom; the chat grows into
// the freed room. Only the handle (or focusing the text box) brings them back. Taps on the
// quick replies, the dial, the preset panel, drawers, the side panel or popups never tuck,
// and nothing happens while one of those or the keyboard is open. The option tapHide turns it off.

const HANDLE = 14;

/** The on-screen keyboard is up (kb.js keeps its height in html[data-mst-kb]; else the visual viewport shrinks). */
function keyboardUp() {
    const kb = Number(document.documentElement.dataset.mstKb) || 0;
    const vv = window.visualViewport;
    return kb > 60 || (!!vv && window.innerHeight - vv.height > 120);
}

/** A tap that counts: on the chat or on the bare background around it. */
function onChat(t, chat) {
    if (chat.contains(t)) return !t.closest('#toast-container, .popup, dialog, .mst-sk-portrait, .mes_reasoning_summary');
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
    let tapTimer = 0;
    const sheld = document.getElementById('sheld');
    // A message (or its reasoning) is open for editing: never tuck then (user 2026-12-19: a
    // triple tap opens the editor, and tucking under it pushed the bubble off the screen).
    // One left open somewhere off the screen does not count: it kept the input from ever going away.
    const editing = () => {
        const { top, bottom } = chat.getBoundingClientRect();
        return [...chat.querySelectorAll('.edit_textarea, .reasoning_edit_textarea')].some((box) => {
            if (box === document.activeElement) return true;
            const r = box.getBoundingClientRect();
            return r.height > 0 && r.bottom > top && r.top < bottom;
        });
    };

    const measure = () => form.style.setProperty('--mst-tuck-h', `${Math.max(0, form.offsetHeight - HANDLE)}px`);
    // The box can change its height while it is away (a row an extension adds or takes): measured once, the
    // handle went off the screen with it.
    const sized = new ResizeObserver(() => { if (root.classList.contains('mst-tuck')) measure(); });
    sized.observe(form);
    ctx.cleanup(() => sized.disconnect());

    function set(on) {
        if (on === root.classList.contains('mst-tuck')) return;
        const stick = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 40;
        // on the input box itself: a variable changed on <html> restyles the whole page
        if (on) measure();
        root.classList.toggle('mst-tuck', on);
        if (sheld) sheld.scrollTop = 0;
        root.classList.toggle('mst-untuck', !on);
        clearTimeout(untuckTimer);
        if (!on) untuckTimer = setTimeout(() => root.classList.remove('mst-untuck'), 300);
        if (stick) requestAnimationFrame(() => { chat.scrollTop = chat.scrollHeight; });
    }
    ctx.cleanup(() => {
        clearTimeout(untuckTimer);
        clearTimeout(tapTimer);
        root.classList.remove('mst-tuck', 'mst-untuck');
        form.style.removeProperty('--mst-tuck-h');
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
        if (editing()) return;
        // Wait a moment: a double or triple tap (the editor) is not a tap to tuck.
        clearTimeout(tapTimer);
        tapTimer = setTimeout(() => { if (!editing()) set(true); }, 400);
    });

    // Bring it back whenever it is needed: typing (in the input or in a message editor), a new chat.
    ctx.listen(document, 'focusin', (e) => {
        const t = e.target;
        if (form.contains(t)) { clearTimeout(tapTimer); set(false); return; }
        if (t instanceof Element && chat.contains(t) && t.matches('textarea, input, [contenteditable="true"]')) {
            clearTimeout(tapTimer);
            set(false);
        }
    });
    // Focusing a box can scroll the outer frame even with overflow hidden: keep it in place while tucked.
    if (sheld) ctx.listen(sheld, 'scroll', () => { if (root.classList.contains('mst-tuck') && sheld.scrollTop) sheld.scrollTop = 0; });
    ctx.on(ctx.st().eventTypes.CHAT_CHANGED, () => set(false));
    // Back from the phone's home screen the page can come up in another height, with the handle below the
    // edge and no way to get the input back (user 2026-12-31): the input is simply there again.
    ctx.listen(document, 'visibilitychange', () => {
        clearTimeout(tapTimer);
        if (document.visibilityState === 'visible') set(false);
    });
    return { reset: () => set(false) };
}
