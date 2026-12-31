// The new sky corridor: closing a window goes back to the window it was opened from.
//
// The theme's windows and SillyTavern's drawers fill the phone's screen, so without this a closed window
// always left the chat (user 2026-12-31). A window that sends the person somewhere calls leave(back) when it
// is shut and before the next one opens. The step is kept while something covers the screen, and `back` runs
// when nothing does any more. A drawer that opens from another drawer is kept the same way.
//
// Nothing runs on its own: the screen is only looked at after a tap, Escape or a closed dialog, and only
// while there is a step to go back to.

import { inLayer } from '../../drawer-keep/index.js';
import { openDrawer } from '../tools.js';

const LOOK = [80, 330, 700, 1300]; // after a tap: windows open and close with SillyTavern's short animation
const WAIT = 4000; // nothing opened by then: the step is dropped
const NOT = '#toast-container, #mst-tuck-handle, .mst-sb-float, script, style';

const drawerNow = () => [...document.querySelectorAll('#top-settings-holder .openDrawer:not(.pinnedOpen)')].find((el) => el.closest('.drawer')?.id) ?? null;

/** The windows lying over most of the screen now. */
function covers() {
    const found = new Set();
    const drawer = drawerNow();
    if (drawer) found.add(drawer);
    const w = document.documentElement.clientWidth;
    const h = window.visualViewport?.height ?? window.innerHeight;
    const hits = new Map();
    for (const x of [0.2, 0.5, 0.8]) {
        for (const y of [0.2, 0.5, 0.8]) {
            const t = document.elementFromPoint(w * x, h * y);
            if (!t || !inLayer(t) || t.closest(NOT)) continue;
            // SillyTavern keeps its movable windows in one box
            let n = t;
            while (n.parentElement !== document.body && n.parentElement?.id !== 'movingDivs') n = n.parentElement;
            hits.set(n, (hits.get(n) ?? 0) + 1);
        }
    }
    for (const [el, n] of hits) {
        // a dialog's shade counts as the dialog: a small question is not a window
        const box = el.closest('dialog') ? el.getBoundingClientRect() : null;
        if (box ? box.width * box.height > w * h * 0.45 : n >= 5) found.add(el);
    }
    return found;
}

export function startTrail(ctx) {
    /** @type {{ back: () => void, away: boolean, born: number }[]} */
    let steps = [];
    let timers = [];
    let bare = false; // nothing covered the screen at the last look
    let quiet = false; // the drawer that opens now was not opened from another one
    const stop = () => { timers.forEach(clearTimeout); timers = []; };
    const clear = () => { steps = []; stop(); };
    ctx.cleanup(clear);

    /** @param {boolean} [sure] the window is known to be shut: no second look */
    function look(sure = false) {
        const step = steps.at(-1);
        if (!step) return;
        if (!step.away && Date.now() - step.born > WAIT) { steps.pop(); return; }
        if (covers().size) { step.away = true; bare = false; return; }
        if (!step.away) return;
        // between two drawers the screen is bare for a moment
        if (!sure && !bare) { bare = true; return; }
        bare = false;
        steps.pop();
        stop();
        quiet = true; // until the observer below has heard of it
        setTimeout(() => { quiet = false; }, 0);
        try { step.back(); } catch (err) { ctx.log.error('Going back to a window failed', err); }
    }
    function soon() {
        if (!steps.length) return;
        stop();
        bare = false;
        timers = LOOK.map((ms) => setTimeout(look, ms));
    }

    // the person's last tap: which drawer it was in (its ✕ does not count)
    let from = null;
    let fromAt = 0;
    ctx.listen(window, 'click', (e) => {
        const t = e.target;
        if (e.isTrusted && t instanceof Element) {
            const inside = t.closest('#top-settings-holder .drawer-content');
            if (inside || !inLayer(t)) from = t.closest('.mst-dx-b') ? null : inside;
            fromAt = Date.now();
            // the last tool opened no window, and the person went on: what opens now is not its window
            const step = steps.at(-1);
            if (step && !step.away && fromAt - step.born > 350 && !covers().size) steps.pop();
        }
        soon();
    }, true);
    ctx.listen(document, 'close', soon, true); // a dialog that shuts by itself
    ctx.listen(window, 'keydown', (e) => { if (e.key === 'Escape') soon(); }, true);
    const types = ctx.st().eventTypes;
    ctx.on(types.CHAT_CHANGED, clear);
    if (types.GENERATION_STARTED) ctx.on(types.GENERATION_STARTED, () => { if (!steps.at(-1)?.away) clear(); });

    // one drawer opened by a tap inside another: SillyTavern shuts the first a moment before.
    // Two drawers opened one after the other from the top bar are no way back.
    let shut = null;
    let shutAt = 0;
    let open = drawerNow();
    const watch = new MutationObserver(() => {
        const now = drawerNow();
        if (now === open) return;
        if (open) { shut = open; shutAt = Date.now(); }
        if (now && shut && shut !== now && !quiet && Date.now() - shutAt < 600 && shut === from && Date.now() - fromAt < 2500) {
            const id = shut.closest('.drawer')?.id;
            // going to and fro between two drawers is not a longer way back
            const at = steps.findIndex((s) => s.id === now.closest('.drawer')?.id);
            if (at >= 0) steps.length = at;
            else if (id) steps.push({ id, back: () => openDrawer(id), away: true, born: Date.now() });
        }
        if (now) shut = null;
        open = now;
    });
    for (const el of document.querySelectorAll('#top-settings-holder .drawer > .drawer-content')) watch.observe(el, { attributes: true, attributeFilter: ['class'] });
    ctx.cleanup(() => watch.disconnect());

    return {
        clear,
        /** The window shut itself and something else is about to open. */
        leave(back) {
            if (steps.length && !steps.at(-1).away) steps.pop();
            steps.push({ back, away: false, born: Date.now() });
            soon();
        },
        /** A drawer's ✕ was pressed: go back in the same frame, so the chat does not flash in between. */
        closed() {
            look(true);
        },
    };
}
