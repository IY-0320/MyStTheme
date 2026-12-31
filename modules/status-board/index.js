// Status board (상태창).
//
// After an AI reply ends, a separate request (a connection profile chosen for the status board,
// never the roleplay prompt) fills a few items: by default 날짜 (with a weather icon), 장소, 옷차림,
// 몸상태, 속마음. The result is stored on that reply's current swipe
// (message.extra.mst_status, copied to swipe_info[swipe].extra), so swiping shows each swipe's own
// status and old replies keep theirs. It is drawn as a card above or below the reply text, and a
// floating window shows the newest one. The card is drawn in a shadow root (card.js), in the built-in
// G1 look or the user's own HTML + CSS template.
//
// Settings that are not simple switches (profile, items, extra instruction, template) live in the
// module's data and are edited in a dialog opened from the floating window or the wand menu.

import * as R from './request.js';
import { MOODS } from './moods.js';
import * as SB from './scenebook.js';
import * as PD from './people-desc.js';
import { draw, addFont, exampleTemplate } from './card.js';
import { wearTheme } from './theme-colors.js';
import * as CV from './covers.js';
import * as TP from './templates.js';
import * as FT from './fit.js';
import { createChatSaver } from '../../core/chat-save.js';

const KEY = 'mst_status';
const WAND_ID = 'mst_sb_wand';
// a save writes the whole chat: when more is coming for the same reply (its translation, the Memoria
// line), or for a mere view switch, it waits this long to go together
const MORE_MS = 10000;
const WIN_KEY = 'mst-sb-window';

const DEFAULT_ITEMS = [
    { label: '날짜', desc: '이야기 속 날짜·요일·시각 (예: 12.19 토요일 · 오후 3:20)', kind: 'row' },
    { label: '장소', desc: '지금 있는 곳과 하는 일, 한 줄', kind: 'row' },
    { label: '옷차림', desc: '지금 입은 옷, 한 줄', kind: 'row' },
    { label: '몸상태', desc: '몸의 상태, 한 줄', kind: 'row' },
    { label: '속마음', desc: '{{char}}가 지금 속으로 하는 생각, 한두 문장', kind: 'thought' },
];

/** @type {any} */
let s = null;
const st = () => SillyTavern.getContext();

function D() {
    const d = s.ctx.data();
    if (!Array.isArray(d.items) || !d.items.length) d.items = structuredClone(DEFAULT_ITEMS);
    if (typeof d.profile !== 'string') d.profile = '';
    if (typeof d.extra !== 'string') d.extra = '';
    if (typeof d.lang !== 'string') d.lang = ''; // '' = follow the chat, a code of STATUS_LANGS, or 'custom'
    if (typeof d.langText !== 'string') d.langText = '';
    if (typeof d.weather !== 'boolean') d.weather = true;
    if (!d.template || typeof d.template !== 'object') d.template = { mode: 'g1', html: '', css: '' };
    if (!d.float || typeof d.float !== 'object') d.float = { open: true, x: -1, y: 90, folded: document.documentElement.classList.contains('mst-device-phone') }; // a phone starts with the window folded to its title bar
    if (!d.folded || typeof d.folded !== 'object') d.folded = {};
    return d;
}

/**
 * Where the window is and what is folded. Kept in this browser: a tap on the window would otherwise
 * write SillyTavern's whole settings file (12MB on the user's phone). The settings keep a copy that goes
 * along whenever they are saved for another reason.
 */
function saveWin() {
    const d = D();
    try { localStorage.setItem(WIN_KEY, JSON.stringify({ float: d.float, folded: d.folded })); } catch { s.ctx.saveData(); }
}
function loadWin() {
    try {
        const w = JSON.parse(localStorage.getItem(WIN_KEY) || 'null');
        const d = D();
        if (w?.float && typeof w.float === 'object') Object.assign(d.float, w.float);
        if (w?.folded && typeof w.folded === 'object') d.folded = w.folded;
    } catch { /* the settings' own copy is used */ }
}

const items = () => D().items.filter((it) => it && String(it.label || '').trim()).map((it) => ({ label: String(it.label).trim(), desc: String(it.desc || ''), kind: it.kind === 'thought' ? 'thought' : 'row' }));
const mesById = (id) => document.querySelector(`#chat > .mes[mesid="${id}"]`);
const isAi = (m) => m && !m.is_user && !m.is_system;

function swipeInfo(m) {
    const info = Array.isArray(m?.swipe_info) ? m.swipe_info[m.swipe_id ?? 0] : null;
    return info && typeof info === 'object' ? info : null;
}

function statusOf(m) {
    return R.norm(m?.extra?.[KEY]);
}

// ------------------------------------------------------------ whose status (per chat)
//
// The people are kept in this chat's metadata (chat_metadata.mst_status_people), so each chat room has
// its own list; a chat without one uses {{char}}. Entries may hold macros ({{char}}, {{user}}), resolved
// when a status is made.

const PEOPLE_KEY = 'mst_status_people';

function peopleRaw() {
    const list = st().chatMetadata?.[PEOPLE_KEY];
    return Array.isArray(list) && list.some((x) => String(x || '').trim()) ? list.map((x) => String(x || '').trim()).filter(Boolean) : ['{{char}}'];
}

function people() {
    const c = st();
    const sub = (t) => (typeof c.substituteParams === 'function' ? c.substituteParams(t) : t.replace(/\{\{char\}\}/gi, c.name2 || ''));
    const out = [];
    for (const raw of peopleRaw()) {
        const name = sub(raw).trim();
        if (name && !out.some((x) => x.toLowerCase() === name.toLowerCase())) out.push(name);
    }
    return out.length ? out : [c.name2 || '캐릭터'];
}

/** Which person's tab a reply shows (card and floating window share it). */
const selKey = (id) => `${st().getCurrentChatId?.() || ''}:${id}`;
function selOf(id, status) {
    const i = s.sel.get(selKey(id)) ?? 0;
    return status?.persons ? Math.max(0, Math.min(i, status.persons.length - 1)) : 0;
}

function writeStatus(m, value) {
    m.extra = m.extra || {};
    if (value) m.extra[KEY] = value; else delete m.extra[KEY];
    const info = swipeInfo(m);
    if (info) {
        info.extra = info.extra || {};
        if (value) info.extra[KEY] = structuredClone(value); else delete info.extra[KEY];
    }
}

// ------------------------------------------------------------ making a status

/** Job key: the reply and its swipe, so a swipe made meanwhile does not get another's status. */
const jobKey = (id, m) => `${id}:${m?.swipe_id ?? 0}`;

/** End a job that was given up, unless a newer one for the same reply took its place. */
function dropJob(id, job) {
    if (s?.jobs.get(id) === job) s.jobs.delete(id);
}

/** The language the status is written in: { code, name, fixed }. */
function statusLang() {
    const d = D();
    const own = R.STATUS_LANGS.find(([code]) => code === d.lang);
    if (own) return { code: own[0], name: own[2], fixed: true };
    const typed = d.lang === 'custom' ? d.langText.trim() : '';
    if (typed) return { code: typed, name: typed, fixed: true };
    const ip = R.interpres();
    return ip?.enabled ? { code: ip.storyLang, name: ip.storyName, fixed: false } : { code: '', name: '', fixed: false };
}

