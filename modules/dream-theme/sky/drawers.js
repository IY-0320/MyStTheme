// The new sky corridor: shapes for SillyTavern's own windows.
//
// The common look (full screen, title row, lines, fields) is drawers.css alone. This file adds the approved
// shape on top of a window, the first time that window opens:
//   holder id -> fn(ctx, content)   content = the drawer's .drawer-content
// The shapes of the first half live in drawers-<name>.js, the second half in drawers-2.js (LOOKS_2). They
// only add elements and press SillyTavern's own controls; nothing of its page is moved or replaced.

import { loadSheet } from './shell.js';
import { LOOKS_2 } from './drawers-2.js';

/** Load the window's own sheet and code together, then draw. */
const from = (file, name) => async (ctx, content) => {
    const [m] = await Promise.all([import(`./drawers-${file}.js`), loadSheet(ctx, 'drawers-parts'), loadSheet(ctx, `drawers-${file}`)]);
    return m[name](ctx, content);
};

const LOOKS = {
    'ai-config-button': from('ai', 'dressAi'),
    'sys-settings-button': from('link', 'dressLink'),
    'advanced-formatting-button': from('format', 'dressFormat'),
    'WI-SP-button': from('lore', 'dressLore'),
    'persona-management-button': from('persona', 'dressPersona'),
    'backgrounds-button': from('back', 'dressBack'),
    ...LOOKS_2,
};

export function startDrawerLooks(ctx) {
    let on = true;
    ctx.cleanup(() => { on = false; });
    for (const [id, dress] of Object.entries(LOOKS)) {
        const content = document.querySelector(`#${id} > .drawer-content`);
        if (!content) continue;
        // one class of one element: this costs nothing until the window opens
        let done = false;
        const look = () => {
            if (done || !on || !content.classList.contains('openDrawer')) return;
            done = true;
            watch.disconnect();
            Promise.resolve().then(() => dress(ctx, content)).catch((err) => ctx.log.error(`The shape of #${id} did not load`, err));
        };
        const watch = new MutationObserver(look);
        watch.observe(content, { attributes: true, attributeFilter: ['class'] });
        ctx.cleanup(() => watch.disconnect());
        look();
    }
}
