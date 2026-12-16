// Test module: a small badge showing the detected device and viewport width.
// Exercises the module lifecycle (enable / option change / disable).

import { DEVICE_LABELS } from '../../core/device.js';

/** @type {HTMLElement|null} */
let badge = null;

function render(ctx) {
    if (!badge) return;
    const { kind, isIPad, isIOS } = ctx.device;
    const platform = isIPad ? ' · iPad' : isIOS ? ' · iOS' : '';
    const width = ctx.options.showWidth ? ` · ${Math.round(window.innerWidth)}px` : '';
    badge.textContent = `MST · ${DEVICE_LABELS[kind]}${platform}${width}`;
    badge.dataset.position = ctx.options.position;
}

export async function enable(ctx) {
    badge = document.createElement('div');
    badge.className = 'mst-device-badge';
    badge.setAttribute('aria-hidden', 'true');
    document.body.appendChild(badge);
    ctx.cleanup(() => {
        badge?.remove();
        badge = null;
    });

    render(ctx);
    ctx.listen(window, 'resize', () => render(ctx), { passive: true });
}

export async function disable() {
    // Everything was registered through ctx; nothing else to undo.
}

export function onOptionChange(ctx) {
    render(ctx);
}
