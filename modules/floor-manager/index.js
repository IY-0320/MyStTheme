// Floor manager: a window over the chat's messages ("floors").
//
// Part 1: the window (sheet from the bottom on phones, a movable window on
// PC), opened from the wand menu or an optional floating button, with three
// tabs:
//   - list: all / character / user / hidden, search by number or words
//     (Korean initials too), order, and per floor a screenshot, hide/unhide
//     (/hide, /unhide) and delete from that floor to the end (/cut).
//   - edit (part 2): "mark" mode — notes on paragraphs and overall requests
//     (quick phrases, context turns, world info / card / persona), sent to
//     the AI (rewrite.js), then a review of each edit (put in / leave out,
//     touch up) and "put n in", which rewrites the floor's text; the text
//     before is kept for one undo. Find and replace (plain or pattern) and saved
//     rules change the floor without the AI. Part 3: "pick several" writes one
//     request into the notes of several paragraphs; "edit by hand" gives a text
//     box per paragraph. Every write to the floor can be undone once.
//   - settings: default connection, context turns, display, floating button,
//     quick phrases, and the user's own extra instruction.
// Quick phrases saved in BaiBai's floor manager are copied once on first use
// (BaiBai's data is only read).

import * as L from './list.js';
import * as S from './settings.js';
import { shoot } from './shot.js';
import * as RW from './rewrite.js';
import * as E from './edit.js';
import * as RP from './replace.js';
import { createChatSaver } from '../../core/chat-save.js';

/** @type {null | any} */
let s = null;

const toast = () => globalThis.toastr;
const NARROW = 700;
const narrow = () => window.innerWidth < NARROW;
const st = () => s.ctx.st();
const D = () => S.defaults(s.ctx.data());

function profiles() {
    const c = st();
    if (c.extensionSettings?.disabledExtensions?.includes('connection-manager')) return [];
    const list = c.extensionSettings?.connectionManager?.profiles;
    return Array.isArray(list) ? list.filter((p) => p?.id).map((p) => ({ id: p.id, name: String(p.name ?? p.id) })) : [];
}

function generating() {
    const stop = document.getElementById('mes_stop');
    return !!stop && getComputedStyle(stop).display !== 'none';
}

const hasChat = () => {
    const c = st();
    return c.characterId !== undefined || !!c.groupId;
};

/** SillyTavern's html transform shifts fixed elements: measure and correct. */
function fixTransform(el, left, top) {
    const r = el.getBoundingClientRect();
    const dx = r.left - left;
    const dy = r.top - top;
    if (Math.abs(dx) > 0.5) el.style.left = `${Math.round(left - dx)}px`;
    if (Math.abs(dy) > 0.5) el.style.top = `${Math.round(top - dy)}px`;
}

// ------------------------------------------------------------ window

function open(tab) {
    if (!s.win) build();
    if (tab) s.ui.tab = tab;
    s.win.hidden = false;
    place();
    paint();
}

function close() {
    if (!s?.win) return;
    s.win.hidden = true;
}

const isOpen = () => !!s?.win && !s.win.hidden;

function toggle() {
    if (isOpen()) close();
    else open();
}

function build() {
    const win = document.createElement('div');
    win.className = 'mst-fm';
    win.hidden = true;
    win.innerHTML = `
        <div class="mst-fm-grip" data-drag></div>
        <div class="mst-fm-head" data-drag>
            <b class="mst-fm-title">층 관리기</b>
            <span class="mst-fm-sub"></span>
            <span class="mst-fm-grow"></span>
            <button type="button" class="mst-fm-icon" data-act="close" title="닫기"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="mst-fm-body"></div>
        <div class="mst-fm-foot" hidden></div>
        <nav class="mst-fm-tabs">
            <button type="button" data-tab="list" title="목록"><i class="fa-solid fa-list"></i><span>목록</span></button>
            <button type="button" data-tab="edit" title="고치기"><i class="fa-solid fa-pen"></i><span>고치기</span></button>
            <button type="button" data-tab="settings" title="설정"><i class="fa-solid fa-sliders"></i><span>설정</span></button>
        </nav>
        <div class="mst-fm-size" data-size></div>`;
    document.body.appendChild(win);
    s.win = win;
    win.addEventListener('click', onClick);
    win.addEventListener('input', onInput);
    win.addEventListener('change', onChange);
    win.addEventListener('keydown', onKeyIn);
    win.addEventListener('pointerdown', onWinPointer);
}

function bounds() {
    return { vw: window.innerWidth, vh: window.visualViewport?.height ?? window.innerHeight };
}

