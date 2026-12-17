// Card text window: read and change the text parts of any character's card
// (description, personality, scenario, first message, examples, character
// note, creator notes) without opening its chat. The card is read from the
// server and saved with SillyTavern's public merge endpoint, so the chat
// that is open stays as it is.
//
// Drafts that are not saved stay in memory (per card) until the page is
// reloaded, so closing the window by mistake loses nothing.

import { esc } from './view.js';

let ctx = null;
const st = () => ctx.st();

/** Text fields of a card: where they live in the card and how they are shown. */
export const FIELDS = [
    { id: 'description', label: '디스크립션', get: (c) => c.data?.description ?? c.description ?? '' },
    { id: 'personality', label: '성격 요약', get: (c) => c.data?.personality ?? c.personality ?? '' },
    { id: 'scenario', label: '시나리오', get: (c) => c.data?.scenario ?? c.scenario ?? '' },
    { id: 'first_mes', label: '첫 메시지', get: (c) => c.data?.first_mes ?? c.first_mes ?? '' },
    { id: 'mes_example', label: '예시 대화', get: (c) => c.data?.mes_example ?? c.mes_example ?? '' },
    { id: 'depth_prompt', label: '캐릭터 노트', get: (c) => c.data?.extensions?.depth_prompt?.prompt ?? '' },
    { id: 'creator_notes', label: '크리에이터 노트', get: (c) => c.data?.creator_notes || c.creatorcomment || '' },
];

/** Unsaved changes: avatar → { field id → text }. */
const drafts = new Map();

export function init(c) {
    ctx = c;
}

export function done() {
    drafts.clear();
    ctx = null;
}

export const draftOf = (avatar) => drafts.get(avatar) ?? {};
export const dirty = (avatar) => Object.keys(draftOf(avatar)).length > 0;

/** Keep or drop one field's draft (dropped when it is back to the saved text). */
export function setDraft(avatar, id, text, saved) {
    const d = { ...draftOf(avatar) };
    if (text === saved) delete d[id];
    else d[id] = text;
    if (Object.keys(d).length) drafts.set(avatar, d);
    else drafts.delete(avatar);
}

export const dropDraft = (avatar) => drafts.delete(avatar);

/** The whole card as the server has it now. */
export async function load(avatar) {
    const res = await fetch('/api/characters/get', {
        method: 'POST',
        headers: st().getRequestHeaders(),
        body: JSON.stringify({ avatar_url: avatar }),
    });
    if (!res.ok) throw new Error(`card ${res.status}`);
    const card = await res.json();
    const values = {};
    for (const f of FIELDS) values[f.id] = String(f.get(card) ?? '');
    return { name: card.name ?? '', values };
}

/** Save the changed fields into the card file and into the copy SillyTavern keeps in memory. */
export async function save(avatar, name, changes) {
    const data = {};
    const top = {};
    for (const [id, text] of Object.entries(changes)) {
        if (id === 'depth_prompt') {
            data.extensions = { depth_prompt: { prompt: text } };
        } else if (id === 'creator_notes') {
            data.creator_notes = text;
            top.creatorcomment = text;
        } else {
            data[id] = text;
            top[id] = text;
        }
    }
    const res = await fetch('/api/characters/merge-attributes', {
        method: 'POST',
        headers: st().getRequestHeaders(),
        body: JSON.stringify({ avatar, name, ...top, data }),
    });
    if (!res.ok) throw new Error(`save ${res.status}`);
    // SillyTavern builds prompts from its in-memory card: keep it the same
    const ch = st().characters.find((c) => c.avatar === avatar);
    if (ch) {
        Object.assign(ch, top);
        ch.data = ch.data ?? {};
        for (const [k, v] of Object.entries(data)) {
            if (k === 'extensions') {
                ch.data.extensions = ch.data.extensions ?? {};
                ch.data.extensions.depth_prompt = { ...(ch.data.extensions.depth_prompt ?? {}), ...v.depth_prompt };
            } else {
                ch.data[k] = v;
            }
        }
    }
    dropDraft(avatar);
}

/**
 * The card screen.
 * @param {{ name: string, avatar: string, values: Record<string,string>|null, open: Set<string>, others: {avatar:string,name:string}[], saving: boolean, error: string }} x
 */
export function html(x) {
    const pickOpts = x.others.map((o) => `<option value="${esc(o.avatar)}"${o.avatar === x.avatar ? ' selected' : ''}>${esc(o.name)}</option>`).join('');
    const head = `<div class="mst-cs-cardhead">
        <label class="mst-cs-cardpick"><i class="fa-solid fa-user"></i><select data-field="cardpick" title="다른 캐릭터 보기">${pickOpts}</select></label>
        <button type="button" class="mst-cs-btn" data-act="cardall">${x.open.size ? '모두 접기' : '모두 고치기'}</button>
    </div>`;
    if (x.error) return `${head}<div class="mst-cs-empty">${esc(x.error)}</div>`;
    if (!x.values) return `${head}<div class="mst-cs-empty">불러오는 중…</div>`;
    const draft = draftOf(x.avatar);
    const secs = FIELDS.map((f) => {
        const text = draft[f.id] ?? x.values[f.id];
        const changed = f.id in draft;
        const editing = x.open.has(f.id);
        const body = editing
            ? `<textarea class="mst-cs-cardtext" data-card="${f.id}" rows="4" spellcheck="false">${esc(text)}</textarea>`
            : `<div class="mst-cs-cardread${text ? '' : ' mst-cs-dim'}" data-cardopen="${f.id}" role="button" tabindex="0" title="눌러서 고치기">${text ? esc(text) : '비어 있어요. 눌러서 쓰기'}</div>`;
        return `<div class="mst-cs-cardsec${changed ? ' mst-cs-changed' : ''}" data-sec="${f.id}">
            <h4>${f.label}${changed ? ' <small class="mst-cs-changedmark">고침</small>' : ''}<span class="mst-cs-grow"></span><small class="mst-cs-dim">${text.length.toLocaleString()}자</small></h4>
            ${body}
        </div>`;
    }).join('');
    const n = Object.keys(draft).length;
    const foot = `<div class="mst-cs-cardfoot${n ? ' mst-cs-show' : ''}">
        <small>${n ? `고친 칸 ${n}개` : ''}</small><span class="mst-cs-grow"></span>
        <button type="button" class="mst-cs-btn" data-act="carddrop"${n && !x.saving ? '' : ' disabled'}>되돌리기</button>
        <button type="button" class="mst-cs-btn mst-cs-primary" data-act="cardsave"${n && !x.saving ? '' : ' disabled'}><i class="fa-solid fa-floppy-disk"></i>${x.saving ? '저장 중…' : '저장'}</button>
    </div>`;
    return `${head}<div class="mst-cs-cardsecs">${secs}</div>${foot}`;
}