async function make(id) {
    const c = st();
    const m = c.chat?.[id];
    if (!s || !isAi(m)) return;
    const list = items();
    if (!list.length) return;
    s.ctrl?.abort();
    const ctrl = new AbortController();
    s.ctrl = ctrl;
    const chatId = c.getCurrentChatId?.();
    const key = jobKey(id, m);
    const job = { state: 'busy', key };
    s.jobs.set(id, job);
    paintId(id);
    paintFloat();
    try {
        const o = s.ctx.options;
        const d = D();
        const lang = statusLang();
        const who = people();
        const descs = await PD.collect(d, who, s.ctx.log);
        if (!s) return;
        if (ctrl.signal.aborted || st().getCurrentChatId?.() !== chatId || st().chat?.[id] !== m) { dropJob(id, job); return; }
        const prev = R.previousStatus(c.chat, id);
        const messages = R.buildMessages({ id, items: list, weather: d.weather, history: Number(o.history) || 6, descs, extra: d.extra, lang: lang.name, fixedLang: lang.fixed, people: who, mood: d.template.mode === 'y2k' });
        const answer = await R.send({ profileId: d.profile, messages, maxTokens: Number(o.maxTokens) || 600, usePreset: !!o.usePreset, signal: ctrl.signal });
        if (!s) return;
        if (ctrl.signal.aborted) { dropJob(id, job); return; }
        const now = st();
        const m2 = now.chat?.[id];
        if (now.getCurrentChatId?.() !== chatId || m2 !== m || jobKey(id, m2) !== key) { dropJob(id, job); return; }
        const got = R.parse(answer, list, d.weather, who, (name, i) => R.prevFor(prev, name, i));
        if (!got) throw new Error('답에서 항목을 못 찾았어요');
        writeStatus(m2, { persons: got.persons, weather: got.weather, weatherKey: R.weatherKey(got.weather), at: Date.now(), lang: lang.code });
        s.jobs.delete(id);
        const tr = autoTranslate(m2);
        s.save(m2, tr || s.ctx.options.memoria ? MORE_MS : undefined);
        if (tr) queueMicrotask(() => translate(id));
        if (s.ctx.options.memoria) markLater(id);
    } catch (err) {
        if (!s) return;
        if (ctrl.signal.aborted || err?.name === 'AbortError') {
            dropJob(id, job);
        } else {
            s.ctx.log.warn('status failed', err);
            s.jobs.set(id, { state: 'error', key, error: String(err?.message || err).slice(0, 80) });
        }
    } finally {
        if (s?.ctrl === ctrl) s.ctrl = null;
        if (s) { paintId(id); paintFloat(); }
    }
}

function onStarted(type, _opts, dryRun) {
    if (!s || dryRun || type === 'quiet' || type === 'impersonate') return;
    s.ctrl?.abort(); // a new reply: the status being made is not wanted any more
    s.pending = { at: Date.now(), chat: st().getCurrentChatId?.() };
    paintFloat();
}

function onEnded() {
    if (!s?.pending) return;
    const pending = s.pending;
    s.pending = null;
    if (!s.ctx.options.auto) { paintFloat(); return; }
    s.soon = true; // about to be made: no "make now" button for this moment
    setTimeout(() => {
        if (!s) return;
        s.soon = false;
        queueMicrotask(paintFloat);
        const c = st();
        if (c.getCurrentChatId?.() !== pending.chat) return;
        const id = (c.chat?.length ?? 0) - 1;
        const m = c.chat?.[id];
        if (!isAi(m)) return;
        const started = m.gen_started ? new Date(m.gen_started).getTime() : 0;
        if (started && started < pending.at - 3000) return; // not this generation's reply
        make(id);
    }, 400);
}

function onStopped() {
    if (!s) return;
    s.pending = null;
    paintFloat();
}


// ------------------------------------------------------------ translation
//
// Interpres translates the reply text only; the status is not part of it. So the status is
// translated here with Interpres's settings: its languages (모델어 → 감상어), its connection profile
// when it uses one (else the status board's), and this chat's Interpres glossary. The translation is
// stored next to the original (mst_status.tr). Which one is shown follows the reply: when the reply
// is shown in the original (Interpres's globe button), the status is too. The 🌐 button on a card
// overrides that for that reply (mst_status.show), until the reply's own view changes again.

const replyOriginal = (m) => !!m?.extra?.interpres_codeblocks_original;

function autoTranslate(m) {
    const ip = R.interpres();
    return !!(ip?.enabled && ip.autoIn && ip.viewLang !== ip.storyLang && !R.sameLang(statusOf(m)?.lang, ip.viewLang) && !replyOriginal(m));
}

function showTr(m, status) {
    if (!status?.tr?.persons) return false;
    if (status.show === 'src') return false;
    if (status.show === 'tr') return true;
    return !replyOriginal(m);
}

async function translate(id) {
    const c = st();
    const m = c.chat?.[id];
    const cur = statusOf(m);
    const ip = R.interpres();
    if (!s || !cur) return;
    const key = jobKey(id, m);
    const chatId = c.getCurrentChatId?.();
    const ctrl = new AbortController();
    s.trCtrl.get(id)?.abort();
    s.trCtrl.set(id, ctrl);
    const job = { state: 'translating', key };
    s.jobs.set(id, job);
    paintId(id);
    paintFloat();
    try {
        const to = ip?.viewName || R.LANG_NAMES.ko;
        const from = R.statusLangName(cur.lang) || ip?.storyName || '';
        const messages = R.buildTranslateMessages({ items: items(), status: cur, from, to });
        const answer = await R.send({ profileId: ip?.profileId || D().profile, messages, maxTokens: Number(s.ctx.options.maxTokens) || 600, usePreset: false, signal: ctrl.signal });
        if (!s) return;
        if (ctrl.signal.aborted) { dropJob(id, job); return; }
        const now = st();
        const m2 = now.chat?.[id];
        if (now.getCurrentChatId?.() !== chatId || m2 !== m || jobKey(id, m2) !== key || statusOf(m2)?.at !== cur.at) { dropJob(id, job); return; }
        const names = cur.persons.map((p) => p.name);
        const got = R.parse(answer, items(), !!cur.weather, names, (_, i) => cur.persons[i]?.values);
        if (!got) throw new Error('번역 답에서 항목을 못 찾았어요');
        const next = { ...statusOf(m2), tr: { lang: ip?.viewLang || 'ko', persons: got.persons, weather: got.weather, at: Date.now() } };
        if (next.show === 'src') delete next.show;
        writeStatus(m2, next);
        s.jobs.delete(id);
        s.save(m2, s.marks.has(id) ? MORE_MS : undefined);
    } catch (err) {
        if (!s) return;
        if (ctrl.signal.aborted || err?.name === 'AbortError') dropJob(id, job);
        else {
            s.ctx.log.warn('status translation failed', err);
            s.jobs.set(id, { state: 'error', key, error: `번역 실패: ${String(err?.message || err).slice(0, 60)}` });
        }
    } finally {
        if (s?.trCtrl.get(id) === ctrl) s.trCtrl.delete(id);
        if (s) { paintId(id); paintFloat(); }
    }
}