function place() {
    const win = s?.win;
    if (!win || win.hidden) return;
    const { vw, vh } = bounds();
    let x, y, w, h;
    if (narrow()) {
        // a sheet from the bottom, placed from the top (fixed + bottom breaks under SillyTavern's html transform)
        w = vw;
        h = Math.min(Math.round(vh * 0.88), vh - 8);
        x = 0;
        y = vh - h;
    } else {
        const p = D().place;
        w = Math.min(Math.max(Number(p.w) || 520, 380), vw - 16);
        h = Math.min(Math.max(Number(p.h) || Math.round(vh * 0.8), 360), vh - 16);
        x = Number.isFinite(p.x) ? p.x : Math.round(vw - w - 24);
        y = Number.isFinite(p.y) ? p.y : Math.round((vh - h) / 2);
        x = Math.min(Math.max(8, x), vw - w - 8);
        y = Math.min(Math.max(8, y), vh - h - 8);
    }
    win.classList.toggle('mst-fm-sheet', narrow());
    Object.assign(win.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    fixTransform(win, x, y);
}

function onWinPointer(e) {
    const t = e.target;
    const drag = t.closest('[data-drag]') && !t.closest('button');
    const size = t.closest('[data-size]');
    if ((!drag && !size) || e.button > 0) return;
    if (narrow()) {
        if (drag) sheetDrag(e);
        return;
    }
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
        if (drag) Object.assign(p, { x: start.x + dx, y: start.y + dy, w: start.w, h: start.h });
        else Object.assign(p, { w: start.w + dx, h: start.h + dy, x: start.x, y: start.y });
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

// Phone: pull the grip down to close.
function sheetDrag(e) {
    const win = s.win;
    const sy = e.clientY;
    let dy = 0;
    const move = (ev) => {
        dy = Math.max(0, ev.clientY - sy);
        win.style.transform = dy ? `translateY(${dy}px)` : '';
    };
    const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        win.style.transform = '';
        if (dy > 90) close();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
}

// ------------------------------------------------------------ paint

function opts() {
    const d = D();
    return { useTr: d.useTr, hideThinking: d.hideThinking };
}

// ------------------------------------------------------------ edit tab

function newEdit(n) {
    const c = st();
    const d = D();
    const m = c.chat[n];
    return {
        n, msg: m, snap: m.mes, pieces: RW.split(m.mes ?? ''), notes: {}, openPara: null,
        overall: '', phraseIds: [], rounds: d.rounds, wi: d.ctxWi, char: d.ctxChar, user: d.ctxUser,
        overallOpen: true, mode: 'mark', view: 'mark', busy: null, result: null, error: '', picker: null, pickQuery: '',
        multi: [], bulk: '', bulkPhraseIds: [], drafts: null, find: '', repl: '', regex: false, replaceOpen: false, ruleEdit: null,
    };
}

/** The edit state for the picked floor; rebuilt when the floor's text changed. */
function edState() {
    const c = st();
    const n = s.ui.floor;
    const m = n !== null ? c.chat[n] : null;
    if (!m) {
        s.ed = null;
        return null;
    }
    const ed = s.ed;
    if (ed && ed.n === n && ed.msg === m && ed.snap === m.mes) return ed;
    if (ed?.busy) return ed;
    const had = ed && ed.n === n && (Object.keys(ed.notes).length || ed.result || (ed.drafts && ed.drafts.some((t, i) => t !== ed.pieces[i]?.text)));
    s.ed = Object.assign(newEdit(n), ed && ed.n === n ? keepView(ed) : {});
    if (had) s.ed.error = '층 글이 바뀌어서 표시를 새로 시작했어요.';
    return s.ed;
}

const overallText = (ed) => {
    const d = D();
    const ph = ed.phraseIds.map((id) => d.phrases.find((p) => p.id === id)?.text).filter(Boolean);
    return [...ph, ed.overall.trim()].filter(Boolean).join('\n');
};

function editHtml() {
    if (!hasChat()) return '<p class="mst-fm-hint">먼저 채팅을 열어 주세요.</p>';
    const ed = edState();
    if (!ed) return '<p class="mst-fm-hint">목록에서 고칠 층을 눌러 주세요.</p>';
    const undo = s.undo && s.undo.n === ed.n && s.undo.msg === ed.msg && ed.msg.mes === s.undo.after;
    const head = E.headHtml(ed.msg, ed, undo);
    if (ed.view === 'result' && ed.result) return head + E.resultHtml(ed);
    return head + E.markHtml(D(), ed.msg, ed, RW.trPieces(ed.msg, ed.pieces));
}

function footHtml() {
    const ed = s.ui.tab === 'edit' && hasChat() ? s.ed : null;
    if (!ed) return '';
    return E.footHtml(ed, RW.profiles(st()), D().profile);
}

async function generate() {
    const ed = s.ed;
    if (!ed || ed.busy) return;
    const c = st();
    if (c.chat[ed.n] !== ed.msg || ed.msg.mes !== ed.snap) {
        paint();
        return toast()?.warning('층 글이 바뀌었어요. 다시 확인해 주세요.');
    }
    const busy = { stopped: false, ac: new AbortController() };
    ed.busy = busy;
    ed.error = '';
    paint();
    try {
        const messages = await RW.buildMessages(c, {
            n: ed.n, pieces: ed.pieces, notes: ed.notes, overall: overallText(ed),
            rounds: ed.rounds, wi: ed.wi, char: ed.char, user: ed.user, myPrompt: D().myPrompt,
        });
        const text = await RW.send(c, { profileId: D().profile, messages, signal: busy.ac.signal });
        if (busy.stopped || !s || s.ed !== ed) return;
        ed.result = { raw: text, patches: RW.parse(text, ed.pieces, ed.notes, !!overallText(ed).trim()) };
        ed.view = 'result';
    } catch (error) {
        if (busy.stopped || !s) return;
        s.ctx.log.error('rewrite failed', error);
        ed.error = `보내지 못했어요: ${error?.message || error}`;
    } finally {
        if (s && ed.busy === busy) {
            ed.busy = null;
            paint();
        }
    }
}

function stopGen() {
    const ed = s.ed;
    if (!ed?.busy) return;
    ed.busy.stopped = true;
    try { ed.busy.ac.abort(); } catch { /* already done */ }
    try { if (!D().profile) st().stopGeneration?.(); } catch { /* nothing running */ }
    ed.busy = null;
    paint();
}

function editingFloor(n) {
    const box = document.getElementById('curEditTextarea');
    return !!box && box.closest('.mes')?.getAttribute('mesid') === String(n);
}

/** Resolves to false when the chat was changed in the meantime. The save is tried again when another one is in its way. */
async function writeFloor(n, text) {
    const c = st();
    const m = c.chat[n];
    m.mes = text;
    if (Array.isArray(m.swipes) && Number.isInteger(m.swipe_id) && m.swipe_id >= 0 && m.swipe_id < m.swipes.length) m.swipes[m.swipe_id] = text;
    s.save(m); // before the others are told: they may take long, and the chat may be left meanwhile
    await c.eventSource.emit(c.eventTypes.MESSAGE_EDITED, n);
    if (!s || st().chat[n] !== m) return false;
    c.updateMessageBlock(n, m);
    await c.eventSource.emit(c.eventTypes.MESSAGE_UPDATED, n);
    if (!s || st().chat[n] !== m) return false;
    s.save(m); // what they added to it
    return true;
}

/** Write new text into the edited floor (checks first), keep the old text for one undo. */
// What the edit tab keeps open across a write or an undo.
function keepView(ed) {
    return { find: ed.find, repl: ed.repl, regex: ed.regex, replaceOpen: ed.replaceOpen, overallOpen: ed.overallOpen, ruleEdit: ed.ruleEdit };
}

async function applyText(next, done) {
    const ed = s.ed;
    const c = st();
    if (generating()) return toast()?.warning('답을 받는 중에는 바꿀 수 없어요.');
    if (c.chat[ed.n] !== ed.msg || ed.msg.mes !== ed.snap) return toast()?.warning('그사이 층 글이 바뀌었어요. 다시 열어 주세요.');
    if (editingFloor(ed.n)) return toast()?.warning('채팅에서 이 층을 고치는 중이에요. 먼저 끝내 주세요.');
    if (next === ed.snap) return toast()?.info('바뀐 게 없어요.');
    try {
        if (!await writeFloor(ed.n, next)) return;
    } catch (error) {
        s.ctx.log.error('write failed', error);
        return toast()?.error('층에 넣지 못했어요.');
    }
    s.undo = { n: ed.n, msg: ed.msg, before: ed.snap, after: ed.msg.mes, chat: c.getCurrentChatId?.() };
    s.ed = Object.assign(newEdit(ed.n), keepView(ed));
    toast()?.success(done);
    paint();
}

async function putIn() {
    const ed = s.ed;
    if (!ed?.result || ed.busy) return;
    const k = ed.result.patches.filter((p) => p.take).length;
    await applyText(RW.apply(ed.pieces, ed.result.patches), `#${ed.n} 층에 ${k}개를 넣었어요.`);
}

function manualText(ed) {
    const kept = ed.pieces.map((p, i) => ({ ...p, text: ed.drafts[i] })).filter((p) => p.text.trim() !== '');
    if (kept.length) kept[kept.length - 1] = { ...kept[kept.length - 1], sep: ed.pieces[ed.pieces.length - 1]?.sep ?? '' };
    return RW.join(kept);
}

async function runReplace(rules, what) {
    const ed = s.ed;
    let got;
    try {
        got = RP.runRules(ed.snap ?? '', rules);
    } catch (error) {
        return toast()?.warning(`정규식이 잘못됐어요: ${error?.message || error}`);
    }
    if (!got.count) return toast()?.info(`${what}: 이 층에 맞는 곳이 없어요.`);
    if (got.text === ed.snap) return toast()?.info(`${what}: 바꿔도 글이 같아요.`);
    await applyText(got.text, `${what}: ${got.count}군데를 바꿨어요.`);
}

async function undoPut() {
    const u = s.undo;
    const c = st();
    if (!u) return;
    if (c.chat[u.n] !== u.msg || u.msg.mes !== u.after || (u.chat && c.getCurrentChatId?.() !== u.chat)) {
        s.undo = null;
        paint();
        return toast()?.warning('그 뒤에 글이 바뀌어서 되돌릴 수 없어요.');
    }
    if (generating()) return toast()?.warning('답을 받는 중에는 되돌릴 수 없어요.');
    if (editingFloor(u.n)) return toast()?.warning('채팅에서 이 층을 고치는 중이에요. 먼저 끝내 주세요.');
    if (!await writeFloor(u.n, u.before)) return;
    s.undo = null;
    const prev = s.ed?.n === u.n ? s.ed : null;
    s.ed = Object.assign(newEdit(u.n), prev ? keepView(prev) : {});
    toast()?.success('고치기 전 글로 되돌렸어요.');
    paint();
}

function editAct(act, t) {
    const ed = s.ed;
    if (!ed) return false;
    const pn = Number(t.closest('[data-para]')?.dataset.para);
    const pi = Number(t.closest('[data-patch]')?.dataset.patch);
    const patch = Number.isInteger(pi) ? ed.result?.patches[pi] : null;
    switch (act) {
        case 'para':
            if (ed.openPara !== pn) {
                ed.openPara = pn;
                ed.picker = null;
                s.focusNote = pn;
            }
            break;
        case 'paradone':
            ed.openPara = null;
            ed.picker = null;
            break;
        case 'unmark':
            delete ed.notes[ed.openPara];
            ed.openPara = null;
            ed.picker = null;
            break;
        case 'overallfold':
            ed.overallOpen = !ed.overallOpen;
            break;
        case 'picker': {
            const where = t.closest('[data-where]')?.dataset.where;
            ed.picker = ed.picker === where ? null : where;
            ed.pickQuery = '';
            break;
        }
        case 'pickphrase': {
            const p = D().phrases.find((x) => x.id === Number(t.closest('[data-pid]')?.dataset.pid));
            const where = t.closest('[data-where]')?.dataset.where;
            if (p && where === 'bulk') {
                if (!ed.bulkPhraseIds.includes(p.id)) ed.bulkPhraseIds.push(p.id);
            } else if (p && where === 'overall') {
                if (!ed.phraseIds.includes(p.id)) ed.phraseIds.push(p.id);
            } else if (p && where?.startsWith('p')) {
                const n = Number(where.slice(1));
                const cur = String(ed.notes[n] ?? '').trim();
                ed.notes[n] = cur ? `${cur}\n${p.text}` : p.text;
            }
            ed.picker = null;
            break;
        }
        case 'unphrase': {
            const id = Number(t.closest('[data-pid]')?.dataset.pid);
            if (ed.mode === 'multi') ed.bulkPhraseIds = ed.bulkPhraseIds.filter((x) => x !== id);
            else ed.phraseIds = ed.phraseIds.filter((x) => x !== id);
            break;
        }
        case 'replacefold':
            ed.replaceOpen = !ed.replaceOpen;
            break;
        case 'replace':
            if (ed.find) void runReplace([{ pattern: ed.find, replacement: ed.repl, isRegex: ed.regex }], '찾아 바꾸기');
            return true;
        case 'rrun': {
            const on = D().rules.filter((r) => r.enabled);
            if (on.length) void runReplace(on, `규칙 ${on.length}개`);
            return true;
        }
        case 'rquick':
            ed.ruleEdit = { id: S.newId(), name: '', pattern: ed.find, replacement: ed.repl, isRegex: ed.regex, enabled: true };
            break;
        case 'radd':
            ed.ruleEdit = { id: S.newId(), name: '', pattern: '', replacement: '', isRegex: false, enabled: true };
            break;
        case 'redit': {
            const r = D().rules.find((x) => x.id === Number(t.closest('[data-rid]')?.dataset.rid));
            if (r) ed.ruleEdit = { ...r };
            break;
        }
        case 'rcancel':
            ed.ruleEdit = null;
            break;
        case 'rsave': {
            const r = ed.ruleEdit;
            if (!r?.name.trim() || !r.pattern) {
                toast()?.warning('규칙 이름과 찾을 말을 적어 주세요.');
                return true;
            }
            try {
                RP.makeRe(r.pattern, r.isRegex);
            } catch (error) {
                toast()?.warning(`정규식이 잘못됐어요: ${error?.message || error}`);
                return true;
            }
            const d = D();
            const i = d.rules.findIndex((x) => x.id === r.id);
            const rule = { ...r, name: r.name.trim() };
            if (i >= 0) d.rules[i] = rule;
            else d.rules.push(rule);
            ed.ruleEdit = null;
            s.ctx.saveData();
            toast()?.success('규칙을 저장했어요.');
            break;
        }
        case 'rdel': {
            const d = D();
            d.rules = d.rules.filter((x) => x.id !== ed.ruleEdit?.id);
            ed.ruleEdit = null;
            s.ctx.saveData();
            break;
        }
        case 'multipick': {
            const i = ed.multi.indexOf(pn);
            if (i >= 0) ed.multi.splice(i, 1);
            else ed.multi.push(pn);
            break;
        }
        case 'multicancel':
            ed.mode = 'mark';
            ed.multi = [];
            ed.bulk = '';
            ed.bulkPhraseIds = [];
            break;
        case 'multiapply': {
            const d = D();
            const add = [...ed.bulkPhraseIds.map((id) => d.phrases.find((p) => p.id === id)?.text).filter(Boolean), ed.bulk.trim()].filter(Boolean).join('\n');
            if (!ed.multi.length || !add) return true;
            for (const n of ed.multi) {
                const cur = String(ed.notes[n] ?? '').trim();
                ed.notes[n] = cur ? `${cur}\n${add}` : add;
            }
            toast()?.success(`${ed.multi.length}문단에 요구를 넣었어요.`);
            ed.mode = 'mark';
            ed.multi = [];
            ed.bulk = '';
            ed.bulkPhraseIds = [];
            break;
        }
        case 'manualdrop':
            ed.drafts = ed.pieces.map((p) => p.text);
            break;
        case 'manualsave':
            void applyText(manualText(ed), `#${ed.n} 층을 저장했어요.`);
            return true;
        case 'gen':
            void generate();
            return true;
        case 'stop':
            stopGen();
            return true;
        case 'backmark':
            ed.view = 'mark';
            break;
        case 'showresult':
            ed.view = 'result';
            break;
        case 'patchon':
        case 'patchoff':
            if (patch) patch.take = act === 'patchon';
            break;
        case 'patchedit':
            if (patch) patch.editing = !patch.editing;
            break;
        case 'put':
            void putIn();
            return true;
        case 'undo':
            void undoPut();
            return true;
        default:
            return false;
    }
    paint();
    return true;
}

function paint() {
    if (!isOpen()) return;
    const c = st();
    const d = D();
    const body = s.win.querySelector('.mst-fm-body');
    const keep = s.ui.tab === s.painted ? body.scrollTop : 0;
    s.win.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === s.ui.tab));
    const sub = s.win.querySelector('.mst-fm-sub');
    sub.textContent = hasChat() ? `${c.name2 ?? ''}` : '';
    // keep the focused text box while redrawing
    const act = document.activeElement;
    const focusAttr = act?.closest?.('.mst-fm') ? ['data-field', 'data-note', 'data-patchtext', 'data-pf', 'data-draft', 'data-rf'].find((a) => act.hasAttribute(a)) : null;
    const focus = focusAttr ? `[${focusAttr}="${act.getAttribute(focusAttr)}"]` : null;
    const caret = focus ? act.selectionStart : null;
    if (s.ui.tab === 'list') {
        s.list = L.rows(c.chat ?? [], { filter: d.filter, order: d.order, query: s.ui.query }, opts(), s.cache);
        body.innerHTML = L.listHtml({ chat: c.chat ?? [], view: { filter: d.filter, order: d.order, query: s.ui.query }, opts: opts(), list: s.list, shown: s.ui.shown, shooting: s.shooting, hasChat: hasChat() });
    } else if (s.ui.tab === 'edit') {
        body.innerHTML = editHtml();
    } else {
        body.innerHTML = S.settingsHtml({ d, profiles: profiles(), ui: s.ui, hasBaibai: Array.isArray(c.extensionSettings?.baibai_pen?.phrases) || Array.isArray(c.extensionSettings?.baibai_pen?.replaceRules) });
    }
    const foot = s.win.querySelector('.mst-fm-foot');
    const fh = footHtml();
    foot.hidden = !fh;
    foot.innerHTML = fh;
    if (s.focusNote !== undefined && s.focusNote !== null) {
        const box = body.querySelector(`[data-note="${s.focusNote}"]`);
        s.focusNote = null;
        if (box) {
            box.focus({ preventScroll: true });
            box.selectionStart = box.selectionEnd = box.value.length;
            return void (s.painted = s.ui.tab);
        }
    }
    if (focus) {
        const el = s.win.querySelector(focus);
        if (el) {
            el.focus({ preventScroll: true });
            try { el.setSelectionRange(caret, caret); } catch { /* not a text box */ }
        }
    }
    body.scrollTop = keep;
    s.painted = s.ui.tab;
}

