// Dreamcore theme: steady screen height on phones, and the keyboard.
//
// Phone browsers change the page height when the keyboard opens and when the
// address bar slides in and out. SillyTavern sizes the chat, the panels and the
// background from that height, so all of them are laid out again each time.
// Here the height is measured once and kept while typing; when the keyboard
// opens only the input (and the row above it) is lifted by the keyboard's
// height, and the chat gets the same room at its bottom.
// The height is measured again when the screen turns, and whenever it grows
// or nothing is being typed.

function typing() {
    const a = document.activeElement;
    if (!a) return false;
    if (a.isContentEditable || a.tagName === 'TEXTAREA') return true;
    return a.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|reset|color|file|image)$/i.test(a.type);
}

const kbTargets = () => ['form_sheld', 'chat'].map((id) => document.getElementById(id)).filter(Boolean);

export function startKeyboard(ctx) {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const chat = document.getElementById('chat');
    let H = 0;
    let kb = -1;
    let frame = 0;
    let stopped = false;
    // Coming back from the home screen, the phone reports odd heights for a moment and the
    // screen would jump up and down (user 2026-12-19): hold still, then measure once.
    let holdUntil = 0;
    let holdTimer = 0;

    function update(force) {
        frame = 0;
        if (stopped) return;
        if (Date.now() < holdUntil) return;
        const h = Math.round(Math.max(window.innerHeight, vv ? vv.height : 0));
        if (force || !H || h > H || !typing()) H = h;
        const visibleBottom = vv ? vv.height + vv.offsetTop : window.innerHeight;
        const next = Math.max(0, Math.round(H - visibleBottom));
        root.style.setProperty('--mst-app-h', `${H}px`);
        if (next === kb) return;
        const stick = chat && chat.scrollHeight - chat.scrollTop - chat.clientHeight < 40;
        kb = next;
        // Only the two boxes that move get the height (a non-inherited property, chat.css): changing it on
        // <html> restyled the whole page on every frame of the keyboard animation.
        for (const el of kbTargets()) el.style.setProperty('--mst-kb', `${kb}px`);
        root.dataset.mstKb = String(kb);
        if (stick) chat.scrollTop = chat.scrollHeight;
    }
    const later = () => {
        if (!frame) frame = requestAnimationFrame(() => update(false));
    };

    ctx.rootClass('mst-dream-kb');
    update(true);
    ctx.cleanup(() => {
        stopped = true;
        cancelAnimationFrame(frame);
        clearTimeout(holdTimer);
        root.style.removeProperty('--mst-app-h');
        for (const el of kbTargets()) el.style.removeProperty('--mst-kb');
        delete root.dataset.mstKb;
    });

    if (vv) {
        ctx.listen(vv, 'resize', later);
        ctx.listen(vv, 'scroll', later);
    }
    ctx.listen(window, 'resize', later);
    ctx.listen(document, 'focusin', later);
    ctx.listen(document, 'focusout', () => setTimeout(later, 100));
    ctx.listen(window, 'orientationchange', () => setTimeout(() => update(true), 350));
    ctx.listen(document, 'visibilitychange', () => {
        clearTimeout(holdTimer);
        if (document.visibilityState !== 'visible') {
            holdUntil = Number.MAX_SAFE_INTEGER;
            return;
        }
        holdUntil = Date.now() + 1000;
        holdTimer = setTimeout(() => {
            holdUntil = 0;
            update(!typing());
            // some phones settle later than that
            holdTimer = setTimeout(() => update(!typing()), 1500);
        }, 1000);
    });

    return {
        get height() {
            return H;
        },
        get keyboard() {
            return kb;
        },
        update,
    };
}
