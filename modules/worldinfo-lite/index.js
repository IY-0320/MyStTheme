// World info editor, lighter.
//
// style.css: entries outside the visible part of the editor are not drawn.
//
// Option "autocompleteScroll": on every scroll of the world info panel,
// SillyTavern goes through the "group" and "automation ID" fields of every
// open entry and closes their autocomplete menu one by one. A menu closes by
// itself when its field loses focus, so only the focused field can have one
// open. SillyTavern's scroll handler is swapped for one that closes just
// that field's menu. The handler is recognised by what it does; if it cannot
// be found (SillyTavern changed), nothing is swapped. Switching the module
// off puts SillyTavern's handler back.
// This reads jQuery's handler list ($._data), which is not a public API
// (allowed by the user for this feature).

const PANEL = 'WorldInfo';
const FIELDS = '.world_entry input[name="group"], .world_entry input[name="automationId"]';

/** @type {null | { ctx: any, panel: HTMLElement | null, original: Function | null }} */
let s = null;

function findHandler(panel) {
    const events = $._data?.(panel, 'events');
    const list = events?.scroll ?? [];
    return list.find((h) => {
        const src = String(h.handler);
        return src.includes('autocomplete') && src.includes('automationId') && src.includes('close');
    })?.handler ?? null;
}

function closeFocusedMenu() {
    const el = document.activeElement;
    if (!(el instanceof HTMLInputElement) || !el.matches(FIELDS)) return;
    const $el = $(el);
    if ($el.autocomplete('instance') !== undefined) $el.autocomplete('close');
}

function swap() {
    if (!s || s.original || !s.ctx.options.autocompleteScroll) return;
    const panel = document.getElementById(PANEL);
    if (!panel) return;
    const handler = findHandler(panel);
    if (!handler) return;
    $(panel).off('scroll', handler);
    $(panel).on('scroll', closeFocusedMenu);
    s.panel = panel;
    s.original = handler;
    s.ctx.log.info('world info scroll handler swapped for the light one');
}

function restore() {
    if (!s?.original || !s.panel) return;
    $(s.panel).off('scroll', closeFocusedMenu);
    $(s.panel).on('scroll', s.original);
    s.original = null;
}

export async function enable(ctx) {
    s = { ctx, panel: null, original: null };
    swap();
    // SillyTavern sets its handler up while starting; try again once it is ready.
    ctx.on(ctx.st().eventTypes.APP_READY, swap);
    ctx.cleanup(restore);
}

export async function disable() {
    restore();
    s = null;
}

export function onOptionChange(ctx) {
    if (!s) return;
    if (ctx.options.autocompleteScroll) swap();
    else restore();
}
