// A window on top of an open drawer: touching it leaves the drawer under it open.
//
// SillyTavern closes its open drawer on any touch outside it. A window that an extension opens from a
// drawer lies outside it, so the first touch in that window closed the drawer, and closing the window
// then left the person in the chat instead of where they came from.
// SillyTavern never closes a drawer that carries its own "pinned" class, so the open one carries it while
// SillyTavern looks at the touch, and no longer: it is gone before anything is drawn.

const PAGE = new Set(['sheld', 'form_sheld', 'bg1', 'bg_custom', 'top-bar', 'top-settings-holder']);

/** Is this element part of a layer over the page (not the chat, the background or the top bar)? */
export function inLayer(el) {
    let n = el;
    while (n && n.parentElement && n.parentElement !== document.body) n = n.parentElement;
    return !!n && n.parentElement === document.body && !PAGE.has(n.id);
}

export function keepDrawers(ctx) {
    let held = [];
    const free = () => {
        for (const el of held) el.classList.remove('pinnedOpen');
        held = [];
    };
    for (const type of ['touchstart', 'mousedown']) {
        ctx.listen(window, type, (e) => {
            free();
            const t = e.target;
            if (!(t instanceof Element) || t.closest('.openDrawer') || !inLayer(t)) return;
            held = [...document.querySelectorAll('#top-settings-holder .openDrawer:not(.pinnedOpen)')];
            if (!held.length) return;
            for (const el of held) el.classList.add('pinnedOpen');
            setTimeout(free, 0); // when the touch never comes back up to the window
        }, { capture: true, passive: true });
        ctx.listen(window, type, free, { passive: true });
    }
    ctx.cleanup(free);
}

export async function enable(ctx) {
    keepDrawers(ctx);
}

export async function disable() {
    // Everything registered through ctx is removed by the loader.
}