let soon = 0;
function paintSoon() {
    if (!isOpen()) return;
    clearTimeout(soon);
    soon = setTimeout(() => s && paint(), 120);
}

// ------------------------------------------------------------ floor actions

async function slash(cmd) {
    const c = st();
    const run = c.executeSlashCommandsWithOptions ?? null;
    if (run) return run(cmd, { handleParserErrors: true, handleExecutionErrors: true });
    return c.executeSlashCommands(cmd);
}

async function toggleHidden(n) {
    const m = st().chat[n];
    if (!m) return;
    if (generating()) return toast()?.warning('답을 받는 중에는 바꿀 수 없어요.');
    await slash(`/${m.is_system ? 'unhide' : 'hide'} ${n}`);
    paint();
}

async function cutFrom(n) {
    const c = st();
    const len = c.chat.length;
    if (!c.chat[n]) return;
    if (generating()) return toast()?.warning('답을 받는 중에는 지울 수 없어요.');
    const k = len - n;
    const text = k === 1
        ? `#${n} 층을 지울까요?`
        : `#${n} 층부터 맨 끝까지 <b>${k}개</b> 층을 지울까요?<br><small>바이바이처럼 그 층 뒤의 층도 모두 지워져요.</small>`;
    const ok = await c.callGenericPopup(text, c.POPUP_TYPE.CONFIRM, '', { okButton: '지우기', cancelButton: '취소' });
    if (!ok || !s) return;
    if (st().chat.length !== len) return toast()?.warning('그사이 채팅이 바뀌었어요. 다시 눌러 주세요.');
    await slash(`/cut ${n}-${len - 1}`);
    if (s.ui.floor !== null && s.ui.floor >= n) s.ui.floor = null;
    s.cache.clear();
    toast()?.success(k === 1 ? `#${n} 층을 지웠어요.` : `${k}개 층을 지웠어요.`);
    paint();
}

