// Paragraph regeneration: rewrite only the picked paragraphs of the last AI
// reply and put the result in as a new swipe (the original swipe stays).
//
// Opens from a button in the last reply's "…" buttons, or from a button that
// shows under text selected in the last reply (the paragraphs the selection
// touches come checked). Only the last reply: SillyTavern only swipes the last
// message, so a new swipe anywhere else could not be swiped back.
//
// The prompt is SillyTavern's own for a swipe of that reply (request.js), so
// the preset in use, the card, world info and history go in as usual. The
// connection can be the one in use or a connection profile, sent on its own
// without switching SillyTavern's connection. Interpres translates the new
// swipe as it does any swipe.

import * as X from './text.js';
import * as R from './request.js';

/** @type {null | any} */
let s = null;

const toast = () => globalThis.toastr;
const NARROW = 700;
const narrow = () => window.innerWidth < NARROW;
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const st = () => s.ctx.st();

function D() {
    const d = s.ctx.data();
    if (typeof d.profile !== 'string') d.profile = '';
    if (!d.place || typeof d.place !== 'object') d.place = {};
    return d;
}

// ------------------------------------------------------------ message button

const BTN = 'mst-pr-btn';

function makeBtn() {
    const b = document.createElement('div');
    b.className = `mes_button ${BTN} fa-solid fa-arrows-rotate interactable`;
    b.title = '문단만 다시 쓰기';
    b.tabIndex = 0;
    return b;
}

function addButtons() {
    const boxes = [document.querySelector('#message_template .extraMesButtons'), ...document.querySelectorAll('#chat .mes .extraMesButtons')];
    for (const box of boxes) {
        if (box && !box.querySelector(`.${BTN}`)) box.append(makeBtn());
    }
}

function removeButtons() {
    document.querySelectorAll(`.${BTN}`).forEach((b) => b.remove());
}

/** Index of the last message if it is an AI reply that can be swiped. */
function lastReplyId() {
    const chat = st().chat ?? [];
    const id = chat.length - 1;
    const m = chat[id];
    if (!m || m.is_user || m.is_system) return -1;
    return id;
}

function onDocClick(e) {
    const b = e.target instanceof Element ? e.target.closest(`.${BTN}`) : null;
    if (b) {
        e.preventDefault();
        e.stopPropagation();
        const id = Number(b.closest('.mes')?.getAttribute('mesid'));
        if (id !== lastReplyId()) {
            toast()?.info('문단만 다시 쓰기는 마지막 답에서만 할 수 있어요');
            return;
        }
        openFor(id, []);
        return;
    }
    const sel = e.target instanceof Element ? e.target.closest('.mst-pr-selbtn') : null;
    if (sel) {
        e.preventDefault();
        e.stopPropagation();
        openFromSelection();
    }
}

// ------------------------------------------------------------ selection button

/** The last AI reply's text box, if the selection is inside it. */
function selectionInReply() {
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const text = sel.toString();
    if (!text.trim()) return null;
    const node = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
    const box = node?.closest?.('#chat .mes .mes_text');
    if (!box) return null;
    const id = Number(box.closest('.mes')?.getAttribute('mesid'));
    if (id !== lastReplyId() || document.getElementById('curEditTextarea')) return null;
    const rects = sel.getRangeAt(0).getClientRects();
    const last = rects[rects.length - 1] ?? sel.getRangeAt(0).getBoundingClientRect();
    return { id, text, rect: last };
}

function hideSelBtn() {
    s.selBtn?.remove();
    s.selBtn = null;
}

function onSelection() {
    clearTimeout(s.selTimer);
    s.selTimer = setTimeout(() => {
        if (!s) return;
        if (!s.ctx.options.selButton) {
            hideSelBtn();
            return;
        }
        const got = selectionInReply();
        if (got) {
            s.lastSel = { ...got, at: Date.now() };
            showSelBtn(got.rect);
        } else if (!s.pressingSel) {
            hideSelBtn();
        }
    }, 150);
}

function showSelBtn(rect) {
    if (!s.selBtn) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mst-pr-selbtn';
        b.innerHTML = '<i class="fa-solid fa-arrows-rotate"></i><span>문단만 다시 쓰기</span>';
        // phones drop the selection as the button is pressed: remember it was pressed
        b.addEventListener('pointerdown', () => { s.pressingSel = true; });
        document.body.append(b);
        s.selBtn = b;
    }
    const b = s.selBtn;
    const touch = matchMedia('(pointer: coarse)').matches;
    const gap = touch ? 34 : 8;
    const w = b.offsetWidth || 140;
    const h = b.offsetHeight || 40;
    let top = rect.bottom + gap;
    if (top + h > window.innerHeight - 8) top = Math.max(8, rect.top - h - gap);
    const left = Math.min(Math.max(8, rect.right - w / 2), window.innerWidth - w - 8);
    b.style.left = `${Math.round(left)}px`;
    b.style.top = `${Math.round(top)}px`;
    fixTransform(b, left, top);
}