function toggleTr(id) {
    const m = st().chat?.[id];
    const cur = statusOf(m);
    if (!cur) return;
    if (!cur.tr?.persons) { translate(id); return; }
    const next = { ...cur, show: showTr(m, cur) ? 'src' : 'tr' };
    writeStatus(m, next);
    s.save(m, MORE_MS);
    paintId(id);
    paintFloat();
}

/** The reply's own view (translation / original) changed: drop the card's override and repaint. */
function replyViewChanged(mes) {
    const id = Number(mes.getAttribute('mesid'));
    const m = st().chat?.[id];
    if (!isAi(m)) return;
    const k = `${jobKey(id, m)}|${replyOriginal(m) ? 'o' : 't'}`;
    const last = s.views.get(id);
    s.views.set(id, k);
    if (last === undefined || last === k) return;
    const cur = statusOf(m);
    if (cur?.show) {
        const next = { ...cur };
        delete next.show;
        writeStatus(m, next);
        s.save(m, MORE_MS);
    }
    queuePaint(mes);
    paintFloat();
}


// ------------------------------------------------------------ Memoria line (option 'memoria')
//
// After a status is made (or its original edited) the reply text gets hidden date / time / place /
// weather lines at its end (request.js markText). Changing the reply text would make Interpres drop
// or redo its translation, so: wait while Interpres is translating that reply, then, when its stamp
// said the translation belonged to the old text, move the stamp to the new text (the lines are a
// comment Interpres never translates). The current swipe's text is changed with it. SceneBook is waited
// for in the same way, and its pictures move along (scenebook.js).

const QUIET_CHECKS = 4; // seconds SceneBook must stay quiet
const CATCH_UP = 12; // newest messages looked at for a missing line

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function interpresBusy(id) {
    return !!document.querySelector(`#chat > .mes[mesid="${id}"] .icb_msg_btn.fa-hourglass-half`);
}

/** Something else is at work on this reply's text: leave it alone for now. */
function textInUse(id) {
    if (document.body.dataset.generating) return true;
    if (document.querySelector(`#chat > .mes[mesid="${id}"] .edit_textarea`)) return true;
    return SB.busy(id);
}

async function markLater(id) {
    const c = st();
    const m = c.chat?.[id];
    const chatId = c.getCurrentChatId?.();
    if (!s || !isAi(m)) return;
    const key = jobKey(id, m);
    const token = {};
    s.marks.set(id, token);
    const alive = () => {
        if (!s || s.marks.get(id) !== token) return false;
        const now = st();
        return now.getCurrentChatId?.() === chatId && now.chat?.[id] === m && jobKey(id, m) === key;
    };
    const started = Date.now();
    for (;;) {
        if (!alive()) return;
        const ip = R.interpres();
        if (!ip?.enabled || replyOriginal(m)) break;
        if (!interpresBusy(id)) {
            const stamp = m.extra?.interpres_codeblocks_src;
            if (stamp !== undefined && stamp === R.strHash(String(m.mes || ''))) break; // translation done
            if (Date.now() - started > 8000) break; // Interpres is not going to translate this one
        } else if (Date.now() - started > 10 * 60000) return; // a stuck translation: leave the reply alone
        await sleep(1500);
    }
    // SceneBook goes quiet for a moment between analysing and drawing, so it has to stay quiet for a while.
    for (let quiet = 0; ;) {
        if (!alive()) return;
        if (textInUse(id) || interpresBusy(id)) quiet = 0;
        else if (++quiet > (SB.present() ? QUIET_CHECKS : 0)) break;
        await sleep(1000);
    }
    s.marks.delete(id);
    writeMark(id, m);
}

/**
 * Recent replies whose line was never written (the chat was closed while waiting, or the option was off
 * when the status was made): write it now, so Memoria finds the date when it records them.
 */
function markMissing() {
    if (!s?.ctx.options.memoria) return;
    const chat = st().chat || [];
    for (let id = Math.max(0, chat.length - CATCH_UP); id < chat.length; id++) {
        const m = chat[id];
        if (!isAi(m) || s.marks.has(id) || s.jobs.has(id)) continue;
        const status = statusOf(m);
        const mark = status ? R.markText(status, items()) : '';
        if (mark && R.withMark(m.mes, mark) !== String(m.mes || '') && R.stripMark(m.mes) === String(m.mes || '')) markLater(id);
    }
}

function writeMark(id, m) {
    const status = statusOf(m);
    const mark = status ? R.markText(status, items()) : '';
    const old = String(m.mes || '');
    const next = R.withMark(old, mark);
    if (next === old) return;
    const stamped = m.extra?.interpres_codeblocks_src !== undefined && m.extra.interpres_codeblocks_src === R.strHash(old);
    m.mes = next;
    SB.carry(m, old, next);
    if (Array.isArray(m.swipes) && typeof m.swipes[m.swipe_id ?? 0] === 'string') m.swipes[m.swipe_id ?? 0] = next;
    if (stamped) m.extra.interpres_codeblocks_src = R.strHash(next);
    s.save(m);
}

/** Keep the hidden lines out of what is sent to the roleplay model. */
function stripPrompt(data) {
    if (!data) return; // dry runs too, so token counts match what is sent
    if (Array.isArray(data.chat)) {
        for (const msg of data.chat) {
            if (typeof msg?.content === 'string') { if (msg.content.includes('mst-status')) msg.content = R.stripMark(msg.content); }
            else if (Array.isArray(msg?.content)) for (const part of msg.content) if (typeof part?.text === 'string' && part.text.includes('mst-status')) part.text = R.stripMark(part.text);
        }
    }
    if (typeof data.prompt === 'string' && data.prompt.includes('mst-status')) data.prompt = R.stripMark(data.prompt);
}

// ------------------------------------------------------------ drawing

/** Looks other than G1: their code and style are fetched when chosen. G1 is shown until they are here. */
const LOOKS = { music: { file: 'look-music', fn: 'music' }, y2k: { file: 'look-y2k', fn: 'y2k' } };

async function loadLook() {
    const mode = D().template.mode;
    const def = LOOKS[mode];
    if (!def || s.looks[mode]) return;
    const cur = s;
    try {
        const [mod, css] = await Promise.all([import(`./${def.file}.js`), fetch(s.ctx.url(`${def.file}.css`)).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); })]);
        if (s !== cur) return;
        s.looks[mode] = { css, html: mod[def.fn] };
        repaintAll();
    } catch (err) {
        cur.ctx.log.warn('status look not loaded', mode, err);
    }
}

