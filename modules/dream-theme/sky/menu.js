// The new sky corridor: the glass pill menu above the black menu button.
//
// Eight places to go, each pressing what SillyTavern (or MST) already has. The layer is one fixed box
// with a real height (SillyTavern's html transform breaks `bottom` on fixed boxes), so its children can
// be placed from the bottom. The root class mst-dial-open tells tuck.js that something is open.

import { openDrawer } from '../tools.js';
import { icon } from './icons.js';

const ITEMS = [
    ['lobby', '로비', 'home'], ['library', '서재', 'book'], ['preset', '프리셋', 'list'], ['quick', '퀵리플', 'bolt'],
    ['again', '다시', 'again'], ['tools', '도구판', 'star'], ['settings', '설정', 'gear'], ['persona', '페르소나', 'me'],
];

/**
 * @param {any} ctx
 * @param {Record<'tools'|'quick'|'preset'|'library', () => void>} go panels of the theme
 * @param {() => void} [onOpen] told when the pills open
 */
export function startMenu(ctx, go, onOpen) {
    const root = document.documentElement;
    const layer = document.createElement('div');
    layer.id = 'mst-sk-pills';
    layer.hidden = true;
    layer.innerHTML = `<div class="mst-sk-veil"></div>
        <div class="mst-sk-list" role="menu">${ITEMS.map(([id, label, ic]) => `<button type="button" role="menuitem" data-go="${id}">${icon(ic, 22)}<span>${label}</span></button>`).join('')}</div>
        <button type="button" class="mst-sk-close" aria-label="메뉴 닫기">${icon('x', 20)}</button>`;
    document.body.append(layer);
    ctx.cleanup(() => { layer.remove(); root.classList.remove('mst-dial-open'); });

    const list = layer.querySelector('.mst-sk-list');
    const closer = layer.querySelector('.mst-sk-close');
    const veil = layer.querySelector('.mst-sk-veil');
    let opener = null;

    /** Put the layer on the screen (html is transformed: measure, then correct) and the pills over the button. */
    function place() {
        layer.style.left = '0px';
        layer.style.top = '0px';
        const r = layer.getBoundingClientRect();
        if (r.left) layer.style.left = `${-r.left}px`;
        if (r.top) layer.style.top = `${-r.top}px`;
        const b = opener?.getBoundingClientRect();
        if (!b?.width) return;
        closer.style.left = `${b.left}px`;
        closer.style.top = `${b.top}px`;
        // the input stays in sight: the glass has a hole in the shape of its box
        const box = document.getElementById('send_form');
        const i = box?.getBoundingClientRect();
        if (i?.height && i.bottom > 0 && i.top < r.height) {
            const q = Math.min(parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0, i.height / 2);
            const arc = (x, y) => `A${q} ${q} 0 0 1 ${x} ${y}`;
            veil.style.clipPath = `path(evenodd, "M0 0H${r.width}V${r.height}H0ZM${i.left + q} ${i.top}H${i.right - q}${arc(i.right, i.top + q)}V${i.bottom - q}${arc(i.right - q, i.bottom)}H${i.left + q}${arc(i.left, i.bottom - q)}V${i.top + q}${arc(i.left + q, i.top)}Z")`;
        } else veil.style.clipPath = '';
        const above = r.height - Math.min(b.top, i?.height ? i.top : b.top) + 12;
        list.style.bottom = `${above}px`;
        list.style.maxHeight = `${r.height - above - 12}px`;
    }

    function close() {
        if (layer.hidden) return;
        layer.hidden = true;
        root.classList.remove('mst-dial-open');
    }
    function open(button) {
        opener = button;
        onOpen?.();
        document.activeElement?.blur?.(); // the keyboard goes away; the resize below places the pills again
        $('#options').hide();
        layer.hidden = false;
        root.classList.add('mst-dial-open');
        place();
        list.scrollTop = list.scrollHeight;
    }

    const actions = {
        lobby: () => $('#option_close_chat').trigger('click'),
        library: go.library,
        preset: go.preset,
        quick: go.quick,
        again: () => $('#option_regenerate').trigger('click'),
        tools: go.tools,
        settings: () => openDrawer('user-settings-button'),
        persona: () => openDrawer('persona-management-button'),
    };

    ctx.listen(layer, 'pointerdown', (e) => {
        if (e.target !== layer && e.target !== veil) return; // the layer itself: the hole over the input
        e.preventDefault();
        close();
    });
    ctx.listen(layer, 'click', (e) => {
        if (e.target.closest('.mst-sk-close')) { close(); return; }
        const run = actions[e.target.closest('button[data-go]')?.dataset.go];
        if (!run) return;
        close();
        // after this tap is over: SillyTavern closes drawers on a tap outside them
        requestAnimationFrame(() => {
            try { run(); } catch (err) { ctx.log.error('Menu action failed', err); }
        });
    });
    ctx.on(ctx.st().eventTypes.CHAT_CHANGED, close);
    ctx.listen(document, 'keydown', (e) => { if (e.key === 'Escape') close(); });
    const again = () => { if (!layer.hidden) requestAnimationFrame(place); };
    ctx.listen(window, 'resize', again);
    if (window.visualViewport) ctx.listen(window.visualViewport, 'resize', again);

    return { open, close, toggle: (button) => (layer.hidden ? open(button) : close()) };
}
