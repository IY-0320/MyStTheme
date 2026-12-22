// What the status AI is told about each person ("누구 상태" → 설명).
//
// Kept by name, for one chat, one character or everywhere. A person's text comes from: the character card,
// a persona, lorebook entries (these are only linked: read again each time, so editing them is enough), or
// text typed here. It goes only into the status request.

const st = () => SillyTavern.getContext();
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const keyOf = (name) => String(name || '').trim().toLowerCase();

export const MAX_CHARS = 6000; // one person's text in the request

// ------------------------------------------------------------ where a description is kept
//
// Three places, each a map by lower-case name; the narrowest one that has the name is used:
//   chat  this chat room only (chat_metadata.mst_status_descs)
//   char  this character's (or group's) chats (data.charDescs[avatar file or group id])
//   all   everywhere (data.descs)

const CHAT_KEY = 'mst_status_descs';
export const SCOPES = [['chat', '이 채팅방만'], ['char', '이 캐릭터만'], ['all', '공용 (어디서나)']];
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function owner() {
    const c = st();
    if (c.groupId) return `group:${c.groupId}`;
    return c.characters?.[c.characterId]?.avatar || '';
}

/** The map of one place; make: create it when it is missing. */
function place(data, scope, make = false) {
    const child = (parent, key) => {
        if (!parent || !key) return null;
        if (!isObject(parent[key]) && make) parent[key] = {};
        return Object.hasOwn(parent, key) && isObject(parent[key]) ? parent[key] : null;
    };
    if (scope === 'chat') return child(st().chatMetadata, CHAT_KEY);
    if (scope === 'char') return child(child(data, 'charDescs'), owner());
    return child(data, 'descs');
}

const EMPTY = { kind: 'none', entries: [], text: '', persona: '' };

function savedIn(data, scope, name) {
    const map = place(data, scope);
    return map && Object.hasOwn(map, keyOf(name)) ? { ...EMPTY, ...map[keyOf(name)] } : null;
}

function put(data, scope, name, value) {
    const map = place(data, scope, !!value);
    if (!map) return;
    if (value) map[keyOf(name)] = { name, ...value }; else delete map[keyOf(name)];
}

/** What is used for a person here, with the place it comes from (scope '' = nothing saved). */
export function choiceOf(data, name) {
    for (const [scope] of SCOPES) {
        const own = savedIn(data, scope, name);
        if (own) return { ...own, scope };
    }
    return { ...structuredClone(EMPTY), scope: '' };
}

/** People with something saved that can be used in this chat: [{ name, scope }], narrowest place first. */
export function savedPeople(data) {
    const out = [];
    for (const [scope] of SCOPES) {
        for (const [key, v] of Object.entries(place(data, scope) || {})) {
            if (!out.some((x) => x.key === key)) out.push({ key, name: v?.name || key, scope, none: (v?.kind || 'none') === 'none' });
        }
    }
    return out.filter((x) => !x.none);
}

/** A renamed character gets a new avatar file: its descriptions go along. */
export function renamed(data, from, to) {
    const all = data.charDescs;
    if (!isObject(all) || !from || !to || from === to || !Object.hasOwn(all, from)) return false;
    all[to] = { ...all[from], ...(all[to] || {}) };
    delete all[from];
    return true;
}

const isMain = (name) => keyOf(name) === keyOf(st().name2);

/** Short words for the button next to a name. */
export function label(choice) {
    if (choice.kind === 'card') return '카드';
    if (choice.kind === 'persona') return '페르소나';
    if (choice.kind === 'wi') return `월드인포 ${choice.entries.length}`;
    if (choice.kind === 'text') return '직접 씀';
    return '설명 없음';
}

/** [[avatar file, name]] of the user's personas. */
const personas = () => Object.entries(st().powerUserSettings?.personas || {}).map(([k, v]) => [k, String(v || k)]).sort((a, b) => a[1].localeCompare(b[1]));

