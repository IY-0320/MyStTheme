// Preset stamp: remember, for every reply (and every swipe), what made it.
//
// When a generation starts we take a "stamp" of the current setup: model,
// connection type, connection profile, custom endpoint host, preset,
// text-completion templates, reasoning effort and the prompt toggles.
// When the reply arrives the stamp is written into the message
// (message.extra.preset_stamp and the current swipe's extra, so swiping keeps
// each answer's own stamp). Time taken, token count and reasoning time come
// from what SillyTavern already stores on the message.
//
// The stored format is the same one breeze used, so replies stamped before the
// switch still show their information:
//   extra.preset_stamp = { model, api, preset, profile?, endpoint?, context?,
//                          instruct?, sysprompt?, reasoning?, toggles_key?, at, via }
//   chat_metadata.preset_stamp_toggles[key] = [[identifier, name, 1|0], ...]
//   extra.preset_stamp_translation = { model, api?, profile?, prompt?, at }
// The toggle list is kept once per chat in a table (a preset can have hundreds
// of toggles), and the reply only keeps its key. Unused lists are removed when
// a chat is opened.
//
// Showing it:
// - press the AI name on a message: a short toast (rows chosen in "알림에 넣을 정보")
// - stamp button in the message's "..." buttons: a panel (rows in "패널에 넣을 정보")
//   with the toggles, the ones changed since the previous AI reply first
// - optional mark in the name line when toggles changed since the previous reply
//
// Only the AI's own replies are stamped. Quiet (background) generations,
// impersonation and dry runs are ignored. "Continue" keeps the first stamp.

const KEY = 'preset_stamp';
const TRANSLATION_KEY = 'preset_stamp_translation';
const TABLE = 'preset_stamp_toggles';
const TRANSLATE_DONE = 'EXTENSION_LLM_TRANSLATE_DONE';
const DUMMY_PROMPT_ORDER = '100001'; // SillyTavern keeps the global prompt order under this id

export const ROWS = [
    ['model', '모델'],
    ['api', '연결 종류'],
    ['profile', '연결 프로필'],
    ['endpoint', '엔드포인트'],
    ['preset', '프리셋'],
    ['templates', '텍스트 완성 템플릿'],
    ['time', '답 시작 시각'],
    ['duration', '답 받는 데 든 시간'],
    ['tokens', '토큰 개수'],
    ['reasoning', '추론 강도'],
    ['reasoning_time', '추론에 든 시간'],
    ['toggles', '토글'],
    ['translation', '번역 모델'],
];

const EFFORT = { auto: '자동', min: '최소', minimum: '최소', low: '낮음', medium: '보통', high: '높음', max: '최대', maximum: '최대' };

/** @type {null | { ctx: any, pending: any, saveTimer: any, paintQueue: Set<Element>, paintRaf: number, panel: HTMLElement | null, panelId: number | null }} */
let s = null;

const st = () => SillyTavern.getContext();
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- making a stamp

function profileName() {
    const cm = st().extensionSettings?.connectionManager;
    const id = cm?.selectedProfile;
    return id ? (cm.profiles?.find((p) => p.id === id)?.name || null) : null;
}

/** Only the host of a custom Chat Completion address (never paths, keys or user names). */
function customHost(c) {
    const cc = c.chatCompletionSettings;
    if (c.mainApi !== 'openai' || cc?.chat_completion_source !== 'custom') return '';
    const url = String(cc.custom_url ?? '').trim();
    if (!url) return '';
    try {
        return new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(url) ? url : `http://${url}`).host;
    } catch {
        return '';
    }
}

function currentModel(c) {
    try {
        switch (c.mainApi) {
            case 'openai': return c.getChatCompletionModel?.() || '';
            case 'textgenerationwebui':
            case 'kobold': return typeof c.onlineStatus === 'string' && c.onlineStatus !== 'no_connection' ? c.onlineStatus : '';
            default: return '';
        }
    } catch {
        return '';
    }
}