function viewFor(id) {
    const c = st();
    const m = c.chat?.[id];
    const job = s.jobs.get(id);
    const live = job && job.key === jobKey(id, m) ? job : null;
    const status = statusOf(m);
    const d = D();
    const look = s.looks[d.template.mode];
    const who = status?.persons?.[selOf(id, status)]?.name;
    return {
        look,
        img: (f) => s.ctx.url(`img/${f}`),
        cover: d.template.mode === 'music' && look && who ? CV.coverOf(d, who, () => s && repaintAll()) : '',
        state: live?.state || 'done',
        error: live?.error,
        status,
        sel: selOf(id, status),
        items: items(),
        weatherOn: d.weather,
        folded: !!d.folded[String(c.getCurrentChatId?.() || '') + ':' + id],
        showTr: showTr(m, status),
        canTr: !!status?.tr || (!!R.interpres() && !R.sameLang(status?.lang, R.interpres().viewLang)),
        template: d.template,
        cssText: s.css,
    };
}

function slotFor(mes, make = true) {
    let slot = mes.querySelector(':scope .mst-sb-slot');
    const text = mes.querySelector('.mes_text');
    if (!text) return null;
    if (!slot && !make) return null;
    if (!slot) {
        slot = document.createElement('div');
        slot.className = 'mst-sb-slot';
    }
    const above = s.ctx.options.place === 'above';
    const want = above ? text : text.nextSibling;
    if (above ? slot.nextSibling !== text : slot.previousSibling !== text) text.parentNode.insertBefore(slot, want);
    return slot;
}

/** Give the slots their place: all are looked at first, then changed (see fit.js look). */
function fitAll(slots) {
    const above = s.ctx.options.place === 'above';
    const list = slots.filter(Boolean).map((slot) => [slot, slot.closest('.mes').querySelector('.mes_text')]);
    const looks = list.map(([slot, text]) => FT.look(slot, text));
    list.forEach(([slot, text], i) => FT.fit(slot, text, above, looks[i]));
}

/** Draw the cards of these messages. */
function paint(...all) {
    const todo = all.map(place).filter(Boolean);
    fitAll(todo.map(([slot]) => slot));
    for (const [slot, view] of todo) {
        slot.classList.toggle('still', !!s.still);
        draw(slot, view);
    }
}

/** Put the card's slot into the message, or take it out: [slot, view] when there is something to draw. */
function place(mes) {
    if (!s || !mes?.isConnected) return null;
    const id = Number(mes.getAttribute('mesid'));
    const m = st().chat?.[id];
    if (isAi(m) && !s.views.has(id)) s.views.set(id, `${jobKey(id, m)}|${replyOriginal(m) ? 'o' : 't'}`);
    const view = isAi(m) ? viewFor(id) : null;
    const show = view && s.ctx.options.place !== 'hide' && (view.status || view.state !== 'done');
    if (!show) { FT.drop(mes.querySelector('.mst-sb-slot')); return null; }
    const slot = slotFor(mes);
    return slot ? [slot, view] : null;
}

function paintId(id) {
    const mes = mesById(id);
    if (mes) paint(mes);
}

function queuePaint(mes) {
    if (!s || !mes) return;
    s.queue.add(mes);
    if (s.raf) return;
    s.raf = requestAnimationFrame(() => {
        if (!s) return;
        s.raf = 0;
        const list = [...s.queue];
        s.queue.clear();
        paint(...list);
    });
}

function repaintAll() {
    if (!s) return;
    document.querySelectorAll('#chat > .mes').forEach(queuePaint);
    paintFloat();
}

/** Newest AI reply that has a status or one being made. */
function newestId() {
    const chat = st().chat || [];
    for (let i = chat.length - 1; i >= 0; i--) {
        if (!isAi(chat[i])) continue;
        const job = s.jobs.get(i);
        if (statusOf(chat[i]) || (job && job.key === jobKey(i, chat[i]))) return i;
    }
    return -1;
}

/** The last AI reply, when it has no status and none is being made (the automatic one is off, or it is
 *  older than the status board); else -1. */
function missingId() {
    if (s.pending || s.soon) return -1;
    const chat = st().chat || [];
    const id = chat.findLastIndex(isAi);
    if (id < 0 || statusOf(chat[id])) return -1;
    return s.jobs.get(id)?.key === jobKey(id, chat[id]) ? -1 : id;
}

// ------------------------------------------------------------ floating window

function clampFloat(el) {
    const d = D().float;
    const w = el.offsetWidth || 320;
    const h = el.offsetHeight || 60;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let x = d.x < 0 ? vw - w - 10 : d.x;
    x = Math.max(4, Math.min(x, vw - w - 4));
    // on a phone it stands under the top bar (style.css), so its own bar has to stay below that
    const top = window.matchMedia('(max-width: 1000px)').matches ? document.getElementById('top-bar') : null;
    const seen = top?.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ? top.getBoundingClientRect() : null;
    const under = seen && seen.top < 40 ? Math.max(0, seen.bottom) : 0;
    const y = Math.max(under + 4, Math.min(d.y, vh - Math.min(h, 120) - 4));
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
}

function paintFloat() {
    if (!s) return;
    const d = D();
    const want = s.ctx.options.float && d.float.open && !!st().getCurrentChatId?.();
    if (!want) { s.float?.remove(); s.float = null; return; }
    if (!s.float) {
        const el = document.createElement('div');
        el.className = 'mst-sb-float';
        el.innerHTML = `<div class="mst-sb-head"><span class="mst-sb-name"><i class="fa-solid fa-id-card-clip"></i> 상태창</span>
            <button type="button" data-f="set" title="상태창 설정" aria-label="상태창 설정"><i class="fa-solid fa-gear"></i></button>
            <button type="button" data-f="fold" title="접기" aria-label="접기"><i class="fa-solid fa-minus"></i></button>
            <button type="button" data-f="close" title="닫기" aria-label="닫기"><i class="fa-solid fa-xmark"></i></button></div>
            <div class="mst-sb-body"><div class="mst-sb-card"></div></div>
            <div class="mst-sb-empty"><span></span><button type="button" data-f="make">지금 만들기</button></div>`;
        el.querySelector('.mst-sb-head').addEventListener('pointerdown', dragStart);
        el.addEventListener('click', onFloatClick);
        document.body.appendChild(el);
        s.float = el;
        wearTheme(el);
    }
    const el = s.float;
    el.classList.toggle('folded', !!d.float.folded);
    const id = newestId();
    el.classList.toggle('bare', !!d.float.bare && !d.float.folded && id >= 0);
    const card = el.querySelector('.mst-sb-card');
    const missing = missingId();
    const note = el.querySelector('.mst-sb-empty');
    note.hidden = id >= 0 && missing < 0;
    note.querySelector('button').hidden = missing < 0;
    note.querySelector('span').textContent = missing >= 0 ? '이 답에는 아직 상태창이 없어요.' : s.ctx.options.auto ? '아직 상태창이 없어요. AI 답이 오면 만들어져요.' : '아직 상태창이 없어요.';
    card.hidden = id < 0;
    if (id >= 0) {
        card.dataset.id = String(id);
        card.classList.toggle('still', !!s.still);
        draw(card, { ...viewFor(id), folded: false });
    }
    requestAnimationFrame(() => s?.float && clampFloat(s.float));
}