function personaText(id) {
    const p = st().powerUserSettings || {};
    return String((id ? p.persona_descriptions?.[id]?.description : p.persona_description) || '');
}

async function cardText(name) {
    const c = st();
    const list = c.characters || [];
    let i = keyOf(list[c.characterId]?.name) === keyOf(name) || isMain(name) ? Number(c.characterId) : -1;
    if (!list[i]) i = list.findIndex((x) => keyOf(x?.name) === keyOf(name));
    if (!list[i]) return '';
    if (list[i].shallow) await c.unshallowCharacter?.(String(i));
    return String(st().characters?.[i]?.description || '');
}

async function bookEntries(book) {
    if (!st().getWorldInfoNames?.().includes(book)) return null;
    const data = await st().loadWorldInfo(book);
    return data?.entries ? Object.values(data.entries) : null;
}

const entryName = (e) => String(e?.comment || '').trim() || (Array.isArray(e?.key) ? e.key.join(', ') : '') || `#${e?.uid}`;
const entryText = (e) => String(e?.content || '').replace(/^(?:@@[^\n]*\n)+/, '').trim(); // without decorator lines

/** Returns { text, missing } — missing: linked entries that no longer exist. */
async function textOf(choice, name) {
    const missing = [];
    let text = '';
    if (choice.kind === 'card') text = await cardText(name);
    else if (choice.kind === 'persona') text = personaText(choice.persona);
    else if (choice.kind === 'text') text = choice.text;
    else if (choice.kind === 'wi') {
        const parts = [];
        for (const link of choice.entries) {
            const hit = (await bookEntries(link.book).catch(() => null))?.find((e) => Number(e.uid) === Number(link.uid));
            if (hit) parts.push(entryText(hit)); else missing.push(link);
        }
        text = parts.filter(Boolean).join('\n\n');
    }
    const c = st();
    return { text: (typeof c.substituteParams === 'function' ? c.substituteParams(text) : text).trim(), missing };
}