function currentApi(c) {
    switch (c.mainApi) {
        case 'openai': return c.chatCompletionSettings?.chat_completion_source || 'openai';
        case 'textgenerationwebui': return c.textCompletionSettings?.type || 'textgenerationwebui';
        default: return c.mainApi || '';
    }
}

/** Prompt toggles in prompt-manager order: [[identifier, name, 1|0], ...]. Markers are skipped. */
function readToggles(c) {
    const cc = c.chatCompletionSettings;
    const orders = Array.isArray(cc?.prompt_order) ? cc.prompt_order : [];
    const order = orders.find((o) => String(o?.character_id) === DUMMY_PROMPT_ORDER)?.order;
    if (!Array.isArray(order)) return null;
    const prompts = new Map((Array.isArray(cc.prompts) ? cc.prompts : []).map((p) => [p?.identifier, p]));
    const list = [];
    for (const entry of order) {
        const p = prompts.get(entry?.identifier);
        if (!p || p.marker) continue;
        list.push([String(entry.identifier), String(p.name || entry.identifier), entry.enabled ? 1 : 0]);
    }
    return list;
}

function makeStamp(via) {
    const c = st();
    const stamp = { model: currentModel(c), api: currentApi(c), preset: null, at: Date.now(), via };
    try { stamp.preset = c.getPresetManager?.()?.getSelectedPresetName?.() || null; } catch { /* no preset list for this API */ }
    const profile = profileName();
    if (profile) stamp.profile = profile;
    const host = customHost(c);
    if (host) stamp.endpoint = host;
    if (c.mainApi === 'openai') {
        const list = readToggles(c);
        if (list) stamp.toggles = list; // turned into toggles_key when stored
        const effort = c.chatCompletionSettings?.reasoning_effort;
        if (effort) stamp.reasoning = String(effort);
    }
    if (c.mainApi === 'textgenerationwebui' || c.mainApi === 'kobold' || c.mainApi === 'novel') {
        const pu = c.powerUserSettings;
        stamp.context = pu?.context?.preset || null;
        stamp.instruct = pu?.instruct?.enabled ? (pu.instruct.preset || null) : false;
        stamp.sysprompt = pu?.sysprompt?.enabled ? (pu.sysprompt.name || null) : false;
    }
    return stamp;
}

/** Keep a toggle list once per chat; same list → same key. */
function registerToggles(list) {
    const meta = st().chatMetadata;
    if (!meta) return null;
    const table = (meta[TABLE] && typeof meta[TABLE] === 'object') ? meta[TABLE] : (meta[TABLE] = {});
    const text = JSON.stringify(list);
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
    const base = `m${h.toString(36)}`;
    for (let n = 0; n < 1000; n++) {
        const key = n ? `${base}-${n}` : base;
        if (!table[key]) { table[key] = list; return key; }
        if (JSON.stringify(table[key]) === text) return key;
    }
    return null;
}

function saveSoon() {
    if (!s) return;
    clearTimeout(s.saveTimer);
    s.saveTimer = setTimeout(() => { try { st().saveChat?.(); } catch { /* next save will carry it */ } }, 800);
}

function swipeData(message) {
    const info = Array.isArray(message?.swipe_info) ? message.swipe_info[message.swipe_id ?? 0] : null;
    return info && typeof info === 'object' ? info : null;
}

function writeStamp(message, stamp) {
    const stored = { ...stamp };
    if (Array.isArray(stored.toggles)) {
        const key = registerToggles(stored.toggles);
        if (key) stored.toggles_key = key;
    }
    delete stored.toggles;
    message.extra = message.extra || {};
    message.extra[KEY] = stored;
    const swipe = swipeData(message);
    if (swipe) {
        swipe.extra = swipe.extra || {};
        swipe.extra[KEY] = { ...stored };
    }
}

// ---------------------------------------------------------------- events

function onStart(type, _options, dryRun) {
    if (!s || dryRun) return;
    if (type === 'quiet' || type === 'impersonate') return;
    s.pending = { stamp: makeStamp('gen'), type: type || 'normal', at: Date.now(), chat: st().getCurrentChatId?.() };
}

