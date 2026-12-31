// After a reply, show the new message.
//
// SillyTavern keeps the chat at the bottom while a reply comes in, so a long
// reply ends with only its last lines on screen.
// If the person did not touch / scroll the chat while the reply came in
// (the chat may be anywhere when it starts: SillyTavern scrolls to the bottom
// itself when a message is sent), then once the reply is finished the chat is moved so the
// start of the new message is near the middle of the chat area (or near the
// top, by option). A message that already fits on screen is left alone.
// Quiet (background) generations and dry runs are ignored.
// For a few seconds afterwards the start is held in place: SillyTavern and
// other extensions finish their own work after the reply (re-render, scroll to
// the bottom, ...). Any touch / wheel / key on the chat, or a press anywhere, ends this.

const HOLD_MS = 3000;
const DRIFT_PX = 24;
const PRESS_MS = 1200;

/** @type {null | { ctx: any, armed: boolean, manual: boolean, waiting: boolean, hold: any, pressed: any }} */
let s = null;

const chatEl = () => document.getElementById('chat');
const gapOf = (chat) => chat.scrollHeight - chat.clientHeight - chat.scrollTop;

function onUserScroll() {
    onUserInput();
}

function onKeyScroll(event) {
    if (['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(event.key) && event.target === document.body) onUserScroll();
}

function onStart(type, _options, dryRun) {
    if (!s || dryRun || type === 'quiet') return;
    const chat = chatEl();
    stopHold();
    s.waiting = false;
    // SillyTavern scrolls to the bottom itself when a message is sent, so the
    // place before the reply does not matter; only touching the chat during it does.
    s.armed = !!chat;
    s.manual = false;
    s.pressed = null;
}

function target(chat) {
    const list = chat.querySelectorAll(':scope > .mes');
    const last = list[list.length - 1];
    if (!last || last.getAttribute('is_user') === 'true') return null;
    return last;
}

function place(chat, mes) {
    const box = chat.getBoundingClientRect();
    const r = mes.getBoundingClientRect();
    if (r.height <= box.height - 20) return false; // fits: nothing to do
    const at = s.ctx.options.position === 'top' ? 12 : box.height * 0.45;
    const diff = r.top - box.top - at;
    if (Math.abs(diff) > 2) chat.scrollTop += diff;
    return true;
}

function stopHold() {
    if (!s?.hold) return;
    const h = s.hold;
    s.hold = null;
    clearTimeout(h.timer);
    h.chat.removeEventListener('scroll', h.onScroll);
}

function placeNow() {
    if (!s) return;
    const chat = chatEl();
    if (!chat || document.getElementById('curEditTextarea')) return;
    const mes = target(chat);
    if (!mes || !place(chat, mes)) return;
    if (s.hold) return;
    // Keep the start where it was put while things settle.
    const onScroll = () => {
        if (!s?.hold || !mes.isConnected) return;
        const box = chat.getBoundingClientRect();
        const want = s.ctx.options.position === 'top' ? 12 : box.height * 0.45;
        const now = mes.getBoundingClientRect().top - box.top;
        if (Math.abs(now - want) > DRIFT_PX) place(chat, mes);
    };
    s.hold = { chat, onScroll, timer: setTimeout(stopHold, HOLD_MS) };
    chat.addEventListener('scroll', onScroll, { passive: true });
}

function onEnd() {
    if (!s) return;
    const armed = s.armed && !s.manual;
    s.armed = false;
    if (!armed) return;
    s.waiting = true;
    // SillyTavern scrolls once more right after the end: place after that,
    // then again when the reply is reported received / rendered.
    requestAnimationFrame(() => setTimeout(() => { if (s?.waiting) placeNow(); }, 60));
    setTimeout(() => { if (s) s.waiting = false; }, HOLD_MS);
}

function onRendered() {
    if (s?.waiting) requestAnimationFrame(() => { if (s?.waiting) placeNow(); });
}

function onUserInput() {
    if (!s) return;
    if (s.armed) s.manual = true;
    s.waiting = false;
    stopHold();
}

export async function enable(ctx) {
    s = { ctx, armed: false, manual: false, waiting: false, hold: null, pressed: null };
    const t = ctx.st().eventTypes;
    ctx.on(t.GENERATION_STARTED, onStart);
    ctx.on(t.GENERATION_ENDED, onEnd);
    ctx.on(t.GENERATION_STOPPED, () => { if (s) s.armed = false; });
    ctx.on(t.MESSAGE_RECEIVED, onRendered);
    ctx.on(t.CHARACTER_MESSAGE_RENDERED, onRendered);
    const chat = chatEl();
    if (chat) {
        for (const type of ['wheel', 'touchstart', 'touchmove', 'pointerdown']) ctx.listen(chat, type, onUserScroll, { passive: true });
        // Buttons outside the chat can move it too (one message up, to the top, ...): a press ends the hold,
        // or the chat went straight back. While the reply still comes, only a press that really took the chat
        // up counts (further from its end too: a closing keyboard or a shorter text also lowers scrollTop), so
        // typing the next message meanwhile changes nothing. The press that sent the message does not count.
        ctx.listen(document, 'pointerdown', (e) => {
            if (!s || chat.contains(e.target)) return;
            s.pressed = { top: chat.scrollTop, gap: gapOf(chat), until: Date.now() + PRESS_MS };
            s.waiting = false;
            stopHold();
        }, { capture: true, passive: true });
        ctx.listen(chat, 'scroll', () => {
            const p = s?.armed ? s.pressed : null;
            if (!p || Date.now() > p.until) return;
            if (chat.scrollTop < p.top - DRIFT_PX && gapOf(chat) > p.gap + DRIFT_PX) s.manual = true;
        }, { passive: true });
    }
    ctx.listen(document, 'keydown', onKeyScroll, true);
    ctx.cleanup(stopHold);
}

export async function disable() {
    stopHold();
    s = null;
}

export function onOptionChange() {
    // read on every reply
}
