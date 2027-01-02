// Dreamcore theme: a tap outside the input tucks the bottom away (user 2026-12-19: "our own way").
//
// A tap anywhere on the chat (a message, a button in it, or the empty space) slides the input
// and the row of round buttons down, leaving a thin handle at the bottom; the chat grows into
// the freed room, and the words on the screen stay exactly where they are. Only the handle (or focusing the text box) brings them back. Taps on the
// quick replies, the dial, the preset panel, drawers, the side panel or popups never tuck,
// and nothing happens while one of those or the keyboard is open. The option tapHide turns it off.

const HANDLE = 14;
const SLIDE_MS = 180;
const TAPS_MS = 400; // a double or triple tap on the words (the editor) is known by then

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
    let slide = null; // the input is on its way down, the page is not laid out anew yet
    let height = 0;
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

    const measure = () => form.style.setProperty('--mst-tuck-h', `${Math.max(0, (height || form.offsetHeight) - HANDLE)}px`);
    // The box can change its height while it is away (a row an extension adds or takes): measured once, the
    // handle went off the screen with it.
    const sized = new ResizeObserver(() => { height = form.offsetHeight; if (root.classList.contains('mst-tuck')) measure(); });
    sized.observe(form);
    ctx.cleanup(() => sized.disconnect());

    // The words never move when the input goes or comes (user 2027-01-02). SillyTavern keeps the lower edge of
    // the chat in place whenever its height changes, which pushed everything by the height of the input, and
    // near the end there is not enough below to fill the freed room. The place is put right after that, before
    // anything is painted. Observers run in the order they were made, and at a real start SillyTavern makes its
    // own several seconds after the theme: so ours is made anew for every change and is always the last one.
    let keep = null; // the scroll position to hold through the change of height
    let room = 0; // empty space under the last words, only as much as holding still needs
    function setRoom(px) {
        if (px === room) return;
        chat.style.removeProperty('padding-bottom');
        room = px;
        if (px) chat.style.setProperty('padding-bottom', `${(parseFloat(getComputedStyle(chat).paddingBottom) || 0) + px}px`, 'important');
    }
    let settled = null;
    function hold() {
        keep = chat.scrollTop;
        settled?.disconnect();
        settled = new ResizeObserver(() => {
            if (keep === null) return;
            setRoom(Math.max(0, Math.ceil(keep + chat.clientHeight - (chat.scrollHeight - room))));
            chat.scrollTop = keep;
        });
        settled.observe(chat);
        // two frames on, the new height has been dealt with
        const mine = settled;
        requestAnimationFrame(() => requestAnimationFrame(() => { if (settled === mine) letGo(); }));
    }
    function letGo() {
        keep = null;
        settled?.disconnect();
        settled = null;
    }
    // Reading upwards: the empty space is out of sight and not needed any more.
    ctx.listen(chat, 'scroll', () => {
        if (room && keep === null && chat.scrollHeight - chat.scrollTop - chat.clientHeight >= room) setRoom(0);
    }, { passive: true });
    ctx.cleanup(() => { letGo(); setRoom(0); });

    /** The input goes down at once. Only a picture of it moves: the words under the finger stay where they are for a second tap. */
    function slideDown() {
        if (slide || root.classList.contains('mst-tuck') || !form.animate) return;
        slide = form.animate([{ transform: 'none' }, { transform: `translateY(${Math.max(0, (height || form.offsetHeight) - HANDLE)}px)` }], { duration: SLIDE_MS, easing: 'ease-out', fill: 'forwards' });
    }
    function slideBack() {
        clearTimeout(tapTimer);
        slide?.cancel();
        slide = null;
    }

    function set(on, still = true) {
        if (!on) slideBack();
        if (!still) setRoom(0);
        if (on === root.classList.contains('mst-tuck')) return;
        if (still) hold(); else letGo();
        // on the input box itself: a variable changed on <html> restyles the whole page
        if (on) measure();
        root.classList.toggle('mst-tuck', on);
        root.classList.toggle('mst-tuck-slid', on && !!slide); // it is down already: not a second time
        slide?.cancel();
        slide = null;
        if (sheld) sheld.scrollTop = 0;
        root.classList.toggle('mst-untuck', !on);
        clearTimeout(untuckTimer);
        if (!on) untuckTimer = setTimeout(() => root.classList.remove('mst-untuck'), 300);
    }
    ctx.cleanup(() => {
        clearTimeout(untuckTimer);
        slideBack();
        root.classList.remove('mst-tuck', 'mst-untuck', 'mst-tuck-slid');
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

    /** Is this tap one that sends the input away? */
    function counts(e) {
        if (ctx.options.tapHide === false || busyAtDown) return false;
        const t = e.target;
        if (!(t instanceof Element) || form.contains(t) || !onChat(t, chat)) return false;
        // A long press that selected words is not a tap.
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && String(sel).trim()) return false;
        return !editing();
    }
    ctx.listen(document, 'click', (e) => {
        if (!counts(e)) { if (slide) slideBack(); return; }
        slideDown();
        clearTimeout(tapTimer);
        // Words: wait for a second and a third tap, which must find them in the same place.
        const wait = e.target.closest('.mes_text') ? TAPS_MS : SLIDE_MS;
        tapTimer = setTimeout(() => { if (editing()) slideBack(); else set(true); }, wait);
    });

    // Bring it back whenever it is needed: typing (in the input or in a message editor), a new chat.
    ctx.listen(document, 'focusin', (e) => {
        const t = e.target;
        if (form.contains(t)) { set(false); return; }
        if (t instanceof Element && chat.contains(t) && t.matches('textarea, input, [contenteditable="true"]')) {
            set(false);
        }
    });
    // Focusing a box can scroll the outer frame even with overflow hidden: keep it in place while tucked.
    if (sheld) ctx.listen(sheld, 'scroll', () => { if (root.classList.contains('mst-tuck') && sheld.scrollTop) sheld.scrollTop = 0; });
    ctx.on(ctx.st().eventTypes.CHAT_CHANGED, () => set(false, false));
    // Back from the phone's home screen the page can come up in another height, with the handle below the
    // edge and no way to get the input back (user 2026-12-31): the input is simply there again.
    ctx.listen(document, 'visibilitychange', () => {
        if (document.visibilityState !== 'visible') slideBack();
        if (document.visibilityState === 'visible') set(false);
    });
    return { reset: () => set(false, false) };
}