function stampReply(id, type) {
    if (!s?.pending) return false;
    const c = st();
    if (s.pending.chat !== c.getCurrentChatId?.()) return false;
    const message = c.chat?.[id];
    if (!message || message.is_user || message.is_system) return false;
    const t = type || s.pending.type;
    // "continue" adds to the same reply: keep the first stamp
    if (t === 'continue' && message.extra?.[KEY]) { s.pending = null; return true; }
    writeStamp(message, s.pending.stamp);
    s.pending = null;
    saveSoon();
    repaintAll();
    return true;
}

function onReceived(id, type) {
    stampReply(Number(id), type);
}

function onEnded() {
    if (!s?.pending) return;
    // A reply can end without MESSAGE_RECEIVED (errors in swipe / continue).
    // Stamp the last AI message if it was made by this generation.
    const pending = s.pending;
    setTimeout(() => {
        if (!s || s.pending !== pending) return;
        const chat = st().chat || [];
        const id = chat.length - 1;
        const m = chat[id];
        const started = m?.gen_started ? new Date(m.gen_started).getTime() : 0;
        if (m && !m.is_user && started && started >= pending.at - 2000) stampReply(id, pending.type);
        else s.pending = null;
    }, 1500);
}

function onTranslated(detail) {
    if (!s) return;
    const c = st();
    const message = c.chat?.[Number(detail?.messageId)];
    if (!message || message.is_user) return;
    let info = detail?.translator && typeof detail.translator.model === 'string' ? detail.translator : null;
    if (!info) {
        // LLM Translator does not send the model; read it from its settings
        const ts = c.extensionSettings?.['llm-translator-custom'];
        const model = ts ? (ts.llm_model === 'custom' ? ts.custom_model : ts.llm_model) : '';
        if (model) info = { model: String(model), api: ts.llm_provider ? String(ts.llm_provider) : '' };
    }
    if (!info?.model) return;
    const record = { model: info.model, at: Date.now() };
    if (info.api) record.api = String(info.api);
    if (info.profile) record.profile = String(info.profile);
    if (info.prompt) record.prompt = String(info.prompt);
    message.extra = message.extra || {};
    message.extra[TRANSLATION_KEY] = record;
    const swipe = swipeData(message);
    if (swipe) {
        swipe.extra = swipe.extra || {};
        swipe.extra[TRANSLATION_KEY] = { ...record };
    }
    saveSoon();
}

// Interpres Custom sends no "translation done" signal. It writes the
// translation into extra.display_text and the hash of the translated source
// into extra.interpres_codeblocks_src, then redraws the message. When that hash
// changes on a message while the chat is open, the translation is new: record
// the model Interpres is set to use right now. Hashes already there when a
// message is first seen are only remembered, never recorded (old translations
// keep whatever record they have, or none).
const INTERPRES = 'interpres_codeblocks';
const seenSrc = new WeakMap(); // message → src hash seen

function interpresModel(c) {
    const is = c.extensionSettings?.[INTERPRES];
    if (!is) return null;
    const mode = is.apiMode || 'current';
    if (mode === 'profile' && is.profileId) {
        const p = c.extensionSettings?.connectionManager?.profiles?.find((x) => x.id === is.profileId);
        if (p) return { model: String(p.model || ''), api: String(p.api || ''), profile: String(p.name || '') };
    }
    if (mode === 'custom') return { model: String(is.customApi?.model || ''), api: 'custom' };
    if (mode === 'proxy') return { model: String(is.reverseProxy?.model || ''), api: String(is.reverseProxy?.provider || '') };
    const profile = profileName();
    return { model: currentModel(c), api: currentApi(c), ...(profile ? { profile } : {}) };
}

function checkInterpres(message) {
    if (!message || message.is_user) return;
    const src = message.extra?.interpres_codeblocks_src || '';
    const before = seenSrc.get(message);
    seenSrc.set(message, src);
    if (!src || before === undefined || before === src) return; // first look, or nothing new
    if (!message.extra.display_text) return;
    const info = interpresModel(st());
    if (info?.model) onTranslated({ messageId: st().chat.indexOf(message), translator: info });
}

