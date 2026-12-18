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
html:not(.mst-dream) :is(#top-bar, #send_form, .drawer-content, #left-nav-panel, #right-nav-panel, .popup, #character_popup, #dialogue_popup, .mes, #chat) {
    -webkit-backdrop-filter: none !important;
    backdrop-filter: none !important;
}
html:not(.mst-dream) :is(#chat .mes, .menu_button, .drawer-content, .list-group-item, #send_form) {
    box-shadow: none !important;
}
html:not(.mst-dream) :is(#chat .mes_text, .menu_button, .drawer-content) {
    text-shadow: none !important;
}
:is(.drawer-content, .menu_button, .list-group-item, .inline-drawer-content, #chat .mes) {
    transition-duration: 0.12s !important;
}`,
    scroll: `
:is(#chat, .completion_prompt_manager_list, .drawer-content, .popup-content, .scrollableInner, #rm_print_characters_block, .inline-drawer-content) {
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
    :is(button, .menu_button, .interactable, .drawer-icon, .mes_button, .swipe_left, .swipe_right, #send_textarea, input, select, label, a) {
        touch-action: manipulation;
    }
    * {
        -webkit-tap-highlight-color: transparent;
    }
    html, body {
        overscroll-behavior-y: none;
    }
    :is(.menu_button, .mes_button, .list-group-item):hover {
        transition: none !important;
    }
}`,
    render: `
@media (max-width: 1000px) and (hover: none) and (pointer: coarse) {
    :is(#chat .mes, .menu_button, .list-group-item, .mes_button) {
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
        s.ctx.data().saved = s.saved;
        s.ctx.saveData();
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
