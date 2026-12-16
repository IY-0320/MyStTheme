// After a reply, show the new message.
//
// SillyTavern keeps the chat at the bottom while a reply comes in, so a long
// reply ends with only its last lines on screen.
// If the chat was at the bottom when the reply started and the person did not
// scroll during it, then once the reply is finished the chat is moved so the
// start of the new message is near the middle of the chat area (or near the
// top, by option). A message that already fits on screen is left alone.
// Quiet (background) generations and dry runs are ignored.
// For a short time afterwards, if something scrolls back to the bottom, the
// message start is put back once more; any touch / wheel ends this.

const BOTTOM_PX = 60;
const REASSERT_MS = 700;

/** @type {null | { ctx: any, armed: boolean, manual: boolean, startLen: number, hold: any }} */
let s = null;

const chatEl = () => document.getElementById('chat');

function atBottom(chat) {
    return chat.scrollHeight - chat.scrollTop - chat.clientHeight < BOTTOM_PX;
}

function onUserScroll() {
    if (!s) return;
    if (s.armed) s.manual = true;
    stopHold();
}

function onKeyScroll(event) {
    if (['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(event.key) && event.target === document.body) onUserScroll();
}

function onStart(type, _options, dryRun) {
    if (!s || dryRun || type === 'quiet') return;
    const chat = chatEl();
    stopHold();
    s.armed = !!chat && atBottom(chat);
    s.manual = false;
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

function onEnd() {
    if (!s) return;
    const armed = s.armed && !s.manual;
    s.armed = false;
    if (!armed) return;
    const chat = chatEl();
    if (!chat || document.getElementById('curEditTextarea')) return;
    // Let SillyTavern finish its own last scroll first.
    requestAnimationFrame(() => setTimeout(() => {
        if (!s) return;
        const mes = target(chat);
        if (!mes || !place(chat, mes)) return;
        const onScroll = () => {
            if (s?.hold && atBottom(chat)) place(chat, mes);
        };
        s.hold = { chat, onScroll, timer: setTimeout(stopHold, REASSERT_MS) };
        chat.addEventListener('scroll', onScroll, { passive: true });
    }, 60));
}

export async function enable(ctx) {
    s = { ctx, armed: false, manual: false, startLen: 0, hold: null };
    const t = ctx.st().eventTypes;
    ctx.on(t.GENERATION_STARTED, onStart);
    ctx.on(t.GENERATION_ENDED, onEnd);
    ctx.on(t.GENERATION_STOPPED, () => { if (s) s.armed = false; });
    const chat = chatEl();
    if (chat) {
        for (const type of ['wheel', 'touchmove']) ctx.listen(chat, type, onUserScroll, { passive: true });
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
