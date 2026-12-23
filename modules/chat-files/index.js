// Chat files window, tidier (SillyTavern's own "Manage chat files" window).
//
// 1. Each row shows when it was last used, how many messages, how many days
//    the chat ran (once known), and marks the chat that is open.
// 2. ∨ on a row shows the first two and last two messages without opening the
//    chat (as the chat screen shows them: translation first, display regex).
//    Export and delete sit there too (they press SillyTavern's own buttons).
// 3. Sorting, and a select mode to export many (one zip) or delete many.
// 4. An archive (archive.js): before a chat is deleted, and before a save
//    drops messages this tab had loaded, a copy goes to user files and can be
//    put back. A chat that keeps losing messages gets one copy per 10 minutes.
//    If the copy cannot be made, the delete is not sent.
//
// The list data (count, last time, size) is read from SillyTavern's own
// /api/chats/search answer, which is passed on untouched.

import * as A from './archive.js';

const SEARCH = '/api/chats/search';
const GETS = new Set(['/api/chats/get', '/api/chats/group/get']);
const SAVES = new Set(['/api/chats/save', '/api/chats/group/save']);
const DELETES = new Set(['/api/chats/delete', '/api/chats/group/delete']);
// "lost" mode: only a save that drops this much is kept
const LOST_FROM = 10;
const LOST_TO = 0.5;
const SORTS = { recent: '최근 대화순', oldest: '오래된 대화순', count: '메시지 많은 순', name: '이름순' };
const WHY = { delete: '지움', shrink: '덮어쓰기 전', lost: '덮어쓰기 전' };

/** @type {null | any} */
let s = null;

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const popupEl = () => document.getElementById('select_chat_popup');
const listEl = () => document.getElementById('select_chat_div');
const isOpen = () => {
    const p = popupEl();
    return !!p && p.isConnected && p.getClientRects().length > 0;
};
const toast = () => globalThis.toastr;
const pathOf = (input) => {
    try {
        const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
        return new URL(url, location.href).pathname;
    } catch {
        return '';
    }
};

// --- times

