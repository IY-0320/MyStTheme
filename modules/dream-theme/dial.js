// Dreamcore theme stage 3: the dial's half moon and the toolbox.
//
// Pressing the dial raises a half moon over the bottom of the screen with seven
// buttons (lobby, library, presets, quick replies, again, toolbox, settings) and
// a round "쓰기" in the middle that goes back to typing. The toolbox sits above
// the moon: a search box and four groups made from what SillyTavern has right
// now (this reply / this chat from the ≡ menu, the wand menu as it is, and the
// top bar drawers), so the top bar can be hidden.
// Every button presses SillyTavern's (or that extension's) own control.
// Presets and quick replies open the theme's own panels (stage 4, preset.js and
// qr.js). Until stage 6: lobby = close the chat.

import { collectTools, openDrawer, GROUPS } from './tools.js';

// [act, label, Font Awesome icon, x (share of the width), bottom px] — the design's places on a 390 px phone
const MOON = [
    ['lobby', '로비', 'fa-house', 0.054, 7],
    ['library', '서재', 'fa-user', 0.131, 85],
    ['preset', '프리셋', 'fa-bars', 0.292, 139],
    ['quick', '퀵리플', 'fa-flag', 0.5, 159],
    ['again', '다시', 'fa-rotate-right', 0.708, 139],
    ['tools', '도구판', 'fa-star', 0.869, 85],
    ['settings', '설정', 'fa-gear', 0.946, 7],
];

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** SillyTavern's html transform shifts fixed elements: measure and correct. */
function fixTransform(el, left, top) {
    const r = el.getBoundingClientRect();
    if (Math.abs(r.left - left) > 0.5) el.style.left = `${Math.round(left - (r.left - left))}px`;
    if (Math.abs(r.top - top) > 0.5) el.style.top = `${Math.round(top - (r.top - top))}px`;
}

/**
 * @param {any} ctx
 * @param {{ runShortcut: (id: string) => void } | null} side
 */
