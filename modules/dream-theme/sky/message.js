// The new sky corridor: the menu of one message.
//
// chat.js makes the menu (#mst-dc-menu) and its shade when a ⋯ is pressed and knows what each button does.
// Here the same buttons are only set out again: a plate with the speaker's name on a bump, four picture
// buttons on top, the rest in two columns. chat.js answers a press by `data-i`, so moving a button inside
// the menu is safe, and a button another extension put on the message keeps its own words and picture.
// The shade stays open over the message itself: one gradient, measured once when the menu opens.

import { EXTRA, inShownOrder, foreignButton } from '../chat.js';
import { icon } from './icons.js';
import { star } from './draw.js';
import { esc, pin } from './shell.js';

const GAP = 10;
const EYE = '<svg class="mst-sk-i" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 12q9-11 18 0q-9 11-18 0Z"/><circle cx="12" cy="12" r="2.4"/></svg>';

/** SillyTavern's own buttons, by class: our words, our picture, and whether it stands in the top row.
 * A button an extension added for the same job takes that place, and SillyTavern's goes into the list. */
const KNOWN = {
    mes_translate: ['번역', 'lang', true],
    sd_message_gen: ['그림', 'img', true],
    mes_narrate: ['읽어 주기', 'speak'],
    mes_prompt: ['답 정보', 'info'],
    mes_hide: ['프롬프트에서 빼기', 'eye'],
    mes_unhide: ['프롬프트에 넣기', EYE],
    mes_media_gallery: ['그림 보기 바꾸기', 'album'],
    mes_media_list: ['그림 보기 바꾸기', 'grid'],
    mes_embed: ['파일 넣기', 'clip'],
    mes_swipe_picker: ['지난 답 고르기', 'clock'],
    mes_create_bookmark: ['체크포인트', 'flag'],
    mes_create_branch: ['가지치기', 'fork'],
    mes_bookmark: ['체크포인트 열기', 'mark'],
};
// the order of the mockup; what is not named here comes after, the delete button last
const ORDER = ['mes_prompt', 'mes_narrate', 'mes_hide', 'mes_unhide', 'mes_embed', 'mes_create_bookmark', 'mes_create_branch', 'mes_bookmark', 'mes_swipe_picker', 'mes_media_gallery', 'mes_media_list'];

const picture = (p, size) => (p.startsWith('<') ? p : icon(p, size));
const labelOf = (b) => (b.getAttribute('title') || b.dataset.tooltip || b.getAttribute('aria-label') || b.textContent || '').split('\n')[0].trim();

/** The plate: cut corners, a bump of half width `a` on top, a second line inside. */
function frame(w, h, a) {
    const r = 14;
    const t = 26;
    const c = w / 2;
    const f1 = (n) => +n.toFixed(1);
    const p = (i) => `M${i} ${t + r + i}A${r} ${r} 0 0 0 ${r + i} ${t + i}H${f1(c - a + i * 0.6)}C${f1(c - a + 22)} ${i - 4} ${f1(c + a - 22)} ${i - 4} ${f1(c + a - i * 0.6)} ${t + i}H${w - r - i}A${r} ${r} 0 0 0 ${w - i} ${t + r + i}V${h - r - i}A${r} ${r} 0 0 0 ${w - r - i} ${h - i}H${r + i}A${r} ${r} 0 0 0 ${i} ${h - r - i}Z`;
    return `<svg class="mst-sk-mframe" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="out" d="${p(1)}"/><path class="in" d="${p(6)}"/></svg>`;
}

const rule = `<svg class="mst-sk-mrule" viewBox="0 0 310 16" height="16" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M-60 8H139M171 8H370"/>${star(155, 8, 7, 'class="s"')}</svg>`;