/** SillyTavern's html transform shifts fixed elements: measure and correct. */
function fixTransform(el, left, top) {
    const r = el.getBoundingClientRect();
    const dx = r.left - left;
    const dy = r.top - top;
    if (Math.abs(dx) > 0.5) el.style.left = `${Math.round(left - dx)}px`;
    if (Math.abs(dy) > 0.5) el.style.top = `${Math.round(top - dy)}px`;
}

function openFromSelection() {
    const got = selectionInReply() ?? (s.lastSel && Date.now() - s.lastSel.at < 3000 ? s.lastSel : null);
    s.pressingSel = false;
    hideSelBtn();
    if (!got || got.id !== lastReplyId()) return;
    const pieces = X.split(st().chat[got.id].mes ?? '');
    let nums = X.touched(pieces, got.text);
    if (!nums.length) {
        // the selection was in the translation: same paragraph places
        const tr = trPieces(st().chat[got.id], pieces);
        if (tr) nums = X.touched(tr, got.text);
    }
    document.getSelection()?.removeAllRanges();
    openFor(got.id, nums);
}

/**
 * The translation shown on screen (Interpres keeps it in extra.display_text),
 * cut the same way, numbered like the original when the paragraphs line up.
 */
function trPieces(message, pieces) {
    const shown = message?.extra?.display_text;
    if (!shown || shown === message.mes) return null;
    const tr = X.split(shown).filter((p) => p.n);
    const count = pieces.filter((p) => p.n).length;
    if (tr.length !== count) return null;
    return tr;
}

// ------------------------------------------------------------ window

function openFor(id, nums) {
    const m = st().chat[id];
    if (!m) return;
    close();
    const pieces = X.split(m.mes ?? '');
    if (!pieces.some((p) => p.n)) {
        toast()?.info('다시 쓸 문단이 없어요');
        return;
    }
    const tr = trPieces(m, pieces);
    s.open = {
        id, message: m, swipe: m.swipe_id ?? 0, text: m.mes ?? '',
        pieces, tr: tr ? new Map(tr.map((p) => [p.n, p.text])) : null,
        picked: new Set(nums), wish: '', cands: [], at: -1, busy: null, error: '',
    };
    const win = document.createElement('div');
    win.className = 'mst-pr';
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-label', '문단만 다시 쓰기');
    document.body.append(win);
    s.win = win;
    win.addEventListener('click', onWinClick);
    win.addEventListener('change', onWinChange);
    win.addEventListener('input', onWinInput);
    win.addEventListener('keydown', onWinKey);
    win.addEventListener('pointerdown', onWinPointer);
    paint();
    place();
    const first = win.querySelector('.mst-pr-para.mst-pr-on');
    if (first) first.scrollIntoView({ block: 'center' });
}

function close() {
    if (!s?.win) return;
    if (s.open?.busy) s.open.busy.stopped = true;
    s.win.remove();
    s.win = null;
    s.open = null;
}

function preset() {
    const c = st();
    try {
        return c.getPresetManager?.('openai')?.getSelectedPresetName?.() || c.chatCompletionSettings?.preset_settings_openai || '';
    } catch {
        return '';
    }
}

