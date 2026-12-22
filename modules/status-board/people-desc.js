// What the status AI is told about each person ("누구 상태" → 설명).
//
// Kept by name in the module's data (descs[lower-case name]), so another chat room with the same person
// uses it again. A person's text comes from: the character card, lorebook entries (only linked: read again
// each time, so editing the lorebook is enough), or text typed here. It goes only into the status request.

const st = () => SillyTavern.getContext();
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const keyOf = (name) => String(name || '').trim().toLowerCase();

export const MAX_CHARS = 6000; // one person's text in the request

function store(data) {
    if (!data.descs || typeof data.descs !== 'object' || Array.isArray(data.descs)) data.descs = {};
    return data.descs;
}

const isMain = (name) => keyOf(name) === keyOf(st().name2);

/** The saved choice of one person; without one the {{char}} person follows the 'charDesc' option. */
export function choiceOf(data, name, charDesc) {
    const all = store(data);
    const own = Object.hasOwn(all, keyOf(name)) ? all[keyOf(name)] : null;
    return { kind: 'none', entries: [], text: '', ...(own || (isMain(name) && charDesc ? { kind: 'card' } : {})) };
}

/** Short words for the button next to a name. */
export function label(choice) {
    if (choice.kind === 'card') return '설명: 카드';
    if (choice.kind === 'wi') return `설명: 월드인포 ${choice.entries.length}`;
    if (choice.kind === 'text') return '설명: 직접';
    return '설명: 없음';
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
export async function collect(data, names, charDesc, log) {
    const out = [];
    const main = st().name2;
    const all = charDesc && main && !names.some(isMain) ? [...names, main] : names;
    for (const name of all) {
        const { text, missing } = await textOf(choiceOf(data, name, charDesc), name);
        if (missing.length) log?.warn(`linked lorebook entries not found for ${name}`, missing);
        if (text) out.push({ name, text: text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}…` : text });
    }
    return out;
}

/** The dialog behind the 설명 button. Resolves to true when saved. */
export async function openDialog({ data, name, charDesc, save }) {
    const c = st();
    const cur = structuredClone(choiceOf(data, name, charDesc));
    const books = c.getWorldInfoNames?.() || [];
    const linked = new Map(cur.entries.map((e) => [`${e.book}\n${e.uid}`, e]));
    const charBook = c.characters?.[c.characterId]?.data?.extensions?.world;
    let book = [cur.entries[0]?.book, c.chatMetadata?.world_info, charBook, books[0]].find((b) => b && books.includes(b)) || '';
    let entries = [];

    const box = document.createElement('div');
    box.className = 'mst-sb-set mst-sb-desc';
    const kinds = [['none', '안 보냄'], ['card', '캐릭터 카드 설명'], ['wi', '월드인포에서 고르기'], ['text', '직접 쓰기']];
    box.innerHTML = `<h3>${esc(name)} 설명</h3>
        <div class="mst-sb-note">상태창을 만들 때만 같이 보내요. 이름으로 저장돼서 다른 채팅방에서도 같은 이름이면 그대로 써요.</div>
        <select class="text_pole" data-d="kind">${kinds.map(([k, t]) => `<option value="${k}"${k === cur.kind ? ' selected' : ''}>${t}</option>`).join('')}</select>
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
    const read = () => ({ kind: $('[data-d="kind"]').value, entries: [...linked.values()], text: $('[data-d="text"]').value });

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
        $('.mst-sb-chips').innerHTML = [...linked].map(([k, e]) => `<button type="button" class="menu_button" data-off="${esc(k)}" title="${esc(e.book)} · 빼기">${esc(e.name || `#${e.uid}`)} ✕</button>`).join('');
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
    chips();
    parts();
    loadBook();
    const ok = await c.callGenericPopup(box, c.POPUP_TYPE.CONFIRM, '', { okButton: '저장', cancelButton: '취소', wide: true, large: false, allowVerticalScrolling: true });
    clearTimeout(sizeTimer);
    sizeRun++;
    if (!ok) return false;
    store(data)[keyOf(name)] = { name, ...read() };
    save();
    return true;
}