function toMs(v) {
    if (v == null || v === '') return NaN;
    if (typeof v === 'number') return v;
    const n = Number(v);
    if (Number.isFinite(n)) return n;
    const m = A.st().timestampToMoment?.(v);
    if (m?.isValid?.()) return m.valueOf();
    return Date.parse(v);
}
function ago(ms) {
    if (!Number.isFinite(ms)) return '';
    const d = Date.now() - ms;
    const min = 60000;
    if (d < min) return '방금';
    if (d < 60 * min) return `${Math.floor(d / min)}분 전`;
    if (d < 24 * 60 * min) return `${Math.floor(d / (60 * min))}시간 전`;
    const days = Math.floor(d / (24 * 60 * min));
    if (days < 7) return `${days}일 전`;
    const t = new Date(ms);
    const sameYear = t.getFullYear() === new Date().getFullYear();
    return `${sameYear ? '' : `${t.getFullYear()}년 `}${t.getMonth() + 1}월 ${t.getDate()}일`;
}
function stamp(ms) {
    const t = new Date(ms);
    return `${t.getMonth() + 1}월 ${t.getDate()}일 ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
}
const dayOf = (ms) => {
    const t = new Date(ms);
    return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 86400000;
};

// --- watching requests

async function bodyOf(init) {
    const body = init?.body;
    if (typeof body === 'string') return JSON.parse(body);
    if (!body) return null;
    let stream = new Response(body).body;
    if (/gzip/i.test(new Headers(init.headers || {}).get('Content-Encoding') || '')) stream = stream.pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(stream).text());
}

/**
 * What a save of the open chat holds, without reading its text again (17MB in a long chat): SillyTavern
 * writes the list in memory into the request right before sending it, so that list is looked at instead.
 * Anything out of the ordinary (another file, a part of the chat, a much shorter text) gives null.
 */
function openSave(path, body) {
    if (typeof body !== 'string') return null;
    const live = A.st().chat;
    const at = body.indexOf('"chat":[');
    if (!live?.length || at < 1 || at > 5000) return null;
    let head;
    try { head = JSON.parse(`${body.slice(0, at).replace(/,\s*$/, '')}}`); } catch { return null; }
    const group = path === '/api/chats/group/save';
    if (group !== !!A.st().groupId || (group ? head.id : head.file_name) !== currentFile()) return null;
    const scope = A.scopeNow();
    const had = scope && s.known.get(A.chatKey(scope, currentFile()));
    if (!scope || (had?.size && body.length < had.size * 0.9)) return null;
    if (body.lastIndexOf(JSON.stringify(live.at(-1))) < 0) return null;
    return { s: scope, file: currentFile(), chat: [{}, ...live] };
}

const idOf = (m) => (m && m.send_date != null && m.send_date !== '' ? `${m.is_user ? 'u' : 'c'}|${m.send_date}` : null);
/** Message ids with how often each comes (two messages can share a time). */
function countIds(chat) {
    const ids = new Map();
    for (const m of chat.slice(1)) {
        const id = idOf(m);
        if (id) ids.set(id, (ids.get(id) ?? 0) + 1);
    }
    return ids;
}
const note = (chat, size) => ({ ids: countIds(chat), count: Math.max(0, chat.length - 1), lastId: chat.length > 1 ? idOf(chat.at(-1)) : null, size });
function remember(key, chat) {
    if (Array.isArray(chat)) s.known.set(key, note(chat));
}

function targetOf(path, body) {
    if (!body) return null;
    switch (path) {
        case '/api/chats/delete': return { s: A.charScope(body.avatar_url), file: String(body.chatfile || '').replace(/\.jsonl$/, '') };
        case '/api/chats/group/delete': return { s: A.groupScope(body.id), file: body.id };
        case '/api/chats/save': return { s: A.charScope(body.avatar_url, body.ch_name), file: body.file_name, chat: body.chat };
        case '/api/chats/group/save': return { s: A.groupScope(body.id), file: body.id, chat: body.chat };
        case '/api/chats/get': return { s: A.charScope(body.avatar_url, body.ch_name), file: body.file_name };
        case '/api/chats/group/get': return { s: A.groupScope(body.id), file: body.id };
        default: return null;
    }
}

/** Does this save drop messages worth keeping a copy of first? */
function shrinkWhy(next, key) {
    const had = s.known.get(key);
    if (!had || !next) return null;
    const { count, ids: now } = next;
    if (had.count >= LOST_FROM && count <= had.count * LOST_TO) return 'lost';
    if (!A.keepsMine()) return null;
    if (count < had.count) return 'shrink';
    // same count or more: a swipe changes the last message's time, which is
    // not a loss; any other message gone is
    for (const [id, n] of had.ids) if (id !== had.lastId && (now.get(id) ?? 0) < n) return 'shrink';
    return null;
}

const refused = (msg) => new Response(JSON.stringify({ error: msg }), { status: 500, headers: { 'Content-Type': 'application/json' } });

function makeFetch(original) {
    A.setRawFetch(original);
    return async function (input, init) {
        const path = pathOf(input);
        if (!s || !path.startsWith('/api/chats/')) return original.call(this, input, init);

        if (DELETES.has(path) || SAVES.has(path)) {
            let t = SAVES.has(path) ? openSave(path, init?.body) : null;
            if (!t) {
                try {
                    t = targetOf(path, await bodyOf(init));
                } catch {
                    return original.call(this, input, init);
                }
            }
            if (!t?.s || !t.file) return original.call(this, input, init);
            const key = A.chatKey(t.s, t.file);
            const had = s.known.get(key);
            if (DELETES.has(path)) {
                s.known.delete(key);
                if (A.keepDays() && A.keepsMine() && !s.skipKeep.has(key)) {
                    try {
                        await A.keepCopy(t.s, t.file, 'delete', had?.count);
                    } catch (error) {
                        s.ctx.log.warn('could not keep a copy before deleting', error);
                        toast()?.error('보관함에 넣지 못해서 지우지 않았어요.', 'MyStTheme');
                        return refused('archive failed');
                    }
                }
                return original.call(this, input, init);
            }
            // a save
            const next = Array.isArray(t.chat) ? note(t.chat, typeof init?.body === 'string' ? init.body.length : 0) : null; // now: the list changes later
            const why = A.keepDays() ? shrinkWhy(next, key) : null;
            if (why && !A.copiedLately(t.s, t.file)) {
                try {
                    await A.keepCopy(t.s, t.file, why, had?.count);
                } catch (error) {
                    // the save goes on: blocking it could lose more than it saves
                    s.ctx.log.warn('could not keep a copy before a shrinking save', error);
                }
            }
            const res = await original.call(this, input, init);
            if (res.ok && s && next) s.known.set(key, next);
            return res;
        }

        const res = await original.call(this, input, init);
        if (!s || !res.ok) return res;
        if (GETS.has(path)) {
            try {
                const t = targetOf(path, JSON.parse(init?.body || 'null'));
                if (t?.s && t.file) {
                    const key = A.chatKey(t.s, t.file);
                    // looked at when SillyTavern reads it, so a big chat is not read twice
                    const read = res.json.bind(res);
                    res.json = async () => {
                        const data = await read();
                        if (s) remember(key, data);
                        return data;
                    };
                }
            } catch {
                // not JSON: nothing to note
            }
        } else if (path === SEARCH) {
            res.clone().json().then((rows) => {
                if (!s || !Array.isArray(rows)) return;
                for (const r of rows) {
                    const file = String(r.file_name || '').replace(/\.jsonl$/, '');
                    s.info.set(file, { count: Number(r.message_count) || 0, last: toMs(r.last_mes), size: r.file_size });
                }
                schedule();
            }).catch(() => {});
        }
        return res;
    };
}

// --- the window

function currentFile() {
    const c = A.st();
    if (c.groupId) return c.groups?.find((g) => g.id == c.groupId)?.chat_id ?? '';
    return c.characters?.[c.characterId]?.chat ?? '';
}
const startKey = (file) => A.chatKey(A.scopeNow(), file);

function rowInfoHtml(file) {
    const i = s.info.get(file);
    const parts = [];
    if (i) {
        if (Number.isFinite(i.last)) parts.push(`<span title="${esc(stamp(i.last))}">${esc(ago(i.last))}</span>`);
        parts.push(`메시지 ${i.count}개`);
        const start = A.D().starts[startKey(file)];
        if (Number.isFinite(start) && Number.isFinite(i.last)) {
            const days = Math.max(1, dayOf(i.last) - dayOf(start) + 1);
            parts.push(`${days}일 동안`);
        }
    }
    const now = file === currentFile() ? '<em class="mst-cf-now">지금</em>' : '';
    return `${now}${parts.map((p) => `<span>${p}</span>`).join('<i>·</i>')}`;
}

function decorate() {
    const list = listEl();
    if (!s || !list) return;
    s.busy = true;
    for (const wrap of list.querySelectorAll(':scope > .select_chat_block_wrapper')) {
        const block = wrap.querySelector('.select_chat_block');
        const file = block?.getAttribute('file_name');
        if (!file) continue;
        wrap.dataset.mstFile = file;
        let line = block.querySelector('.mst-cf-info');
        if (!line) {
            line = document.createElement('div');
            line.className = 'mst-cf-info';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mst-cf-peek-btn fa-solid fa-chevron-down';
            btn.title = '열지 않고 보기';
            (block.querySelector('.select_chat_actions') ?? block).after(btn);
            block.querySelector('.select_chat_block_mes')?.before(line);
            if (!line.isConnected) block.appendChild(line);
        }
        line.innerHTML = rowInfoHtml(file);
        const ck = s.selecting ? (s.picked.has(file) ? ' mst-cf-picked' : '') : '';
        wrap.classList.toggle('mst-cf-picked', !!ck);
        if (s.opened.has(file)) drawPeek(wrap, file);
        else wrap.querySelector('.mst-cf-peek')?.remove();
        wrap.querySelector('.mst-cf-peek-btn')?.classList.toggle('mst-cf-up', s.opened.has(file));
    }
    sortRows(list);
    syncBar();
    s.busy = false;
}

function sortRows(list) {
    const how = A.D().sort || 'recent';
    if (how === 'recent') return; // SillyTavern's own order
    const rows = [...list.querySelectorAll(':scope > .select_chat_block_wrapper')];
    const get = (r) => s.info.get(r.dataset.mstFile);
    const cmp = {
        oldest: (a, b) => (get(a)?.last ?? 0) - (get(b)?.last ?? 0),
        count: (a, b) => (get(b)?.count ?? 0) - (get(a)?.count ?? 0),
        name: (a, b) => String(a.dataset.mstFile).localeCompare(String(b.dataset.mstFile), 'ko', { numeric: true }),
    }[how];
    if (!cmp) return;
    const sorted = rows.slice().sort(cmp);
    if (sorted.every((r, i) => r === rows[i])) return;
    for (const r of sorted) list.appendChild(r);
}

let frame = 0;
function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
        frame = 0;
        if (s && isOpen()) decorate();
    });
}

// --- peek

async function peekData(file) {
    const i = s.info.get(file);
    const key = `${startKey(file)}|${i?.last ?? ''}|${i?.count ?? ''}`;
    if (s.peeks.has(key)) return s.peeks.get(key);
    const scope = A.scopeNow();
    const chat = await A.readChat(scope, file);
    const msgs = chat.slice(1).filter((m) => m && typeof m === 'object' && !m.is_system);
    const first = msgs[0];
    const start = toMs(first?.send_date);
    if (Number.isFinite(start)) {
        A.D().starts[startKey(file)] = start;
        A.save();
    }
    const pick = msgs.length <= 4 ? msgs : [...msgs.slice(0, 2), null, ...msgs.slice(-2)];
    const out = { total: msgs.length, lines: pick.map((m) => (m ? lineOf(m) : null)) };
    s.peeks.set(key, out);
    return out;
}

function lineOf(m) {
    const c = A.st();
    const raw = typeof m.extra?.display_text === 'string' && m.extra.display_text ? m.extra.display_text : String(m.mes ?? '');
    let html;
    try {
        html = c.messageFormatting ? c.messageFormatting(raw, m.name, !!m.is_system, !!m.is_user, null) : esc(raw);
    } catch {
        html = esc(raw);
    }
    // a reply with only tags or thinking shows nothing
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    tmp.querySelectorAll('img, video, audio, iframe, style, script, details').forEach((e) => e.remove());
    const text = tmp.textContent.replace(/\s+/g, ' ').trim();
    return { name: m.name || (m.is_user ? '나' : ''), user: !!m.is_user, text, at: toMs(m.send_date) };
}

function drawPeek(wrap, file) {
    let box = wrap.querySelector('.mst-cf-peek');
    if (!box) {
        box = document.createElement('div');
        box.className = 'mst-cf-peek';
        box.dataset.file = file;
        wrap.querySelector('.select_chat_block')?.appendChild(box);
        box.innerHTML = '<div class="mst-cf-wait"><i class="fa-solid fa-spinner fa-spin"></i> 읽는 중…</div>';
        peekData(file).then((d) => {
            if (!box.isConnected) return;
            const lines = d.lines.map((l) => (l
                ? `<div class="mst-cf-line${l.user ? ' mst-cf-user' : ''}"><b>${esc(l.name)}</b><span>${esc(l.text) || '<i>(보이는 글 없음)</i>'}</span></div>`
                : `<div class="mst-cf-gap">… ${d.total - 4}개 …</div>`)).join('');
            box.innerHTML = `${lines || '<div class="mst-cf-wait">메시지가 없어요</div>'}
                <div class="mst-cf-acts">
                    <button type="button" class="mst-cf-btn" data-cf="jsonl"><i class="fa-solid fa-file-export"></i>내보내기</button>
                    <button type="button" class="mst-cf-btn" data-cf="txt"><i class="fa-solid fa-file-lines"></i>글로 내보내기</button>
                    <span class="mst-cf-grow"></span>
                    <button type="button" class="mst-cf-btn mst-cf-danger" data-cf="delete"><i class="fa-solid fa-trash-can"></i>지우기</button>
                </div>`;
            decorateInfo(wrap, file);
        }).catch((error) => {
            if (box.isConnected) box.innerHTML = `<div class="mst-cf-wait">${esc(error.message)}</div>`;
        });
    }
}
function decorateInfo(wrap, file) {
    const line = wrap.querySelector('.mst-cf-info');
    if (line) line.innerHTML = rowInfoHtml(file);
}

// --- bar above the list

function barHtml() {
    const n = A.D().trash.length;
    if (s.trashOpen) {
        return `<b class="mst-cf-title"><i class="fa-solid fa-box-archive"></i> 보관함</b><span class="mst-cf-grow"></span>
            ${n ? '<button type="button" class="mst-cf-btn mst-cf-danger" data-cf="purgeall">모두 비우기</button>' : ''}
            <button type="button" class="mst-cf-btn" data-cf="trash">목록으로</button>`;
    }
    if (s.selecting) {
        return `<b class="mst-cf-title">${s.picked.size}개 고름</b>
            <button type="button" class="mst-cf-btn" data-cf="all">${s.picked.size ? '모두 풀기' : '모두 고르기'}</button><span class="mst-cf-grow"></span>
            <button type="button" class="mst-cf-btn" data-cf="zip"><i class="fa-solid fa-file-zipper"></i><span>내보내기</span></button>
            <button type="button" class="mst-cf-btn mst-cf-danger" data-cf="delmany"><i class="fa-solid fa-trash-can"></i><span>지우기</span></button>
            <button type="button" class="mst-cf-btn" data-cf="select">그만</button>`;
    }
    const sort = A.D().sort || 'recent';
    const opts = Object.entries(SORTS).map(([k, v]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${v}</option>`).join('');
    return `<select class="text_pole mst-cf-sort" data-cf="sort" aria-label="정렬">${opts}</select><span class="mst-cf-grow"></span>
        <button type="button" class="mst-cf-btn" data-cf="select"><i class="fa-solid fa-square-check"></i><span>여러 개 고르기</span></button>
        <button type="button" class="mst-cf-btn" data-cf="trash"><i class="fa-solid fa-box-archive"></i><span>보관함</span>${n ? `<small>${n}</small>` : ''}</button>`;
}

