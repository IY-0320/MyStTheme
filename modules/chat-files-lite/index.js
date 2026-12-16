// Chat files window, lighter.
//
// A character with hundreds of chat files gets hundreds of rows in the
// "Manage chat files" window. Scrolling them stutters on phones, and after
// the window is closed the rows stay in the page and keep it heavy.
// 1. Rows outside the visible part of the list are skipped by the browser
//    (style.css, content-visibility).
// 2. When the window closes, the list is emptied. SillyTavern fills it again
//    every time the window opens, so nothing is lost.

/** @type {null | { ctx: any, popup: HTMLElement, list: HTMLElement, wasOpen: boolean }} */
let s = null;

function isOpen(popup) {
    return popup.isConnected && getComputedStyle(popup).display !== 'none';
}

function check() {
    if (!s) return;
    const open = isOpen(s.popup);
    if (s.wasOpen && !open && s.list.childElementCount > 0) {
        const n = s.list.childElementCount;
        s.list.replaceChildren();
        s.ctx.log.info(`chat files window closed: removed ${n} rows`);
    }
    s.wasOpen = open;
}

export async function enable(ctx) {
    const popup = document.getElementById('shadow_select_chat_popup');
    const list = document.getElementById('select_chat_div');
    if (!popup || !list) throw new Error('chat files window not found');
    s = { ctx, popup, list, wasOpen: isOpen(popup) };
    // SillyTavern opens / closes the window by changing its inline style (jQuery transition).
    ctx.observe(popup, check, { attributes: true, attributeFilter: ['style', 'class'] });
}

export async function disable() {
    s = null;
}