async function shotFloor(n) {
    if (s.shooting !== null) return;
    s.shooting = n;
    paint();
    toast()?.info(`#${n} 층 스크린샷을 만드는 중…`, '', { timeOut: 2500 });
    // let the toast and the spinner draw before the capture holds the page
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
    try {
        const r = await shoot(s.ctx, n);
        toast()?.success(`스크린샷을 저장했어요: ${r.file}`);
    } catch (error) {
        s?.ctx.log.error('screenshot failed', error);
        toast()?.error('스크린샷을 만들지 못했어요.');
    } finally {
        if (s) {
            s.shooting = null;
            paint();
        }
    }
}

// ------------------------------------------------------------ presses

function onClick(e) {
    const t = e.target;
    const tab = t.closest('[data-tab]')?.dataset.tab;
    if (tab) {
        s.ui.tab = tab;
        s.ui.phraseEdit = null;
        return paint();
    }
    const filter = t.closest('[data-filter]')?.dataset.filter;
    if (filter) {
        D().filter = filter;
        s.ctx.saveData();
        s.ui.shown = L.PAGE;
        return paint();
    }
    const mode = t.closest('[data-mode]')?.dataset.mode;
    if (mode && s.ed && !s.ed.busy) {
        const ed = s.ed;
        if (mode === ed.mode) return;
        if (ed.mode === 'manual' && ed.drafts.some((x, i) => x !== ed.pieces[i].text) && !window.confirm('직접 고친 글을 저장하지 않고 나갈까요?')) return;
        ed.mode = mode;
        ed.openPara = null;
        ed.picker = null;
        ed.multi = [];
        ed.bulk = '';
        ed.bulkPhraseIds = [];
        ed.drafts = mode === 'manual' ? ed.pieces.map((p) => p.text) : null;
        return paint();
    }
    const act = t.closest('[data-act]')?.dataset.act;
    if (act && s.ui.tab === 'edit' && editAct(act, t)) return;
    const cardEl = t.closest('.mst-fm-card');
    const n = cardEl ? Number(cardEl.dataset.floor) : null;
    if (act === 'close') return close();
    if (act === 'order') {
        D().order = D().order === 'asc' ? 'desc' : 'asc';
        s.ctx.saveData();
        return paint();
    }
    if (act === 'more') {
        s.ui.shown += L.PAGE;
        return paint();
    }
    if (act === 'shot' && n !== null) return void shotFloor(n);
    if (act === 'hide' && n !== null) return void toggleHidden(n);
    if (act === 'cut' && n !== null) return void cutFrom(n);
    if (cardEl && !act) {
        s.ui.floor = n;
        s.ui.tab = 'edit';
        return paint();
    }
    phraseAct(act, t);
}

