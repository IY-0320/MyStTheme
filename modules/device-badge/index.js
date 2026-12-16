// Test module: a small badge showing the detected device and viewport width.
// Exercises the module lifecycle (enable / option change / disable).
//
// The badge is attached to <html> (not <body>) and its key properties are set
// inline with !important, so a theme that transforms <body> or hides unknown
// elements cannot move or hide it. After drawing it logs where it ended up and
// what covers it, so a missing badge on a phone can be diagnosed from the
// in-app error log.

import { DEVICE_LABELS } from '../../core/device.js';

/** @type {HTMLElement|null} */
let badge = null;

const FORCED = {
    position: 'fixed',
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    'z-index': '2147483647',
    transform: 'none',
    'pointer-events': 'none',
};

function render(ctx) {
    if (!badge) return;
    const { kind, isIPad, isIOS } = ctx.device;
    const platform = isIPad ? ' · iPad' : isIOS ? ' · iOS' : '';
    const width = ctx.options.showWidth ? ` · ${Math.round(window.innerWidth)}px` : '';
    badge.textContent = `MST · ${DEVICE_LABELS[kind]}${platform}${width}`;
    badge.dataset.position = ctx.options.position;
}

function describe(el) {
    if (!el) return 'nothing';
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 3).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${id}${cls}`;
}

/** Log where the badge is and whether something covers it. */
function diagnose(ctx) {
    if (!badge) return;
    const rect = badge.getBoundingClientRect();
    const style = getComputedStyle(badge);
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    // elementFromPoint skips pointer-events:none elements, so allow hits for a moment.
    badge.style.setProperty('pointer-events', 'auto', 'important');
    const top = document.elementFromPoint(cx, cy);
    badge.style.setProperty('pointer-events', 'none', 'important');
    const covered = top && top !== badge && !badge.contains(top);
    const inView = rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0 && rect.left < innerWidth && rect.top < innerHeight;
    const text = `badge ${Math.round(rect.left)},${Math.round(rect.top)} ${Math.round(rect.width)}x${Math.round(rect.height)}`
        + ` view ${innerWidth}x${innerHeight} display=${style.display} visibility=${style.visibility} opacity=${style.opacity}`
        + ` inView=${inView} top=${covered ? describe(top) : 'badge'}`;
    if (!inView || covered || style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) {
        ctx.log.warn(`Badge may not be visible: ${text}`);
    } else {
        ctx.log.info(text);
    }
}

export async function enable(ctx) {
    badge = document.createElement('div');
    badge.className = 'mst-device-badge';
    badge.setAttribute('aria-hidden', 'true');
    for (const [prop, value] of Object.entries(FORCED)) badge.style.setProperty(prop, value, 'important');
    document.documentElement.appendChild(badge);
    ctx.cleanup(() => {
        badge?.remove();
        badge = null;
    });

    render(ctx);
    ctx.listen(window, 'resize', () => render(ctx), { passive: true });
    // Check after styles and layout have settled.
    ctx.timeout(() => diagnose(ctx), 1500);
}

export async function disable() {
    // Everything was registered through ctx; nothing else to undo.
}

export function onOptionChange(ctx) {
    render(ctx);
    ctx.timeout(() => diagnose(ctx), 300);
}