/** After a theme change (SillyTavern saves its settings then) the window takes the new colours. */
let wearTimer = 0;
function wearSoon() {
    clearTimeout(wearTimer);
    wearTimer = setTimeout(() => {
        if (s?.float) wearTheme(s.float);
        // another theme may lay replies out differently
        fitAll([...document.querySelectorAll('#chat > .mes .mst-sb-slot')].map((el) => slotFor(el.closest('.mes'))));
    }, 300);
}

function dragStart(e) {
    if (e.target.closest('button')) return;
    const el = s.float;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - r.left;
    const dy = e.clientY - r.top;
    const move = (ev) => {
        const d = D().float;
        d.x = Math.round(ev.clientX - dx);
        d.y = Math.round(ev.clientY - dy);
        clampFloat(el);
    };
    const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        const box = el.getBoundingClientRect();
        D().float.x = Math.round(box.left);
        D().float.y = Math.round(box.top);
        saveWin();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    e.preventDefault();
}

function onFloatClick(e) {
    const b = e.target.closest('button[data-f]');
    const d = D();
    // a tap on the card itself shows or hides the bar above it (its buttons are handled in cardAction)
    if (!b && e.target.closest('.mst-sb-card') && !String(window.getSelection?.() || '')) {
        d.float.bare = !d.float.bare;
        saveWin();
        paintFloat();
    }
    if (!b) return;
    if (b.dataset.f === 'close') { d.float.open = false; saveWin(); paintFloat(); }
    else if (b.dataset.f === 'fold') { d.float.folded = !d.float.folded; d.float.bare = false; saveWin(); paintFloat(); }
    else if (b.dataset.f === 'set') openSettings();
    else if (b.dataset.f === 'make') { const id = missingId(); if (id >= 0) make(id); else paintFloat(); }
}

// ------------------------------------------------------------ card buttons

