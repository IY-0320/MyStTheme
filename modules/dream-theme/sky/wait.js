// The new sky corridor: a butterfly in one line while a reply is on its way.
//
// It stands after the last message, inside #chat, only as a box on the page (the saved chat never knows).
// #chat is a column, so `order` in the CSS keeps it last and it never has to be moved: moving it would
// start the drawing again. SillyTavern's own mark that a reply is being made (body[data-generating])
// decides, so a command or a failed start never leaves it behind.
//
// SillyTavern first says that a reply is being made, then saves the whole chat (seconds in a long one), and
// only then draws the person's own message: the butterfly came before the words it answers. So the words stand
// there from the start as a drawing of the bubble, which goes in the same moment the real one comes.
//
// When the first words come the box is taken away. In its place the new message keeps the same room until
// the reply is done, so the chat does not drop by a butterfly's height and climb up again.

import { esc } from './shell.js';

const LINE = 'M0 132C30 122 56 140 84 128C106 119 120 106 128 92C112 101 99 92 104 80C109 69 130 69 154 70C138 74 127 84 128 94C137 100 148 88 154 70C130 66 97 68 95 50C102 40 91 26 94 11C108-3 140 5 147 28C151 44 153 58 154 70C142 55 138 43 142 37C152 35 163 24 175 11C179 27 165 50 154 70C172 50 198 46 222 48C258 51 286 42 292 12';
const NOT_FOR = new Set(['quiet', 'impersonate']);
const NO_WORDS = new Set(['quiet', 'impersonate', 'regenerate', 'swipe']); // these leave the input as it is

/** 이 after a closed syllable, 가 after an open one. Latin letters and digits by how they are read. */
export function subject(name) {
    const last = [...String(name).replace(/[^\p{L}\p{N}]+$/u, '')].pop() ?? '';
    const code = last.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) return (code - 0xAC00) % 28 ? '이' : '가';
    return /[013678lmnkptbqc]/i.test(last) || /ng$/i.test(name) ? '이' : '가';
}

