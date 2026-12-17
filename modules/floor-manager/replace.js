// Floor manager: find and replace on a floor's text, without the AI.
// A pattern is plain text, or with "정규식" a regular expression written as
// it is or as /pattern/flags. Saved rules run one after another.

const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Build the RegExp for one find. Throws when a regular expression is broken. */
export function makeRe(pattern, isRegex) {
    if (!isRegex) return new RegExp(reEsc(pattern), 'g');
    const m = /^\/([\s\S]+)\/([a-z]*)$/.exec(pattern);
    const body = m ? m[1] : pattern;
    let flags = m ? m[2] : 'g';
    if (!flags.includes('g')) flags += 'g';
    return new RegExp(body, flags);
}

/** Replace in text. Plain finds put the replacement in as it is; patterns allow $1. */
export function replaceIn(text, { pattern, replacement, isRegex }) {
    if (!pattern) return { text, count: 0 };
    const re = makeRe(pattern, isRegex);
    const count = [...text.matchAll(re)].filter((m) => m[0] !== '' || isRegex).length;
    if (!count) return { text, count: 0 };
    const out = isRegex ? text.replace(re, replacement) : text.replace(re, () => replacement);
    return { text: out, count };
}

export function runRules(text, rules) {
    let count = 0;
    let out = text;
    for (const r of rules) {
        const got = replaceIn(out, r);
        out = got.text;
        count += got.count;
    }
    return { text: out, count };
}

export function normRules(d) {
    if (!Array.isArray(d.rules)) d.rules = [];
    d.rules = d.rules.filter((r) => r && typeof r.name === 'string' && typeof r.pattern === 'string' && r.pattern)
        .map((r) => ({ id: r.id, name: r.name, pattern: r.pattern, replacement: String(r.replacement ?? ''), isRegex: r.isRegex === true, enabled: r.enabled !== false }));
    return d.rules;
}

/** Copy BaiBai's replace rules once (read only there). Returns how many were added, -1 if BaiBai has none saved. */
export function importBaibaiRules(c, d, newId) {
    const src = c.extensionSettings?.baibai_pen?.replaceRules;
    if (!Array.isArray(src)) return -1;
    normRules(d);
    const have = new Set(d.rules.map((r) => `${r.pattern}\u0000${r.replacement}\u0000${r.isRegex}`));
    let n = 0;
    for (const r of src) {
        const name = typeof r?.name === 'string' ? r.name.trim() : '';
        const pattern = typeof r?.pattern === 'string' ? r.pattern : '';
        if (!name || !pattern) continue;
        const rule = { id: newId(), name, pattern, replacement: typeof r.replacement === 'string' ? r.replacement : '', isRegex: r.isRegex === true, enabled: r.enabled !== false };
        const key = `${rule.pattern}\u0000${rule.replacement}\u0000${rule.isRegex}`;
        if (have.has(key)) continue;
        have.add(key);
        d.rules.push(rule);
        n++;
    }
    return n;
}
