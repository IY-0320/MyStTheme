// The new sky corridor: while a message is being edited, its buttons sit right above the keyboard.
//
// SillyTavern puts them in the message's name row, which a long reply pushes off the screen. The bar here is
// part of the input box's place (kb.js already lifts that above the keyboard) and only presses SillyTavern's
// own buttons. It is there while the edit box has the cursor; after that the usual row is back.

import { icon } from './icons.js';

const BOX = '#curEditTextarea';
const BUTTONS = [
    ['copy', 'copy', '이 메시지 복사해서 하나 더 만들기'], ['add_reasoning', 'plus', '생각 칸 넣기'], ['up', 'up', '위로 옮기기'],
    ['down', 'down', '아래로 옮기기'], ['delete', 'bin', '이 메시지 지우기'],
];

export function startEditBar(ctx) {
    const root = document.documentElement;
    let bar = null;
    let mes = null;

    function make() {
        bar = document.createElement('div');
        bar.id = 'mst-sk-editbar';
        bar.setAttribute('role', 'toolbar');
        bar.setAttribute('aria-label', '메시지 고치기');
        bar.innerHTML = BUTTONS.map(([k, i, t]) => `<button type="button" data-edit="${k}" title="${t}" aria-label="${t}">${icon(i, 20)}</button>`).join('')
            + '<button type="button" class="mst-sk-eb-no" data-edit="cancel">취소</button><button type="button" class="mst-sk-eb-ok" data-edit="done">저장</button>';
        // the box keeps the cursor, so the keyboard does not close before the press counts
        bar.addEventListener('mousedown', (e) => e.preventDefault());
        bar.addEventListener('click', (e) => {
            const b = e.target instanceof Element ? e.target.closest('[data-edit]') : null;
            const real = b && mes?.isConnected ? mes.querySelector(`.mes_edit_buttons .mes_edit_${b.dataset.edit}`) : null;
            real?.click();
        });
        document.getElementById('form_sheld')?.append(bar);
    }

    const off = () => { root.classList.remove('mst-sk-editing'); mes = null; };
    ctx.listen(document, 'focusin', (e) => {
        const box = e.target instanceof Element && e.target.matches(BOX) ? e.target : null;
        if (!box) return;
        mes = box.closest('.mes');
        if (!mes) return;
        if (!bar?.isConnected) make();
        root.classList.add('mst-sk-editing');
    });
    // moving the message takes the cursor away for a moment
    ctx.listen(document, 'focusout', (e) => {
        if (!(e.target instanceof Element && e.target.matches(BOX))) return;
        setTimeout(() => { if (!document.activeElement?.matches(BOX)) off(); }, 120);
    });
    // SillyTavern may remove the box without a focusout
    ctx.on(ctx.st().eventTypes.MESSAGE_UPDATED, () => { if (!document.querySelector(BOX)) off(); });
    ctx.on(ctx.st().eventTypes.CHAT_CHANGED, off);
    ctx.cleanup(() => { off(); bar?.remove(); bar = null; });
}
