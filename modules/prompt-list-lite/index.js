// Prompt list (chat completion prompt manager), lighter and easier to use.
//
// style.css: rows outside the visible part of the list are not drawn.
//
// The parts below need SillyTavern's prompt manager object, which is not in
// getContext(): it comes from scripts/openai.js (internal file, allowed by
// the user for this module). Each part is an option.
//
// lazyRender  SillyTavern rebuilds the prompt list (and first builds a whole
//             test prompt to count tokens) every time a chat opens, a reply
//             arrives, a message is edited ... even when the list is closed.
//             While the panel holding the list is closed, only "needs
//             redrawing" is noted; the list is drawn once when it opens.
//             The real prompt sent to the AI is built separately, unchanged.
// lazyDrag    "Drag to reorder" (jQuery UI sortable) is attached on every
//             rebuild and measures every row. It is attached only when the
//             list is actually pressed.
// quickToggle Switching a prompt on/off rebuilds the whole list at once.
//             Only that row is updated; the list (token counts) is redrawn
//             once, a moment after the last switch.
// dragLine    While dragging, the other rows do not slide around: only a thin
//             line shows where the row will land.
// fastPreset  After a preset change SillyTavern waits one second before
//             drawing the new list. It is drawn on the next frame instead
//             (once, however many times it is asked during the change).
// rowDrag     Phones/tablets: hold anywhere on a row (not on its buttons) to
//             drag it. Moving the finger before the hold ends scrolls as usual.

import { internal, expectFunctions } from '../../core/internal.js';

const LIST_ID = 'completion_prompt_manager_list';
const ROW = 'li.completion_prompt_manager_prompt';
const DISABLED = 'completion_prompt_manager_prompt_disabled';
const HOLD_MS = 450;
const MOVE_CANCEL_PX = 10;
const TOGGLE_RENDER_MS = 1200;

/** @type {null | {
 *   ctx: any, openai: any, pm: any,
 *   dirty: null | boolean, origRender: Function | null, origDrag: Function | null,
 *   dragWanted: boolean, toggleTimer: number, touch: any,
 * }} */
let s = null;

const list = () => document.getElementById(LIST_ID);
const pmNow = () => s?.openai?.promptManager ?? null;

/** Is the prompt list on screen now? Checked on the list itself, not on the drawer's open class:
 *  some layouts (e.g. side panel extensions) show the panel without SillyTavern's openDrawer class,
 *  and then the list waited forever and its token counts never came (user 2026-12-20). */
function panelOpen() {
    const el = list() || document.getElementById('completion_prompt_manager');
    if (!el || !el.isConnected) return false;
    if (typeof el.checkVisibility === 'function') return el.checkVisibility({ visibilityProperty: true });
    return el.getClientRects().length > 0;
}

// --- lazy render

function flushRender() {
    if (!s || s.dirty === null || !s.origRender) return;
    const full = s.dirty;
    s.dirty = null;
    s.ctx.log.info('prompt list opened: drawing it now');
    s.origRender.call(s.pm, full);
}

function makeRender(original) {
    s.origRender = original;
    return function (afterTryGenerate = true) {
        if (!s?.ctx.options.lazyRender || panelOpen()) return original.call(this, afterTryGenerate);
        // Remember the strongest request: a full redraw (with token count) wins.
        s.dirty = s.dirty === true || afterTryGenerate !== false;
        return undefined;
    };
}

function makeRenderDebounced(original) {
    return function (...args) {
        if (s?.ctx.options.lazyRender && !panelOpen()) {
            s.dirty = true;
            return undefined;
        }
        if (s?.presetChanging && s.ctx.options.fastPreset !== false) {
            // Draw once on the next frame instead of a second later.
            if (!s.fastFrame) {
                const pm = this;
                s.fastFrame = requestAnimationFrame(() => {
                    if (!s) return;
                    s.fastFrame = 0;
                    pm.render();
                });
            }
            return undefined;
        }
        return original.apply(this, args);
    };
}

// --- lazy drag + drag line

function decorateSortable() {
    const el = list();
    if (!el || !s?.ctx.options.dragLine) return;
    const $el = $(el);
    if (!$el.sortable('instance')) return;
    $el.sortable('option', { placeholder: 'mst-pm-drop', forcePlaceholderSize: false });
}

function attachDrag() {
    const el = list();
    if (!s || !el || !s.origDrag) return;
    if (!$(el).sortable('instance')) {
        s.origDrag.call(s.pm);
    }
    s.dragWanted = false;
    decorateSortable();
}