function syncBar() {
    const list = listEl();
    if (!list) return;
    let bar = document.getElementById('mst-cf-bar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'mst-cf-bar';
        bar.className = 'mst-cf-bar';
        list.before(bar);
    }
    const html = barHtml();
    if (bar.dataset.html !== html) {
        bar.innerHTML = html;
        bar.dataset.html = html;
    }
    popupEl()?.classList.toggle('mst-cf-selecting', s.selecting);
    popupEl()?.classList.toggle('mst-cf-trash-open', s.trashOpen);
}

// --- archive view

function trashHtml() {
    const items = A.list();
    const hint = '<small class="mst-cf-hint">되돌리면 원래 캐릭터의 채팅 목록에 원래 이름으로 돌아가요. 같은 이름이 있으면 뒤에 \'(되돌림)\'이 붙어요.</small>';
    if (!items.length) return `${hint}<div class="mst-cf-wait">보관함이 비었어요</div>`;
    const groups = new Map();
    for (const t of items) {
        const k = A.scopeKey(t.scope);
        if (!groups.has(k)) groups.set(k, { name: t.scope?.name || '(이름 없음)', items: [] });
        groups.get(k).items.push(t);
    }
    let html = hint;
    for (const g of groups.values()) {
        html += `<div class="mst-cf-tgroup"><b>${esc(g.name)}</b> <small>${g.items.length}</small></div>`;
        for (const t of g.items) {
            const asking = s.ask === t.id;
            html += `<div class="mst-cf-titem">
                <div class="mst-cf-ttext">
                    <span class="mst-cf-l1">${esc(stamp(t.at))}<em class="mst-cf-tag">${WHY[t.why] || '지움'}</em><span>메시지 ${t.count}개</span></span>
                    <span class="mst-cf-l2">${esc(t.file)}</span>
                </div>
                ${asking
                    ? '<span class="mst-cf-hint">아주 지울까요?</span><button type="button" class="mst-cf-btn" data-cf="askno">그만</button><button type="button" class="mst-cf-btn mst-cf-danger-fill" data-cf-purge="' + esc(t.id) + '">지우기</button>'
                    : `<span class="mst-cf-left">${A.daysLeft(t)}일</span><button type="button" class="mst-cf-btn mst-cf-pri" data-cf-restore="${esc(t.id)}"><i class="fa-solid fa-rotate-left"></i>되돌리기</button><button type="button" class="mst-cf-btn" data-cf-ask="${esc(t.id)}"><i class="fa-solid fa-trash-can"></i>비우기</button>`}
            </div>`;
        }
    }
    return html;
}

