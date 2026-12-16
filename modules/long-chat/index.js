// Long chat, lighter.
//
// 1. Far messages are skipped by the browser (content-visibility: auto).
//    - Only messages away from the screen get it. Messages near the screen, the
//      last few, and messages being edited are always rendered normally, so menus
//      and tooltips are never clipped by paint containment.
//    - A message is measured while it is still rendered, right before it starts
//      being skipped, and that height is kept as its placeholder size, so the
//      scrollbar does not jump. Never-measured messages are never skipped.
//    - "Near" comes from an IntersectionObserver on #chat, not from scroll events.
// 2. Long messages are collapsed with a button to expand them.
//    - Measured once, when the message first comes near the screen.
//    - The newest message is never collapsed (it is the one being read / generated).
//    - When a message above the viewport collapses, the scroll position is corrected.
// 3. SillyTavern's "messages to load" can be capped (power_user.chat_truncation).
//    The original value is kept and restored when the module is switched off.

const NATIVE_ANCHOR = typeof CSS !== 'undefined' && CSS.supports?.('overflow-anchor', 'auto');
const SKIP = 'mst-lc-skip';
const COLLAPSED = 'mst-lc-collapsed';
const TOGGLE = 'mst-lc-toggle';
const COLLAPSE_SLACK_PX = 120; // do not collapse messages only slightly over the limit

/** @type {null | {
 *   ctx: any, chat: HTMLElement, io: IntersectionObserver,
 *   near: Set<Element>, checked: WeakSet<Element>, expanded: Set<string>, frame: number,
 * }} */
let s = null;

const isMes = (el) => el instanceof HTMLElement && el.classList.contains('mes');
const isEditing = (mes) => mes.querySelector('.edit_textarea') !== null;

function messages() {
    return Array.from(s.chat.children).filter(isMes);
}

function schedule() {
    if (!s || s.frame) return;
    s.frame = requestAnimationFrame(() => {
        if (!s) return;
        s.frame = 0;
        update();
    });
}

function lastMesId() {
    const { chat } = s.ctx.st();
    return String(chat.length - 1);
}

/** One pass: decide skip / collapse for every message, reading first, then writing. */
function update() {
    const { tail, buffer, collapsePx } = s.ctx.options;
    const list = messages();
    const n = list.length;

    // Which indexes must stay rendered
    const keep = new Uint8Array(n);
    for (let i = Math.max(0, n - tail); i < n; i++) keep[i] = 1;
    list.forEach((mes, i) => {
        if (!s.near.has(mes)) return;
        for (let j = Math.max(0, i - buffer); j <= Math.min(n - 1, i + buffer); j++) keep[j] = 1;
    });

    // --- reads
    const toSkip = [];
    const toUnskip = [];
    const toCollapse = [];
    const chatTop = s.chat.getBoundingClientRect().top;
    const newest = lastMesId();

    list.forEach((mes, i) => {
        const skipped = mes.classList.contains(SKIP);
        const mustRender = keep[i] === 1 || isEditing(mes);
        if (mustRender && skipped) toUnskip.push(mes);
        else if (!mustRender && !skipped) toSkip.push({ mes, h: mes.offsetHeight });

        if (collapsePx > 0 && s.near.has(mes) && !s.checked.has(mes) && !skipped) {
            const id = mes.getAttribute('mesid');
            if (id === newest || isEditing(mes)) return;
            const text = mes.querySelector('.mes_text');
            if (!text) return;
            s.checked.add(mes);
            if (s.expanded.has(id)) return;
            if (text.scrollHeight > collapsePx + COLLAPSE_SLACK_PX) {
                const rect = mes.getBoundingClientRect();
                toCollapse.push({ mes, text, above: rect.top < chatTop, before: rect.height });
            }
        }
    });

    // --- writes
    for (const mes of toUnskip) mes.classList.remove(SKIP);
    for (const { mes, h } of toSkip) {
        if (h > 0) {
            mes.style.containIntrinsicSize = `auto ${h}px`;
            mes.classList.add(SKIP);
        }
    }
    for (const { mes, text } of toCollapse) collapse(mes, text);

    // Keep the view still when something above it got shorter.
    // Browsers with scroll anchoring (Chrome, Android, Firefox) already do this;
    // doing it again there jumps the view. Safari has no scroll anchoring.
    if (NATIVE_ANCHOR) return;
    let shift = 0;
    for (const { mes, above, before } of toCollapse) {
        if (above) shift += before - mes.getBoundingClientRect().height;
    }
    if (shift > 0) s.chat.scrollTop -= shift;
}

function toggleButton(mes, text) {
    let btn = mes.querySelector(`:scope .${TOGGLE}`);
    if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `${TOGGLE} menu_button`;
        text.after(btn);
    }
    return btn;
}

function collapse(mes, text) {
    mes.classList.add(COLLAPSED);
    mes.style.setProperty('--mst-lc-max', `${s.ctx.options.collapsePx}px`);
    const btn = toggleButton(mes, text);
    btn.textContent = '펼치기';
    btn.setAttribute('aria-expanded', 'false');
}

function expand(mes) {
    mes.classList.remove(COLLAPSED);
    const btn = mes.querySelector(`:scope .${TOGGLE}`);
    if (btn) {
        btn.textContent = '접기';
        btn.setAttribute('aria-expanded', 'true');
    }
}