function phraseAct(act, t) {
    const d = D();
    const pid = Number(t.closest('[data-pid]')?.dataset.pid);
    const ph = d.phrases.find((p) => p.id === pid);
    if (act === 'padd') s.ui.phraseEdit = { id: 0, name: '', text: '' };
    else if (act === 'pedit' && ph) s.ui.phraseEdit = { id: ph.id, name: ph.name, text: ph.text };
    else if (act === 'pcancel') s.ui.phraseEdit = null;
    else if (act === 'ppin' && ph) {
        ph.pin = !ph.pin;
        s.ctx.saveData();
    } else if (act === 'psave') {
        const e = s.ui.phraseEdit;
        const name = String(e?.name ?? '').trim();
        const text = String(e?.text ?? '').trim();
        if (!name || !text) return toast()?.warning('이름과 요구를 둘 다 적어 주세요.');
        const old = d.phrases.find((p) => p.id === e.id);
        if (old) Object.assign(old, { name, text });
        else d.phrases.push({ id: S.newId(), name, text, pin: false });
        s.ui.phraseEdit = null;
        s.ctx.saveData();
        toast()?.success('빠른 문구를 저장했어요.');
    } else if (act === 'pdel' && s.ui.phraseEdit?.id) {
        d.phrases = d.phrases.filter((p) => p.id !== s.ui.phraseEdit.id);
        s.ui.phraseEdit = null;
        s.ctx.saveData();
    } else if (act === 'pimport') {
        const k = Math.max(0, S.importBaibai(st(), d));
        const r = Math.max(0, RP.importBaibaiRules(st(), d, S.newId));
        d.imported.phrases = true;
        d.imported.rules = true;
        s.ctx.saveData();
        toast()?.[k + r > 0 ? 'success' : 'info'](k + r > 0 ? `빠른 문구 ${k}개, 바꾸기 규칙 ${r}개를 가져왔어요.` : '새로 가져올 게 없어요.');
    } else return;
    paint();
}

