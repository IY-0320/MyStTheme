// World info find and replace.
//
// A folding bar above the entry list of SillyTavern's world info editor:
// find text, replace text, "case sensitive", "include entry names", a count
// of hits (each hit entry can be opened) and "replace all" after a confirm.
// Text is matched literally, not as a pattern.
//
// Before a replace, the fields it changes are kept in memory, so the last
// replace of each book can be undone until the page is reloaded.
//
// Reads and saves through getContext (loadWorldInfo / saveWorldInfo).
// loadWorldInfo hands out a copy, not the book the editor holds: after a write
// the editor is loaded again, or its next edit would save the old text back.

/** @type {null | any} */
let s = null;

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const toast = () => globalThis.toastr;
const LIST = 'world_popup_entries_list';

function D() {
    const d = s.ctx.data();
    if (typeof d.open !== 'boolean') d.open = false;
    if (typeof d.caseSensitive !== 'boolean') d.caseSensitive = false;
    if (typeof d.names !== 'boolean') d.names = false;
    return d;
}

function bookName() {
    const sel = /** @type {HTMLSelectElement | null} */ (document.getElementById('world_editor_select'));
    if (!sel || sel.value === '') return '';
    const names = s.ctx.st().getWorldInfoNames?.() ?? [];
    return names[Number(sel.value)] ?? sel.selectedOptions[0]?.textContent ?? '';
}

function query() {
    const d = D();
    return {
        find: s.el.querySelector('[data-f="find"]').value,
        repl: s.el.querySelector('[data-f="repl"]').value,
        caseSensitive: d.caseSensitive,
        names: d.names,
    };
}

function pattern(q) {
    return new RegExp(reEsc(q.find), q.caseSensitive ? 'g' : 'gi');
}

function countIn(text, re) {
    if (typeof text !== 'string' || !text) return 0;
    re.lastIndex = 0;
    return (text.match(re) || []).length;
}

function entriesOf(data) {
    return Object.values(data?.entries ?? {}).filter((e) => e && typeof e === 'object');
}

function titleOf(e) {
    const t = String(e.comment || '').trim();
    if (t) return t;
    const k = Array.isArray(e.key) ? e.key.filter(Boolean).join(', ') : '';
    return k || `#${e.uid}`;
}

function scan(data, q) {
    const re = pattern(q);
    const hits = [];
    for (const e of entriesOf(data)) {
        const n = countIn(e.content, re) + (q.names ? countIn(e.comment, re) : 0);
        if (n) hits.push({ uid: e.uid, title: titleOf(e), n });
    }
    return hits;
}

// SillyTavern keeps a second copy of the entries for books embedded in a
// character card; keep it in step like the editor does.
function setOriginal(data, uid, key, value) {
    const list = data?.originalData?.entries;
    if (!Array.isArray(list)) return;
    const o = list.find((x) => x && x.uid === uid);
    if (o) o[key] = value;
}

function showOnScreen(uid, key, value) {
    const box = document.querySelector(`#${LIST} .world_entry[uid="${uid}"] textarea[name="${key}"]`);
    if (box instanceof HTMLTextAreaElement) box.value = value;
}

const isOpen = (row) => { const b = row.querySelector('.inline-drawer-content'); return !!b && getComputedStyle(b).display !== 'none'; };

