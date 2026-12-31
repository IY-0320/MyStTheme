// Dreamcore theme, chat screen (stage 2-1).
//
//   - Bottom row over the chat: regenerate (↻, SillyTavern's own: replaces the last reply), dial, continue (→; sends instead when the input has text or the last message is the person's). Until the
//     dial gets its own half-moon menu (stage 3) it opens SillyTavern's own
//     ≡ menu, placed above the dial. The buttons press SillyTavern's own menu
//     items, so everything SillyTavern checks before generating still applies.
//   - Tap a bubble and a small ⋯ shows at its top (like SillyTavern's icons);
//     tap the ⋯ for the menu: edit, copy, every message icon SillyTavern or
//     another extension shows for it, delete. Selecting text still works as
//     before (a drag or a selection does not count as a tap).
//   - Group chats: a class on <html> so the CSS can show a small face by the name.

import { guardEdits } from '../../core/edit-rescue.js';

/** Buttons in the order they are shown: an extension may have set CSS `order` on them. Without that, as they are. */
export function inShownOrder(list) {
    const at = new Map(list.map((b) => [b, b.closest('.extraMesButtons') ? parseInt(getComputedStyle(b).order, 10) || 0 : Infinity]));
    if (![...at.values()].some((n) => n && n !== Infinity)) return list;
    return [...list].sort((a, b) => (at.get(a) === at.get(b) ? 0 : at.get(a) - at.get(b)));
}
/** The message buttons that go into the ⋯ menu. */
export const EXTRA = '.extraMesButtons > *, .mes_buttons > .mes_bookmark, .mes_buttons > :not(.extraMesButtonsHint):not(.extraMesButtons):not(.mes_edit):not(.mes_bookmark)';

// Parts of a bubble that keep their own tap (the ⋯ does not show for them).
const OWN_TAP = [
    '.mes_edit_buttons', '.swipe_left', '.swipe_right', '.swipes-counter', '.mst-dc-more', '.mst-dc-pins', '.avatar',
    'textarea', 'input', 'select', 'button', 'a', 'summary', '.mes_img', '.mes_media_wrapper img', '[contenteditable="true"]',
].join(',');

/** Tap an element the way a finger would: some SillyTavern buttons listen to pointerup, most to click. */
function press(el) {
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerType: 'touch' }));
    el.click();
}

/** SillyTavern's html transform shifts fixed elements: measure and correct. */
function fixTransform(el, left, top) {
    const r = el.getBoundingClientRect();
    const dx = r.left - left;
    const dy = r.top - top;
    if (Math.abs(dx) > 0.5) el.style.left = `${Math.round(left - dx)}px`;
    if (Math.abs(dy) > 0.5) el.style.top = `${Math.round(top - dy)}px`;
}

function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
}

function iconClasses(btn) {
    const fa = [...btn.classList].filter(c => c.startsWith('fa'));
    return fa.length ? fa.join(' ') : 'fa-solid fa-circle-dot';
}

function labelOf(btn) {
    return (btn.getAttribute('title') || btn.dataset.tooltip || btn.getAttribute('aria-label') || btn.textContent || '').split('\n')[0].trim();
}

/** Buttons that can be taken out of the ⋯ menu and set beside it (option dcPins); each presses SillyTavern's own. */
const PINS = {
    edit: { icon: 'fa-solid fa-pencil', label: '고치기', sel: '.mes_edit' },
    copy: { icon: 'fa-solid fa-copy', label: '복사', sel: '.mes_copy' },
    translate: { icon: 'fa-solid fa-language', label: '번역', sel: '.mes_translate' },
    image: { icon: 'fa-solid fa-paintbrush', label: '그림 만들기', sel: '.sd_message_gen' },
    narrate: { icon: 'fa-solid fa-bullhorn', label: '읽어 주기', sel: '.mes_narrate' },
    hide: { icon: 'fa-solid fa-eye', label: '프롬프트에서 빼기/넣기', sel: '.mes_hide, .mes_unhide' },
    checkpoint: { icon: 'fa-solid fa-flag-checkered', label: '체크포인트', sel: '.mes_create_bookmark' },
    branch: { icon: 'fa-solid fa-code-branch', label: '분기', sel: '.mes_create_branch' },
    delete: { icon: 'fa-solid fa-xmark', label: '지우기', sel: null },
};

