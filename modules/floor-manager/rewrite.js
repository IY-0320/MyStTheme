// Floor manager: rewriting a floor with the AI (part 2, "mark" mode).
//
// The floor is cut into paragraphs (the same cutting as paragraph regen). The
// user marks paragraphs with notes and/or writes overall requests; the request
// is our own prompt (English): the user's extra instruction, the rules, then
// story context (a few turns before the floor, and if wanted world info, the
// character card and the user's persona), the floor as <pN> paragraphs and the
// requests. The answer comes back as <pN>…</pN> edits only; an unmarked
// paragraph the model fixed too comes back with related="why". Edits are
// reviewed one by one before anything is written to the chat.

import * as X from '../para-regen/text.js';

export const split = X.split;
export const join = X.join;

/** Translated paragraphs in the same places, or null if they do not line up. */
export function trPieces(m, pieces) {
    const shown = m?.extra?.display_text;
    if (!shown || shown === m.mes) return null;
    const tr = X.split(shown).filter((p) => p.n);
    return tr.length === pieces.filter((p) => p.n).length ? tr : null;
}

const plainOf = (m) => String(m?.mes ?? '').replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi, '').trim();

/** Up to `rounds` user/character turns before floor n (hidden floors skipped). */
export function storyBefore(chat, n, rounds) {
    const out = [];
    const want = Math.max(0, rounds) * 2;
    for (let i = n - 1; i >= 0 && out.length < want; i--) {
        const m = chat[i];
        if (!m || m.is_system) continue;
        out.unshift(`${m.name || (m.is_user ? 'User' : 'Character')}: ${plainOf(m)}`);
    }
    return out;
}

async function worldInfo(c, chat, n) {
    try {
        const lines = [];
        for (let i = n; i >= 0 && lines.length < 50; i--) {
            const m = chat[i];
            if (m && !m.is_system) lines.push(`${m.name}: ${m.mes}`);
        }
        const r = await c.getWorldInfoPrompt(lines, Number(c.maxContext) || 8192, true);
        return String(r?.worldInfoString ?? '').trim();
    } catch {
        return '';
    }
}

/**
 * Messages for the request.
 * @param {any} c SillyTavern context
 * @param {{ n:number, pieces:any[], notes:Record<number,string>, overall:string, rounds:number, wi:boolean, char:boolean, user:boolean, myPrompt:string }} o
 */
export async function buildMessages(c, o) {
    const chat = c.chat;
    const m = chat[o.n];
    const sys = [];
    if (o.myPrompt.trim()) sys.push(o.myPrompt.trim());
    sys.push([
        'You are a careful editor revising one message of an ongoing story.',
        'You get story context, then the message split into numbered paragraphs <p1>, <p2>, …, then the user\'s requests.',
        'Rules:',
        '- Rewrite each paragraph that has a note so the note is met. Apply the overall requests to the whole message.',
        '- Change only what the requests call for. Keep the language, style, tense, point of view, names and formatting (markdown, quotes, line breaks) of the original.',
        '- If a paragraph without a note has exactly the same problem a request points at, or must change to stay consistent with your rewrite, fix it too and add related="short reason".',
        '- To remove a paragraph, return it empty with delete="1".',
        '- Return only the paragraphs you changed, with their original numbers. No commentary, no other text.',
        'Answer format:',
        '<edits>',
        '<p2>new text of paragraph 2</p2>',
        '<p5 related="kept the jacket consistent">new text of paragraph 5</p5>',
        '<p7 delete="1"></p7>',
        '</edits>',
    ].join('\n'));

    const parts = ['[Floor rewrite task]'];
    if (o.char) {
        const f = (typeof c.getCharacterCardFields === 'function' ? c.getCharacterCardFields() : {}) ?? {};
        const card = [f.description, f.personality && `Personality: ${f.personality}`, f.scenario && `Scenario: ${f.scenario}`].filter(Boolean).join('\n\n');
        if (card.trim()) parts.push(`<character name="${c.name2 ?? ''}">\n${card.trim()}\n</character>`);
    }
    if (o.user) {
        const f = (typeof c.getCharacterCardFields === 'function' ? c.getCharacterCardFields() : {}) ?? {};
        if (String(f.persona ?? '').trim()) parts.push(`<user_persona name="${c.name1 ?? ''}">\n${String(f.persona).trim()}\n</user_persona>`);
    }
    if (o.wi) {
        const wi = await worldInfo(c, chat, o.n);
        if (wi) parts.push(`<world_info>\n${wi}\n</world_info>`);
    }
    const story = storyBefore(chat, o.n, o.rounds);
    if (story.length) parts.push(`<story_so_far>\n${story.join('\n\n')}\n</story_so_far>`);
    const paras = o.pieces.filter((p) => p.n).map((p) => `<p${p.n}>\n${p.text.trim()}\n</p${p.n}>`).join('\n');
    parts.push(`<message speaker="${m?.name ?? ''}" floor="${o.n}">\n${paras}\n</message>`);
    const req = [];
    if (o.overall.trim()) req.push(`Overall: ${o.overall.trim()}`);
    for (const [k, v] of Object.entries(o.notes)) if (String(v).trim()) req.push(`p${k}: ${String(v).trim()}`);
    parts.push(`<requests>\n${req.join('\n')}\n</requests>`);
    parts.push('Answer with <edits> only.');
    return [
        { role: 'system', content: sys.join('\n\n') },
        { role: 'user', content: parts.join('\n\n') },
    ];
}

