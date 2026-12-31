/**
 * Dreamcore theme: a ✕ button on SillyTavern's drawers and side panels.
 * The theme hides the top bar, whose icons were the only way to close them.
 */

const PANELS = '#top-settings-holder .drawer > .drawer-content, #left-nav-panel, #right-nav-panel';

/** Close the drawer this content belongs to, the way SillyTavern does: press its top bar icon. */
function closeOf(content) {
    const holder = content.closest('.drawer');
    const toggle = holder?.querySelector(':scope > .drawer-toggle');
    if (toggle && content.classList.contains('openDrawer')) toggle.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

/** @param {() => void} [onClosed] told right after a ✕ closed its drawer */
export function startDrawers(ctx, onClosed) {
    const added = [];
    for (const content of document.querySelectorAll(PANELS)) {
        if (content.querySelector(':scope > .mst-dx')) continue;
        const wrap = document.createElement('div');
        wrap.className = 'mst-dx';
        wrap.innerHTML = '<button type="button" class="mst-dx-b" aria-label="닫기" title="닫기">✕</button>';
        content.prepend(wrap);
        added.push(wrap);
        ctx.listen(wrap.firstElementChild, 'click', (e) => {
            e.stopPropagation();
            closeOf(content);
            onClosed?.();
        });
    }
    ctx.cleanup(() => added.forEach(w => w.remove()));
}