function onChatMutations(records) {
    if (!s) return;
    const chat = st().chat;
    const done = new Set();
    for (const r of records) {
        const el = r.target instanceof Element ? r.target.closest('#chat > .mes') : null;
        if (!el || done.has(el)) continue;
        done.add(el);
        checkInterpres(chat?.[Number(el.getAttribute('mesid'))]);
    }
}

/** Remove toggle lists that no stamp in this chat uses any more. */
function sweepTable() {
    const c = st();
    const table = c.chatMetadata?.[TABLE];
    if (!table || typeof table !== 'object') return;
    const used = new Set();
    for (const m of c.chat || []) {
        for (const d of [m, ...(Array.isArray(m?.swipe_info) ? m.swipe_info : [])]) {
            const k = d?.extra?.[KEY]?.toggles_key;
            if (typeof k === 'string') used.add(k);
        }
    }
    let removed = 0;
    for (const k of Object.keys(table)) if (!used.has(k)) { delete table[k]; removed++; }
    if (removed) c.saveMetadataDebounced?.();
}

// ---------------------------------------------------------------- reading a stamp

function stampOf(message) {
    const st0 = message?.extra?.[KEY];
    if (!st0 || typeof st0 !== 'object') return null;
    const stamp = { ...st0 };
    if (typeof stamp.toggles_key === 'string') {
        const list = st().chatMetadata?.[TABLE]?.[stamp.toggles_key];
        if (Array.isArray(list)) stamp.toggles = list;
    }
    return stamp;
}

function previousAiStamp(chat, index) {
    for (let i = index - 1; i >= 0; i--) {
        const m = chat[i];
        if (!m || m.is_user || m.is_system) continue;
        return stampOf(m);
    }
    return null;
}

/** Toggles changed since the previous AI reply, or null when they cannot be compared. */
function toggleDiff(prev, cur) {
    if (!Array.isArray(prev?.toggles) || !Array.isArray(cur?.toggles)) return null;
    if ((prev.preset ?? null) !== (cur.preset ?? null)) return null;
    const on = [], off = [];
    const ids = new Map();
    if (prev.toggles === cur.toggles) return { on, off, ids };
    const before = new Map(prev.toggles.map((t) => [t[0], t]));
    for (const [id, name, enabled] of cur.toggles) {
        const was = before.get(id)?.[2] ? 1 : 0;
        if (enabled && !was) { on.push(name); ids.set(id, 'on'); }
        if (!enabled && was) { off.push(name); ids.set(id, 'off'); }
        before.delete(id);
    }
    for (const [id, name, enabled] of before.values()) if (enabled) { off.push(name); ids.set(id, 'off'); }
    return { on, off, ids };
}

function durationText(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '';
    const sec = ms / 1000;
    if (sec < 9.95) return `${sec.toFixed(1)}초`;
    const whole = Math.round(sec);
    if (whole < 60) return `${whole}초`;
    const m = Math.floor(whole / 60), rest = whole % 60;
    return rest ? `${m}분 ${rest}초` : `${m}분`;
}

function between(a, b) {
    const x = a ? new Date(a).getTime() : NaN, y = b ? new Date(b).getTime() : NaN;
    return Number.isFinite(x) && Number.isFinite(y) && y > x ? y - x : 0;
}

const offText = (v) => (v === false ? '꺼짐' : String(v ?? ''));
const onCount = (list) => (Array.isArray(list) ? list.filter((t) => t[2]).length : 0);

function togglesLine(stamp, diff) {
    const on = `켜짐 ${onCount(stamp.toggles)}개`;
    if (!diff) return on;
    if (!diff.on.length && !diff.off.length) return `${on}, 이전 답과 같아요`;
    const parts = [diff.on.length ? `새로 켬 ${diff.on.length}개` : '', diff.off.length ? `끔 ${diff.off.length}개` : ''].filter(Boolean);
    return `${on}, 이전 답에서 ${parts.join(', ')}`;
}