function drawTrash() {
    let box = document.getElementById('mst-cf-trash');
    if (!s.trashOpen) {
        box?.remove();
        return;
    }
    if (!box) {
        box = document.createElement('div');
        box.id = 'mst-cf-trash';
        box.className = 'mst-cf-trash';
        listEl()?.after(box);
    }
    box.innerHTML = s.askAll
        ? `<div class="mst-cf-ask">보관함을 모두 비울까요? 되살릴 수 없어요. <span class="mst-cf-grow"></span><button type="button" class="mst-cf-btn" data-cf="askno">그만</button><button type="button" class="mst-cf-btn mst-cf-danger-fill" data-cf="purgeyes">비우기</button></div>${trashHtml()}`
        : trashHtml();
}

function redraw() {
    if (!s) return;
    syncBar();
    drawTrash();
}

// --- actions

/** Find SillyTavern's own button in a row and press it. */
function pressOwn(file, selector) {
    const wrap = [...(listEl()?.children ?? [])].find((w) => w.dataset.mstFile === file);
    const btn = wrap?.querySelector(selector);
    if (!btn) return false;
    btn.click();
    return true;
}

async function exportMany(files) {
    if (!files.length) return toast()?.info('고른 채팅이 없어요');
    if (!globalThis.JSZip) await import('/lib/jszip.min.js');
    const zip = new globalThis.JSZip();
    const scope = A.scopeNow();
    let n = 0;
    for (const file of files) {
        const res = await A.post('/api/chats/export', { is_group: !!scope?.group, avatar_url: scope?.avatar, file: `${file}.jsonl`, exportfilename: `${file}.jsonl`, format: 'jsonl' });
        if (!res.ok) continue;
        const data = await res.json();
        zip.file(`${file}.jsonl`.replace(/[\\/:*?"<>|]/g, '_'), data.result ?? '');
        n++;
    }
    if (!n) return toast()?.error('내보내지 못했어요');
    const blob = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(scope?.name || 'chats').replace(/[\\/:*?"<>|]/g, '_')} 채팅 ${n}개.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast()?.success(`채팅 ${n}개를 내보냈어요`);
}

async function deleteMany(files) {
    if (!files.length) return toast()?.info('고른 채팅이 없어요');
    const keep = A.keepDays() && A.keepsMine();
    const ok = await A.st().Popup.show.confirm(`채팅 ${files.length}개를 지울까요?`, keep ? `지운 채팅은 보관함에 ${A.keepDays()}일 동안 남아요.` : '보관함이 꺼져 있어서 되살릴 수 없어요.');
    if (!ok) return;
    const scope = A.scopeNow();
    const cur = currentFile();
    const others = files.filter((f) => f !== cur);
    let done = 0;
    for (const file of others) {
        const res = scope.group
            ? await groupDelete(scope, file)
            : await fetch('/api/chats/delete', { method: 'POST', headers: A.st().getRequestHeaders(), body: JSON.stringify({ chatfile: `${file}.jsonl`, avatar_url: scope.avatar }) });
        if (res?.ok) {
            done++;
            s.picked.delete(file);
        }
    }
    if (done) toast()?.success(`채팅 ${done}개를 지웠어요`);
    if (done < others.length) toast()?.error(`${others.length - done}개는 지우지 못했어요`);
    if (files.includes(cur)) {
        // the open chat: SillyTavern's own delete moves to another chat
        s.picked.clear();
        s.selecting = false;
        const wrap = [...(listEl()?.children ?? [])].find((w) => w.dataset.mstFile === cur);
        const btn = wrap?.querySelector('.PastChat_cross');
        if (btn) globalThis.jQuery(btn).trigger('click', [{ fromSlashCommand: true }]);
        return;
    }
    s.selecting = false;
    s.picked.clear();
    refreshList();
}

async function groupDelete(scope, file) {
    const group = A.st().groups?.find((g) => g.id == scope.group);
    if (!group) return null;
    const res = await fetch('/api/chats/group/delete', { method: 'POST', headers: A.st().getRequestHeaders(), body: JSON.stringify({ id: file }) });
    if (res.ok && group.chats.includes(file)) {
        group.chats.splice(group.chats.indexOf(file), 1);
        await A.post('/api/groups/edit', group);
    }
    return res;
}

/** Ask SillyTavern to load the list again (its search box listener). */
function refreshList() {
    const q = document.getElementById('select_chat_search');
    if (q) q.dispatchEvent(new Event('input', { bubbles: true }));
}

async function onClick(e) {
    if (!s || !isOpen()) return;
    const t = e.target;
    const pop = popupEl();
    if (!pop?.contains(t)) return;

    const peekBtn = t.closest('.mst-cf-peek-btn');
    if (peekBtn) {
        e.preventDefault();
        e.stopPropagation();
        const file = peekBtn.closest('.select_chat_block_wrapper')?.dataset.mstFile;
        if (!file) return;
        if (s.opened.has(file)) s.opened.delete(file);
        else s.opened.add(file);
        return decorate();
    }
    const peekAct = t.closest('.mst-cf-peek [data-cf]');
    if (peekAct) {
        e.preventDefault();
        e.stopPropagation();
        const file = peekAct.closest('.mst-cf-peek').dataset.file;
        const act = peekAct.dataset.cf;
        if (act === 'jsonl') return pressOwn(file, '.exportRawChatButton');
        if (act === 'txt') return pressOwn(file, '.exportChatButton');
        if (act === 'delete') return pressOwn(file, '.PastChat_cross');
        return;
    }
    if (t.closest('.mst-cf-peek')) {
        // reading the peek does not open the chat
        e.stopPropagation();
        return;
    }
    // select mode: a row press picks it instead of opening it
    const row = t.closest('#select_chat_div .select_chat_block_wrapper');
    if (row && s.selecting) {
        e.preventDefault();
        e.stopPropagation();
        const file = row.dataset.mstFile;
        if (s.picked.has(file)) s.picked.delete(file);
        else s.picked.add(file);
        return decorate();
    }

    const restore = t.closest('[data-cf-restore]');
    if (restore) {
        restore.disabled = true;
        try {
            const name = await A.restore(restore.dataset.cfRestore);
            toast()?.success(`'${name}' 채팅을 되돌렸어요`);
            const sc = A.scopeNow();
            if (sc) refreshList();
        } catch (error) {
            toast()?.error(error.message);
        }
        return redraw();
    }
    const ask = t.closest('[data-cf-ask]');
    if (ask) {
        s.ask = ask.dataset.cfAsk;
        return drawTrash();
    }
    const purge = t.closest('[data-cf-purge]');
    if (purge) {
        s.ask = null;
        await A.purge([purge.dataset.cfPurge]);
        return redraw();
    }
    const act = t.closest('.mst-cf-bar [data-cf], .mst-cf-trash [data-cf]')?.dataset.cf;
    if (!act || act === 'sort') return;
    switch (act) {
        case 'select':
            s.selecting = !s.selecting;
            s.picked.clear();
            return decorate();
        case 'all': {
            if (s.picked.size) s.picked.clear();
            else for (const w of listEl().children) if (w.dataset.mstFile && w.getClientRects().length) s.picked.add(w.dataset.mstFile);
            return decorate();
        }
        case 'zip':
            return exportMany([...s.picked]);
        case 'delmany':
            return deleteMany([...s.picked]);
        case 'trash':
            s.trashOpen = !s.trashOpen;
            s.selecting = false;
            s.ask = null;
            s.askAll = false;
            if (s.trashOpen) await A.purgeOld();
            return redraw();
        case 'purgeall':
            s.askAll = true;
            return drawTrash();
        case 'purgeyes':
            s.askAll = false;
            await A.purge(null);
            return redraw();
        case 'askno':
            s.ask = null;
            s.askAll = false;
            return drawTrash();
        default:
            return undefined;
    }
}

function onChange(e) {
    if (!s || !e.target.matches?.('.mst-cf-sort')) return;
    A.D().sort = e.target.value in SORTS ? e.target.value : 'recent';
    A.save();
    if (A.D().sort === 'recent') return refreshList();
    decorate();
}

function watchOpen() {
    const open = isOpen();
    if (open && !s.wasOpen) {
        // a fresh open: back to the list
        Object.assign(s, { trashOpen: false, selecting: false, ask: null, askAll: false });
        s.picked.clear();
        s.opened.clear();
        schedule();
    }
    s.wasOpen = open;
}

// --- module

export async function enable(ctx) {
    s = {
        ctx, known: new Map(), info: new Map(), peeks: new Map(), opened: new Set(), picked: new Set(), skipKeep: new Set(),
        selecting: false, trashOpen: false, ask: null, askAll: false, busy: false, wasOpen: false,
    };
    A.init(ctx);
    const n = A.importBreeze();
    if (n) ctx.log.info(`copied ${n} chats from breeze's archive list`);
    ctx.wrap(window, 'fetch', makeFetch, 'window.fetch');
    // the open chat was loaded before we watched: note what this tab has
    const c = ctx.st();
    const sc = A.scopeNow();
    const cur = currentFile();
    if (sc && cur && Array.isArray(c.chat)) remember(A.chatKey(sc, cur), [{}, ...c.chat]);

    ctx.listen(document, 'click', onClick, true);
    ctx.listen(document, 'change', onChange, true);
    const list = listEl();
    if (list) ctx.observe(list, () => { if (s && !s.busy) schedule(); }, { childList: true });
    const pop = popupEl();
    if (pop) {
        ctx.observe(pop.parentElement ?? pop, () => s && watchOpen(), { attributes: true, attributeFilter: ['style', 'class'] });
        ctx.observe(pop, () => s && watchOpen(), { attributes: true, attributeFilter: ['style', 'class'] });
    }
    ctx.cleanup(A.onChange(() => { if (s && isOpen()) redraw(); }));
    popupEl()?.classList.add('mst-cf-on');
    ctx.cleanup(() => {
        const p = popupEl();
        p?.classList.remove('mst-cf-on', 'mst-cf-selecting', 'mst-cf-trash-open');
        document.getElementById('mst-cf-bar')?.remove();
        document.getElementById('mst-cf-trash')?.remove();
        for (const el of document.querySelectorAll('.mst-cf-info, .mst-cf-peek, .mst-cf-peek-btn')) el.remove();
        for (const el of document.querySelectorAll('.mst-cf-picked')) el.classList.remove('mst-cf-picked');
    });
    await A.purgeOld().catch(() => {});
    if (isOpen()) schedule();
}

export async function disable() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    A.done();
    s = null;
}
