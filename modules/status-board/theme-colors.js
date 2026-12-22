// The floating window wears the theme's own popup colours.
//
// They are measured on a hidden popup, not read from the SmartTheme variables: many themes colour
// popups in their CSS and leave the variables at something else.

let pen = null;
/** Any CSS colour as [r, g, b, a] (0-255, alpha 0-1). */
function rgba(css) {
    if (!pen) {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 1;
        pen = cv.getContext('2d', { willReadFrequently: true });
    }
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = '#0000';
    pen.fillStyle = css;
    pen.fillRect(0, 0, 1, 1);
    const p = pen.getImageData(0, 0, 1, 1).data;
    return [p[0], p[1], p[2], p[3] / 255];
}

const lum = (c) => {
    const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

export function themeColors() {
    const el = document.createElement('dialog');
    el.className = 'popup';
    el.setAttribute('open', '');
    el.style.cssText = 'visibility:hidden!important;pointer-events:none!important;transition:none!important;animation:none!important';
    const tint = document.createElement('span');
    tint.style.cssText = 'transition:none;background-color:var(--SmartThemeBlurTintColor)';
    el.append(tint);
    document.body.append(el);
    const cs = getComputedStyle(el);
    const ink = rgba(cs.color).slice(0, 3);
    // a see-through colour is used solid, so the chat does not show through the window
    const bg = [cs.backgroundColor, getComputedStyle(tint).backgroundColor].map(rgba).find((c) => c[3] >= 0.15)?.slice(0, 3)
        || (lum(ink) > 0.35 ? [34, 34, 38] : [255, 255, 255]);
    const radius = Math.max(6, Math.min(parseFloat(cs.borderTopLeftRadius) || 0, 20));
    el.remove();
    const text = contrast(ink, bg) >= 3 ? ink : (lum(bg) > 0.35 ? [43, 43, 51] : [238, 238, 238]);
    return { bg: `rgb(${bg.join(' ')})`, ink: `rgb(${text.join(' ')})`, radius: `${radius}px` };
}

export function wearTheme(el) {
    const c = themeColors();
    el.style.setProperty('--sb-bg', c.bg);
    el.style.setProperty('--sb-ink', c.ink);
    el.style.setProperty('--sb-r', c.radius);
}
