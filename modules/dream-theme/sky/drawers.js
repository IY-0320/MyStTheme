// The new sky corridor: shapes for SillyTavern's own windows.
//
// The common look (full screen, title row, lines, fields) is drawers.css alone. This file adds the approved
// shape on top of a window, the first time that window opens:
//   holder id -> fn(ctx, content)   content = the drawer's .drawer-content
// The shapes of the first half live in drawers-<name>.js, the second half in drawers-2.js (LOOKS_2). They
// only add elements and press SillyTavern's own controls; nothing of its page is moved or replaced.

import { icon } from './icons.js';
import { loadSheet } from './shell.js';
import { LOOKS_2, startEditors } from './drawers-2.js';

/** Load the window's own sheet and code together, then draw. */
const from = (file, name) => async (ctx, content, isActive) => {
    const [m] = await Promise.all([import(`./drawers-${file}.js`), file === 'ai' && loadSheet(ctx, 'drawers-ai')]);
    if (isActive()) return m[name](ctx, content);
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

// SillyTavern's filled pictures on its buttons, as the thin line icons of the rest of the theme
const LINES = {
    save: 'save', 'floppy-disk': 'save', pencil: 'pen', 'pen-to-square': 'pen', edit: 'pen', 'trash-can': 'bin', trash: 'bin', skull: 'bin',
    'file-import': 'get', download: 'get', 'cloud-arrow-down': 'get', 'file-export': 'out', upload: 'out', 'file-circle-plus': 'plus', plus: 'plus', minus: 'minus',
    recycle: 'back', 'clock-rotate-left': 'back', sync: 'again', 'arrows-rotate': 'again', 'magnifying-glass': 'find', search: 'find',
    clone: 'copy', paste: 'copy', copy: 'copy', globe: 'globe', image: 'img', 'folder-plus': 'folder', folder: 'folder', link: 'fork', 'circle-info': 'info',
    'triangle-exclamation': 'alert', expand: 'expand', maximize: 'expand', compress: 'compress', xmark: 'x', check: 'check', 'power-off': 'power', bolt: 'bolt',
    lock: 'lock', unlock: 'unlock', 'lock-open': 'unlock', key: 'key', 'table-cells-large': 'grid', gear: 'gear', 'arrow-down-9-1': 'sort', 'notes-medical': 'note', crown: 'crown', 'file-lines': 'note', cubes: 'grid',
    'user-plus': 'me', users: 'many', 'users-gear': 'many', star: 'star', eye: 'eye', 'chevron-up': 'up', 'chevron-down': 'down', 'arrow-left': 'l',
};
// a few pictures only these windows need
const MORE = {
    minus: '<path d="M5 12h14"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    compress: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    power: '<path d="M12 3.5v8M7 6.5a7.5 7.5 0 1 0 10 0"/>',
    lock: '<path d="M6 11h12v9H6ZM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
    unlock: '<path d="M6 11h12v9H6ZM8.5 11V7.500a3.5 3.5 0 0 1 6.800-1.200"/>',
    key: '<circle cx="8" cy="15.500" r="4"/><path d="M11 12.500L19.500 4M16 7.500l3 3"/>',
    sort: '<path d="M7 4v16M3.500 16.500L7 20l3.500-3.500M14 6h6.500M14 12h5M14 18h3.500"/>',
    crown: '<path d="M4 18.500L3 7.500l5 4L12 5l4 6.500 5-4-1 11Z"/>',
};

function lineIcons(ctx) {
    const rules = {};
    for (const [fa, name] of Object.entries(LINES)) (rules[name] ??= []).push(fa);
    const pre = 'html.mst-sky :is(#top-settings-holder .drawer-content, #select_chat_popup) .fa-solid';
    const all = Object.keys(LINES).map((fa) => `.fa-${fa}`).join(',');
    ctx.addStyle(`${pre}:is(${all})::before{content:"";display:inline-block;width:1.25em;height:1.25em;min-width:20px;min-height:20px;vertical-align:-.25em;background:currentColor;-webkit-mask:var(--i) center/contain no-repeat;mask:var(--i) center/contain no-repeat}`
        + Object.entries(rules).map(([name, list]) => {
            const inner = MORE[name] ?? icon(name).replace(/^<svg[^>]*>|<\/svg>$/g, '');
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
            return `${pre}:is(${list.map((fa) => `.fa-${fa}`).join(',')}){--i:url("data:image/svg+xml,${encodeURIComponent(svg)}")}`;
        }).join(''));
}

export function startDrawerLooks(ctx) {
    lineIcons(ctx);
    startEditors(ctx);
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
            Promise.resolve().then(() => on && dress(ctx, content, () => on)).catch((err) => ctx.log.error(`The shape of #${id} did not load`, err));
        };
        const watch = new MutationObserver(look);
        watch.observe(content, { attributes: true, attributeFilter: ['class'] });
        ctx.cleanup(() => watch.disconnect());
        look();
    }
}