export function startWait(ctx) {
    const chat = document.getElementById('chat');
    if (!chat) return;
    const ev = ctx.st().eventTypes;
    let asked = null; // { name } of the reply that was asked for
    let box = null;
    let coming = null; // the person's message on its way: { text, draw }
    let mine = null; // its drawing
    let watching = null;
    let roomy = null; // the message that keeps the butterfly's room

    // A fast stream can grow between ST scheduling and receiving its scroll event.
    // Restore the end once, only if the reader stayed with this response.
    let follow = false;
    let finishFrame = 0;
    function release() {
        follow = false;
        cancelAnimationFrame(finishFrame);
        finishFrame = 0;
    }
    for (const type of ['pointerdown', 'wheel', 'touchmove']) ctx.listen(chat, type, release, { passive: true });
    ctx.listen(document, 'keydown', e => {
        if (['ArrowUp', 'PageUp', 'Home'].includes(e.key)) release();
    });
    const canFollow = () => {
        const settings = ctx.st().powerUserSettings;
        return !!settings?.auto_scroll_chat_to_bottom && !settings.waifuMode;
    };
    const atEnd = () => chat.scrollHeight - chat.scrollTop - chat.clientHeight < 100;
    const busy = () => document.body.dataset.generating === 'true';

    /** SillyTavern writes "..." into the coming message: the butterfly already says so. */
    function hideDots() {
        const last = chat.querySelector(':scope > .last_mes') ?? [...chat.querySelectorAll(':scope > .mes')].pop();
        const dots = /^(\.{3}|…)$/.test(last?.querySelector('.mes_text')?.textContent.trim() ?? '');
        for (const m of chat.querySelectorAll('.mst-sk-dots')) if (m !== last || !dots) m.classList.remove('mst-sk-dots');
        if (dots && !last.classList.contains('mst-sk-dots')) last.classList.add('mst-sk-dots');
    }

    function show() {
        if (!asked) return;
        if (coming && !coming.draw) return; // its bubble comes first (arrived)
        const words = asked.name ? `<span>${esc(asked.name)}</span>${subject(asked.name)} 답을 쓰고 있어요` : '답을 쓰고 있어요';
        if (box) {
            box.querySelector('p').innerHTML = words;
            return;
        }
        const stick = canFollow() && atEnd();
        follow = stick;
        giveBackRoom();
        box = document.createElement('div');
        box.className = 'mst-sk-wait';
        box.setAttribute('role', 'status');
        box.innerHTML = `<svg viewBox="0 0 296 140" aria-hidden="true"><path d="${LINE}" pathLength="100"/></svg><p>${words}</p>`;
        if (coming && !mine) drawMine();
        chat.append(box);
        hideDots();
        if (stick) chat.scrollTop = chat.scrollHeight;
        watching = new MutationObserver(hideDots);
        watching.observe(chat, { childList: true, subtree: true, characterData: true });
    }

    function drawMine() {
        const c = ctx.st();
        mine = document.createElement('div');
        mine.className = 'mst-sk-sent';
        mine.innerHTML = `<div><b>${esc(c.name1)}</b><div class="mst-sk-mywords">${c.messageFormatting(coming.text, c.name1, false, true, c.chat.length)}</div></div>`;
        chat.append(mine);
    }
    /** The real message is on the page (still before it is painted). */
    function arrived() {
        coming = null;
        mine?.remove();
        mine = null;
        if (busy()) show();
    }
    const arrivals = new MutationObserver((records) => {
        if (coming && records.some((r) => [...r.addedNodes].some((n) => n instanceof Element && n.classList.contains('mes')))) arrived();
    });
    arrivals.observe(chat, { childList: true });

    /** What the person sends with this, if anything. */
    function sending(type, opts, c) {
        if (NO_WORDS.has(type) || opts?.automatic_trigger) return null;
        let text = String(document.getElementById('send_textarea')?.value ?? '');
        if (!text && (!type || type === 'normal') && c.mainApi === 'openai') text = String(c.chatCompletionSettings?.send_if_empty ?? '').trim();
        const files = document.getElementById('file_form_input')?.files?.length;
        // macros are filled in by SillyTavern, once (some of them do something)
        return text || files ? { text, draw: !!text.trim() && !text.includes('{{') } : null;
    }

    function hide(keepRoom) {
        if (!box) return;
        watching?.disconnect();
        watching = null;
        if (keepRoom) {
            const last = [...chat.querySelectorAll(':scope > .mes')].pop();
            if (last?.classList.contains('mst-sk-dots')) {
                roomy = last;
                last.style.minHeight = `${Math.round(last.offsetHeight + box.offsetHeight)}px`;
                last.style.flexShrink = '0'; // #chat is a flex column: with a set min-height the message would stop growing with its words
            }
        }
        box.remove();
        box = null;
        for (const m of chat.querySelectorAll('.mst-sk-dots')) m.classList.remove('mst-sk-dots');
    }

    function giveBackRoom() {
        if (!roomy) return;
        roomy.style.minHeight = '';
        roomy.style.flexShrink = '';
        roomy = null;
    }

    /** @param {boolean} [gone] another chat is open: nothing of this one is to stay */
    function end(gone = false) {
        asked = null;
        // stopped while the chat is still being saved: the real message comes all the same, so its drawing waits for it
        if (gone || !busy()) {
            coming = null;
            mine?.remove();
            mine = null;
        }
        hide(false);
        giveBackRoom();
    }

    // after the commands: a line that was only a command never asks for a reply
    const afterCommands = ev.GENERATION_AFTER_COMMANDS ?? 'GENERATION_AFTER_COMMANDS';
    const onAsked = (type, opts, dry) => {
        if (dry) return;
        release();
        if (NOT_FOR.has(type) || opts?.quiet_prompt) { asked = null; hide(false); return; }
        const c = ctx.st();
        const id = opts?.force_chid ?? (c.groupId ? undefined : c.characterId);
        asked = { name: String(c.characters?.[id]?.name ?? '').trim() };
        if (!mine) coming = busy() ? null : sending(type, opts, c);
        if (busy()) show();
    };
    ctx.on(afterCommands, onAsked);
    // after those who change the words before they are sent
    const last = () => ctx.st().eventSource.makeLast?.(afterCommands, onAsked);
    ctx.timeout(last, 0);
    ctx.timeout(last, 25000);
    const state = new MutationObserver(() => { if (busy()) show(); else end(); });
    state.observe(document.body, { attributes: true, attributeFilter: ['data-generating'] });

    ctx.on(ev.STREAM_TOKEN_RECEIVED, () => { if (box) { asked = null; hide(true); } });
    for (const e of [ev.MESSAGE_RECEIVED, ev.CHARACTER_MESSAGE_RENDERED]) ctx.on(e, () => { asked = null; hide(false); });
    ctx.on(ev.GENERATION_ENDED, () => {
        end();
        if (!follow) return;
        follow = false;
        finishFrame = requestAnimationFrame(() => {
            finishFrame = 0;
            if (canFollow()) chat.scrollTop = chat.scrollHeight;
        });
    });
    ctx.on(ev.GENERATION_STOPPED, () => { release(); end(); });
    ctx.on(ev.CHAT_CHANGED, () => { release(); end(true); });
    ctx.cleanup(() => { state.disconnect(); arrivals.disconnect(); release(); end(true); });
}
