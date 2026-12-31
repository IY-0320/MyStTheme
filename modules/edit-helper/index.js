// Message editing, easier.
//
// tapEdit         Tap / click the message text 2 or 3 times quickly to open its
//                 editor (same as pressing the pencil). Buttons, links, inputs,
//                 folding headers, code copy buttons and status frames are
//                 skipped. Nothing happens while an editor is already open.
//                 Taps are timed from the finger going down (pointerdown) and
//                 caught on the way down (window, capture), so a slow script
//                 that also reacts to taps on the text (a translation viewer
//                 that opens the original under a paragraph) cannot stretch the
//                 gaps between taps.
// bottomButtons   The edit box gets a second "Confirm" / "Cancel" pair under
//                 it, so a long message does not have to be scrolled back up.
//                 They press SillyTavern's own buttons. breeze always adds its
//                 own pair (not switchable), so that one is hidden while ours is on.
// deleteThenEdit  After confirming a delete, SillyTavern keeps "delete mode"
//                 until the chat is saved, and a pencil pressed in that time
//                 does nothing. Such a press is remembered and replayed as soon
//                 as the delete is finished, and the message is put back where
//                 it was on screen (SillyTavern scrolls to the bottom).
// commitBeforeSend With an edit box open, Send / Continue / Regenerate /
//                 Impersonate ignore the edited text (or are refused). The
//                 press is held, the edit is confirmed first, then the press is
//                 replayed.

import { guardEdits } from '../../core/edit-rescue.js';

const SKIP_TAP = 'a, button, input, textarea, select, label, summary, details > summary, iframe, .menu_button, .mes_buttons, .mes_edit_buttons, .mst-eh-buttons, pre .code-copy, .code-copy, [onclick], .mst-lc-toggle';
const TAP_MS = 450;
const OPEN_WAIT_MS = 12000;
const TAP_PX = 30;
const SEND_BUTTONS = '#send_but, #option_regenerate, #option_continue, #mes_continue, #mes_impersonate, #option_impersonate';
const DELETE_WAIT_MS = 8000;
const COMMIT_WAIT_MS = 3000;

/** @type {null | {
 *   ctx: any, taps: { mes: Element | null, n: number, t: number, x: number, y: number },
 *   deleting: boolean, deleteTimer: number, queued: null | { mesid: string, offset: number },
 *   replaying: Element | null,
 * }} */
let s = null;