/** [[label, value], ...] for the picked rows. */
function infoRows(id, picked) {
    const c = st();
    const message = c.chat?.[id];
    if (!message) return { rows: [], stamp: null, diff: null };
    const stamp = stampOf(message);
    const extra = message.extra || {};
    const has = (k) => picked.includes(k);
    const rows = [];
    const add = (label, value) => { if (value) rows.push([label, String(value)]); };
    const model = stamp?.model || extra.model || '';
    if (has('model')) add('모델', model || '(알 수 없음)');
    if (has('api')) add('연결 종류', stamp?.api || extra.api);
    if (has('profile')) {
        if (stamp?.profile) add('연결 프로필', stamp.profile);
        else if (!has('model')) add('모델', model);
    }
    if (has('endpoint')) add('엔드포인트', stamp?.endpoint);
    if (has('preset')) add('프리셋', stamp?.preset || '(기록 없음)');
    if (has('templates') && stamp && ('context' in stamp || 'instruct' in stamp || 'sysprompt' in stamp)) {
        add('컨텍스트 템플릿', offText(stamp.context) || '(알 수 없음)');
        add('지시 템플릿', offText(stamp.instruct) || '(알 수 없음)');
        add('시스템 프롬프트', offText(stamp.sysprompt) || '(알 수 없음)');
    }
    if (has('time') && stamp?.at) add('답 시작', new Date(stamp.at).toLocaleString('ko-KR'));
    if (has('duration')) add('든 시간', durationText(between(message.gen_started, message.gen_finished)));
    const tokens = extra.token_count > 0 ? extra.token_count : countedTokens(message);
    if (has('tokens') && tokens > 0) add('토큰 개수', Number(tokens).toLocaleString('ko-KR'));
    if (has('reasoning') && stamp?.reasoning) add('추론 강도', EFFORT[stamp.reasoning] || stamp.reasoning);
    if (has('reasoning_time')) add('추론에 든 시간', durationText(extra.reasoning_duration));
    const diff = stamp ? toggleDiff(previousAiStamp(c.chat, id), stamp) : null;
    if (has('toggles') && Array.isArray(stamp?.toggles)) add('토글', togglesLine(stamp, diff));
    const tr = extra.display_text ? extra[TRANSLATION_KEY] : null;
    if (has('translation') && tr?.model) {
        add('번역 모델', tr.model);
        if (has('profile') && tr.profile) add('번역 연결 프로필', tr.profile);
    }
    return { rows, stamp, diff };
}

// SillyTavern saves token_count only with its "message token count" setting on.
// Without it the panel counts the reply itself (only when the panel is opened).
const tokenCache = new WeakMap(); // message → { text, count }

function countedTokens(message) {
    const hit = tokenCache.get(message);
    return hit && hit.text === message.mes ? hit.count : 0;
}

async function countTokens(id) {
    const c = st();
    const message = c.chat?.[id];
    if (!message || message.extra?.token_count > 0 || countedTokens(message) || typeof c.getTokenCountAsync !== 'function') return;
    const text = message.mes;
    try {
        const count = await c.getTokenCountAsync(String(message.extra?.reasoning || '') + text);
        if (!(count > 0)) return;
        tokenCache.set(message, { text, count });
        if (s?.panel && s.panelId === id) openPanel(id, true);
    } catch { /* tokenizer not ready: leave the row out */ }
}

// ---------------------------------------------------------------- toast (name press)

function showToast(id) {
    const { rows, stamp } = infoRows(id, s.ctx.options.toast || []);
    const body = !stamp && !rows.length
        ? '이 답에는 기록이 없어요. 이 기능을 켠 뒤에 받은 답부터 기록돼요.'
        : rows.map(([l, v]) => `<div><b>${esc(l)}</b> ${esc(v)}</div>`).join('') || '보일 항목을 설정에서 골라 주세요.';
    toastr.info(body, '답 정보', { escapeHtml: false, timeOut: 6000, extendedTimeOut: 3000, closeButton: true, preventDuplicates: false });
}

// ---------------------------------------------------------------- panel

function closePanel() {
    s?.panel?.remove();
    if (s) { s.panel = null; s.panelId = null; }
}