function paint() {
    const o = s.open;
    if (!s.win || !o) return;
    const list = s.win.querySelector('.mst-pr-list');
    const keep = list?.scrollTop ?? 0;
    const d = D();
    const profs = R.profiles();
    if (d.profile && !profs.some((p) => p.id === d.profile)) d.profile = '';
    const cand = o.at >= 0 ? o.cands[o.at] : null;
    const count = o.pieces.filter((p) => p.n).length;
    const paras = o.pieces.filter((p) => p.n).map((p) => {
        const on = o.picked.has(p.n);
        const fresh = cand?.texts.get(p.n);
        const tr = o.tr?.get(p.n);
        return `<label class="mst-pr-para${on ? ' mst-pr-on' : ''}${fresh ? ' mst-pr-new' : ''}" data-n="${p.n}">
            <input type="checkbox" data-pick="${p.n}"${on ? ' checked' : ''}${o.busy ? ' disabled' : ''}>
            <span class="mst-pr-ptext">${fresh
        ? `<span class="mst-pr-fresh">${esc(fresh)}</span><span class="mst-pr-old">${esc(p.text.trim())}</span>`
        : `${esc(p.text.trim())}${tr ? `<span class="mst-pr-tr">${esc(tr.trim())}</span>` : ''}`}</span>
        </label>`;
    }).join('');
    const nav = o.cands.length ? `<div class="mst-pr-nav">
        <button type="button" class="mst-pr-icon fa-solid fa-chevron-left" data-act="prev" title="이전 결과"${o.at <= 0 ? ' disabled' : ''}></button>
        <span>${o.at + 1}/${o.cands.length}</span>
        <button type="button" class="mst-pr-icon fa-solid fa-chevron-right" data-act="next" title="다음 결과"${o.at >= o.cands.length - 1 ? ' disabled' : ''}></button>
    </div>` : '';
    const pname = preset();
    s.win.innerHTML = `<div class="mst-pr-head" data-drag>
            <i class="fa-solid fa-arrows-rotate"></i><strong>문단만 다시 쓰기</strong><span class="mst-pr-grow"></span>
            <button type="button" class="mst-pr-icon fa-solid fa-xmark" data-act="close" title="닫기"></button>
        </div>
        <div class="mst-pr-picks">
            <label class="mst-pr-pick" title="보낼 연결"><i class="fa-solid fa-plug"></i><small>연결</small>
                <select data-field="profile"${o.busy ? ' disabled' : ''}><option value="">지금 연결</option>${profs.map((p) => `<option value="${esc(p.id)}"${p.id === d.profile ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
            </label>
            <span class="mst-pr-pick mst-pr-fixed" title="프롬프트는 지금 프리셋으로 짜요"><i class="fa-solid fa-sliders"></i><small>프리셋</small><b>${esc(pname || '지금 프리셋')}</b></span>
        </div>
        <div class="mst-pr-list">${paras}</div>
        ${o.error ? `<div class="mst-pr-error">${esc(o.error)}</div>` : ''}
        <input type="text" class="mst-pr-wish" data-field="wish" placeholder="이렇게 바꿔 줘 (비워 둬도 돼요)" value="${esc(o.wish)}" autocomplete="off" enterkeyhint="send"${o.busy ? ' disabled' : ''}>
        <div class="mst-pr-foot">
            <small>문단 ${o.picked.size}/${count} 선택</small>${nav}<span class="mst-pr-grow"></span>
            <span class="mst-pr-acts">${cand && !o.busy ? '<button type="button" class="mst-pr-btn2" data-act="put"><i class="fa-solid fa-check"></i>넣기</button>' : ''}
            ${o.busy
        ? '<button type="button" class="mst-pr-btn2 mst-pr-main" data-act="stop"><i class="fa-solid fa-stop"></i>멈추기</button>'
        : `<button type="button" class="mst-pr-btn2 mst-pr-main" data-act="go"${o.picked.size ? '' : ' disabled'}><i class="fa-solid fa-arrows-rotate"></i>${o.cands.length ? '한 번 더' : '재생성'}</button>`}</span>
        </div>
        <span class="mst-pr-corner" data-size title="크기 바꾸기"></span>`;
    s.win.classList.toggle('mst-pr-busy', !!o.busy);
    const nl = s.win.querySelector('.mst-pr-list');
    if (nl) nl.scrollTop = keep;
}

// ------------------------------------------------------------ place and size

function bounds() {
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    return { vw, vh };
}

function place() {
    const win = s.win;
    if (!win) return;
    const { vw, vh } = bounds();
    let x;
    let y;
    let w;
    let h;
    if (narrow()) {
        // a sheet from the bottom, placed from the top (fixed + bottom breaks under SillyTavern's html transform)
        w = vw - 16;
        h = Math.min(Math.round(vh * 0.82), vh - 16);
        x = 8;
        y = vh - h - 8;
    } else {
        const p = D().place;
        w = Math.min(Math.max(Number(p.w) || 560, 360), vw - 16);
        h = Math.min(Math.max(Number(p.h) || Math.round(vh * 0.75), 320), vh - 16);
        x = Number.isFinite(p.x) ? p.x : Math.round((vw - w) / 2);
        y = Number.isFinite(p.y) ? p.y : Math.round((vh - h) / 2);
        x = Math.min(Math.max(8, x), vw - w - 8);
        y = Math.min(Math.max(8, y), vh - h - 8);
    }
    win.classList.toggle('mst-pr-sheet', narrow());
    Object.assign(win.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    fixTransform(win, x, y);
}

function onWinPointer(e) {
    const t = e.target;
    const drag = t.closest('[data-drag]') && !t.closest('button');
    const size = t.closest('[data-size]');
    if ((!drag && !size) || narrow() || e.button > 0) return;
    e.preventDefault();
    const win = s.win;
    const r = win.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const p = D().place;
    const start = { x: parseFloat(win.style.left), y: parseFloat(win.style.top), w: r.width, h: r.height };
    const move = (ev) => {
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;
        if (drag) {
            p.x = start.x + dx;
            p.y = start.y + dy;
            p.w = start.w;
            p.h = start.h;
        } else {
            p.w = start.w + dx;
            p.h = start.h + dy;
            p.x = start.x;
            p.y = start.y;
        }
        place();
    };
    const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        s?.ctx.saveData();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
}

// ------------------------------------------------------------ presses

function onWinClick(e) {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    const o = s.open;
    if (act === 'close') close();
    else if (act === 'go') regenerate();
    else if (act === 'stop') {
        if (o?.busy) o.busy.stopped = true;
        o.busy = null;
        paint();
    } else if (act === 'prev' && o.at > 0) {
        o.at--;
        paint();
    } else if (act === 'next' && o.at < o.cands.length - 1) {
        o.at++;
        paint();
    } else if (act === 'put') put();
}

function onWinChange(e) {
    const t = e.target;
    const o = s.open;
    if (t.dataset.pick) {
        const n = Number(t.dataset.pick);
        if (t.checked) o.picked.add(n);
        else o.picked.delete(n);
        paint();
    } else if (t.dataset.field === 'profile') {
        D().profile = t.value;
        s.ctx.saveData();
    }
}

function onWinInput(e) {
    if (e.target.dataset.field === 'wish') s.open.wish = e.target.value;
}

function onWinKey(e) {
    if (e.key === 'Enter' && e.target.dataset?.field === 'wish' && !e.isComposing) {
        e.preventDefault();
        if (!s.open.busy && s.open.picked.size) regenerate();
    }
}

function onKey(e) {
    if (e.key !== 'Escape' || !s?.win || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    close();
}

function onOutside(e) {
    if (!s?.win) return;
    const t = e.target;
    if (s.win.contains(t) || t.closest?.(`.${BTN}, .mst-pr-selbtn, dialog, .toast, #toast-container`)) return;
    // a sheet on a phone closes on a press outside; a window on a PC stays (it can be moved aside)
    if (narrow() && !s.open?.busy) close();
}

// ------------------------------------------------------------ the request

/** Has the reply changed since the window opened (another swipe, an edit)? */
function stale(o) {
    const m = st().chat?.[o.id];
    return m !== o.message || (m.swipe_id ?? 0) !== o.swipe || (m.mes ?? '') !== o.text || o.id !== lastReplyId();
}

async function regenerate() {
    const o = s.open;
    if (!o || o.busy || !o.picked.size) return;
    if (R.generating()) {
        toast()?.info('답을 받는 중에는 문단만 다시 쓰기를 할 수 없어요. 다 받은 뒤에 눌러 주세요.');
        return;
    }
    if (stale(o)) {
        toast()?.info('답이 바뀌어서 창을 닫았어요. 다시 열어 주세요.');
        close();
        return;
    }
    const picked = new Set(o.picked);
    const busy = { stopped: false };
    o.busy = busy;
    o.error = '';
    paint();
    const started = new Date();
    try {
        const prompt = await R.buildPrompt();
        if (busy.stopped || s?.open !== o) return;
        prompt.push({ role: 'user', content: X.instruction(o.pieces, picked, o.wish) });
        const answer = await R.send({ profileId: D().profile, messages: prompt });
        if (busy.stopped || s?.open !== o) return;
        const texts = X.parse(answer.text, picked);
        if (!texts.size) {
            o.error = '받은 글에서 고른 문단을 찾지 못했어요. 한 번 더 눌러 주세요.';
            return;
        }
        o.cands.push({ texts, asked: picked, meta: answer, started, finished: new Date() });
        o.at = o.cands.length - 1;
        if (texts.size < picked.size) o.error = `고른 ${picked.size}문단 중 ${texts.size}문단만 받았어요. 받지 못한 문단은 원래 글 그대로예요.`;
    } catch (err) {
        if (busy.stopped) return;
        s?.ctx.log.warn('paragraph regenerate failed', err);
        o.error = `받지 못했어요: ${err?.message || err}`;
    } finally {
        if (o.busy === busy) o.busy = null;
        if (s?.open === o) paint();
    }
}

/** Extra keys that describe one swipe only and must not be copied to the new one. */
const SWIPE_ONLY = ['display_text', 'reasoning_display_text', 'token_count', 'preset_stamp', 'preset_stamp_translation', 'mst_wi', 'breeze_wi',
    'interpres_codeblocks_src', 'interpres_codeblocks_code', 'interpres_codeblocks_original'];

async function put() {
    const o = s.open;
    const cand = o?.cands[o.at];
    if (!cand) return;
    if (R.generating()) {
        toast()?.info('답을 받는 중에는 넣을 수 없어요. 다 받은 뒤에 눌러 주세요.');
        return;
    }
    if (stale(o)) {
        toast()?.info('답이 바뀌어서 넣지 않았어요. 창을 다시 열어 주세요.');
        close();
        return;
    }
    const editing = document.getElementById('curEditTextarea');
    if (editing?.closest('.mes')?.getAttribute('mesid') === String(o.id)) {
        toast()?.info('그 답을 고치는 중이에요. 고치기를 마친 뒤에 넣어 주세요.');
        return;
    }
    const c = st();
    const m = o.message;
    const text = X.merge(o.pieces, cand.texts);
    if (!Array.isArray(m.swipes) || !m.swipes.length) {
        m.swipes = [m.mes];
        m.swipe_id = 0;
    }
    if (!Array.isArray(m.swipe_info)) {
        m.swipe_info = m.swipes.map(() => ({ send_date: m.send_date, gen_started: m.gen_started, gen_finished: m.gen_finished, extra: structuredClone(m.extra ?? {}) }));
    }
    while (m.swipe_info.length < m.swipes.length) m.swipe_info.push({ send_date: m.send_date, extra: {} });
    m.swipes[m.swipe_id ?? 0] = m.mes;
    const extra = structuredClone(m.extra ?? {});
    for (const k of SWIPE_ONLY) delete extra[k];
    if (cand.meta.model) extra.model = cand.meta.model;
    if (cand.meta.api) extra.api = cand.meta.api;
    extra.mst_para_regen = { paragraphs: [...cand.texts.keys()].sort((a, b) => a - b), via: cand.meta.via || '' };
    m.swipes.push(text);
    m.swipe_info.push({ send_date: new Date().toISOString(), gen_started: cand.started, gen_finished: cand.finished, extra });
    const to = m.swipes.length - 1;
    close();
    try {
        await c.swipe.to(null, 'right', { source: 'swipe_picker', message: m, forceMesId: o.id, forceSwipeId: to });
    } catch (err) {
        s?.ctx.log.warn('swipe failed', err);
    }
    if (c.chat?.[o.id]?.swipe_id === to) {
        toast()?.success('새 스와이프로 넣었어요. 왼쪽으로 넘기면 원래 답이 있어요.');
    } else {
        // SillyTavern did not move: the new swipe is there, saved, and can be reached by swiping
        await c.saveChat?.();
        toast()?.warning('새 스와이프는 넣었지만 화면을 넘기지 못했어요. 오른쪽으로 넘겨 보세요.');
    }
}

// ------------------------------------------------------------ module

function onChatChanged() {
    close();
    hideSelBtn();
    addButtons();
}

export async function enable(ctx) {
    s = { ctx, win: null, open: null, selBtn: null, selTimer: 0, lastSel: null, pressingSel: false };
    R.init(ctx);
    addButtons();
    ctx.listen(document, 'click', onDocClick, true);
    ctx.listen(document, 'selectionchange', onSelection);
    ctx.listen(document, 'keydown', onKey, true);
    ctx.listen(document, 'pointerdown', onOutside, true);
    ctx.listen(document, 'pointerup', () => setTimeout(() => { if (s) s.pressingSel = false; }, 400), true);
    ctx.listen(window, 'resize', () => s?.win && place());
    const chatEl = document.getElementById('chat');
    if (chatEl) ctx.listen(chatEl, 'scroll', () => s?.selBtn && hideSelBtn(), { passive: true });
    const t = ctx.st().eventTypes;
    ctx.on(t.CHAT_CHANGED, onChatChanged);
    for (const name of ['CHARACTER_MESSAGE_RENDERED', 'MORE_MESSAGES_LOADED', 'MESSAGE_SWIPED', 'MESSAGE_DELETED']) {
        if (t[name]) ctx.on(t[name], addButtons);
    }
    ctx.cleanup(() => clearTimeout(s?.selTimer));
}

export async function disable() {
    close();
    hideSelBtn();
    removeButtons();
    R.done();
    s = null;
}

/** For tests. */
export const state = () => s;