// SillyTavern's own message buttons (its bundled extensions included), by class
const OWN = '.mes_translate, .sd_message_gen, .mes_narrate, .mes_prompt, .mes_hide, .mes_unhide, .mes_media_gallery, .mes_media_list, .mes_embed, .mes_swipe_picker, .mes_create_bookmark, .mes_create_branch, .mes_bookmark, .mes_copy, .mes_edit';
const FOREIGN = {
    translate: { has: /번역|translat|翻译|翻訳/i, not: /재번역|다시|대조|비교|원문|설정|지우|삭제|re-?translat|compare|setting|delete|remove/i, best: /^(번역|translate)(?!\s*(설정|지우|삭제|setting|delete|remove))/i },
    image: { has: /그림|이미지|삽화|장면|image|illustrat|picture/i, not: /재생성|지우|삭제|보기|설정|편집|캡션|gallery|delete|remove|setting|edit|caption/i, best: /만들|생성|그리|generat|draw/i },
};

/**
 * The button an extension put on messages for the same job as SillyTavern's own ('translate' or 'image'):
 * whoever installed one uses that one. Found by its words, whatever extension it comes from.
 * @param {Iterable<HTMLElement>} buttons
 * @returns {HTMLElement | null}
 */
export function foreignButton(buttons, kind) {
    const rule = FOREIGN[kind];
    if (!rule) return null;
    const theirs = [...buttons].filter((b) => !b.matches(OWN) && rule.has.test(labelOf(b)));
    const list = theirs.filter((b) => !rule.not.test(labelOf(b)));
    const sure = list.find((b) => rule.best.test(labelOf(b)));
    if (sure || kind === 'image') return sure ?? null; // a button that only mentions a picture may do anything
    return list[0]
        // "번역 / 원문 보기": starts with the job itself
        ?? (kind === 'translate' ? theirs.find((b) => rule.best.test(labelOf(b))) : null) ?? null;
}

function isEditing(mes) {
    return !!mes.querySelector('#curEditTextarea');
}

