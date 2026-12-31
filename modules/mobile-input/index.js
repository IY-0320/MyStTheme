// Phone / tablet input, calmer.
//
// 1. No keyboard popping up by itself.
//    SillyTavern puts the focus into a text box by itself in a few places:
//    - right after a chat opens (#send_textarea),
//    - when the chat files window opens (#select_chat_search),
//    - when the pencil is pressed (the new edit box).
//    On a touch screen focus means keyboard, which then covers half the chat.
//    When one of those boxes gets focus and the person did not just press that
//    box, the focus is taken away again. Pressing the box opens the keyboard
//    as usual. A hardware keyboard (last input was a key press) is never blocked,
//    and ST giving the focus back to the input after Send / Continue is kept.
// 2. The message being edited stays where it was.
//    Opening the edit box scrolls the chat (focus, caret, then keyboard) and a
//    long message's start disappears above the screen. For a short time after
//    the pencil press the start of the message is put back where it was.
//    Any touch or wheel in the chat ends this at once.
// 3. (resizeCalm) The keyboard opening or closing is a window resize. On every
//    resize SillyTavern rebuilds the favourite-character strip and looks again
//    at open autocomplete lists. When only the height changed (the keyboard),
//    that handler is skipped; a turn or a split screen (width) still runs it.

const WATCHED = '#send_textarea, #select_chat_search, .edit_textarea, .reasoning_edit_textarea';
const USER_PRESS_MS = 800;
const SEND_REFOCUS_MS = 2500;
const SEND_BUTTONS = '#send_form, .mes_buttons, .mes_edit_buttons, #options';
const HOLD_MS = 1500;

/** @type {null | { ctx: any, lastPress: { el: Element | null, time: number }, lastKey: number, hold: any }} */
let s = null;

function pressed(event) {
    if (!s || !event.isTrusted) return;
    s.lastPress = { el: event.target instanceof Element ? event.target : null, time: performance.now() };
}

function keyed(event) {
    if (!s || !event.isTrusted) return;
    // Only count real typing keys, not the virtual keyboard's composition noise.
    if (event.key && event.key !== 'Unidentified' && event.key !== 'Process') s.lastKey = performance.now();
}

function userWantsFocus(field) {
    const now = performance.now();
    const { el, time } = s.lastPress;
    // A hardware keyboard was used more recently than the touch screen.
    if (s.lastKey > time) return true;
    if (!el || now - time > SEND_REFOCUS_MS) return false;
    // Pressed the box itself (or something inside / a label pointing at it).
    if (now - time <= USER_PRESS_MS && (el === field || field.contains(el) || el.closest('label')?.control === field)) return true;
    // SillyTavern hands the focus back to the chat input after Send, Continue, ...
    if (field.id === 'send_textarea' && el.closest(SEND_BUTTONS)) return true;
    return false;
}

function onFocusIn(event) {
    if (!s || !s.ctx.options.noAutoKeyboard) return;
    const field = event.target;
    if (!(field instanceof HTMLElement) || !field.matches(WATCHED)) return;
    if (userWantsFocus(field)) return;
    // Not inside the focus event: jQuery's trigger('focus') focuses again when blurred mid-event.
    queueMicrotask(() => {
        if (!s || document.activeElement !== field) return;
        field.blur();
        s.ctx.log.info(`kept the keyboard down for ${field.id ? `#${field.id}` : field.className.split(' ')[0]}`);
    });
}

// --- edit hold

function stopHold() {
    if (!s?.hold) return;
    const h = s.hold;
    s.hold = null;
    clearTimeout(h.timer);
    h.chat.removeEventListener('scroll', h.fix);
    window.visualViewport?.removeEventListener('resize', h.fix);
    for (const type of ['touchstart', 'wheel', 'pointerdown']) document.removeEventListener(type, stopHold, true);
}

function visibleTop(chat) {
    return chat.getBoundingClientRect().top;
}

function startHold(mes) {
    stopHold();
    const chat = document.getElementById('chat');
    if (!chat) return;
    const offset = mes.getBoundingClientRect().top - visibleTop(chat);
    const mesid = mes.getAttribute('mesid');
    const fix = () => {
        if (!s?.hold) return;
        // SillyTavern re-renders the message while editing: look it up again.
        const el = chat.querySelector(`.mes[mesid="${CSS.escape(mesid)}"]`);
        if (!el) return;
        const vv = window.visualViewport;
        // If the keyboard now covers that spot, put the message at the top of what is left.
        const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
        const top = visibleTop(chat);
        const want = Math.min(Math.max(offset, 0), Math.max(0, bottom - top - 80));
        const diff = el.getBoundingClientRect().top - top - want;
        if (Math.abs(diff) > 1) chat.scrollTop += diff;
    };
    s.hold = { chat, fix, timer: setTimeout(stopHold, HOLD_MS) };
    chat.addEventListener('scroll', fix, { passive: true });
    window.visualViewport?.addEventListener('resize', fix);
    requestAnimationFrame(fix);
    // The pencil press itself is over; only new touches end the hold.
    setTimeout(() => {
        if (!s?.hold || s.hold.chat !== chat) return;
        for (const type of ['touchstart', 'wheel', 'pointerdown']) document.addEventListener(type, stopHold, { capture: true, passive: true });
    }, 0);
}

function onPencil(event) {
    if (!s || !s.ctx.options.editHold || !event.isTrusted) return;
    const btn = event.target instanceof Element ? event.target.closest('.mes_edit') : null;
    const mes = btn?.closest('#chat > .mes');
    if (mes) startHold(mes);
}

export async function enable(ctx) {
    s = { ctx, lastPress: { el: null, time: -Infinity }, lastKey: -Infinity, hold: null };
    ctx.listen(document, 'pointerdown', pressed, { capture: true, passive: true });
    ctx.listen(document, 'touchstart', pressed, { capture: true, passive: true });
    ctx.listen(document, 'keydown', keyed, true);
    ctx.listen(document, 'focusin', onFocusIn, true);
    // Capture: measure before SillyTavern's own click handler opens the edit box.
    ctx.listen(document, 'click', onPencil, true);
    ctx.cleanup(stopHold);
    calmResize(ctx);
}

/** SillyTavern's own window resize handler (power-user.js), found through jQuery's event list. */
function calmResize(ctx) {
    const $ = /** @type {any} */ (window).jQuery;
    const entries = $?._data?.(window, 'events')?.resize;
    const entry = Array.isArray(entries) ? entries.find((e) => {
        const src = typeof e?.handler === 'function' ? Function.prototype.toString.call(e.handler) : '';
        return src.includes('movingUIState') && src.includes('setHotswapsDebounced');
    }) : null;
    if (!entry) {
        ctx.log.info('SillyTavern resize handler not found: keyboard resize left as it is');
        return;
    }
    let width = window.innerWidth;
    ctx.wrap(entry, 'handler', (original) => function (...args) {
        const w = window.innerWidth;
        const sameWidth = w === width;
        width = w;
        if (sameWidth && s?.ctx.options.resizeCalm !== false) return undefined;
        return original.apply(this, args);
    }, 'SillyTavern window resize');
}

export async function disable() {
    stopHold();
    s = null;
}

export function onOptionChange() {
    // Options are read on every event; nothing to rebuild.
    if (!s?.ctx.options.editHold) stopHold();
}