function openPanel(id, refresh = false) {
    if (!s) return;
    if (!refresh && (s.ctx.options.panel || []).includes('tokens')) countTokens(id);
    const { rows, stamp, diff } = infoRows(id, s.ctx.options.panel || []);
    if (!s.panel) {
        const el = document.createElement('div');
        el.className = 'mst-stamp-panel';
        el.setAttribute('role', 'dialog');
        el.addEventListener('click', (e) => {
            if (e.target.closest('.mst-stamp-close')) closePanel();
        });
        document.body.appendChild(el);
        s.panel = el;
    }
    s.panelId = id;
    const name = st().chat?.[id]?.name || '';
    let html = `<div class="mst-stamp-head"><b>답 정보</b><span class="mst-stamp-sub">#${id} ${esc(name)}</span><button type="button" class="mst-stamp-close menu_button" title="닫기"><i class="fa-solid fa-xmark"></i></button></div>`;
    if (!stamp && !rows.length) {
        html += '<div class="mst-stamp-empty">이 답에는 기록이 없어요. 이 기능을 켠 뒤에 받은 답부터 기록돼요.</div>';
    } else {
        html += `<div class="mst-stamp-rows">${rows.map(([l, v]) => `<div class="mst-stamp-row"><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
    }
    if ((s.ctx.options.panel || []).includes('toggles') && Array.isArray(stamp?.toggles)) {
        const mark = (tid) => diff?.ids.get(tid);
        const changed = stamp.toggles.filter((t) => mark(t[0]));
        const rest = stamp.toggles.filter((t) => !mark(t[0]));
        const line = (t) => {
            const m = mark(t[0]);
            const tag = m === 'on' ? '<i class="mst-stamp-tag on">새로 켬</i>' : m === 'off' ? '<i class="mst-stamp-tag off">끔</i>' : '';
            return `<li class="${t[2] ? 'is-on' : 'is-off'}"><span class="mst-stamp-dot"></span><span>${esc(t[1])}</span>${tag}</li>`;
        };
        const removed = diff ? diff.off.filter((n) => !stamp.toggles.some((t) => t[1] === n)) : [];
        html += '<div class="mst-stamp-toggles"><div class="mst-stamp-title">토글</div>';
        if (!diff) html += '<small>이전 답의 기록이 없거나 프리셋이 달라서 견주지 않았어요.</small>';
        html += `<ul>${changed.map(line).join('')}${removed.map((n) => `<li class="is-off"><span class="mst-stamp-dot"></span><span>${esc(n)}</span><i class="mst-stamp-tag off">프리셋에서 빠짐</i></li>`).join('')}${rest.map(line).join('')}</ul></div>`;
    }
    s.panel.innerHTML = html;
}

// ---------------------------------------------------------------- marks in the chat

function ensureButton(mes) {
    const box = mes.querySelector('.extraMesButtons');
    if (box && !box.querySelector('.mst-stamp-btn')) {
        const b = document.createElement('div');
        b.className = 'mes_button mst-stamp-btn fa-solid fa-stamp interactable';
        b.title = '답 정보';
        b.tabIndex = 0;
        box.prepend(b);
    }
}

function paint(mes) {
    if (!s || !mes?.isConnected) return;
    if (mes.getAttribute('is_user') === 'true') return;
    checkInterpres(st().chat?.[Number(mes.getAttribute('mesid'))]);
    ensureButton(mes);
    const line = mes.querySelector('.ch_name .alignItemsBaseline') || mes.querySelector('.ch_name');
    if (!line) return;
    let chip = line.querySelector(':scope > .mst-stamp-chip');
    let count = 0;
    if (s.ctx.options.chip) {
        const id = Number(mes.getAttribute('mesid'));
        const chat = st().chat;
        const stamp = stampOf(chat?.[id]);
        const diff = stamp ? toggleDiff(previousAiStamp(chat, id), stamp) : null;
        count = diff ? diff.on.length + diff.off.length : 0;
    }
    if (!count) { chip?.remove(); return; }
    if (!chip) {
        chip = document.createElement('small');
        chip.className = 'mst-stamp-chip interactable';
        chip.tabIndex = 0;
        line.appendChild(chip);
    }
    chip.textContent = `토글 ${count}개 바뀜`;
    chip.title = '이전 답에서 바뀐 토글 보기';
}

