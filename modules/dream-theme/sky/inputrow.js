// The new sky corridor: which buttons stand in the input's icon row, and in what order (option skyPut).
//
// Three kinds, one list:
//   ours          regen, cont, quick (made by chat.js / index.js)
//   SillyTavern's st (≡), wand; only shown, hidden and ordered, never replaced
//   tools         { key, label, fa }: anything ../tools.js can press, or a window of the theme ("go:<name>");
//                 these get a button of ours that presses the original
// Icons that other extensions put beside the input are always there unless the person takes them out
// (skyPut.off). Nothing is moved in the page: the places are CSS `order`. When another extension orders
// the input itself, its order is kept.

import { runTool } from '../tools.js';
import { icon } from './icons.js';
import { esc } from './shell.js';
import { TOOL_ICONS } from './tool-icons.js';

const START = ['regen', 'cont', 'quick', 'st', 'wand'];
const START_ONE = ['quick', 'wand']; // option inputRows "single": the words need the room
export const OURS = {
    regen: ['다시 생성', '#mst-dc-row [data-act="regen"]', 'again'],
    cont: ['이어 쓰기', '#mst-dc-row [data-act="cont"]', 'go'],
    quick: ['퀵리플', '#mst-dc-row .mst-sk-quick', 'bolt'],
    st: ['실리태번 메뉴 (≡)', '#options_button', 'menu'],
    wand: ['마법봉 (확장 기능)', '#extensionsMenuButton', 'star'],
};
export const PLACES = { 'go:lobby': ['로비', 'home'], 'go:library': ['서재', 'book'], 'go:preset': ['프리셋', 'list'], 'go:tools': ['도구판', 'star'] };
const KNOWN = '#options_button, #extensionsMenuButton, #mst-dc-row, #mst-sk-menu, #send_but, .mes_stop, .stscript_btn, #mes_continue, #mes_impersonate, #dialogue_del_mes';

export const keyOf = (it) => (typeof it === 'string' ? it : it?.key);

/** The saved choice, checked: { list: (string | {key,label,fa})[], off: string[] } */
export function readPut(options) {
    const raw = options.skyPut;
    const good = (it) => (typeof it === 'string' ? Object.hasOwn(OURS, it) : typeof it?.key === 'string');
    const seen = new Set();
    const list = (Array.isArray(raw?.list) ? raw.list : options.inputRows === 'single' ? START_ONE : START).filter((it) => good(it) && !seen.has(keyOf(it)) && seen.add(keyOf(it)));
    return { list, off: Array.isArray(raw?.off) ? raw.off.filter((k) => typeof k === 'string') : [] };
}

/** Icons other extensions put into the input: [{ key, label, el }] */
export function foreignIcons() {
    const out = [];
    for (const el of document.querySelectorAll('#leftSendForm > *, #rightSendForm > *')) {
        if (el.matches(KNOWN) || el.matches('script, style, input[type="file"], [hidden]')) continue;
        const name = el.id || [...el.classList].find((c) => !/^(fa|interactable$|mst-)/.test(c));
        if (!name) continue;
        const words = el.title || el.getAttribute('aria-label') || el.querySelector('[title]')?.title || el.textContent.trim() || name;
        out.push({ key: `ext:${name}`, label: words.split('\n')[0].trim().slice(0, 40), el });
    }
    return out;
}

export function startInputRow(ctx, go) {
    const row = document.getElementById('mst-dc-row');
    const holder = document.getElementById('nonQRFormItems');
    const forms = ['leftSendForm', 'rightSendForm'].map((id) => document.getElementById(id));
    const touched = new Map(); // element -> the order written on it
    let made = [];

    const byOthers = () => !!holder && [...holder.attributes].some((a) => /-input-layout$/.test(a.name) && a.value && a.value !== 'default');
    function put(el, at, off) {
        if (!el) return;
        el.classList.toggle('mst-sk-put-off', off);
        const now = touched.get(el);
        if (!byOthers()) {
            el.style.order = String(at);
            touched.set(el, String(at));
        } else if (now !== undefined) { // give the place back, unless it was set by someone else since
            if (el.style.order === now) el.style.order = '';
            touched.delete(el);
        }
    }

    function makeButton(it) {
        const place = PLACES[it.key];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mst-dc-round mst-sk-tool';
        b.dataset.put = it.key;
        b.title = place?.[0] ?? it.label ?? it.key;
        b.setAttribute('aria-label', b.title);
        const line = place?.[1] ?? TOOL_ICONS[it.key];
        b.innerHTML = line ? icon(line, 21) : `<i class="${esc(it.fa || 'fa-solid fa-cube')}" aria-hidden="true"></i>`;
        return b;
    }

    function draw() {
        const { list, off } = readPut(ctx.options);
        made.forEach((b) => b.remove());
        made = [];
        const at = new Map(list.map((it, i) => [keyOf(it), i + 1]));
        for (const [key, [, sel]] of Object.entries(OURS)) put(document.querySelector(sel), at.get(key) ?? 0, !at.has(key));
        for (const it of list) {
            if (typeof it === 'string') continue;
            const b = makeButton(it);
            b.style.order = String(at.get(it.key));
            made.push(b);
        }
        row?.append(...made);
        for (const { key, el } of foreignIcons()) {
            // on the right they stay before the menu button, which has no order of its own
            put(el, el.parentElement.id === 'rightSendForm' ? 0 : 60, off.includes(key));
        }
    }
    draw();

    if (row) {
        ctx.listen(row, 'click', (e) => {
            const key = e.target.closest('[data-put]')?.dataset.put;
            if (!key) return;
            e.stopPropagation();
            // after this tap is over: SillyTavern closes drawers on a tap outside them
            requestAnimationFrame(() => {
                if (key === 'go:lobby') $('#option_close_chat').trigger('click');
                else if (key.startsWith('go:')) go[key.slice(3)]?.();
                else if (!runTool(ctx.st(), key)) toastr.info('지금은 쓸 수 없는 기능이에요.');
            });
        });
    }
    // icons that arrive later
    for (const form of forms) {
        if (!form) continue;
        ctx.observe(form, (records) => {
            if (records.some((r) => [...r.addedNodes].some((n) => n.nodeType === 1 && !n.matches('[data-put]')))) draw();
        }, { childList: true });
    }
    ctx.watchOption((key) => { if (key === 'skyPut' || key === 'inputRows') draw(); });
    ctx.cleanup(() => {
        made.forEach((b) => b.remove());
        for (const [el, at] of touched) if (el.style.order === at) el.style.order = '';
        for (const el of document.querySelectorAll('.mst-sk-put-off')) el.classList.remove('mst-sk-put-off');
    });
}