function onInput(e) {
    const t = e.target;
    const f = t.dataset.field;
    if (f === 'query') {
        s.ui.query = t.value;
        s.ui.shown = L.PAGE;
        clearTimeout(s.qTimer);
        s.qTimer = setTimeout(() => s && paint(), 150);
    } else if (f === 'pickQuery' && s.ed) {
        s.ed.pickQuery = t.value;
        paint();
    } else if (f === 'overall' && s.ed) {
        s.ed.overall = t.value;
        refreshFoot();
    } else if ((f === 'find' || f === 'repl') && s.ed) {
        s.ed[f] = t.value;
        s.win.querySelectorAll('[data-act="replace"], [data-act="rquick"]').forEach((b) => { b.disabled = !s.ed.find; });
    } else if (f === 'bulk' && s.ed) {
        s.ed.bulk = t.value;
        refreshFoot();
    } else if (t.dataset.draft !== undefined && s.ed?.drafts) {
        s.ed.drafts[Number(t.dataset.draft)] = t.value;
        t.closest('.mst-fm-para')?.classList.toggle('marked', t.value !== s.ed.pieces[Number(t.dataset.draft)]?.text);
        refreshFoot();
    } else if (t.dataset.rf && s.ed?.ruleEdit && t.type !== 'checkbox') {
        s.ed.ruleEdit[t.dataset.rf] = t.value;
    } else if (t.dataset.note && s.ed) {
        s.ed.notes[Number(t.dataset.note)] = t.value;
        refreshFoot();
    } else if (t.dataset.patchtext && s.ed?.result) {
        const p = s.ed.result.patches[Number(t.dataset.patchtext)];
        if (p) p.text = t.value;
    } else if (f === 'phraseQuery') {
        s.ui.phraseQuery = t.value;
        paint();
    } else if (t.dataset.pf && s.ui.phraseEdit) {
        s.ui.phraseEdit[t.dataset.pf] = t.value;
    } else if (t.dataset.set === 'myPrompt') {
        D().myPrompt = t.value;
        clearTimeout(s.saveTimer);
        s.saveTimer = setTimeout(() => s?.ctx.saveData(), 500);
    } else if (t.type === 'range' && t.dataset.set) {
        setPath(t.dataset.set, Number(t.value));
        const small = t.closest('.mst-fm-row')?.querySelector('small');
        if (small) small.textContent = t.dataset.set === 'orb.size' ? `${t.value}px` : `${t.value}%`;
        placeOrb();
    }
}