/** The editor takes the saved book; the entries that were open on this page are opened again. */
async function reload(name) {
    // openHit() searched for the old word: nothing has it any more, the list would be empty
    const search = /** @type {HTMLInputElement | null} */ (document.getElementById('world_info_search'));
    if (search?.value && search.value === s?.searched) {
        search.value = '';
        search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const list = document.getElementById(LIST);
    const first = list?.querySelector('.world_entry');
    const open = [...list?.querySelectorAll('.world_entry') ?? []].filter(isOpen).map((r) => r.getAttribute('uid'));
    s?.ctx.st().reloadWorldInfoEditor?.(name);
    if (!open.length || !await wait(() => !first.isConnected && list.querySelector('.world_entry'), 4000)) return;
    for (const uid of open) {
        const row = list.querySelector(`.world_entry[uid="${uid}"]`);
        if (row && !isOpen(row)) row.querySelector('.inline-drawer-toggle')?.click();
    }
}

// ------------------------------------------------------------ actions

async function load() {
    const name = bookName();
    if (!name) throw new Error('no book');
    const data = await s.ctx.st().loadWorldInfo(name);
    if (!data) throw new Error('load failed');
    return { name, data };
}

async function count() {
    const q = query();
    if (!q.find) return say('찾을 말을 적어 주세요.', true);
    try {
        const { name, data } = await load();
        s.result = { name, q, hits: scan(data, q) };
        draw();
    } catch (error) {
        s.ctx.log.error('count failed', error);
        say('월드인포를 읽지 못했어요.', true);
    }
}

async function confirmBox(text) {
    const c = s.ctx.st();
    if (c.callGenericPopup && c.POPUP_TYPE) {
        const r = await c.callGenericPopup(text, c.POPUP_TYPE.CONFIRM, '', { okButton: '바꾸기', cancelButton: '취소' });
        return Boolean(r);
    }
    return window.confirm(text);
}

async function replaceAll() {
    const q = query();
    if (!q.find) return say('찾을 말을 적어 주세요.', true);
    if (s.busy) return;
    let name, data;
    try {
        ({ name, data } = await load());
    } catch (error) {
        s.ctx.log.error('load failed', error);
        return say('월드인포를 읽지 못했어요.', true);
    }
    const hits = scan(data, q);
    const total = hits.reduce((a, h) => a + h.n, 0);
    if (!total) {
        s.result = { name, q, hits };
        return draw();
    }
    const ok = await confirmBox(`「${esc(name)}」에서 항목 ${hits.length}개, ${total}군데를 바꿀까요?<br><small>바꾼 뒤 "되돌리기"로 한 번 되돌릴 수 있어요.</small>`);
    if (!ok || !s) return;

    s.busy = true;
    draw();
    const re = pattern(q);
    const backup = [];
    const keys = q.names ? ['content', 'comment'] : ['content'];
    for (const e of entriesOf(data)) {
        const before = {};
        for (const k of keys) {
            if (typeof e[k] !== 'string' || !countIn(e[k], re)) continue;
            before[k] = e[k];
            re.lastIndex = 0;
            const v = e[k].replace(re, () => q.repl);
            e[k] = v;
            setOriginal(data, e.uid, k, v);
            showOnScreen(e.uid, k, v);
        }
        if (Object.keys(before).length) backup.push({ uid: e.uid, before });
    }
    try {
        await s.ctx.st().saveWorldInfo(name, data, true);
        reload(name);
        s.undo.set(name, backup);
        s.result = null;
        say(`항목 ${hits.length}개에서 ${total}군데를 바꿨어요.`);
    } catch (error) {
        s.ctx.log.error('save failed', error);
        say('저장하지 못했어요. 새로고침한 뒤 다시 해 주세요.', true);
    } finally {
        if (s) {
            s.busy = false;
            draw();
        }
    }
}

async function undo() {
    if (s.busy) return;
    const name = bookName();
    const backup = s.undo.get(name);
    if (!backup) return;
    s.busy = true;
    draw();
    try {
        const data = await s.ctx.st().loadWorldInfo(name);
        const byUid = new Map(entriesOf(data).map((e) => [e.uid, e]));
        let n = 0;
        for (const b of backup) {
            const e = byUid.get(b.uid);
            if (!e) continue;
            for (const [k, v] of Object.entries(b.before)) {
                e[k] = v;
                setOriginal(data, e.uid, k, v);
                showOnScreen(e.uid, k, v);
            }
            n++;
        }
        await s.ctx.st().saveWorldInfo(name, data, true);
        reload(name);
        s.undo.delete(name);
        s.result = null;
        say(`항목 ${n}개를 바꾸기 전으로 되돌렸어요.`);
    } catch (error) {
        s.ctx.log.error('undo failed', error);
        say('되돌리지 못했어요.', true);
    } finally {
        if (s) {
            s.busy = false;
            draw();
        }
    }
}

function wait(test, ms) {
    return new Promise((resolve) => {
        const end = Date.now() + ms;
        const tick = () => {
            const v = test();
            if (v || Date.now() > end) return resolve(v);
            setTimeout(tick, 80);
        };
        tick();
    });
}

// Open one hit entry: on this page it is opened in place; otherwise the
// editor's own search is set to the word so the entry comes up.
async function openHit(uid) {
    const sel = `#${LIST} .world_entry[uid="${uid}"]`;
    let el = document.querySelector(sel);
    if (!el && s.result?.q?.find) {
        const box = /** @type {HTMLInputElement | null} */ (document.getElementById('world_info_search'));
        if (box) {
            box.value = s.searched = s.result.q.find;
            box.dispatchEvent(new Event('input', { bubbles: true }));
            el = await wait(() => document.querySelector(sel), 3000);
        }
    }
    if (!el) return say('그 항목을 찾지 못했어요. 목록 위 검색 칸으로 찾아 주세요.', true);
    const body = el.querySelector('.inline-drawer-content');
    if (body && getComputedStyle(body).display === 'none') el.querySelector('.inline-drawer-toggle')?.click();
    el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    el.classList.add('mst-wr-flash');
    setTimeout(() => el.classList.remove('mst-wr-flash'), 1600);
}

// ------------------------------------------------------------ view

function say(text, bad = false) {
    if (bad) toast()?.warning(text);
    else toast()?.success(text);
}

function draw() {
    if (!s?.el) return;
    const d = D();
    const name = bookName();
    s.el.hidden = !name;
    s.el.classList.toggle('open', d.open);
    s.el.querySelector('[data-f="case"]').checked = d.caseSensitive;
    s.el.querySelector('[data-f="names"]').checked = d.names;
    s.el.querySelectorAll('button').forEach((b) => { b.disabled = s.busy; });
    const canUndo = s.undo.has(name);
    s.el.querySelector('[data-act="undo"]').hidden = !canUndo;

    const r = s.result && s.result.name === name ? s.result : null;
    const sum = s.el.querySelector('.mst-wr-sum');
    const out = s.el.querySelector('.mst-wr-out');
    if (!r) {
        sum.textContent = canUndo ? '되돌리기 가능' : '';
        out.innerHTML = '';
        return;
    }
    const total = r.hits.reduce((a, h) => a + h.n, 0);
    sum.textContent = total ? `${r.hits.length}개 항목 · ${total}군데` : '없음';
    out.innerHTML = total
        ? `<div class="mst-wr-head">「${esc(r.q.find)}」 항목 ${r.hits.length}개에서 ${total}군데 찾았어요. 누르면 그 항목이 열려요.</div>`
          + r.hits.map((h) => `<button type="button" class="mst-wr-hit" data-uid="${esc(h.uid)}"><span>${esc(h.title)}</span><b>${h.n}</b></button>`).join('')
        : `<div class="mst-wr-head">「${esc(r.q.find)}」은(는) 이 월드인포에 없어요.</div>`;
}

function build() {
    const el = document.createElement('div');
    el.className = 'mst-wr';
    el.innerHTML = `
        <div class="mst-wr-bar" data-act="fold" role="button" tabindex="0">
            <i class="fa-solid fa-magnifying-glass"></i>
            <span class="mst-wr-title">찾아 바꾸기</span>
            <span class="mst-wr-sum"></span>
            <i class="fa-solid fa-chevron-down mst-wr-chev"></i>
        </div>
        <div class="mst-wr-body">
            <input type="search" class="text_pole" data-f="find" placeholder="찾을 말 (항목 내용)" autocomplete="off">
            <input type="text" class="text_pole" data-f="repl" placeholder="바꿀 말 (비우면 지워요)" autocomplete="off">
            <div class="mst-wr-row">
                <label class="checkbox_label"><input type="checkbox" data-f="case"><span>대소문자 구분</span></label>
                <label class="checkbox_label"><input type="checkbox" data-f="names"><span>항목 이름도 포함</span></label>
            </div>
            <div class="mst-wr-row mst-wr-btns">
                <button type="button" class="menu_button" data-act="count"><i class="fa-solid fa-list-ol"></i><span>몇 군데인지 세기</span></button>
                <button type="button" class="menu_button" data-act="replace"><i class="fa-solid fa-right-left"></i><span>모두 바꾸기</span></button>
                <button type="button" class="menu_button" data-act="undo" hidden><i class="fa-solid fa-rotate-left"></i><span>되돌리기</span></button>
            </div>
            <div class="mst-wr-out"></div>
        </div>`;

    el.addEventListener('click', (ev) => {
        const t = /** @type {HTMLElement} */ (ev.target);
        const hit = t.closest('.mst-wr-hit');
        if (hit) return void openHit(Number(hit.getAttribute('data-uid')));
        const act = t.closest('[data-act]')?.getAttribute('data-act');
        if (act === 'fold') {
            D().open = !D().open;
            s.ctx.saveData();
            draw();
            if (D().open) el.querySelector('[data-f="find"]').focus({ preventScroll: true });
        } else if (act === 'count') void count();
        else if (act === 'replace') void replaceAll();
        else if (act === 'undo') void undo();
    });
    el.addEventListener('keydown', (ev) => {
        const t = /** @type {HTMLElement} */ (ev.target);
        if (ev.key === 'Enter' && t.matches('[data-act="fold"]')) {
            ev.preventDefault();
            t.click();
        } else if (ev.key === 'Enter' && t.matches('[data-f="find"]')) {
            ev.preventDefault();
            void count();
        }
    });
    el.addEventListener('change', (ev) => {
        const t = /** @type {HTMLInputElement} */ (ev.target);
        const f = t.getAttribute('data-f');
        if (f === 'case') D().caseSensitive = t.checked;
        else if (f === 'names') D().names = t.checked;
        else return;
        s.ctx.saveData();
        s.result = null;
        draw();
    });
    el.addEventListener('input', (ev) => {
        if (/** @type {HTMLElement} */ (ev.target).matches('[data-f="find"]') && s.result) {
            s.result = null;
            draw();
        }
    });
    return el;
}

function place() {
    if (!s) return;
    const list = document.getElementById(LIST);
    if (!list) return;
    if (s.el.nextElementSibling !== list) list.before(s.el);
    draw();
}

export async function enable(ctx) {
    s = { ctx, el: null, result: null, busy: false, undo: new Map() };
    s.el = build();
    ctx.cleanup(() => s?.el?.remove());
    place();
    const sel = document.getElementById('world_editor_select');
    if (sel) {
        // jQuery triggers its own change event, which addEventListener does not hear.
        const onChange = () => {
            if (!s) return;
            s.result = null;
            place();
        };
        $(sel).on('change.mstwr', onChange);
        ctx.cleanup(() => $(sel).off('change.mstwr'));
    }
    ctx.on(ctx.st().eventTypes.APP_READY, place);
    ctx.on(ctx.st().eventTypes.WORLDINFO_UPDATED, () => {
        if (s?.result) {
            s.result = null;
            draw();
        }
    });
}

export async function disable() {
    s?.el?.remove();
    s = null;
}

export const state = () => s;