function queuePaint(mes) {
    if (!s || !mes) return;
    s.paintQueue.add(mes);
    if (s.paintRaf) return;
    s.paintRaf = requestAnimationFrame(() => {
        if (!s) return;
        s.paintRaf = 0;
        const list = [...s.paintQueue];
        s.paintQueue.clear();
        list.forEach(paint);
    });
}

function repaintAll() {
    document.querySelectorAll('#chat > .mes').forEach(queuePaint);
    if (s?.panel && s.panelId !== null) {
        if (st().chat?.[s.panelId]) openPanel(s.panelId);
        else closePanel();
    }
}

const mesById = (id) => document.querySelector(`#chat > .mes[mesid="${id}"]`);

function onChatClick(e) {
    if (!s) return;
    const t = /** @type {HTMLElement} */ (e.target);
    const mes = t.closest?.('#chat > .mes');
    if (!mes || mes.getAttribute('is_user') === 'true') return;
    const id = Number(mes.getAttribute('mesid'));
    if (t.closest('.mst-stamp-btn') || t.closest('.mst-stamp-chip')) {
        e.stopPropagation();
        if (s.panel && s.panelId === id) closePanel();
        else openPanel(id);
        return;
    }
    if (s.ctx.options.nameToast && t.closest('.ch_name .name_text')) {
        if (document.getElementById('curEditTextarea')) return;
        showToast(id);
    }
}

function addTemplateButton() {
    const tpl = document.querySelector('#message_template .extraMesButtons');
    if (tpl && !tpl.querySelector('.mst-stamp-btn')) {
        const b = document.createElement('div');
        b.className = 'mes_button mst-stamp-btn fa-solid fa-stamp interactable';
        b.title = '답 정보';
        b.tabIndex = 0;
        tpl.prepend(b);
    }
}

function removeMarks() {
    document.querySelectorAll('.mst-stamp-btn, .mst-stamp-chip').forEach((el) => el.remove());
}

// ---------------------------------------------------------------- module

export async function enable(ctx) {
    s = { ctx, pending: null, saveTimer: 0, paintQueue: new Set(), paintRaf: 0, panel: null, panelId: null };
    const t = ctx.st().eventTypes;
    ctx.on(t.GENERATION_STARTED, onStart);
    ctx.on(t.MESSAGE_RECEIVED, onReceived);
    ctx.on(t.GENERATION_ENDED, onEnded);
    ctx.on(t.GENERATION_STOPPED, onEnded);
    ctx.on(TRANSLATE_DONE, onTranslated);
    ctx.on(t.CHARACTER_MESSAGE_RENDERED, (id) => queuePaint(mesById(id)));
    for (const ev of [t.MESSAGE_SWIPED, t.MESSAGE_DELETED, t.MESSAGE_UPDATED, t.MORE_MESSAGES_LOADED]) {
        if (ev) ctx.on(ev, () => repaintAll());
    }
    ctx.on(t.CHAT_CHANGED, () => {
        closePanel();
        if (s) s.pending = s.pending && s.pending.chat === st().getCurrentChatId?.() ? s.pending : null;
        setTimeout(repaintAll, 0);
        ctx.timeout(sweepTable, 3000);
    });
    addTemplateButton();
    const chat = document.getElementById('chat');
    if (chat) {
        ctx.listen(chat, 'click', onChatClick);
        ctx.observe(chat, onChatMutations, { childList: true, subtree: true });
    }
    ctx.listen(document, 'keydown', (e) => { if (e.key === 'Escape' && s?.panel) closePanel(); });
    ctx.cleanup(() => {
        closePanel();
        removeMarks();
        if (s?.paintRaf) cancelAnimationFrame(s.paintRaf);
        clearTimeout(s?.saveTimer);
    });
    repaintAll();
}

export async function disable() {
    s = null;
}

export function onOptionChange() {
    repaintAll();
}