function setPath(path, v) {
    const d = D();
    const [a, b] = path.split('.');
    if (b) d[a][b] = v;
    else d[a] = v;
}

function refreshFoot() {
    const foot = s.win.querySelector('.mst-fm-foot');
    const fh = footHtml();
    foot.hidden = !fh;
    foot.innerHTML = fh;
}

function onChange(e) {
    const t = e.target;
    const f = t.dataset.field;
    if (s.ed && ['rounds', 'wi', 'char', 'user'].includes(f)) {
        const d = D();
        if (f === 'rounds') s.ed.rounds = Math.min(Math.max(Math.round(Number(t.value) || 0), 0), 20);
        else {
            s.ed[f] = t.checked;
            d[`ctx${f === 'wi' ? 'Wi' : f === 'char' ? 'Char' : 'User'}`] = t.checked;
            s.ctx.saveData();
        }
        return;
    }
    if (f === 'regex' && s.ed) {
        s.ed.regex = t.checked;
        return;
    }
    if (t.dataset.rf === 'isRegex' && s.ed?.ruleEdit) {
        s.ed.ruleEdit.isRegex = t.checked;
        return;
    }
    if (t.dataset.ruleon) {
        const r = D().rules.find((x) => x.id === Number(t.dataset.ruleon));
        if (r) {
            r.enabled = t.checked;
            s.ctx.saveData();
            paint();
        }
        return;
    }
    if (f === 'profile') {
        D().profile = t.value;
        s.ctx.saveData();
        return;
    }
    const k = t.dataset.set;
    if (!k || k === 'myPrompt') return;
    if (t.type === 'checkbox') setPath(k, t.checked);
    else if (t.type === 'number') setPath(k, Number(t.value));
    else if (t.type === 'range') setPath(k, Number(t.value));
    else setPath(k, t.value);
    S.defaults(s.ctx.data());
    s.ctx.saveData();
    if (k.startsWith('orb.')) placeOrb();
    if (k === 'useTr' || k === 'hideThinking' || k === 'rounds') paint();
}

function onKeyIn(e) {
    const card = e.target.closest?.('.mst-fm-card');
    if (card && e.key === 'Enter' && e.target === card) {
        e.preventDefault();
        card.click();
    }
}

function onKey(e) {
    if (e.key !== 'Escape' || !isOpen() || document.querySelector('dialog[open]')) return;
    if (s.ui.phraseEdit) {
        s.ui.phraseEdit = null;
        paint();
    } else if (s.ui.tab === 'edit' && s.ed && (s.ed.picker || s.ed.openPara !== null || s.ed.ruleEdit)) {
        if (s.ed.ruleEdit) s.ed.ruleEdit = null;
        else if (s.ed.picker) s.ed.picker = null;
        else s.ed.openPara = null;
        paint();
    } else close();
    e.preventDefault();
}

