// Lighter screen for phones and tablets: six small switches that used to come from Performance Optimizer.
//
//  effects   no blur behind windows, lighter shadows and text glows on parts that repaint a lot, short transitions
//            (skipped where the MST dream theme draws its own look: it already has no blur, and its glows are on purpose)
//  settings  SillyTavern's own "fast UI" on and blur strength 0 (the old values come back when this is turned off)
//  scroll    a list that reaches its end does not drag the page behind it (overscroll containment)
//  layout    the background and windows keep the height measured at start, so the keyboard does not make them
//            recompute (re-measured only when the screen turns or changes width)
//  touch     no 300 ms tap wait, no double-tap zoom on buttons and the input, no grey tap flash, no pull-to-refresh
//  render    near-instant transitions on bubbles and buttons while touching
//
// Everything is one <style> plus a height variable; turning the module or a switch off removes it.

const STYLE_ID = 'mst-light-ui';

const CSS = {
    effects: `
html:not(.mst-dream) #top-bar,
html:not(.mst-dream) #send_form,
html:not(.mst-dream) :where(.drawer-content):not(#mst-x),
html:not(.mst-dream) #left-nav-panel,
html:not(.mst-dream) #right-nav-panel,
html:not(.mst-dream) :where(.popup):not(#mst-x),
html:not(.mst-dream) #character_popup,
html:not(.mst-dream) #dialogue_popup,
html:not(.mst-dream) :where(.mes):not(#mst-x),
html:not(.mst-dream) #chat {
    -webkit-backdrop-filter: none !important;
    backdrop-filter: none !important;
}
html:not(.mst-dream) :where(#chat .mes):not(#mst-x):not(.mst-x),
html:not(.mst-dream) :where(.menu_button):not(#mst-x):not(.mst-x),
html:not(.mst-dream) :where(.drawer-content):not(#mst-x):not(.mst-x),
html:not(.mst-dream) :where(.list-group-item):not(#mst-x):not(.mst-x),
html:not(.mst-dream) :where(#send_form):not(#mst-x):not(.mst-x) {
    box-shadow: none !important;
}
html:not(.mst-dream) :where(#chat .mes_text):not(#mst-x):not(.mst-x),
html:not(.mst-dream) :where(.menu_button):not(#mst-x):not(.mst-x),
html:not(.mst-dream) :where(.drawer-content):not(#mst-x):not(.mst-x) {
    text-shadow: none !important;
}
:where(.drawer-content):not(#mst-x):not(.mst-x),
:where(.menu_button):not(#mst-x):not(.mst-x),
:where(.list-group-item):not(#mst-x):not(.mst-x),
:where(.inline-drawer-content):not(#mst-x):not(.mst-x),
:where(#chat .mes):not(#mst-x):not(.mst-x) {
    transition-duration: 0.12s !important;
}`,
    scroll: `
#chat,
:where(.completion_prompt_manager_list):not(#mst-x),
:where(.drawer-content):not(#mst-x),
:where(.popup-content):not(#mst-x),
:where(.scrollableInner):not(#mst-x),
#rm_print_characters_block,
:where(.inline-drawer-content):not(#mst-x) {
    overscroll-behavior: contain;
}`,
    layout: `
@media (max-width: 1000px) {
    html:not(.mst-dream) #bg1, html:not(.mst-dream) #bg_custom {
        height: var(--mst-stable-h, 100dvh) !important;
    }
    html:not(.mst-dream) body:not(.PWA) #sheld {
        height: calc(var(--mst-stable-h, 100dvh) - 36px);
    }
    .drawer-content {
        max-height: calc(var(--mst-stable-h, 100dvh) - 45px);
    }
}`,
    touch: `
@media (pointer: coarse) {
    :where(button):not(#mst-x),
:where(.menu_button):not(#mst-x),
:where(.interactable):not(#mst-x),
:where(.drawer-icon):not(#mst-x),
:where(.mes_button):not(#mst-x),
:where(.swipe_left):not(#mst-x),
:where(.swipe_right):not(#mst-x),
#send_textarea,
:where(input):not(#mst-x),
:where(select):not(#mst-x),
:where(label):not(#mst-x),
:where(a):not(#mst-x) {
        touch-action: manipulation;
    }
    * {
        -webkit-tap-highlight-color: transparent;
    }
    html, body {
        overscroll-behavior-y: none;
    }
    .menu_button:hover,
.mes_button:hover,
.list-group-item:hover {
        transition: none !important;
    }
}`,
    render: `
@media (max-width: 1000px) and (hover: none) and (pointer: coarse) {
    :where(#chat .mes):not(#mst-x):not(.mst-x),
:where(.menu_button):not(#mst-x):not(.mst-x),
:where(.list-group-item):not(#mst-x):not(.mst-x),
:where(.mes_button):not(#mst-x):not(.mst-x) {
        transition-duration: 0.01s !important;
    }
}`,
};

