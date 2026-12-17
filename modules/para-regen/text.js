// Paragraph regeneration: the text side (no SillyTavern here). A reply is cut
// into paragraphs at blank lines; code fences and pure markup blocks stay
// whole and cannot be picked. The answer from the model is read back and the
// picked paragraphs are put in their places.

/**
 * @typedef {{ text: string, sep: string, n: number }} Piece
 * n is the paragraph number (1, 2, …) for pieces that can be picked, 0 for the rest.
 */

const HAS_WORDS = /[\p{L}\p{N}]/u;

/** A block that is only markup (tags, comments) with no words outside the tags. */
function onlyMarkup(text) {
    const t = text.trim();
    if (!t.startsWith('<')) return false;
    return !HAS_WORDS.test(t.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, ''));
}

/** Cut a reply into pieces; joining every piece's text + sep gives the reply back. */
export function split(text) {
    const src = String(text ?? '');
    const parts = src.split(/(\n[ \t]*\n+)/);
    /** @type {{ text: string, sep: string }[]} */
    const raw = [];
    for (let i = 0; i < parts.length; i += 2) raw.push({ text: parts[i], sep: parts[i + 1] ?? '' });
    // a code fence with blank lines inside stays one piece
    /** @type {{ text: string, sep: string, fence: boolean }[]} */
    const merged = [];
    let open = null;
    for (const p of raw) {
        const fences = (p.text.match(/^\s*(```|~~~)/gm) ?? []).length;
        if (open) {
            open.text += open.sep + p.text;
            open.sep = p.sep;
            if (fences % 2 === 1) open = null;
            continue;
        }
        const piece = { text: p.text, sep: p.sep, fence: fences > 0 };
        merged.push(piece);
        if (fences % 2 === 1) open = piece;
    }
    let n = 0;
    return merged.map((p) => {
        const pick = !p.fence && HAS_WORDS.test(p.text) && !onlyMarkup(p.text);
        return { text: p.text, sep: p.sep, n: pick ? ++n : 0 };
    });
}

export const join = (pieces) => pieces.map((p) => p.text + p.sep).join('');

/** Letters and numbers only: markdown marks, quotes, spaces and line breaks change when drawn. */
export const norm = (t) => String(t ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Paragraph numbers the selected text touches. A paragraph counts when a
 * selected line (or the whole selection) is part of it, or it is inside the selection.
 */
export function touched(pieces, selected) {
    const all = norm(selected);
    if (!all) return [];
    const lines = String(selected).split(/\n+/).map(norm).filter((x) => x.length >= 2);
    const out = [];
    for (const p of pieces) {
        if (!p.n) continue;
        const t = norm(p.text);
        if (!t) continue;
        if (all.includes(t) || t.includes(all) || lines.some((l) => t.includes(l) || l.includes(t))) out.push(p.n);
    }
    return out;
}

/** The task for the model (English), with every paragraph numbered and the picked ones marked. */
export function instruction(pieces, picked, wish) {
    const body = pieces.filter((p) => p.n).map((p) => {
        const mark = picked.has(p.n) ? ' rewrite' : '';
        return `<p${p.n}${mark}>\n${p.text.trim()}\n</p${p.n}>`;
    }).join('\n');
    const nums = [...picked].sort((a, b) => a - b).map((n) => `p${n}`).join(', ');
    const lines = [
        '[OOC: Paragraph rewrite task. This is not a new turn of the story.]',
        'Below is your previous reply, split into numbered paragraphs.',
        `Rewrite ONLY these paragraphs: ${nums}. Leave every other paragraph out of your answer.`,
        'The user was not satisfied with them, so write each one anew: noticeably different wording, rhythm and details, not a light edit. '
            + 'Keep the same language, point of view, tense, tone and formatting (markdown, quotes, line breaks) as the original, '
            + 'and keep it consistent with the paragraphs before and after it and with the story so far. Do not move the story past the original reply.',
    ];
    const w = String(wish ?? '').trim();
    if (w) lines.push(`The user also asks (follow this): ${w}`);
    lines.push(
        `Answer with the rewritten paragraphs only, each wrapped in its own tag, for example <p${[...picked][0] ?? 1}>…</p${[...picked][0] ?? 1}>. `
            + 'No other text, no explanations, no thinking out loud outside the tags.',
        '',
        '<reply>',
        body,
        '</reply>',
    );
    return lines.join('\n');
}

/** Read the answer: paragraph number → new text, only for the picked numbers. */
export function parse(answer, picked) {
    const out = new Map();
    const text = String(answer ?? '');
    const re = /<p(\d+)\b[^>]*>([\s\S]*?)<\/p\1\s*>/gi;
    let m;
    while ((m = re.exec(text))) {
        const n = Number(m[1]);
        const body = m[2].replace(/^\s*\n/, '').replace(/\n\s*$/, '').trim();
        if (picked.has(n) && body) out.set(n, body);
    }
    // one paragraph asked and no tags came back: take the whole answer
    if (!out.size && picked.size === 1) {
        const plain = text.replace(/<\/?p\d+[^>]*>/gi, '').trim();
        if (plain && !/^<|^\[/.test(plain)) out.set([...picked][0], plain);
    }
    return out;
}

/** The reply with the new paragraphs put in. */
export function merge(pieces, texts) {
    return join(pieces.map((p) => (p.n && texts.has(p.n) ? { ...p, text: texts.get(p.n) } : p)));
}