function makeDraggable(original) {
    s.origDrag = original;
    return function () {
        if (!s?.ctx.options.lazyDrag) {
            const r = original.call(this);
            decorateSortable();
            return r;
        }
        const el = list();
        // Same list element already has it: jQuery UI refreshes the rows itself when a drag starts.
        if (el && $(el).sortable('instance')) {
            decorateSortable();
            return undefined;
        }
        s.dragWanted = true;
        return undefined;
    };
}

function onPressForDrag(event) {
    if (!s?.dragWanted) return;
    const el = list();
    if (el && event.target instanceof Node && el.contains(event.target)) attachDrag();
}

// --- quick toggle

function onToggleClick(event) {
    if (!s?.ctx.options.quickToggle) return;
    const btn = event.target instanceof Element ? event.target.closest('.prompt-manager-toggle-action') : null;
    const row = btn?.closest(ROW);
    if (!row || !list()?.contains(row)) return;
    const pm = pmNow();
    const id = row.dataset.pmIdentifier;
    const entry = pm?.getPromptOrderEntry?.(pm.activeCharacter, id);
    if (!entry) return; // leave it to SillyTavern

    event.stopPropagation();
    event.preventDefault();
    entry.enabled = !entry.enabled;
    const counts = pm.tokenHandler?.getCounts?.();
    if (counts) counts[id] = null;
    row.classList.toggle(DISABLED, !entry.enabled);
    btn.classList.toggle('fa-toggle-on', entry.enabled);
    btn.classList.toggle('fa-toggle-off', !entry.enabled);
    Promise.resolve(pm.saveServiceSettings()).catch((err) => s?.ctx.log.error(`could not save prompt switch: ${err.message}`));

    clearTimeout(s.toggleTimer);
    s.toggleTimer = setTimeout(() => {
        // Token counts and totals catch up once, after the last switch.
        pmNow()?.render?.();
    }, TOGGLE_RENDER_MS);
}

// --- hold-to-drag on touch screens

function endTouch(cancelled) {
    const t = s?.touch;
    if (!t) return;
    s.touch = null;
    clearTimeout(t.timer);
    document.removeEventListener('touchmove', onTouchMove, { capture: true });
    document.removeEventListener('touchend', onTouchEnd, { capture: true });
    document.removeEventListener('touchcancel', onTouchCancel, { capture: true });
    t.row.classList.remove('mst-pm-holding');
    if (t.active) {
        const last = t.last;
        document.dispatchEvent(mouse('mouseup', last.clientX, last.clientY));
        const $el = $(list());
        if ($el.sortable('instance')) $el.sortable('option', 'delay', t.delay);
        if (cancelled) $el.sortable('cancel');
    }
}

function mouse(type, x, y) {
    return new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'mouseup' ? 0 : 1, view: window });
}

function activate() {
    const t = s?.touch;
    if (!t) return;
    attachDrag();
    const $el = $(list());
    if (!$el.sortable('instance')) return endTouch(true);
    const handle = t.row.querySelector('.drag-handle') ?? t.row;
    t.delay = $el.sortable('option', 'delay');
    $el.sortable('option', 'delay', 0);
    t.active = true;
    t.row.classList.add('mst-pm-holding');
    navigator.vibrate?.(15);
    // jQuery UI listens to mouse events; start a drag from the row's own handle.
    handle.dispatchEvent(mouse('mousedown', t.last.clientX, t.last.clientY));
}

function onTouchMove(event) {
    const t = s?.touch;
    if (!t) return;
    const p = event.touches[0];
    if (!p) return;
    t.last = p;
    if (!t.active) {
        if (Math.hypot(p.clientX - t.x, p.clientY - t.y) > MOVE_CANCEL_PX) endTouch(false); // a scroll
        return;
    }
    event.preventDefault(); // dragging: do not scroll
    document.dispatchEvent(mouse('mousemove', p.clientX, p.clientY));
}

function onTouchEnd(event) {
    // After a hold, the finger lifting must not count as a tap (it would open the prompt).
    if (s?.touch?.active && event.cancelable) event.preventDefault();
    endTouch(false);
}

function onTouchCancel() {
    endTouch(true);
}