export function startMessage(ctx) {
    const chat = document.getElementById('chat');
    let asked = null; // the message whose ⋯ was pressed last
    let now = null; // { menu, shade, mes, bump }

    if (chat) {
        ctx.listen(chat, 'click', (e) => {
            const more = e.target instanceof Element ? e.target.closest('.mst-dc-more') : null;
            if (more) asked = more.closest('.mes');
        }, true);
        // The whole row of the reasoning box opens it. SillyTavern only takes a tap on the words themselves and
        // cancels one on the moon, the arrow or the space between: hand those on to the words.
        ctx.listen(chat, 'click', (e) => {
            const row = e.target instanceof Element ? e.target.closest('.mes_reasoning_summary') : null;
            if (!row || e.target.closest('.mes_reasoning_header, .mes_reasoning_actions')) return;
            e.preventDefault();
            row.querySelector('.mes_reasoning_header')?.click();
        });
    }

    /** Whose words are these? The title is split so that only the name is shortened. */
    function titleOf(mes) {
        const msg = ctx.st().chat?.[Number(mes?.getAttribute('mesid'))];
        if (!msg) return ['', '이 말'];
        if (msg.is_user) return ['', '내 말'];
        if (msg.extra?.type) return ['', '안내 글'];
        return [String(msg.name ?? '').trim(), '의 답'];
    }

    /** Which of the message's own buttons does each item press? Both lists are in the shown order. */
    function kinds(mes, items) {
        const plain = mes ? [...mes.querySelectorAll(EXTRA)] : [];
        const real = inShownOrder(plain);
        const own = { mes_translate: foreignButton(real, 'translate'), sd_message_gen: foreignButton(real, 'image') };
        let at = 0;
        const out = new Map();
        for (const it of items) {
            const words = it.textContent.trim();
            const i = real.findIndex((b, k) => k >= at && labelOf(b) === words);
            if (i < 0) continue;
            at = i + 1;
            const took = Object.keys(own).find((k) => own[k] === real[i]);
            const cls = took ?? Object.keys(KNOWN).find((k) => real[i].classList.contains(k));
            // both are on the message: SillyTavern's own says so and stands in the list
            if (cls) out.set(it, { cls, spare: !took && !!own[cls] });
        }
        out.ordered = real !== plain;
        return out;
    }

    function dress(menu) {
        const shade = document.getElementById('mst-dc-menu-shade');
        const mes = asked?.isConnected ? asked : chat?.querySelector('.mes.mst-dc-show');
        const items = [...menu.querySelectorAll('.mst-dc-item')];
        const isFirst = (it, words, cls) => it.textContent.trim() === words && it.querySelector(cls);
        const edit = items.find((it) => isFirst(it, '고치기', '.fa-pencil'));
        const copy = items.find((it) => isFirst(it, '복사', '.fa-copy'));
        const del = items.filter((it) => it.classList.contains('mst-dc-danger'));
        const rest = items.filter((it) => it !== edit && it !== copy && !del.includes(it));
        const kind = kinds(mes, rest);
        const set = (it, words, pic, big) => {
            it.innerHTML = `${picture(pic, big ? 25 : 20)}<span>${esc(words)}</span>`;
        };
        const top = [];
        const list = [];
        if (edit) { set(edit, '고치기', 'pen', true); top.push(edit); }
        if (copy) { set(copy, '복사', 'copy', true); top.push(copy); }
        for (const it of rest) {
            const of = kind.get(it);
            const k = KNOWN[of?.cls];
            const up = !!k?.[2] && !of.spare;
            if (k) set(it, of.spare ? `${k[0]} (기본)` : k[0], k[1], up);
            (up ? top : list).push(it);
        }
        const place = (it) => { const i = ORDER.indexOf(kind.get(it)?.cls); return i < 0 ? ORDER.length : i; };
        if (!kind.ordered) list.sort((a, b) => place(a) - place(b)); // an order the person made elsewhere stays
        for (const it of del) { set(it, '지우기', 'bin', false); list.push(it); }

        const [name, tail] = titleOf(mes);
        menu.classList.add('mst-sk-mmenu');
        menu.innerHTML = `<b class="mst-sk-mtitle">${name ? `<span>${esc(name)}</span>` : ''}<i>${tail}</i></b><div class="mst-sk-mbody"><div class="mst-sk-mtop"></div>${list.length && top.length ? rule : ''}<div class="mst-sk-mlist"></div></div>`;
        menu.setAttribute('aria-label', name + tail);
        const row = menu.querySelector('.mst-sk-mtop');
        row.append(...top);
        row.hidden = !top.length;
        menu.querySelector('.mst-sk-mlist').append(...list);
        now = { menu, shade, mes };
        place2();
        if (shade) shade.classList.add('mst-sk-mshade');
    }

    /** Beside the message when there is room, else at the bottom of the screen; the message stays lit. */
    function place2() {
        const { menu, shade, mes } = now ?? {};
        if (!menu?.isConnected) return;
        const vv = window.visualViewport;
        const vh = vv ? vv.height : window.innerHeight;
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const w = Math.min(350, vw - 24);
        const lit = mes?.getBoundingClientRect();
        menu.querySelector('.mst-sk-mframe')?.remove();
        menu.style.width = `${w}px`;
        menu.style.height = '';
        menu.style.maxHeight = `${Math.max(220, vh - 24 - (lit ? 84 : 0))}px`;
        const h = Math.ceil(menu.offsetHeight);
        const half = Math.min(w / 2 - 40, Math.max(62, menu.querySelector('.mst-sk-mtitle').offsetWidth / 2 + 26));
        menu.insertAdjacentHTML('afterbegin', frame(w, h, half));
        menu.style.height = `${h}px`;

        const last = vh - h - 12;
        let top = Math.max(12, (vh - h) / 2);
        let from = 0;
        let to = 0;
        if (lit) {
            from = Math.max(0, lit.top - 8);
            to = Math.min(vh, lit.bottom + 8);
            if (to + GAP <= last) top = to + GAP;
            else if (from - GAP - h >= 12) top = from - GAP - h;
            else {
                top = last;
                to = Math.min(to, top - GAP);
                // little of the message would be seen above the menu: put the menu on top and light what is below
                if (to - from < 60 && vh - h - 24 - Math.max(from, h + 12 + GAP) > 60) {
                    top = 12;
                    from = Math.max(from, h + 12 + GAP);
                    to = Math.min(vh, lit.bottom + 8);
                }
            }
            if (to - from < 30) from = to = 0;
        }
        pin(menu, (vw - w) / 2, top);
        if (shade) {
            shade.style.setProperty('--lit-a', `${from}px`);
            shade.style.setProperty('--lit-b', `${to}px`);
            shade.classList.toggle('mst-sk-mdark', to <= from);
        }
    }

    // straight from the browser (not the shared once-a-frame observer), so the old look is never painted
    const seen = new MutationObserver((records) => {
        for (const r of records) {
            for (const n of r.addedNodes) if (n.id === 'mst-dc-menu') dress(n);
            for (const n of r.removedNodes) if (n === now?.menu) now = null;
        }
    });
    seen.observe(document.body, { childList: true });
    ctx.cleanup(() => { seen.disconnect(); now = null; });

    const again = () => { if (now) requestAnimationFrame(place2); };
    ctx.listen(window, 'resize', again);
    if (window.visualViewport) ctx.listen(window.visualViewport, 'resize', again);
}