export function startDial(ctx, side) {
    const st = () => ctx.st();

    const layer = document.createElement('div');
    layer.id = 'mst-dial';
    layer.hidden = true;
    layer.innerHTML = `
        <div class="mst-dial-shade"></div>
        <div class="mst-dial-tools" hidden>
            <div class="mst-dial-head"><b>✦ 전체 도구판</b><small>위 막대 + ≡ 메뉴 + 마법봉</small></div>
            <input type="search" class="mst-dial-find text_pole" placeholder="⌕ 기능 이름으로 찾기" autocomplete="off">
            <div class="mst-dial-groups"></div>
        </div>
        <div class="mst-dial-moon"></div>
        ${MOON.map(([act, label, icon, x, b]) => `<button type="button" class="mst-dial-b" data-act="${act}" style="left:calc(${x * 100}% - 31px);bottom:${b}px"><i class="fa-solid ${icon}"></i><span>${label}</span></button>`).join('')}
        <button type="button" class="mst-dial-write" data-act="write">쓰기</button>`;
    document.body.append(layer);
    ctx.cleanup(() => layer.remove());

    const tools = layer.querySelector('.mst-dial-tools');
    const groupsEl = layer.querySelector('.mst-dial-groups');
    const find = layer.querySelector('.mst-dial-find');
    let runs = [];

    const isOpen = () => !layer.hidden;

    function place() {
        layer.style.left = '0px';
        layer.style.top = '0px';
        fixTransform(layer, 0, 0);
    }

    function open() {
        if (isOpen()) return;
        // SillyTavern's own ≡ menu and the wand menu must not stay open underneath
        $('#options').hide();
        layer.hidden = false;
        place();
        if (tools.hidden === false) buildTools();
        document.documentElement.classList.add('mst-dial-open');
    }

    function close() {
        if (!isOpen()) return;
        layer.hidden = true;
        tools.hidden = true;
        find.value = '';
        layer.querySelector('[data-act="tools"]')?.classList.remove('on');
        document.documentElement.classList.remove('mst-dial-open');
    }
    ctx.cleanup(() => document.documentElement.classList.remove('mst-dial-open'));
    ctx.on(st().eventTypes.CHAT_CHANGED, close);
    ctx.listen(document, 'keydown', (e) => {
        if (e.key === 'Escape' && isOpen()) close();
    });
    ctx.listen(window, 'resize', () => isOpen() && place());

    /* ---------- toolbox ---------- */

    function buildTools() {
        const items = collectTools(st());
        runs = [];
        groupsEl.innerHTML = GROUPS.map(([key, name]) => {
            const list = items.filter(it => it.group === key);
            if (!list.length) return '';
            const chips = list.map((it) => {
                runs.push(it.run);
                return `<button type="button" class="mst-dial-chip" data-i="${runs.length - 1}" data-name="${esc(it.label.toLowerCase())}"><i class="${esc(it.icon)}"></i><span>${esc(it.label)}</span></button>`;
            }).join('');
            return `<div class="mst-dial-group" data-group="${key}"><div class="mst-dial-gname">${name}</div><div class="mst-dial-chips">${chips}</div></div>`;
        }).join('') || '<div class="mst-dial-empty">쓸 수 있는 기능이 없어요.</div>';
        filter();
    }

    function filter() {
        const q = find.value.trim().toLowerCase();
        for (const g of groupsEl.querySelectorAll('.mst-dial-group')) {
            let any = false;
            for (const chip of g.querySelectorAll('.mst-dial-chip')) {
                const hit = !q || chip.dataset.name.includes(q);
                chip.hidden = !hit;
                any ||= hit;
            }
            g.hidden = !any;
        }
    }
    ctx.listen(find, 'input', filter);

    function toggleTools() {
        tools.hidden = !tools.hidden;
        layer.querySelector('[data-act="tools"]')?.classList.toggle('on', !tools.hidden);
        if (!tools.hidden) buildTools();
    }

    /** Close the moon first, then act: drawers and menus must not be closed by our own tap. */
    function run(fn) {
        close();
        requestAnimationFrame(() => {
            try {
                const out = fn();
                if (out?.catch) out.catch(err => ctx.log.error('Dial action failed', err));
            } catch (err) {
                ctx.log.error('Dial action failed', err);
            }
        });
    }

    function openLibrary() {
        // the MST character list window takes this when it is on
        const ask = new CustomEvent('mst:char-shelf-open', { detail: { handled: false } });
        window.dispatchEvent(ask);
        if (ask.detail.handled) return;
        openDrawer('rightNavHolder');
        $('#rm_button_characters').trigger('click');
    }

    ctx.listen(layer, 'pointerdown', (e) => {
        if (e.target.classList.contains('mst-dial-shade')) {
            e.preventDefault();
            close();
        }
    });
    ctx.listen(layer, 'click', (e) => {
        const chip = e.target.closest('.mst-dial-chip');
        if (chip) {
            const fn = runs[Number(chip.dataset.i)];
            if (fn) run(fn);
            return;
        }
        const b = e.target.closest('button[data-act]');
        if (!b) return;
        switch (b.dataset.act) {
            case 'write':
                close();
                document.getElementById('send_textarea')?.focus();
                break;
            case 'tools': toggleTools(); break;
            case 'lobby': run(() => $('#option_close_chat').trigger('click')); break;
            case 'library': run(openLibrary); break;
            case 'preset': run(() => side?.runShortcut('preset')); break;
            case 'quick': run(() => side?.runShortcut('quick')); break;
            case 'again': run(() => $('#option_regenerate').trigger('click')); break;
            case 'settings': run(() => openDrawer('user-settings-button')); break;
        }
    });

    /** Open the moon with the toolbox showing (the side panel's "메뉴"). */
    function openTools() {
        open();
        if (tools.hidden) toggleTools();
    }

    return { open, close, isOpen, toggleTools, buildTools, openTools };
}