function onToggleClick(event) {
    const btn = event.target instanceof Element ? event.target.closest(`.${TOGGLE}`) : null;
    if (!btn || !s) return;
    event.preventDefault();
    event.stopPropagation();
    const mes = btn.closest('.mes');
    const text = mes?.querySelector('.mes_text');
    if (!mes || !text) return;
    const id = mes.getAttribute('mesid');
    if (mes.classList.contains(COLLAPSED)) {
        s.expanded.add(id);
        expand(mes);
    } else {
        s.expanded.delete(id);
        collapse(mes, text);
        // Bring the start of the message back into view if it scrolled away.
        const top = mes.getBoundingClientRect().top - s.chat.getBoundingClientRect().top;
        if (top < 0) s.chat.scrollTop += top;
    }
}

/** Forget collapse state of one message so it is measured again (after edit / swipe / translation). */
function reset(mes) {
    if (!mes) return;
    s.checked.delete(mes);
    mes.classList.remove(COLLAPSED);
    mes.querySelector(`:scope .${TOGGLE}`)?.remove();
}

function resetById(id) {
    if (!s) return;
    reset(s.chat.querySelector(`.mes[mesid="${CSS.escape(String(id))}"]`));
    schedule();
}

function cleanMessage(mes) {
    mes.classList.remove(SKIP, COLLAPSED);
    mes.style.removeProperty('contain-intrinsic-size');
    mes.style.removeProperty('--mst-lc-max');
    mes.querySelector(`:scope .${TOGGLE}`)?.remove();
}

function observeAll() {
    s.io.disconnect();
    s.near.clear();
    for (const mes of messages()) s.io.observe(mes);
    schedule();
}

// --- "messages to load" cap

function syncTruncationUi(value) {
    const input = document.getElementById('chat_truncation');
    const counter = document.getElementById('chat_truncation_counter');
    if (input) input.value = String(value);
    if (counter) counter.value = String(value);
}

function applyLoadCount(ctx) {
    const pu = ctx.st().powerUserSettings;
    const n = ctx.options.loadCount;
    if (!pu || typeof pu.chat_truncation !== 'number') return;
    if (n > 0) {
        if (ctx.options.savedTruncation === undefined || ctx.options.savedTruncation === null) {
            ctx.setOption('savedTruncation', pu.chat_truncation);
        }
        if (pu.chat_truncation === 0 || pu.chat_truncation > n) {
            pu.chat_truncation = n;
            syncTruncationUi(n);
            ctx.st().saveSettingsDebounced();
        }
    } else {
        restoreLoadCount(ctx);
    }
}

function restoreLoadCount(ctx) {
    const saved = ctx.options.savedTruncation;
    if (typeof saved !== 'number') return;
    const pu = ctx.st().powerUserSettings;
    if (pu && typeof pu.chat_truncation === 'number') {
        pu.chat_truncation = saved;
        syncTruncationUi(saved);
        ctx.st().saveSettingsDebounced();
    }
    ctx.setOption('savedTruncation', null);
}

// --- lifecycle

export async function enable(ctx) {
    const chat = document.getElementById('chat');
    if (!chat) throw new Error('#chat not found');

    s = {
        ctx,
        chat,
        io: new IntersectionObserver((entries) => {
            if (!s) return;
            for (const e of entries) {
                if (e.isIntersecting) s.near.add(e.target);
                else s.near.delete(e.target);
            }
            schedule();
        }, { root: chat, rootMargin: '50% 0px 50% 0px' }),
        near: new Set(),
        checked: new WeakSet(),
        expanded: new Set(),
        frame: 0,
    };
    ctx.cleanup(() => s?.io.disconnect());
    ctx.rootClass('mst-lc');

    applyLoadCount(ctx);

    // Messages added / removed (new reply, "show more", chat switch).
    ctx.observe(chat, (records) => {
        if (!s) return;
        let changed = false;
        for (const r of records) {
            for (const node of r.addedNodes) {
                if (isMes(node)) {
                    s.io.observe(node);
                    changed = true;
                }
            }
            for (const node of r.removedNodes) {
                if (isMes(node)) {
                    s.io.unobserve(node);
                    s.near.delete(node);
                    changed = true;
                }
            }
        }
        if (changed) schedule();
    }, { childList: true });

    const { eventTypes } = ctx.st();
    ctx.on(eventTypes.CHAT_CHANGED, () => {
        s.expanded.clear();
        observeAll();
    });
    for (const type of [eventTypes.MESSAGE_EDITED, eventTypes.MESSAGE_UPDATED, eventTypes.MESSAGE_SWIPED]) {
        ctx.on(type, (id) => resetById(id));
    }
    // A finished reply is no longer the newest once the next one arrives: let it be measured.
    ctx.on(eventTypes.CHARACTER_MESSAGE_RENDERED, () => schedule());
    ctx.on(eventTypes.USER_MESSAGE_RENDERED, () => schedule());
    // Editing starts / ends without an event: re-check on clicks inside the chat.
    ctx.listen(chat, 'click', (e) => {
        onToggleClick(e);
        schedule();
    }, true);

    observeAll();
}

export async function disable(ctx) {
    if (s?.frame) cancelAnimationFrame(s.frame);
    if (s) for (const mes of messages()) cleanMessage(mes);
    restoreLoadCount(ctx);
    s = null;
}

export function onOptionChange(ctx, key) {
    if (!s) return;
    if (key === 'loadCount') {
        applyLoadCount(ctx);
        return;
    }
    if (key === 'collapsePx') {
        for (const mes of messages()) reset(mes);
        s.expanded.clear();
    }
    schedule();
}