export function startChat(ctx) {
    guardEdits();
    const root = document.documentElement;
    const st = () => ctx.st();

    /* ---------- input hint ---------- */
    // SillyTavern swaps the placeholder between its "connected" and "no connection" texts.
    // Only the connected one ("Type a message, or /? for help") is hidden; "Not connected" stays.
    const ta = document.getElementById('send_textarea');
    if (ta) {
        const syncHint = () => ta.classList.toggle('mst-dc-nohint', ta.getAttribute('placeholder') === ta.getAttribute('connected_text'));
        syncHint();
        ctx.observe(ta, syncHint, { attributes: true, attributeFilter: ['placeholder', 'connected_text'] });
        ctx.cleanup(() => ta.classList.remove('mst-dc-nohint'));
    }

    /* ---------- group class ---------- */

    const syncGroup = () => root.classList.toggle('mst-dream-group', !!st().groupId);
    syncGroup();
    ctx.on(st().eventTypes.CHAT_CHANGED, syncGroup);
    ctx.cleanup(() => root.classList.remove('mst-dream-group'));

    /** Set by index.js: what the dial opens (the half moon, stage 3). */
    const hooks = { onDial: null, press: null };

    /* ---------- bottom row ---------- */

    const formSheld = document.getElementById('form_sheld');
    if (formSheld) {
        const row = document.createElement('div');
        row.id = 'mst-dc-row';
        row.innerHTML = `
            <button type="button" class="mst-dc-round" data-act="regen" title="다시 생성"><i class="fa-solid fa-rotate-right"></i></button>
            <button type="button" class="mst-dc-dial" data-act="dial" title="다이얼 (메뉴)"><i class="fa-solid fa-cloud"></i><span>다이얼</span></button>
            <button type="button" class="mst-dc-round" data-act="cont" title="이어 쓰기 (입력칸에 글이 있거나 마지막이 내 글이면 보내기)"><i class="fa-solid fa-arrow-right"></i></button>`;
        formSheld.prepend(row);
        ctx.cleanup(() => row.remove());

        hooks.press = (btn) => {
            const act = btn.dataset.act;
            if (act === 'regen') $('#option_regenerate').trigger('click');
            else if (act === 'cont') continueOrSend();
            else if (act === 'send') $('#send_but').trigger('click');
            else if (act === 'more') continueReply();
            else if (act === 'dial') (hooks.onDial ? hooks.onDial(btn) : openStMenu(btn));
        };
        ctx.listen(row, 'click', (e) => {
            const btn = e.target.closest('button[data-act]');
            if (!btn) return;
            e.stopPropagation();
            hooks.press(btn);
        });
    }

    /**
     * → continues the last reply. When there is nothing of the character's to continue (the input has text, or the
     * last message is the person's own), SillyTavern would add the reply onto the person's message: send instead.
     */
    function continueOrSend() {
        const c = ctx.st();
        const last = c.chat?.[c.chat.length - 1];
        const typed = String($('#send_textarea').val() ?? '').trim();
        if (typed || !last || last.is_user || last.is_system) $('#send_but').trigger('click');
        else $('#option_continue').trigger('click');
    }

    /** The new design's own "continue": only that. A text in the input would be sent along with it by SillyTavern. */
    function continueReply() {
        const last = ctx.st().chat?.at(-1);
        if (String($('#send_textarea').val() ?? '').trim()) toastr.info('입력칸에 글이 있어요. 보내려면 전송(→)을 누르고, 이어 쓰려면 글을 비워 주세요.');
        else if (!last || last.is_user || last.is_system) toastr.info('이어 쓸 답이 없어요. 새 답을 받으려면 전송(→)을 눌러 주세요.');
        else $('#option_continue').trigger('click');
    }

    const menuProps = ['position', 'left', 'top', 'right', 'bottom', 'inset', 'transform', 'margin'];
    ctx.cleanup(() => {
        const menu = document.getElementById('options');
        if (menu) for (const p of menuProps) menu.style.removeProperty(p);
    });

    /** Open SillyTavern's ≡ menu (its button is hidden) and put it above the dial. */
    function openStMenu(dial) {
        const menu = document.getElementById('options');
        const wasOpen = menu && getComputedStyle(menu).display !== 'none';
        // triggerHandler: a bubbling click would reach SillyTavern's "click outside closes it" at once.
        $('#options_button').triggerHandler('click');
        if (!menu || wasOpen) return;
        requestAnimationFrame(() => {
            const d = dial.getBoundingClientRect();
            menu.style.setProperty('position', 'fixed', 'important');
            menu.style.setProperty('inset', 'auto', 'important');
            menu.style.setProperty('transform', 'none', 'important');
            menu.style.setProperty('margin', '0', 'important');
            const w = menu.offsetWidth;
            const h = menu.offsetHeight;
            const left = clamp(d.left + d.width / 2 - w / 2, 8, window.innerWidth - w - 8);
            const top = Math.max(8, d.top - h - 8);
            menu.style.setProperty('left', `${left}px`, 'important');
            menu.style.setProperty('top', `${top}px`, 'important');
            const r = menu.getBoundingClientRect();
            if (Math.abs(r.left - left) > 0.5) menu.style.setProperty('left', `${Math.round(2 * left - r.left)}px`, 'important');
            if (Math.abs(r.top - top) > 0.5) menu.style.setProperty('top', `${Math.round(2 * top - r.top)}px`, 'important');
        });
    }

    /* ---------- ⋯ in each bubble ---------- */

    const chat = document.getElementById('chat');
    if (!chat) return;

    function addMore(mes) {
        if (mes.querySelector(':scope > .mst-dc-more')) return;
        const more = document.createElement('div');
        more.className = 'mst-dc-more fa-solid fa-ellipsis';
        more.title = '메뉴';
        mes.appendChild(more);
    }
    /* ---------- buttons taken out of the ⋯ (option dcPins) ---------- */
    const pinKeys = () => (Array.isArray(ctx.options.dcPins) ? ctx.options.dcPins : []).filter((k) => PINS[k]);
    let pinHtml = '';
    const makePinHtml = () => {
        pinHtml = pinKeys().map((k) => `<div class="mst-dc-pin ${PINS[k].icon}${k === 'delete' ? ' mst-dc-danger' : ''}" data-pin="${k}" title="${PINS[k].label}"></div>`).join('');
    };
    makePinHtml();
    function addPins(mes) {
        mes.querySelector(':scope > .mst-dc-pins')?.remove();
        if (!pinHtml) return;
        const box = document.createElement('div');
        box.className = 'mst-dc-pins';
        box.innerHTML = pinHtml;
        mes.appendChild(box);
    }
    const addAll = () => chat.querySelectorAll(':scope > .mes').forEach((m) => { addMore(m); addPins(m); });
    addAll();
    hooks.syncPins = () => {
        makePinHtml();
        chat.querySelectorAll(':scope > .mes').forEach(addPins);
    };
    ctx.cleanup(() => chat.querySelectorAll('.mst-dc-pins').forEach((el) => el.remove()));
    ctx.listen(chat, 'click', (e) => {
        const pin = e.target.closest('.mst-dc-pin');
        if (!pin) return;
        e.stopPropagation();
        const mes = pin.closest('.mes');
        if (!mes || isEditing(mes)) return;
        try {
            if (pin.dataset.pin === 'delete') {
                const out = deleteMes(mes);
                if (out?.catch) out.catch((err) => ctx.log.error('Delete failed', err));
                return;
            }
            const target = pinTarget(mes, pin.dataset.pin);
            if (target) press(target);
            else toastr.info('이 메시지에서는 지금 쓸 수 없어요.');
        } catch (err) {
            ctx.log.error('Pin action failed', err);
        }
    });
    ctx.observe(chat, (records) => {
        for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1 && n.classList.contains('mes')) { addMore(n); addPins(n); }
    }, { childList: true });
    ctx.cleanup(() => chat.querySelectorAll('.mst-dc-more').forEach(el => el.remove()));

    // mark the message whose edit box is open (CSS hides its ⋯ then); SillyTavern puts no mark of its own
    const markEditing = () => {
        const box = document.getElementById('curEditTextarea');
        const now = box?.closest('#chat .mes') ?? null;
        chat.querySelectorAll(':scope > .mes.mst-dc-editing').forEach((m) => { if (m !== now) m.classList.remove('mst-dc-editing'); });
        now?.classList.add('mst-dc-editing');
    };
    const markSoon = () => requestAnimationFrame(() => requestAnimationFrame(markEditing));
    ctx.listen(chat, 'click', (e) => {
        if (e.target instanceof Element && e.target.closest('.mes_edit, .mes_edit_done, .mes_edit_cancel, .mes_edit_delete, .mes_edit_copy')) markSoon();
    }, true);
    for (const ev of ['MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_DELETED', 'CHAT_CHANGED', 'MESSAGE_SWIPED']) if (st().eventTypes[ev]) ctx.on(st().eventTypes[ev], markSoon);
    ctx.listen(document, 'focusin', (e) => { if (e.target?.id === 'curEditTextarea') markEditing(); });
    ctx.cleanup(() => chat.querySelectorAll('.mst-dc-editing').forEach((m) => m.classList.remove('mst-dc-editing')));

    ctx.listen(chat, 'click', (e) => {
        const more = e.target.closest('.mst-dc-more');
        if (!more) return;
        e.stopPropagation();
        const r = more.getBoundingClientRect();
        openMenu(more.closest('.mes'), r.right, r.bottom);
    });

    /* ---------- tap shows the ⋯ ---------- */

    let shown = null;
    const hideMore = () => {
        shown?.classList.remove('mst-dc-show');
        shown = null;
    };
    ctx.cleanup(hideMore);
    ctx.on(st().eventTypes.CHAT_CHANGED, hideMore);

    ctx.listen(chat, 'click', (e) => {
        if (e.target.closest('.mst-dc-more')) return;
        const mes = e.target.closest('.mes');
        if (!mes || e.target.closest(OWN_TAP) || isEditing(mes)) return;
        // a drag that selected text is not a tap
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && String(sel).trim()) return;
        if (shown === mes) return;
        hideMore();
        shown = mes;
        mes.classList.add('mst-dc-show');
    });
    // a tap anywhere outside the chat bubbles hides it again
    ctx.listen(document, 'click', (e) => {
        if (shown && !shown.contains(e.target) && !e.target.closest('#mst-dc-menu, #mst-dc-menu-shade')) hideMore();
    });

    /* ---------- the menu ---------- */

    let menuEl = null;
    let shadeEl = null;

    function closeMenu() {
        menuEl?.remove();
        shadeEl?.remove();
        menuEl = null;
        shadeEl = null;
    }
    ctx.cleanup(closeMenu);
    ctx.on(st().eventTypes.CHAT_CHANGED, closeMenu);
    ctx.listen(document, 'keydown', (e) => {
        if (e.key === 'Escape' && menuEl) closeMenu();
    });

    /** Message icons that are really available for this bubble right now. */
    function extraButtons(mes) {
        mes.classList.add('mst-dc-probe');
        const list = [...mes.querySelectorAll(EXTRA)]
            .filter(b => !b.matches('.mes_copy') && b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden');
        mes.classList.remove('mst-dc-probe');
        return list;
    }

    /** Delete the message (or, with several swipes, let SillyTavern ask: this swipe or the whole message). */
    function deleteMes(mes) {
        const id = Number(mes.getAttribute('mesid'));
        const msg = st().chat?.[id];
        if (!msg) return;
        const swipes = Array.isArray(msg.swipes) ? msg.swipes.length : 0;
        return st().deleteMessage(id, swipes > 1 ? (msg.swipe_id ?? 0) : undefined, true);
    }

    /** SillyTavern's own button for a pin that this bubble really shows now (eye: the hide or the unhide one). */
    function pinTarget(mes, key) {
        const sel = PINS[key]?.sel;
        if (!sel) return null;
        mes.classList.add('mst-dc-probe');
        const seen = (b) => b.getClientRects().length > 0;
        const el = foreignButton([...mes.querySelectorAll(EXTRA)].filter(seen), key) ?? [...mes.querySelectorAll(sel)].find(seen) ?? null;
        mes.classList.remove('mst-dc-probe');
        return el;
    }

    function openMenu(mes, x, y) {
        closeMenu();
        if (!mes || isEditing(mes)) return;
        const id = Number(mes.getAttribute('mesid'));
        const msg = st().chat?.[id];
        if (!msg) return;

        const items = [];
        const edit = mes.querySelector('.mes_edit');
        if (edit) items.push({ icon: 'fa-solid fa-pencil', label: '고치기', run: () => edit.click() });
        const copy = mes.querySelector('.mes_copy');
        if (copy) items.push({ icon: 'fa-solid fa-copy', label: '복사', run: () => press(copy) });
        const extras = inShownOrder(extraButtons(mes));
        if (extras.length) items.push('hr');
        for (const b of extras) {
            const label = labelOf(b);
            if (label) items.push({ icon: iconClasses(b), label, run: () => press(b) });
        }
        items.push('hr');
        const swipes = Array.isArray(msg.swipes) ? msg.swipes.length : 0;
        items.push({
            icon: 'fa-solid fa-xmark', label: swipes > 1 ? '지우기 (이 스와이프 또는 메시지)' : '지우기', danger: true,
            run: () => deleteMes(mes),
        });

        shadeEl = document.createElement('div');
        shadeEl.id = 'mst-dc-menu-shade';
        shadeEl.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            closeMenu();
        });
        menuEl = document.createElement('div');
        menuEl.id = 'mst-dc-menu';
        menuEl.setAttribute('role', 'menu');
        const runs = [];
        menuEl.innerHTML = items.map((it) => {
            if (it === 'hr') return '<hr>';
            runs.push(it.run);
            const safe = it.label.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
            return `<button type="button" role="menuitem" class="mst-dc-item${it.danger ? ' mst-dc-danger' : ''}" data-i="${runs.length - 1}"><i class="${it.icon}"></i><span>${safe}</span></button>`;
        }).join('').replace(/^<hr>|<hr>(?=<hr>)|<hr>$/g, '');
        menuEl.addEventListener('click', (e) => {
            const b = e.target.closest('.mst-dc-item');
            if (!b) return;
            e.stopPropagation();
            const run = runs[Number(b.dataset.i)];
            closeMenu();
            try {
                const out = run();
                if (out?.catch) out.catch(err => ctx.log.error('Menu action failed', err));
            } catch (err) {
                ctx.log.error('Menu action failed', err);
            }
        });
        document.body.append(shadeEl, menuEl);

        const w = menuEl.offsetWidth;
        const h = menuEl.offsetHeight;
        const vw = window.innerWidth;
        const vh = window.visualViewport?.height ?? window.innerHeight;
        const left = clamp(x - w / 2, 8, vw - w - 8);
        const top = y + 8 + h < vh - 8 ? y + 8 : clamp(y - h - 8, 8, vh - h - 8);
        menuEl.style.left = `${left}px`;
        menuEl.style.top = `${top}px`;
        fixTransform(menuEl, left, top);
        fixTransform(shadeEl, 0, 0);
    }

    // Small hooks for tests.
    return { openMenu, closeMenu, hooks };
}
