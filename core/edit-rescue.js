// Confirm and cancel that do nothing while a message is being edited.
//
// SillyTavern keeps the number of the message being edited in one variable. After a confirm it waits for
// every extension that hears of the change (a translator may take seconds) and empties that variable at the
// end, even when another message has been opened for editing meanwhile. From then on confirm does nothing at
// all and cancel stops with an error, until the page is loaded again.
//
// Here the presses are only watched. When one had no effect, the message is opened again with SillyTavern's
// own pencil (that sets the number), the words that were in the box are put back, and it is pressed again.

import { createLogger } from './log.js';

const log = createLogger('edit-rescue');
const LOOK_MS = 150; // SillyTavern answers a press that works at once
const OPEN_MS = 8000; // the pencil first finishes another open message, with everything that waits for it
const st = () => SillyTavern.getContext();
const boxIn = (mes) => mes?.querySelector('.mes_text .edit_textarea') ?? null;

let on = false;
let ours = false; // a press made here
/** When SillyTavern last began to take over an edit. */
let begun = 0;
const rescuing = new WeakSet();

function press(el) {
    ours = true;
    try { el?.click(); } finally { ours = false; }
}

async function until(test, ms) {
    const end = performance.now() + ms;
    for (;;) {
        const r = test();
        if (r || performance.now() > end) return r;
        await new Promise((next) => setTimeout(next, 30));
    }
}

/** Open the message again and give the press a second time. True when the box is gone or being taken over. */
async function again(mes, old, which) {
    if (rescuing.has(mes)) return true;
    rescuing.add(mes);
    try {
        const words = old.value;
        press(mes.querySelector('.mes_edit'));
        // usually there at once
        const box = await until(() => { const b = boxIn(mes); return b && b !== old ? b : null; }, OPEN_MS);
        if (!box) return false;
        box.value = words;
        const at = begun;
        press(mes.querySelector(which));
        return await until(() => !box.isConnected || begun !== at, 1000);
    } finally {
        rescuing.delete(mes);
    }
}

function failed() {
    toastr.warning('고친 글을 저장하지 못했어요. 글을 복사해 두고 새로고침해 주세요.', 'MyStTheme');
}

function onClick(event) {
    if (ours || !(event.target instanceof Element)) return;
    const button = event.target.closest('#chat .mes :is(.mes_edit_done, .mes_edit_cancel, .mes_edit)');
    const mes = button?.closest('.mes');
    if (!mes || rescuing.has(mes)) return;

    if (button.matches('.mes_edit')) {
        // a box in another message: SillyTavern confirms it first, unless it forgot that one
        const other = [...document.querySelectorAll('#chat .mes')].find((m) => m !== mes && boxIn(m));
        if (!other) return;
        const box = boxIn(other);
        const at = begun;
        setTimeout(async () => {
            if (!box.isConnected || begun !== at || !boxIn(mes)) return;
            log.info('an edit SillyTavern had forgotten is confirmed before the next one');
            if (!await again(other, box, '.mes_edit_done')) { failed(); return; }
            await until(() => !boxIn(other), 2000);
            if (mes.isConnected && !boxIn(mes)) press(mes.querySelector('.mes_edit'));
        }, LOOK_MS);
        return;
    }

    const box = boxIn(mes);
    if (!box) return;
    const which = button.matches('.mes_edit_done') ? '.mes_edit_done' : '.mes_edit_cancel';
    const at = begun;
    setTimeout(async () => {
        if (!box.isConnected || boxIn(mes) !== box || begun !== at) return;
        log.info(`${which} had no effect: the message is opened again`);
        if (!await again(mes, box, which)) failed();
    }, LOOK_MS);
}

/** Put it in place (once per page). Modules that have to do with editing call this when they start. */
export function guardEdits() {
    if (on) return;
    on = true;
    const { eventSource, eventTypes } = st();
    const heard = () => { begun = performance.now(); };
    // first in line, so a slow listener before it cannot hide that SillyTavern is at work
    if (typeof eventSource.makeFirst === 'function') eventSource.makeFirst(eventTypes.MESSAGE_EDITED, heard);
    else eventSource.on(eventTypes.MESSAGE_EDITED, heard);
    window.addEventListener('click', onClick, true);
}