/** @type {null | { ctx: any, style: HTMLStyleElement, width: number, saved: null | { fast: boolean, blur: number } }} */
let s = null;

function measure() {
    const h = Math.max(window.innerHeight, window.visualViewport?.height ?? 0);
    document.documentElement.style.setProperty('--mst-stable-h', `${Math.round(h)}px`);
    if (s) s.width = window.innerWidth;
}

function build() {
    const o = s.ctx.options;
    s.style.textContent = Object.keys(CSS).filter((k) => o[k] !== false).map((k) => CSS[k]).join('\n');
}

/** SillyTavern's own fast UI + no blur; its controls are set and its own handlers do the rest. */
function applySettings(on) {
    const fast = document.getElementById('fast_ui_mode');
    const blur = document.getElementById('blur_strength');
    const pu = s.ctx.st().powerUserSettings;
    if (!fast || !blur || !pu) return;
    if (on) {
        if (!s.saved) s.saved = { fast: !!pu.fast_ui_mode, blur: Number(pu.blur_strength) || 0 };
        if (!pu.fast_ui_mode) { fast.checked = true; fast.dispatchEvent(new Event('change', { bubbles: true })); }
        if (Number(pu.blur_strength) !== 0) { blur.value = '0'; blur.dispatchEvent(new Event('input', { bubbles: true })); }
        // SillyTavern saves by itself when its controls change; this is only for the values to go back to
        const known = !!s.ctx.data().saved;
        s.ctx.data().saved = s.saved;
        if (!known) s.ctx.saveData();
    } else {
        const old = s.saved ?? s.ctx.data().saved;
        if (!old) return;
        if (!!pu.fast_ui_mode !== old.fast) { fast.checked = old.fast; fast.dispatchEvent(new Event('change', { bubbles: true })); }
        if (Number(pu.blur_strength) !== old.blur) { blur.value = String(old.blur); blur.dispatchEvent(new Event('input', { bubbles: true })); }
        s.saved = null;
        delete s.ctx.data().saved;
        s.ctx.saveData();
    }
}

export async function enable(ctx) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
    s = { ctx, style, width: 0, saved: ctx.data().saved ?? null };
    ctx.cleanup(() => style.remove());
    ctx.cleanup(() => document.documentElement.style.removeProperty('--mst-stable-h'));
    measure();
    build();
    // the keyboard changes the height only; a turn or a split screen changes the width
    ctx.listen(window, 'resize', () => { if (window.innerWidth !== s?.width) measure(); }, { passive: true });
    ctx.listen(window, 'orientationchange', () => setTimeout(measure, 400), { passive: true });
    if (ctx.options.settings !== false) applySettings(true);
}

export async function disable() {
    if (s) applySettings(false);
    s = null;
}

export function onOptionChange(_ctx, key) {
    if (!s) return;
    build();
    if (key === 'settings') applySettings(s.ctx.options.settings !== false);
}