function onTouchStart(event) {
    if (!s?.ctx.options.rowDrag || !s.ctx.device.touch || event.touches.length !== 1) return;
    const row = event.target instanceof Element ? event.target.closest(ROW) : null;
    if (!row || !list()?.contains(row)) return;
    // Buttons and the existing handle keep their own behaviour.
    // (The prompt name is a tap-to-inspect link; holding it is fine, a hold is not a tap.)
    if (event.target.closest('.prompt_manager_prompt_controls, .drag-handle, button, input, select, textarea')) return;
    if (!row.matches('.completion_prompt_manager_prompt_draggable')) return;
    // Only where SillyTavern limits dragging to the handle (phones). Elsewhere the whole row drags already.
    const $el = $(list());
    if ($el.sortable('instance') && !$el.sortable('option', 'handle')) return;
    endTouch(true);
    const p = event.touches[0];
    s.touch = { row, x: p.clientX, y: p.clientY, last: p, active: false, delay: 0, timer: 0 };
    s.touch.timer = setTimeout(activate, HOLD_MS);
    document.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    document.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
    document.addEventListener('touchcancel', onTouchCancel, { capture: true });
}

// --- lifecycle

async function hook(ctx) {
    const pm = pmNow();
    if (!pm || s.pm === pm) return;
    expectFunctions(pm, ['render', 'renderDebounced', 'makeDraggable', 'getPromptOrderEntry', 'saveServiceSettings'], 'prompt manager');
    s.pm = pm;
    ctx.wrap(pm, 'render', makeRender, 'promptManager.render');
    ctx.wrap(pm, 'renderDebounced', makeRenderDebounced, 'promptManager.renderDebounced');
    ctx.wrap(pm, 'makeDraggable', makeDraggable, 'promptManager.makeDraggable');
    decorateSortable();
}

export async function enable(ctx) {
    const openai = await internal('scripts/openai.js');
    s = { ctx, openai, pm: null, dirty: null, origRender: null, origDrag: null, dragWanted: false, toggleTimer: 0, touch: null, presetChanging: false, fastFrame: 0 };
    ctx.rootClass('mst-pm');

    // The prompt manager is made while SillyTavern starts.
    const tryHook = () => hook(ctx).catch((err) => ctx.log.error(err.message));
    await tryHook();
    ctx.on(ctx.st().eventTypes.APP_READY, tryHook);
    ctx.on(ctx.st().eventTypes.SETTINGS_LOADED ?? 'settings_loaded', tryHook);

    // A preset change is under way between these two events.
    const ev = ctx.st().eventTypes;
    if (ev.OAI_PRESET_CHANGED_BEFORE) ctx.on(ev.OAI_PRESET_CHANGED_BEFORE, () => { if (s) s.presetChanging = true; });
    if (ev.OAI_PRESET_CHANGED_AFTER) ctx.on(ev.OAI_PRESET_CHANGED_AFTER, () => { setTimeout(() => { if (s) s.presetChanging = false; }, 0); });

    // Draw the deferred list when it comes on screen, wherever its panel is shown.
    const panel = document.getElementById('left-nav-panel');
    if (panel) ctx.observe(panel, () => { if (panelOpen()) flushRender(); }, { attributes: true, attributeFilter: ['class'] });
    const box = document.getElementById('completion_prompt_manager');
    if (box && typeof IntersectionObserver === 'function') {
        const seen = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) flushRender(); });
        seen.observe(box);
        ctx.cleanup(() => seen.disconnect());
    }

    ctx.listen(document, 'mousedown', onPressForDrag, true);
    ctx.listen(document, 'touchstart', onPressForDrag, { capture: true, passive: true });
    ctx.listen(document, 'touchstart', onTouchStart, { capture: true, passive: true });
    ctx.listen(window, 'click', onToggleClick, true);
    ctx.cleanup(() => {
        clearTimeout(s?.toggleTimer);
        if (s?.fastFrame) cancelAnimationFrame(s.fastFrame);
        endTouch(true);
    });
}

export async function disable() {
    // Leave the list in a normal state: draw anything that was put off, attach drag.
    if (s) {
        const pending = s.dirty;
        const drag = s.dragWanted;
        if (pending !== null && s.origRender) s.origRender.call(s.pm, pending);
        if (drag) attachDrag();
        const el = list();
        if (el && $(el).sortable('instance')) $(el).sortable('option', { placeholder: false, forcePlaceholderSize: false });
    }
    s = null;
}

export function onOptionChange(ctx, key) {
    if (!s) return;
    if (key === 'lazyRender' && !ctx.options.lazyRender) flushRender();
    if (key === 'lazyDrag' && !ctx.options.lazyDrag && s.dragWanted) attachDrag();
    if (key === 'dragLine') {
        const el = list();
        if (el && $(el).sortable('instance')) {
            if (ctx.options.dragLine) decorateSortable();
            else $(el).sortable('option', { placeholder: false, forcePlaceholderSize: false });
        }
    }
}