// ------------------------------------------------------------ wand menu and floating button

const WAND_ID = 'mst_fm_wand';

function addWand() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById(WAND_ID)) return;
    const row = document.createElement('div');
    row.id = WAND_ID;
    row.className = 'list-group-item flex-container flexGap5 interactable';
    row.tabIndex = 0;
    row.innerHTML = '<div class="fa-solid fa-layer-group extensionsMenuExtensionButton"></div><span>층 관리기</span>';
    row.addEventListener('click', () => open());
    menu.appendChild(row);
}

function placeOrb() {
    const d = D();
    if (!d.orb.on) {
        s.orb?.remove();
        s.orb = null;
        return;
    }
    if (!s.orb) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mst-fm-orb';
        b.title = '층 관리기';
        b.innerHTML = '<i class="fa-solid fa-layer-group"></i>';
        b.addEventListener('pointerdown', orbPointer);
        b.addEventListener('click', (e) => {
            if (s.orbMoved) {
                s.orbMoved = false;
                e.preventDefault();
                return;
            }
            toggle();
        });
        document.body.appendChild(b);
        s.orb = b;
    }
    const size = d.orb.size;
    const { vw, vh } = bounds();
    let x = Number.isFinite(d.orb.x) ? d.orb.x : vw - size - 14;
    let y = Number.isFinite(d.orb.y) ? d.orb.y : Math.round(vh * 0.62);
    x = Math.min(Math.max(4, x), vw - size - 4);
    y = Math.min(Math.max(4, y), vh - size - 4);
    Object.assign(s.orb.style, { width: `${size}px`, height: `${size}px`, left: `${x}px`, top: `${y}px`, opacity: String(d.orb.opacity / 100), fontSize: `${Math.round(size * 0.4)}px` });
    fixTransform(s.orb, x, y);
}

function orbPointer(e) {
    if (e.button > 0) return;
    const d = D();
    const sx = e.clientX;
    const sy = e.clientY;
    const r = s.orb.getBoundingClientRect();
    const start = { x: Number.isFinite(d.orb.x) ? d.orb.x : r.left, y: Number.isFinite(d.orb.y) ? d.orb.y : r.top };
    s.orbMoved = false;
    const move = (ev) => {
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;
        if (!s.orbMoved && Math.hypot(dx, dy) < 6) return;
        s.orbMoved = true;
        d.orb.x = start.x + dx;
        d.orb.y = start.y + dy;
        placeOrb();
    };
    const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        if (s?.orbMoved) s.ctx.saveData();
    };
    s.orb.setPointerCapture?.(e.pointerId);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
}

// ------------------------------------------------------------ module

export async function enable(ctx) {
    s = {
        save: createChatSaver(300),
        ctx, win: null, orb: null, ed: null, undo: null, focusNote: null, orbMoved: false, list: [], cache: new Map(), shooting: null, painted: null,
        ui: { tab: 'list', query: '', shown: L.PAGE, floor: null, phraseEdit: null, phraseQuery: '' },
    };
    const d = D();
    const before = JSON.stringify(d.imported);
    if (!d.imported.phrases) {
        const k = S.importBaibai(ctx.st(), d);
        if (k >= 0) d.imported.phrases = true;
        if (k > 0) ctx.log.info(`imported ${k} quick phrases from BaiBai`);
    }
    if (!d.imported.rules) {
        const k = RP.importBaibaiRules(ctx.st(), d, S.newId);
        if (k >= 0) d.imported.rules = true;
        if (k > 0) ctx.log.info(`imported ${k} replace rules from BaiBai`);
    }
    // only when something was brought over: every settings save writes the whole file (12MB)
    if (JSON.stringify(d.imported) !== before) ctx.saveData();

    addWand();
    placeOrb();
    const ev = ctx.st().eventTypes;
    ctx.on(ev.APP_READY, () => {
        addWand();
        placeOrb();
    });
    ctx.on(ev.CHAT_CHANGED, () => {
        if (s.ed?.busy) stopGen();
        s.ed = null;
        s.undo = null;
        s.ui.floor = null;
        s.ui.query = '';
        s.ui.shown = L.PAGE;
        s.cache.clear();
        paintSoon();
    });
    for (const k of ['MESSAGE_RECEIVED', 'MESSAGE_SENT', 'MESSAGE_DELETED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_SWIPED', 'MORE_MESSAGES_LOADED']) {
        if (ev[k]) ctx.on(ev[k], paintSoon);
    }
    ctx.listen(document, 'keydown', onKey);
    ctx.listen(window, 'resize', () => {
        place();
        placeOrb();
    });
    ctx.cleanup(() => {
        clearTimeout(soon);
        s?.win?.remove();
        s?.orb?.remove();
        document.getElementById(WAND_ID)?.remove();
    });
}

export async function disable() {
    s?.win?.remove();
    s?.orb?.remove();
    document.getElementById(WAND_ID)?.remove();
    s = null;
}

export function onOptionChange() {
    if (s) placeOrb();
}

export const state = () => s;
export const api = { open: (tab) => s && open(tab), close: () => s && close() };