/** [{ name, text }] for the request. */
export async function collect(data, names, log) {
    const out = [];
    for (const name of names) {
        const { text, missing } = await textOf(choiceOf(data, name), name);
        if (missing.length) log?.warn(`linked lorebook entries not found for ${name}`, missing);
        if (text) out.push({ name, text: text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}…` : text });
    }
    return out;
}

/** The dialog behind the 설명 button. save(scope) is called after a change. */
export async function openDialog({ data, name, save }) {
    const c = st();
    const cur = structuredClone(choiceOf(data, name));
    const chatId = c.getCurrentChatId?.();
    const people = personas();
    if (!cur.scope) cur.persona = people.find((p) => keyOf(p[1]) === keyOf(name))?.[0] || '';
    let scope = cur.scope || 'all';
    const drafts = new Map(); // what was typed for each place, kept while the dialog is open
    const books = c.getWorldInfoNames?.() || [];
    const linked = new Map(cur.entries.map((e) => [`${e.book}\n${e.uid}`, e]));
    const charBook = c.characters?.[c.characterId]?.data?.extensions?.world;
    let book = [cur.entries[0]?.book, c.chatMetadata?.world_info, charBook, books[0]].find((b) => b && books.includes(b)) || '';
    let entries = [];

    const box = document.createElement('div');
    box.className = 'mst-sb-set mst-sb-desc';
    const kinds = [['none', '안 보냄'], ['card', '캐릭터 카드 설명'], ['persona', '페르소나'], ['wi', '월드인포에서 고르기'], ['text', '직접 쓰기']];
    box.innerHTML = `<h3>${esc(name)} 설명</h3>
        <div class="mst-sb-note">상태창을 만들 때만 같이 보내요. 같은 이름이면 저장해 둔 설명을 알아서 써요.</div>
        <label class="mst-sb-l"><span>저장할 곳</span><select class="text_pole" data-d="scope"></select></label>
        <div class="mst-sb-scope"><span class="mst-sb-note"></span><button type="button" class="mst-sb-chip" data-d="forget">여기 저장한 것 지우기</button></div>
        <label class="mst-sb-l"><span>보낼 설명</span><select class="text_pole" data-d="kind">${kinds.map(([k, t]) => `<option value="${k}"${k === cur.kind ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <div data-for="persona" class="mst-sb-l">
            <select class="text_pole" data-d="persona"><option value="">지금 쓰는 페르소나</option>${people.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join('')}</select>
            <div class="mst-sb-note">페르소나 설명을 보내요. 페르소나를 고치면 상태창에도 바로 반영돼요.</div>
        </div>
        <div data-for="card" class="mst-sb-note">이름이 같은 캐릭터 카드의 설명 칸을 보내요.</div>
        <div data-for="wi" class="mst-sb-wi">
            <div class="mst-sb-chips"></div>
            <select class="text_pole" data-d="book">${books.length ? books.map((b) => `<option${b === book ? ' selected' : ''}>${esc(b)}</option>`).join('') : '<option value="">월드인포가 없어요</option>'}</select>
            <input type="search" class="text_pole" data-d="find" placeholder="항목 찾기">
            <div class="mst-sb-entries"></div>
            <div class="mst-sb-note">연결만 해 두는 거라, 월드인포를 고치면 상태창에도 바로 반영돼요. 꺼 둔 항목도 고르면 보내요.</div>
        </div>
        <textarea data-for="text" class="text_pole" rows="9" data-d="text" placeholder="성격, 말투, 외모, 관계 등">${esc(cur.text)}</textarea>
        <div class="mst-sb-size mst-sb-note"></div>`;
    const $ = (q) => box.querySelector(q);
    const read = () => ({ kind: $('[data-d="kind"]').value, entries: [...linked.values()], text: $('[data-d="text"]').value, persona: $('[data-d="persona"]').value });

    let sizeTimer = 0;
    let sizeRun = 0;
    const size = () => {
        clearTimeout(sizeTimer);
        sizeTimer = setTimeout(async () => {
            const run = ++sizeRun;
            const { text, missing } = await textOf(read(), name);
            const sent = text.slice(0, MAX_CHARS);
            const tokens = sent ? await Promise.resolve(c.getTokenCountAsync?.(sent)).catch(() => null) : 0;
            if (run !== sizeRun) return;
            $('.mst-sb-size').textContent = [
                text ? `길이: 약 ${tokens ?? '?'}토큰 (${sent.length}자)` : read().kind === 'none' ? '' : '보낼 글이 없어요.',
                text.length > MAX_CHARS ? `${MAX_CHARS}자가 넘는 뒷부분은 보내지 않아요.` : '',
                missing.length ? `찾지 못한 월드인포 항목이 ${missing.length}개 있어요.` : '',
            ].filter(Boolean).join(' ');
        }, 250);
    };
    const chips = () => {
        $('.mst-sb-chips').innerHTML = [...linked].map(([k, e]) => `<button type="button" class="mst-sb-chip" data-off="${esc(k)}" title="${esc(e.book)} · 빼기">${esc(e.name || `#${e.uid}`)} ✕</button>`).join('');
    };
    const list = () => {
        const q = $('[data-d="find"]').value.trim().toLowerCase();
        const shown = entries.filter((e) => !q || `${entryName(e)} ${(e.key || []).join(' ')}`.toLowerCase().includes(q));
        $('.mst-sb-entries').innerHTML = shown.map((e) => `<label class="checkbox_label"><input type="checkbox" value="${esc(e.uid)}"${linked.has(`${book}\n${e.uid}`) ? ' checked' : ''}><span>${esc(entryName(e))}</span></label>`).join('')
            || `<div class="mst-sb-note">${book ? '항목이 없어요.' : ''}</div>`;
    };
    const loadBook = async () => {
        const want = book;
        const got = book ? await bookEntries(book).catch(() => null) : [];
        if (want !== book) return;
        entries = (got || []).sort((a, b) => (a.displayIndex ?? a.uid) - (b.displayIndex ?? b.uid));
        list();
    };
    const parts = () => { const k = $('[data-d="kind"]').value; box.querySelectorAll('[data-for]').forEach((el) => { el.hidden = el.dataset.for !== k; }); size(); };

    const fill = (v) => {
        $('[data-d="kind"]').value = v.kind;
        $('[data-d="text"]').value = v.text;
        $('[data-d="persona"]').value = v.persona;
        if ($('[data-d="persona"]').selectedIndex < 0) $('[data-d="persona"]').value = ''; // that persona is gone
        linked.clear();
        for (const e of v.entries) linked.set(`${e.book}\n${e.uid}`, e);
        chips();
        list();
        parts();
    };
    const scopes = () => {
        const saved = SCOPES.filter(([k]) => savedIn(data, k, name));
        $('[data-d="scope"]').innerHTML = SCOPES.map(([k, t]) => `<option value="${k}"${k === scope ? ' selected' : ''}>${k === 'char' && c.groupId ? '이 그룹만' : t}${saved.some((x) => x[0] === k) ? ' · 저장됨' : ''}</option>`).join('');
        const first = saved[0];
        const wins = first && SCOPES.findIndex((x) => x[0] === first[0]) < SCOPES.findIndex((x) => x[0] === scope);
        $('.mst-sb-scope span').textContent = wins ? `지금 이 방에서는 '${first[1]}'에 저장한 것이 먼저 쓰여요.` : '';
        $('[data-d="forget"]').hidden = !saved.some((x) => x[0] === scope);
        $('.mst-sb-scope').hidden = !wins && $('[data-d="forget"]').hidden;
    };
    $('[data-d="scope"]').addEventListener('change', (e) => {
        drafts.set(scope, read());
        scope = e.target.value;
        const next = drafts.get(scope) || savedIn(data, scope, name); // nothing there yet: what is shown stays
        if (next) fill(structuredClone(next));
        scopes();
    });
    $('[data-d="forget"]').addEventListener('click', async () => {
        if (!await c.callGenericPopup(`${esc(name)} 설명을 '${SCOPES.find((x) => x[0] === scope)[1]}'에서 지울까요?`, c.POPUP_TYPE.CONFIRM, '', { okButton: '지우기', cancelButton: '취소' })) return;
        if (st().getCurrentChatId?.() !== chatId) return;
        put(data, scope, name, null);
        save(scope);
        drafts.delete(scope);
        fill(structuredClone(choiceOf(data, name)));
        scopes();
    });
    $('[data-d="persona"]').addEventListener('change', size);
    $('[data-d="kind"]').addEventListener('change', parts);
    $('[data-d="book"]').addEventListener('change', (e) => { book = e.target.value; entries = []; list(); loadBook(); });
    $('[data-d="find"]').addEventListener('input', list);
    $('[data-d="text"]').addEventListener('input', size);
    $('.mst-sb-entries').addEventListener('change', (e) => {
        const hit = entries.find((x) => String(x.uid) === e.target.value);
        if (!hit) return;
        const k = `${book}\n${hit.uid}`;
        if (e.target.checked) linked.set(k, { book, uid: hit.uid, name: entryName(hit).slice(0, 60) }); else linked.delete(k);
        chips();
        size();
    });
    $('.mst-sb-chips').addEventListener('click', (e) => {
        const b = e.target.closest('[data-off]');
        if (!b) return;
        linked.delete(b.dataset.off);
        chips();
        list();
        size();
    });
    fill(cur);
    scopes();
    loadBook();
    const ok = await c.callGenericPopup(box, c.POPUP_TYPE.CONFIRM, '', { okButton: '저장', cancelButton: '취소', wide: true, large: false, allowVerticalScrolling: true });
    clearTimeout(sizeTimer);
    sizeRun++;
    if (!ok) return;
    if (st().getCurrentChatId?.() !== chatId) { toastr.warning('그사이 채팅방이 바뀌어서 저장하지 않았어요.', '상태창'); return; }
    put(data, scope, name, read());
    save(scope);
}
