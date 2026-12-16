// Load avatars and chat images only when they come near the screen.
//
// SillyTavern builds character / persona / group lists and chat messages by
// cloning hidden templates and then setting the <img> src. Marking the <img>
// inside those templates with loading="lazy" (+ decoding="async") makes every
// clone lazy before its src is set, so off-screen avatars in a long list are
// never requested. No src swapping, so other extensions that touch avatars
// keep working. Images that appear inside message text get the same hints.
// Attributes that were already set by someone else are left as they are, and
// only attributes added here are removed on disable.

const TEMPLATE_IMAGES = [
    '#character_template img',
    '#user_avatar_template img',
    '#group_member_template img',
    '#group_list_template img',
    '#message_template img',
];
const HINTS = [['loading', 'lazy'], ['decoding', 'async']];
const MARK = 'data-mst-lazy';

/** @type {Set<HTMLImageElement>} */
let touched = new Set();

function hint(img) {
    const added = [];
    for (const [name, value] of HINTS) {
        if (!img.hasAttribute(name)) {
            img.setAttribute(name, value);
            added.push(name);
        }
    }
    if (added.length) {
        img.setAttribute(MARK, added.join(' '));
        touched.add(img);
    }
}

function unhint(img) {
    const added = img.getAttribute(MARK);
    if (added === null) return;
    for (const name of added.split(' ')) img.removeAttribute(name);
    img.removeAttribute(MARK);
}

function hintTree(node) {
    if (!(node instanceof Element)) return;
    if (node.tagName === 'IMG') hint(/** @type {HTMLImageElement} */ (node));
    else if (node.firstElementChild) node.querySelectorAll('img').forEach(hint);
}

export async function enable(ctx) {
    touched = new Set();
    for (const sel of TEMPLATE_IMAGES) document.querySelectorAll(sel).forEach(hint);

    const chat = document.getElementById('chat');
    if (chat) {
        chat.querySelectorAll('.mes_text img').forEach(hint);
        ctx.observe(chat, (records) => {
            for (const r of records) r.addedNodes.forEach(hintTree);
        }, { childList: true, subtree: true });
    }
}

export async function disable() {
    // Templates are restored; already-built rows keep the harmless hint until they are rebuilt.
    for (const sel of TEMPLATE_IMAGES) document.querySelectorAll(sel).forEach(unhint);
    touched = new Set();
}