const decode = (t) => t.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/**
 * Read the answer into patches.
 * kind: 'marked' (had a note), 'overall' (no note, overall request), 'related' (the model's own extra fix).
 * take: marked and overall start as "put in", related start as "leave out" (as in BaiBai).
 */
export function parse(answer, pieces, notes, hasOverall) {
    const byN = new Map(pieces.filter((p) => p.n).map((p) => [p.n, p]));
    const text = String(answer ?? '').replace(/<(think|thinking)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    const re = /<p(\d+)((?:\s+[a-z_-]+\s*=\s*"[^"]*")*)\s*(?:\/>|>([\s\S]*?)<\/p\1\s*>)/gi;
    const seen = new Set();
    const out = [];
    let m;
    while ((m = re.exec(text))) {
        const n = Number(m[1]);
        const piece = byN.get(n);
        if (!piece || seen.has(n)) continue;
        seen.add(n);
        const attrs = {};
        for (const a of m[2].matchAll(/([a-z_-]+)\s*=\s*"([^"]*)"/gi)) attrs[a[1].toLowerCase()] = decode(a[2]);
        const del = attrs.delete === '1' || attrs.delete === 'true';
        const body = del ? '' : String(m[3] ?? '').replace(/^\n+|\n+$/g, '');
        if (!del && (!body.trim() || body.trim() === piece.text.trim())) continue;
        const marked = !!String(notes[n] ?? '').trim();
        const kind = marked ? 'marked' : (attrs.related !== undefined || !hasOverall ? 'related' : 'overall');
        out.push({ n, kind, del, orig: piece.text, text: body, reason: attrs.related ?? '', take: kind !== 'related', editing: false });
    }
    return out.sort((a, b) => a.n - b.n);
}

/** The floor text with the taken patches put in. */
export function apply(pieces, patches) {
    const take = new Map(patches.filter((p) => p.take).map((p) => [p.n, p]));
    const kept = [];
    for (const piece of pieces) {
        const p = piece.n ? take.get(piece.n) : null;
        if (p?.del) {
            // drop the paragraph and the gap before it (or after, when first)
            if (kept.length) kept[kept.length - 1] = { ...kept[kept.length - 1], sep: piece.sep || kept[kept.length - 1].sep };
            continue;
        }
        kept.push(p ? { ...piece, text: p.text } : piece);
    }
    if (kept.length) kept[kept.length - 1] = { ...kept[kept.length - 1], sep: pieces[pieces.length - 1]?.sep ?? '' };
    return X.join(kept);
}

/** Connection profiles of the Connection Manager (empty when it is off). */
export function profiles(c) {
    if (c.extensionSettings?.disabledExtensions?.includes('connection-manager')) return [];
    const list = c.extensionSettings?.connectionManager?.profiles;
    return Array.isArray(list) ? list.filter((p) => p?.id).map((p) => ({ id: p.id, name: String(p.name ?? p.id) })) : [];
}

/** Send on a connection profile, or on the connection in use. */
export async function send(c, { profileId, messages, signal }) {
    if (profileId) {
        const p = profiles(c).find((x) => x.id === profileId);
        if (!p) throw new Error('고른 연결 프로필을 찾지 못했어요');
        const Service = c.ConnectionManagerRequestService;
        if (!Service?.sendRequest) throw new Error('연결 관리자(Connection Manager)를 쓸 수 없어요');
        const max = Number(c.chatCompletionSettings?.openai_max_tokens) || 4096;
        const res = await Service.sendRequest(p.id, messages, max, { stream: false, signal, extractData: true, includePreset: true });
        return typeof res === 'string' ? res : String(res?.content ?? '');
    }
    return String(await c.generateRaw({ prompt: messages, trimNames: false }) ?? '');
}
