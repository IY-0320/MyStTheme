// Reading SillyTavern's wand menu (#extensionsMenu) and pressing its rows.
//
// The rows are never moved or changed: each extension puts its own click
// handling on its row, and moving the node breaks some of them. We read what
// is there and, when our icon is pressed, click the original row.

const ROW = '.list-group-item, .extensionsMenuExtensionButton, button, a, [role="button"]';
// The order a row's key is read in. breeze used the same order, so its saved
// order, folders and names line up with the same rows.
const KEY_ATTRS = ['id', 'data-extension-name', 'data-name', 'data-module', 'data-i18n', 'title', 'aria-label'];
const SWITCH = /^fa-toggle-(on|off)$/;
const PLAIN = /^fa-(solid|regular|brands|fw)$/;

export const menuEl = () => document.getElementById('extensionsMenu');
export const buttonEl = () => document.getElementById('extensionsMenuButton');

/** Hidden by another extension or theme (the menu itself is closed, so it is skipped). */
function hiddenIn(el, root) {
    for (let n = el; n && n !== root; n = n.parentElement) {
        if (getComputedStyle(n).display === 'none') return true;
    }
    return false;
}

// "(on)" / "(off)" alone is a state, not a name
const nameLike = (t) => !!t && !/^\(.*\)$/.test(t);
function labelOf(el) {
    const tries = [
        el.querySelector('.list-group-item-label, .menu_button, .menu-label, span')?.textContent,
        el.getAttribute('aria-label'),
        el.getAttribute('title'),
        el.querySelector('[title]')?.getAttribute('title'),
        el.textContent,
    ];
    for (const t of tries) {
        const text = String(t || '').replace(/\s+/g, ' ').trim();
        if (nameLike(text)) return text;
    }
    return '';
}

function keyOf(el, label) {
    for (const a of KEY_ATTRS) {
        const v = (el.getAttribute(a) || '').trim();
        if (v) return v;
    }
    const href = (el.getAttribute('href') || '').trim();
    if (href && href !== '#') return href;
    return label;
}

/** A Font Awesome class list, or a picture (svg/img) to copy. */
function iconOf(el) {
    for (const c of [el, ...el.querySelectorAll('[class*="fa-"]')]) {
        const cls = [...c.classList].filter((k) => k.startsWith('fa') && !SWITCH.test(k));
        if (cls.some((k) => k.startsWith('fa-') && !PLAIN.test(k))) return { fa: cls.join(' ') };
    }
    const pic = el.querySelector('svg, img');
    return pic ? { node: pic } : { fa: 'fa-solid fa-cube' };
}

const isOn = (el) => !!el.querySelector('.fa-toggle-on, input[type="checkbox"]:checked');

/** Rows the menu shows now: [{ key, label, icon, on, el }] */
export function readMenu() {
    const root = menuEl();
    if (!root) return [];
    const out = [];
    const seen = new Set();
    for (const el of root.querySelectorAll(ROW)) {
        const outer = el.parentElement?.closest(ROW);
        if (outer && root.contains(outer)) continue; // a button inside a row: the row counts
        if (hiddenIn(el, root)) continue;
        const label = labelOf(el);
        const key = keyOf(el, label);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push({ key, label: label || key, icon: iconOf(el), on: isOn(el), el });
    }
    return out;
}

/** Text to tell whether the rows changed. */
export const signature = (items) => items.map((i) => `${i.key}\u0001${i.label}\u0001${i.icon.fa || 'pic'}\u0001${i.on ? 1 : 0}`).join('\u0002');

/**
 * Click the original row. at = where our icon is on screen: some extensions
 * open a small menu next to their row (image generation), measured from the
 * row's place; a hidden row has no place, so the menu is shown, see-through,
 * with that row over our icon for a moment.
 */
export function press(key, at) {
    const root = menuEl();
    const item = readMenu().find((i) => i.key === key);
    if (!root || !item) return false;
    const html = document.documentElement;
    if (at) {
        // the place goes on the menu itself: a variable changed on <html> restyles the whole page
        root.style.setProperty('--mst-wd-px', '0px');
        root.style.setProperty('--mst-wd-py', '0px');
        html.classList.add('mst-wd-probe');
        const m = root.getBoundingClientRect();
        const r = item.el.getBoundingClientRect();
        root.style.setProperty('--mst-wd-px', `${Math.round(at.left - (r.left - m.left))}px`);
        root.style.setProperty('--mst-wd-py', `${Math.round(at.top - (r.top - m.top))}px`);
    }
    try {
        item.el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    } finally {
        // their menus place themselves a beat later
        if (at) requestAnimationFrame(() => requestAnimationFrame(endProbe));
    }
    return true;
}

export function endProbe() {
    const html = document.documentElement;
    html.classList.remove('mst-wd-probe');
    menuEl()?.style.removeProperty('--mst-wd-px');
    menuEl()?.style.removeProperty('--mst-wd-py');
}