function cardAction(e) {
    if (!s) return;
    const path = e.composedPath();
    const btn = path.find((n) => n instanceof HTMLElement && n.dataset?.sb);
    if (!btn) return;
    const host = path.find((n) => n instanceof HTMLElement && (n.classList?.contains('mst-sb-slot') || n.classList?.contains('mst-sb-card')));
    if (!host) return;
    const id = host.classList.contains('mst-sb-card') ? Number(host.dataset.id) : Number(host.closest('.mes')?.getAttribute('mesid'));
    if (!Number.isInteger(id)) return;
    // the title does not fold anything in the floating window: there it is part of the card to tap
    if (btn.dataset.sb === 'fold' && !btn.dataset.win && host.classList.contains('mst-sb-card')) return;
    e.stopPropagation();
    e.preventDefault();
    const what = btn.dataset.sb;
    if (what === 'again') make(id);
    else if (what === 'tr') toggleTr(id);
    else if (what === 'retr') translate(id); // a new translation of the same original
    else if (what === 'person') {
        s.sel.set(selKey(id), Number(btn.dataset.i) || 0);
        paintId(id);
        paintFloat();
    }
    else if (what === 'edit') editStatus(id);
    else if (what === 'fold' && btn.dataset.win && host.classList.contains('mst-sb-card')) {
        D().float.folded = true;
        D().float.bare = false;
        saveWin();
        paintFloat();
    }
    else if (what === 'fold' && host.classList.contains('mst-sb-slot')) {
        const k = `${st().getCurrentChatId?.() || ''}:${id}`;
        const f = D().folded;
        if (f[k]) delete f[k]; else f[k] = 1;
        const keys = Object.keys(f);
        if (keys.length > 300) for (const old of keys.slice(0, keys.length - 300)) delete f[old];
        saveWin();
        paintId(id);
    }
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const WEATHER_PICK = [['', '(없음)'], ['sun', '맑음'], ['cloud', '흐림'], ['rain', '비'], ['snow', '눈'], ['storm', '천둥'], ['fog', '안개'], ['night', '밤']];

/** Edit the values shown on the card: the chosen person, the translation when that is what is shown. */
async function editStatus(id) {
    const c = st();
    const m = c.chat?.[id];
    const cur = statusOf(m);
    if (!cur) return;
    const onTr = showTr(m, cur);
    const pi = selOf(id, cur);
    const vals = (onTr ? cur.tr.persons[pi] : cur.persons[pi])?.values || {};
    const who = cur.persons[pi]?.name;
    const list = items();
    const box = document.createElement('div');
    box.className = 'mst-sb-edit';
    box.innerHTML = `<h3>상태창 고치기${who ? ` · ${esc(who)}` : ''}${onTr ? ' (번역)' : ''}</h3>${list.map((it, i) => `<label><span>${esc(it.label)}</span><textarea rows="${it.kind === 'thought' ? 3 : 1}" data-i="${i}">${esc(vals[it.label] || '')}</textarea></label>`).join('')}
        ${D().weather ? `<label><span>날씨</span><select data-w>${WEATHER_PICK.map(([k, w]) => `<option value="${k}"${k === (cur.weatherKey || '') ? ' selected' : ''}>${w}</option>`).join('')}</select></label>` : ''}
        ${D().template.mode === 'y2k' ? `<label><span>기분</span><select data-mood><option value="">(없음)</option>${MOODS.map((x) => `<option${x.word === cur.persons[pi]?.mood ? ' selected' : ''}>${x.word}</option>`).join('')}</select></label>` : ''}`;
    const ok = await c.callGenericPopup(box, c.POPUP_TYPE.CONFIRM, '', { okButton: '저장', cancelButton: '취소', wide: false });
    if (!ok || !s) return;
    const m2 = st().chat?.[id];
    if (m2 !== m) return;
    const now = statusOf(m2) || cur;
    const values = { ...vals };
    box.querySelectorAll('textarea[data-i]').forEach((t) => { values[list[Number(t.dataset.i)].label] = t.value.trim(); });
    const next = { ...now, edited: true };
    const wk = box.querySelector('select[data-w]')?.value;
    if (wk !== undefined && wk !== (now.weatherKey || '')) {
        next.weatherKey = wk;
        next.weather = WEATHER_PICK.find(([k]) => k === wk)?.[1] || '';
    }
    const put = (persons) => persons.map((p, k) => (k === pi ? { ...p, values } : p));
    if (onTr) next.tr = { ...now.tr, persons: put(now.tr.persons) };
    else next.persons = put(now.persons);
    const mood = box.querySelector('select[data-mood]')?.value;
    if (mood !== undefined) next.persons = next.persons.map((p, k) => (k === pi ? { ...p, mood } : p));
    writeStatus(m2, next);
    s.save(m2);
    if (!onTr && s.ctx.options.memoria) markLater(id);
    paintId(id);
    paintFloat();
}

// ------------------------------------------------------------ settings dialog

async function openSettings() {
    const c = st();
    const d = D();
    const profs = R.profiles();
    const box = document.createElement('div');
    box.className = 'mst-sb-set';
    const chatOpen = c.getCurrentChatId?.() || '';
    const icon = (act, fa, title) => `<button type="button" class="mst-sb-ic" data-act="${act}" title="${title}" aria-label="${title}"><i class="fa-solid ${fa}"></i></button>`;
    const personRow = (name) => `<div class="mst-sb-row mst-sb-person"><input type="text" class="mst-sb-name-in" value="${esc(name)}" placeholder="이름 또는 {{char}}">
        <button type="button" class="mst-sb-chip" data-act="descp" title="이 사람 설명"><i class="fa-solid fa-address-card"></i><span></span></button>
        ${icon('upp', 'fa-arrow-up', '위로')}${icon('delp', 'fa-xmark', '빼기')}</div>`;
    const itemRow = (it) => `<div class="mst-sb-row mst-sb-item"><input type="text" class="mst-sb-name-in" data-k="label" value="${esc(it.label)}" placeholder="항목 이름">
        <select data-k="kind" aria-label="칸 모양"><option value="row"${it.kind !== 'thought' ? ' selected' : ''}>한 줄</option><option value="thought"${it.kind === 'thought' ? ' selected' : ''}>속마음</option></select>
        ${icon('up', 'fa-arrow-up', '위로')}${icon('del', 'fa-xmark', '빼기')}
        <textarea rows="1" data-k="desc" placeholder="AI에게 주는 설명">${esc(it.desc)}</textarea></div>`;
    const sec = (fa, title, hint, body) => `<section class="mst-sb-sec"><h4><i class="fa-solid ${fa}"></i>${title}</h4>${hint ? `<p class="mst-sb-note">${hint}</p>` : ''}${body}</section>`;
    const vars = [...items().map((it) => it.label), '이름', '날씨', '날씨말'];
    box.innerHTML = `<h3>상태창 설정</h3>
        ${sec('fa-plug', '요청', '', `
            <label class="mst-sb-l"><span>연결 프로필</span>
                <select class="text_pole" data-f="profile"><option value="">지금 연결 (프로필 안 씀)</option>${profs.map((p) => `<option value="${esc(p.id)}"${p.id === d.profile ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
            ${profs.length ? '' : '<p class="mst-sb-note">연결 프로필이 없어요. 실리태번 연결 설정에서 상태창용 프로필을 만들어 주세요.</p>'}
            <label class="mst-sb-l"><span>언어</span>
                <select class="text_pole" data-f="lang"><option value="">채팅 언어 따라가기</option>${R.STATUS_LANGS.map(([code, t]) => `<option value="${code}"${code === d.lang ? ' selected' : ''}>${t}</option>`).join('')}<option value="custom"${d.lang === 'custom' ? ' selected' : ''}>직접 입력</option></select></label>
            <input type="text" class="text_pole" data-f="langText" value="${esc(d.langText)}" placeholder="언어 이름 (예: Français)"${d.lang === 'custom' ? '' : ' hidden'}>
            <p class="mst-sb-note">다음에 만드는 상태창부터 바뀌어요. 따라가기는 Interpres를 쓰면 모델어를 따라요.</p>`)}
        ${chatOpen ? sec('fa-user-group', '누구 상태', '이 채팅방에서만 써요. 여러 명이면 이름 탭이 생겨요. {{char}}는 캐릭터 카드 이름이에요.', `
            <div class="mst-sb-list mst-sb-people">${peopleRaw().map(personRow).join('')}</div>
            <button type="button" class="mst-sb-add" data-act="addp"><i class="fa-solid fa-plus"></i> 사람 넣기</button>
            <div class="mst-sb-l mst-sb-saved" hidden><span>저장해 둔 사람</span><div class="mst-sb-chips"></div></div>`)
        : sec('fa-user-group', '누구 상태', '채팅을 열면 그 채팅방에서 누구 상태를 적을지 정할 수 있어요.', '')}
        ${sec('fa-list-ul', '항목', '위에서부터 순서대로 나와요. 속마음은 아래 분홍 칸에 들어가요.', `
            <div class="mst-sb-list mst-sb-items">${d.items.map(itemRow).join('')}</div>
            <button type="button" class="mst-sb-add" data-act="add"><i class="fa-solid fa-plus"></i> 항목 넣기</button>
            <label class="mst-sb-l"><span>AI에게 더 할 말</span>
                <textarea class="text_pole" rows="2" data-f="extra" placeholder="적지 않아도 돼요">${esc(d.extra)}</textarea></label>`)}
        ${sec('fa-palette', '모양', '', `
            ${TP.pickButton('mode')}<select data-f="mode" hidden><option value="g1">은박 터미널</option><option value="music"${d.template.mode === 'music' ? ' selected' : ''}>음악 재생</option><option value="y2k"${d.template.mode === 'y2k' ? ' selected' : ''}>Y2K 창</option><option value="custom"${d.template.mode === 'custom' ? ' selected' : ''}>내 HTML·CSS 틀</option></select>
            <label class="checkbox_label mst-sb-check"><input type="checkbox" data-f="weather"${d.weather ? ' checked' : ''}><span>첫 칸 끝에 날씨 아이콘</span></label>
            <div class="mst-sb-l mst-sb-covers"><span>앨범 표지</span>
                <div class="mst-sb-list"></div>
                <p class="mst-sb-note">안 고르면 이름이 같은 캐릭터 카드의 사진을 써요. 카드도 없으면 레코드판만 나와요.</p>
                <input type="file" accept="image/*" hidden></div>
            <div class="mst-sb-custom"${d.template.mode === 'custom' ? '' : ' hidden'}>
                ${TP.HTML}
                <p class="mst-sb-note">HTML에 아래 이름표를 넣으면 그 자리에 값이 나와요. 누르면 커서 자리에 들어가요.</p>
                <div class="mst-sb-chips">${vars.map((v) => `<button type="button" class="mst-sb-chip" data-var="${esc(v)}">{{${esc(v)}}}</button>`).join('')}</div>
                <textarea class="text_pole mst-sb-code" rows="7" data-f="html" placeholder="HTML" spellcheck="false">${esc(d.template.html)}</textarea>
                <textarea class="text_pole mst-sb-code" rows="7" data-f="css" placeholder="CSS" spellcheck="false">${esc(d.template.css)}</textarea>
                <button type="button" class="mst-sb-add" data-act="example"><i class="fa-solid fa-wand-magic-sparkles"></i> 예시 넣기</button>
                <div class="mst-sb-l"><span>미리보기</span><div class="mst-sb-preview"></div></div>
            </div>`)}`;
    // the user's template drawn with the newest status of this chat, or sample values
    const field = (k) => box.querySelector(`[data-f="${k}"]`);
    let previewTimer = 0;
    let previewSel = 0; // the person's tab shown in the preview
    const preview = () => {
        clearTimeout(previewTimer);
        previewTimer = setTimeout(() => {
            if (field('mode').value !== 'custom') return;
            const sample = { persons: [{ name: st().name2 || '이름', values: Object.fromEntries(items().map((it) => [it.label, it.kind === 'thought' ? '비가 그치면 같이 걸을 수 있을까.' : `${it.label} 내용`])) }], weather: '비', weatherKey: 'rain' };
            draw(box.querySelector('.mst-sb-preview'), { state: 'done', status: R.previousStatus(st().chat || [], st().chat?.length || 0) || sample, items: items(), showTr: false, canTr: false, sel: previewSel, template: { mode: 'custom', html: field('html').value.trim() || '<p style="font:13px sans-serif;color:#888">HTML을 적으면 여기에 보여요.</p>', css: field('css').value }, cssText: s?.css || '' });
        }, 200);
    };
    const templates = TP.mount({ box, data: d, field, changed: preview });
    field('html').addEventListener('input', preview);
    field('css').addEventListener('input', preview);
    box.querySelector('.mst-sb-custom .mst-sb-chips:not(.mst-sb-tplbar)').addEventListener('click', (e) => {
        const v = e.target.closest('[data-var]')?.dataset.var;
        if (!v) return;
        const t = field('html');
        t.setRangeText(`{{${v}}}`, t.selectionStart, t.selectionEnd, 'end');
        preview();
    });
    box.querySelector('.mst-sb-preview').addEventListener('click', (e) => {
        const tab = e.composedPath().find((n) => n instanceof HTMLElement && n.dataset?.sb === 'person');
        if (!tab) return;
        previewSel = Number(tab.dataset.i) || 0;
        preview();
    });
    preview();
    // album covers of the people listed above (music look); kept on 저장
    const picked = new Map(); // name -> data url, or '' = taken out
    const coverBox = box.querySelector('.mst-sb-covers');
    const coverFile = coverBox.querySelector('input');
    const coverRows = () => {
        coverBox.hidden = field('mode').value !== 'music';
        if (coverBox.hidden) return;
        const typed = [...box.querySelectorAll('.mst-sb-person input')].map((x) => c.substituteParams(x.value).trim()).filter(Boolean);
        const names = [...new Set(chatOpen ? (typed.length ? typed : [c.name2]) : [])];
        coverBox.querySelector('.mst-sb-list').innerHTML = names.map((n) => {
            const own = picked.has(n) ? picked.get(n) : CV.ownCover(d, n);
            const src = own ? CV.picture(own, coverRows) : CV.avatarOf(n, coverRows);
            const card = CV.cardChoice(n);
            return `<div class="mst-sb-row mst-sb-cover" data-name="${esc(n)}">${src ? `<img src="${esc(src)}" alt="">` : '<span class="mst-sb-nopic"><i class="fa-solid fa-compact-disc"></i></span>'}<b>${esc(n)}</b>
                <button type="button" class="mst-sb-chip" data-act="cover">${own ? '바꾸기' : '사진 고르기'}</button>${card !== null && own !== card ? '<button type="button" class="mst-sb-chip" data-act="covercard">봇카드</button>' : ''}${own && card !== '' ? icon('coveroff', 'fa-xmark', '고른 사진 빼기') : ''}</div>`;
        }).join('') || '<p class="mst-sb-note">채팅을 열면 사람마다 표지를 고를 수 있어요.</p>';
    };
    // leaving the picker without a file fires a bubbling 'cancel', which the popup around it takes as its own
    coverFile.addEventListener('cancel', (e) => e.stopPropagation());
    coverFile.addEventListener('change', async () => {
        const f = coverFile.files?.[0];
        const name = coverFile.dataset.name;
        coverFile.value = '';
        if (!f || !name) return;
        try { picked.set(name, await CV.shrink(f)); } catch { toastr.warning('이 사진은 읽을 수 없어요. 다른 사진을 골라 주세요.', '상태창'); }
        coverRows();
    });
    coverRows();
    // the 설명 button of each person says what is chosen for the name in its row now
    const nameIn = (row) => c.substituteParams(row.querySelector('input').value).trim();
    const descLabels = () => box.querySelectorAll('.mst-sb-person').forEach((row) => {
        row.querySelector('[data-act="descp"] span').textContent = PD.label(PD.choiceOf(d, nameIn(row)));
    });
    // people saved before (설명) who are not in the list: one tap puts them in
    const savedChips = () => {
        const el = box.querySelector('.mst-sb-saved');
        if (!el) return;
        const here = new Set([...box.querySelectorAll('.mst-sb-person')].map((row) => nameIn(row).toLowerCase()));
        const list = PD.savedPeople(d).filter((x) => !here.has(x.key));
        el.hidden = !list.length;
        el.querySelector('.mst-sb-chips').innerHTML = list.map((x) => `<button type="button" class="mst-sb-chip" data-act="savedp" data-name="${esc(x.name)}"><i class="fa-solid fa-plus"></i> ${esc(x.name)}</button>`).join('');
    };
    const peopleChanged = () => { descLabels(); savedChips(); };
    peopleChanged();
    box.addEventListener('input', (e) => { if (e.target.closest('.mst-sb-person')) { peopleChanged(); coverRows(); } });
    box.querySelector('[data-f="lang"]').addEventListener('change', (e) => { box.querySelector('[data-f="langText"]').hidden = e.target.value !== 'custom'; });
    box.addEventListener('click', async (e) => {
        const b = e.target.closest('button[data-act]');
        if (!b) return;
        if (b.dataset.act === 'descp') {
            const name = nameIn(b.closest('.mst-sb-person'));
            if (!name) { toastr.info('이름을 먼저 적어 주세요.', '상태창'); return; }
            if (s) await PD.openDialog({ data: d, name, save: (scope) => (scope === 'chat' ? st().saveMetadata?.() : s?.ctx.saveData()) });
            peopleChanged();
            return;
        }
        if (b.dataset.act === 'covercard') {
            const name = b.closest('.mst-sb-cover').dataset.name;
            picked.set(name, CV.cardChoice(name) || '');
            coverRows();
            return;
        }
        if (b.dataset.act === 'cover' || b.dataset.act === 'coveroff') {
            const name = b.closest('.mst-sb-cover').dataset.name;
            if (b.dataset.act === 'cover') { coverFile.dataset.name = name; coverFile.click(); } else { picked.set(name, ''); coverRows(); }
            return;
        }
        if (b.dataset.act === 'example') {
            const has = field('html').value.trim() || field('css').value.trim();
            if (has && !await c.callGenericPopup('지금 적은 HTML과 CSS를 예시로 바꿀까요?', c.POPUP_TYPE.CONFIRM, '', { okButton: '바꾸기', cancelButton: '취소' })) return;
            const ex = exampleTemplate(items());
            field('html').value = ex.html;
            field('css').value = ex.css;
            preview();
            return;
        }
        const wrap = box.querySelector('.mst-sb-items');
        if (b.dataset.act === 'add') wrap.insertAdjacentHTML('beforeend', itemRow({ label: '', desc: '', kind: 'row' }));
        else if (b.dataset.act === 'addp') box.querySelector('.mst-sb-people').insertAdjacentHTML('beforeend', personRow(''));
        else if (b.dataset.act === 'savedp') box.querySelector('.mst-sb-people').insertAdjacentHTML('beforeend', personRow(b.dataset.name));
        else if (b.dataset.act === 'delp') b.closest('.mst-sb-person').remove();
        else if (b.dataset.act === 'upp') { const row = b.closest('.mst-sb-person'); if (row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling); }
        else if (b.dataset.act === 'del') b.closest('.mst-sb-item').remove();
        else if (b.dataset.act === 'up') { const row = b.closest('.mst-sb-item'); if (row.previousElementSibling) wrap.insertBefore(row, row.previousElementSibling); }
        peopleChanged();
        coverRows();
    });
    TP.bindPick(box, 'mode', '모양');
    box.querySelector('[data-f="mode"]').addEventListener('change', (e) => { box.querySelector('.mst-sb-custom').hidden = e.target.value !== 'custom'; preview(); coverRows(); });
    const ok = await c.callGenericPopup(box, c.POPUP_TYPE.CONFIRM, '', { okButton: '저장', cancelButton: '취소', wide: true, large: false, allowVerticalScrolling: true });
    clearTimeout(previewTimer);
    if (!ok || !s) return;
    const dd = D();
    dd.profile = box.querySelector('[data-f="profile"]').value;
    if (chatOpen && st().getCurrentChatId?.() === chatOpen) {
        const list = [...box.querySelectorAll('.mst-sb-person input')].map((x) => x.value.trim()).filter(Boolean);
        const meta = st().chatMetadata;
        if (meta) {
            if (!list.length || (list.length === 1 && list[0].toLowerCase() === '{{char}}')) delete meta[PEOPLE_KEY];
            else meta[PEOPLE_KEY] = list;
            st().saveMetadata?.();
        }
    }
    const list = [...box.querySelectorAll('.mst-sb-item')].map((row) => ({
        label: row.querySelector('[data-k="label"]').value.trim().replace(/[:：{}]/g, ''),
        desc: row.querySelector('[data-k="desc"]').value.replace(/\s*\n\s*/g, ' ').trim(),
        kind: row.querySelector('[data-k="kind"]').value === 'thought' ? 'thought' : 'row',
    })).filter((it) => it.label);
    dd.items = list.length ? list : structuredClone(DEFAULT_ITEMS);
    dd.lang = box.querySelector('[data-f="lang"]').value;
    dd.langText = box.querySelector('[data-f="langText"]').value.trim();
    dd.weather = box.querySelector('[data-f="weather"]').checked;
    dd.extra = box.querySelector('[data-f="extra"]').value;
    const tpl = templates();
    dd.templates = tpl.templates;
    dd.template = { id: tpl.id, mode: box.querySelector('[data-f="mode"]').value, html: box.querySelector('[data-f="html"]').value, css: box.querySelector('[data-f="css"]').value };
    picked.forEach((url, name) => CV.setCover(dd, name, url));
    s.ctx.saveData();
    repaintAll();
    loadLook();
}

// ------------------------------------------------------------ wand menu

function addWand() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById(WAND_ID)) return;
    const row = document.createElement('div');
    row.id = WAND_ID;
    row.className = 'list-group-item flex-container flexGap5 interactable';
    row.tabIndex = 0;
    row.innerHTML = '<div class="fa-solid fa-id-card-clip extensionsMenuExtensionButton"></div><span>상태창</span>';
    row.addEventListener('click', () => {
        if (!s) return;
        const d = D();
        if (!s.ctx.options.float) { openSettings(); return; }
        d.float.open = true;
        d.float.folded = false;
        saveWin();
        paintFloat();
    });
    menu.appendChild(row);
}

// ------------------------------------------------------------ module

export async function enable(ctx) {
    s = { ctx, jobs: new Map(), trCtrl: new Map(), views: new Map(), sel: new Map(), marks: new Map(), ctrl: null, pending: null, queue: new Set(), raf: 0, float: null, save: createChatSaver(600), css: '', looks: {}, still: false };
    loadWin();
    try {
        s.css = await (await fetch(ctx.url('card.css'))).text();
    } catch (err) {
        ctx.log.warn('card style not loaded', err);
    }
    if (!s) return;
    addFont(ctx.url('galmuri11.woff2'), ctx.url('galmuri11-ja.woff2'));
    s.still = document.documentElement.classList.contains('mst-dream-still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = ctx.st().eventTypes;
    ctx.on(t.GENERATION_STARTED, onStarted);
    ctx.on(t.GENERATION_ENDED, onEnded);
    ctx.on(t.CHAT_COMPLETION_PROMPT_READY, stripPrompt);
    ctx.on(t.GENERATE_AFTER_COMBINE_PROMPTS, stripPrompt);
    ctx.on(t.GENERATION_STOPPED, onStopped);
    ctx.on(t.CHARACTER_MESSAGE_RENDERED, (id) => queuePaint(mesById(id)));
    for (const ev of [t.MESSAGE_SWIPED, t.MESSAGE_DELETED, t.MESSAGE_UPDATED, t.MESSAGE_EDITED, t.MORE_MESSAGES_LOADED]) {
        if (ev) ctx.on(ev, () => repaintAll());
    }
    if (t.SETTINGS_UPDATED) ctx.on(t.SETTINGS_UPDATED, wearSoon);
    if (t.CHARACTER_RENAMED) ctx.on(t.CHARACTER_RENAMED, (from, to) => { if (s && PD.renamed(D(), from, to)) s.ctx.saveData(); });
    ctx.on(t.CHAT_CHANGED, () => {
        wearSoon();
        if (!s) return;
        s.ctrl?.abort();
        s.trCtrl.forEach((x) => x.abort());
        s.trCtrl.clear();
        s.views.clear();
        s.marks.clear();
        s.jobs.clear();
        s.pending = null;
        s.soon = false;
        setTimeout(repaintAll, 0);
        markMissing();
    });
    const chat = document.getElementById('chat');
    if (chat) {
        ctx.observe(chat, (records) => {
            const seen = new Set();
            for (const r of records) {
                if (r.target === chat) {
                    for (const n of r.addedNodes) if (n instanceof HTMLElement && n.classList.contains('mes')) queuePaint(n);
                } else if (r.target instanceof HTMLElement && r.target.classList.contains('mes_text')) {
                    // the reply text was redrawn (Interpres translation / original, an edit, streaming)
                    const mes = r.target.closest('.mes');
                    if (mes && !seen.has(mes)) { seen.add(mes); replyViewChanged(mes); }
                }
            }
        }, { childList: true, subtree: true });
        ctx.listen(chat, 'click', cardAction, true);
    }
    ctx.listen(document.body, 'click', (e) => { if (s?.float && e.composedPath().includes(s.float)) cardAction(e); }, true);
    ctx.listen(window, 'resize', () => s?.float && clampFloat(s.float));
    addWand();
    ctx.cleanup(() => {
        if (s?.raf) cancelAnimationFrame(s.raf);
        document.querySelectorAll('.mst-sb-slot').forEach(FT.drop);
        document.querySelectorAll('.mst-sb-float').forEach((el) => el.remove());
        document.getElementById(WAND_ID)?.remove();
        CV.forget();
    });
    repaintAll();
    loadLook();
    markMissing();
}

export async function disable() {
    // the loader runs ctx's cleanups after this, when s is already gone
    s?.ctrl?.abort();
    s?.trCtrl.forEach((x) => x.abort());
    s = null;
}

export function onOptionChange() {
    if (!s) return;
    document.querySelectorAll('.mst-sb-slot').forEach(FT.drop);
    repaintAll();
    markMissing();
}

/** For tests. */
export const _test = { make: (id) => make(id), state: () => s, openSettings: () => openSettings() };