const chatEl = () => document.getElementById('chat');
const editor = () => document.getElementById('curEditTextarea');
const mesById = (id) => chatEl()?.querySelector(`.mes[mesid="${CSS.escape(String(id))}"]`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(test, ms) {
    const end = performance.now() + ms;
    while (performance.now() < end) {
        if (test()) return true;
        await wait(50);
    }
    return test();
}

// --- tap to edit

function onPointerDown(event) {
    if (!s || !event.isTrusted || !event.isPrimary) return;
    s.down = { t: event.timeStamp, x: event.clientX, y: event.clientY };
}

function onTextClick(event) {
    if (!s || !event.isTrusted) return;
    const need = Number(s.ctx.options.tapEdit);
    if (!need) return;
    const target = event.target instanceof Element ? event.target : null;
    const text = target?.closest('#chat .mes .mes_text');
    if (!text || target.closest(SKIP_TAP) || editor()) {
        s.taps.n = 0;
        return;
    }
    const mes = text.closest('.mes');
    // the finger's own time: the click itself can be delivered late
    const d = s.down;
    const now = d && event.timeStamp - d.t < 2000 ? d.t : event.timeStamp;
    const x = d ? d.x : event.clientX;
    const y = d ? d.y : event.clientY;
    s.down = null;
    const t = s.taps;
    const near = Math.hypot(x - t.x, y - t.y) <= TAP_PX;
    if (t.mes === mes && now - t.t <= TAP_MS && near) t.n += 1;
    else s.taps = { mes, n: 1, t: now, x, y };
    s.taps.t = now;
    if (s.taps.n < need) return;
    s.taps.n = 0;
    window.getSelection()?.removeAllRanges(); // a triple click selects the paragraph
    mes.querySelector('.mes_edit')?.click();
}

// --- buttons under the edit box

/** Another extension (breeze, for one) already put its own bar next to the edit box. */
function foreignBar(box) {
    for (const el of box.parentElement?.children ?? []) {
        if (el.classList.contains('etk-edit-bottom')) continue; // breeze's: hidden by our css
        if (el === box || el.classList.contains('mst-eh-buttons')) continue;
        // pictures (SceneBook) and other cards also sit next to the box: only a confirm + cancel pair is a bar
        if (el.matches('figure, img, video') || el.querySelector('img, video, canvas')) continue;
        if (el.querySelector('.fa-check') && el.querySelector('.fa-xmark, .fa-times')) return true;
    }
    return false;
}

function addBottomButtons() {
    if (!s?.ctx.options.bottomButtons) return;
    const box = editor();
    if (!box || box.nextElementSibling?.classList.contains('mst-eh-buttons')) return;
    if (foreignBar(box)) return;
    const bar = document.createElement('div');
    bar.className = 'mst-eh-buttons';
    bar.innerHTML = '<div class="menu_button mst-eh-cancel" title="취소"><i class="fa-solid fa-xmark"></i> 취소</div>'
        + '<div class="menu_button mst-eh-done" title="확인"><i class="fa-solid fa-check"></i> 확인</div>';
    box.after(bar);
    // the other bar can come a moment later: step aside if it does
    let frames = 0;
    const check = () => {
        if (!bar.isConnected) return;
        if (foreignBar(box)) { bar.remove(); return; }
        if (++frames < 90) requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
}

function onBottomButton(event) {
    const btn = event.target instanceof Element ? event.target.closest('.mst-eh-done, .mst-eh-cancel') : null;
    if (!btn) return;
    event.preventDefault();
    event.stopPropagation();
    const mes = btn.closest('.mes');
    const which = btn.classList.contains('mst-eh-done') ? '.mes_edit_done' : '.mes_edit_cancel';
    mes?.querySelector(which)?.click();
}

/**
 * The edit box opens a moment after the pencil / hotkey: look for it for a while. With another message still
 * open SillyTavern finishes that one first, and a translator can make it wait for seconds.
 */
function watchForEditor() {
    if (!s?.ctx.options.bottomButtons) return;
    const mine = s.watch = {};
    const before = editor();
    const started = performance.now();
    const look = () => {
        if (s?.watch !== mine) return;
        const box = editor();
        if (box) addBottomButtons();
        const past = performance.now() - started;
        if ((box && box !== before) || past > OPEN_WAIT_MS) return;
        if (past < 700) requestAnimationFrame(look); else setTimeout(look, 100);
    };
    requestAnimationFrame(look);
}

// --- delete, then edit

function onDeleteConfirm(event) {
    if (!s?.ctx.options.deleteThenEdit) return;
    if (!(event.target instanceof Element) || !event.target.closest('#dialogue_del_mes_ok')) return;
    s.deleting = true;
    clearTimeout(s.deleteTimer);
    s.deleteTimer = setTimeout(() => finishDelete(), DELETE_WAIT_MS);
}

function finishDelete() {
    if (!s) return;
    clearTimeout(s.deleteTimer);
    s.deleting = false;
    const q = s.queued;
    s.queued = null;
    if (!q) return;
    // SillyTavern clears delete mode right after this event; replay on the next turn.
    setTimeout(() => {
        const mes = mesById(q.mesid);
        const chat = chatEl();
        if (!s || !mes || !chat || editor()) return;
        const pencil = mes.querySelector('.mes_edit');
        if (!pencil) return;
        s.replaying = pencil;
        pencil.click();
        s.replaying = null;
        watchForEditor();
        // Put the message back where it was before SillyTavern scrolled to the bottom.
        requestAnimationFrame(() => {
            const m = mesById(q.mesid);
            if (!m) return;
            chat.scrollTop += m.getBoundingClientRect().top - chat.getBoundingClientRect().top - q.offset;
        });
    }, 0);
}

function onPencil(event) {
    const pencil = event.target instanceof Element ? event.target.closest('#chat .mes_edit') : null;
    if (!s || !pencil) return;
    if (pencil === s.replaying) return;
    watchForEditor();
    if (!s.ctx.options.deleteThenEdit || !s.deleting) return;
    // Delete mode is still on while the chat saves: remember the press.
    const mes = pencil.closest('.mes');
    const chat = chatEl();
    if (!mes || !chat) return;
    event.stopPropagation();
    event.preventDefault();
    s.queued = { mesid: mes.getAttribute('mesid'), offset: mes.getBoundingClientRect().top - chat.getBoundingClientRect().top };
    s.ctx.log.info(`pencil pressed while the delete is saving: will open #${s.queued.mesid} right after`);
}

// --- confirm the edit before sending

async function commitThen(replay) {
    const box = editor();
    const done = box?.closest('.mes')?.querySelector('.mes_edit_done');
    if (!done) return replay();
    done.click();
    const ok = await until(() => !editor(), COMMIT_WAIT_MS);
    if (!ok) {
        s?.ctx.log.warn('edit was not confirmed in time; the press was dropped so the edit is not lost');
        toastr.warning('고친 글을 먼저 넣지 못해서, 누른 것을 실행하지 않았어요.', 'MyStTheme');
        return;
    }
    replay();
}

function onSendPress(event) {
    if (!s?.ctx.options.commitBeforeSend || !editor()) return;
    const btn = event.target instanceof Element ? event.target.closest(SEND_BUTTONS) : null;
    if (!btn || btn === s.replaying) return;
    event.stopPropagation();
    event.preventDefault();
    commitThen(() => {
        if (!s) return;
        s.replaying = btn;
        btn.click();
        s.replaying = null;
    });
}

function onSendKey(event) {
    if (!s?.ctx.options.commitBeforeSend || event.key !== 'Enter' || event.isComposing) return;
    if (!(event.target instanceof Element) || event.target.id !== 'send_textarea' || !editor()) return;
    const c = s.ctx.st();
    if (typeof c.shouldSendOnEnter === 'function' && !c.shouldSendOnEnter()) return;
    if (event.shiftKey) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    commitThen(() => document.getElementById('send_but')?.click());
}

function onHotkey(event) {
    // Up arrow / Ctrl+Up open an editor without a pencil press.
    if (event.key === 'ArrowUp') watchForEditor();
}

export async function enable(ctx) {
    guardEdits();
    s = { ctx, taps: { mes: null, n: 0, t: 0, x: 0, y: 0 }, deleting: false, deleteTimer: 0, queued: null, replaying: null };
    ctx.listen(window, 'click', onDeleteConfirm, true);
    ctx.listen(window, 'click', onPencil, true);
    ctx.listen(window, 'click', onSendPress, true);
    ctx.listen(window, 'click', onBottomButton, true);
    ctx.listen(window, 'pointerdown', onPointerDown, true);
    ctx.listen(window, 'click', onTextClick, true);
    ctx.listen(window, 'keydown', onSendKey, true);
    ctx.listen(document, 'keydown', onHotkey, false);
    ctx.on(ctx.st().eventTypes.MESSAGE_DELETED, () => { if (s?.deleting) finishDelete(); });
    ctx.cleanup(() => clearTimeout(s?.deleteTimer));
    syncOwnBar(ctx);
    ctx.cleanup(() => document.documentElement.classList.remove('mst-eh-own'));
}

export async function disable() {
    document.querySelectorAll('.mst-eh-buttons').forEach((el) => el.remove());
    s = null;
}

/** While our pair is on, breeze's pair (always on in breeze) is hidden: one pair only. */
function syncOwnBar(ctx) {
    document.documentElement.classList.toggle('mst-eh-own', !!ctx.options.bottomButtons);
}

export function onOptionChange(ctx, key) {
    if (key === 'bottomButtons') {
        syncOwnBar(ctx);
        if (ctx.options.bottomButtons) addBottomButtons();
        else document.querySelectorAll('.mst-eh-buttons').forEach((el) => el.remove());
    }
}
