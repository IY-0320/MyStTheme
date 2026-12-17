// Preset folders: the parts with no screen (grouping by name, version order,
// folding old versions, folder tree, colors, Korean search). Nothing here
// touches the DOM except emojiColor (a small canvas).
//
// The saved data has the same shape as breeze's preset folders, so a user's
// folders carry over when breeze's data is copied in (see index.js).

export const nfc = (s) => String(s ?? '').normalize('NFC');
const wide = (s) => nfc(s).normalize('NFKC');
/** Key for "same name": ignores composition form, case and extra spaces. */
export const sameKey = (s) => nfc(s).toLowerCase().replace(/\s+/g, ' ').trim();

const PICTO = /\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu;

// --- version order

/** Number runs in a name: "v6.82 (1.1.12)" -> ["6.82", "1.1.12"] */
const versionRuns = (name) => wide(name).match(/\d+(?:\.\d+)*/g) ?? [];

/** Compare one number run. Two-part runs with the same first part compare the second as a decimal (6.9 > 6.82). */
function runDiff(a, b) {
    const pa = a.split('.');
    const pb = b.split('.');
    if (pa.length === 2 && pb.length === 2 && pa[0] === pb[0]) return parseFloat(`0.${pa[1]}`) - parseFloat(`0.${pb[1]}`);
    const n = Math.max(pa.length, pb.length);
    for (let i = 0; i < n; i++) {
        const d = (parseInt(pa[i], 10) || 0) - (parseInt(pb[i], 10) || 0);
        if (d !== 0) return d;
    }
    return 0;
}

/** Sort function: newest version first. */
export function newerFirst(a, b) {
    const ra = versionRuns(a);
    const rb = versionRuns(b);
    const n = Math.min(ra.length, rb.length);
    for (let i = 0; i < n; i++) {
        const d = runDiff(rb[i], ra[i]);
        if (d !== 0) return d;
    }
    if (ra.length !== rb.length) return rb.length - ra.length;
    return nfc(a).localeCompare(nfc(b), undefined, { numeric: true });
}

/** Family key: the name without version numbers, "v"/"ver", a trailing "(2)" copy mark, emoji and symbols. */
export function familyKey(name) {
    return wide(name).toLowerCase()
        .replace(PICTO, ' ')
        .replace(/\(\d+\)\s*$/, ' ')
        .replace(/\b(?:ver\.?|v)(?=\s*\d)/g, ' ')
        .replace(/\d+(?:\.\d+)*/g, ' ')
        .replace(/[^\p{L}]+/gu, ' ')
        .trim();
}

// --- folders by name

// Words that never name a series: versions, languages, model names, "preset".
const PLAIN_WORDS = new Set(`
v ver version beta alpha final release test fix fixed new old copy edit edited mod
eng en kr ko kor jp ja cn zh fr translated translate multilang
preset presets prompt prompts st sillytavern complete edition official the and for of
it is my you me to in on at by with not no or an
argon carbon neon
gemini claude deepseek glm gpt grok kimi mistral llama qwen opus sonnet haiku flash pro
프리셋 프롬프트 프롬 한글 한국어 번역 번역본 공유용 수정 수정본 토글 범용 베타 최종 버전 판
预设 正式版 版 更新 本体 修复 测试 汉化`.trim().split(/\s+/));

const LONGEST_RUN = 4;
const isCjk = (w) => /[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff]/u.test(w);
const keepWord = (k) => !PLAIN_WORDS.has(k) && (k.length > 1 || isCjk(k));

/** Words of a name worth grouping on: [{ w: as written, k: lowercase }]. "@author" marks are left out. */
function wordsOf(name) {
    const text = wide(name).replace(PICTO, ' ').replace(/@\S+/g, ' ');
    const out = [];
    for (const w of text.match(/\p{L}+/gu) ?? []) {
        const k = w.toLowerCase();
        if (keepWord(k)) out.push({ w, k });
    }
    return out;
}
const runKey = (words, at, len) => words.slice(at, at + len).map((x) => x.k).join(' ');
const containsRun = (words, run) => ` ${words.map((x) => x.k).join(' ')} `.includes(` ${run} `);

/** Every run of 1..LONGEST_RUN neighbouring words, once each. */
function runsOf(words) {
    const out = new Set();
    for (let i = 0; i < words.length; i++) {
        for (let len = 1; len <= LONGEST_RUN && i + len <= words.length; len++) out.add(runKey(words, i, len));
    }
    return out;
}

const scriptKind = (w) => {
    if (/\p{Script=Hangul}/u.test(w)) return 'ko';
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(w)) return 'cjk';
    if (/\p{Script=Latin}/u.test(w)) return 'latin';
    return 'other';
};

/**
 * Folders made from names alone.
 * Each name goes under the word run (1-4 words) that the most other names share
 * (longer wins a tie). A name left alone joins a folder whose names mostly
 * (over 60%) contain its run. Folders need two names; the rest stay loose.
 * Returns { groups: [{ key, label, items }], loose }.
 */
export function autoGroups(names) {
    const words = new Map(names.map((n) => [n, wordsOf(n)]));
    const share = new Map();
    for (const w of words.values()) for (const run of runsOf(w)) share.set(run, (share.get(run) ?? 0) + 1);

    const groups = new Map();
    const loose = [];
    for (const [name, w] of words) {
        let best = null;
        for (let i = 0; i < w.length; i++) {
            for (let len = 1; len <= LONGEST_RUN && i + len <= w.length; len++) {
                const run = runKey(w, i, len);
                const count = share.get(run);
                if (count < 2) continue;
                if (!best || count > best.count || (count === best.count && len > best.len)) best = { run, count, len };
            }
        }
        if (!best) {
            loose.push(name);
            continue;
        }
        if (!groups.has(best.run)) groups.set(best.run, []);
        groups.get(best.run).push(name);
    }

    // a name alone in its folder moves to a folder most of whose names contain its run
    for (const [run, items] of [...groups]) {
        if (items.length !== 1) continue;
        let home = null;
        for (const [other, list] of groups) {
            if (other === run || list.length < 2) continue;
            const part = list.filter((n) => containsRun(words.get(n), run)).length / list.length;
            if (part > 0.6 && (!home || part > home.part)) home = { other, part };
        }
        if (home) {
            groups.get(home.other).push(items[0]);
            groups.delete(run);
        }
    }

    // most used spelling of each word, for folder names
    const spelling = new Map();
    for (const w of words.values()) {
        for (const x of w) {
            const m = spelling.get(x.k) ?? new Map();
            m.set(x.w, (m.get(x.w) ?? 0) + 1);
            spelling.set(x.k, m);
        }
    }
    const spell = (k) => {
        const m = spelling.get(k);
        if (!m) return k;
        return [...m].sort((a, b) => b[1] - a[1])[0][0];
    };

    const out = [];
    for (const [run, items] of groups) {
        if (items.length < 2) {
            loose.push(...items);
            continue;
        }
        out.push({ key: run, label: folderLabel(run, items, words, spell), items: items.slice().sort(newerFirst) });
    }
    out.sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
    loose.sort((a, b) => nfc(a).localeCompare(nfc(b)));
    return { groups: out, loose };
}

/** Folder name: the longest word run all its names share, in one script only. */
function folderLabel(run, items, words, spell) {
    const first = words.get(items[0]);
    let best = run.split(' ');
    let bestLen = 0;
    for (let i = 0; i < first.length; i++) {
        for (let len = bestLen + 1; i + len <= first.length; len++) {
            const r = runKey(first, i, len);
            if (items.every((n) => containsRun(words.get(n), r))) {
                bestLen = len;
                best = r.split(' ');
            }
        }
    }
    const shown = best.map(spell);
    const kind = scriptKind(shown[0]);
    const stop = shown.findIndex((w) => scriptKind(w) !== kind);
    return (stop < 0 ? shown : shown.slice(0, stop)).join(' ');
}

/** Saved order first, the rest after in their own order. */
export function applyOrder(items, saved) {
    if (!Array.isArray(saved) || !saved.length) return items;
    const pos = new Map(saved.map((n, i) => [n, i]));
    const rank = (n) => (pos.has(n) ? pos.get(n) : 1e6 + items.indexOf(n));
    return items.slice().sort((a, b) => rank(a) - rank(b));
}

/**
 * Folders by name, with the user's changes: names moved by hand (fixed: name -> key, '' = loose),
 * folder order, order inside folders, renamed folders.
 */
export function nameView(names, { fixed = {}, order = [], itemOrder = {}, labels = {} } = {}) {
    const { groups, loose } = autoGroups(names);
    const byKey = new Map(groups.map((g) => [g.key, { ...g, items: g.items.slice() }]));
    let rest = loose.slice();
    const present = new Set(names);
    for (const [name, key] of Object.entries(fixed)) {
        if (!present.has(name)) continue;
        for (const g of byKey.values()) g.items = g.items.filter((n) => n !== name);
        rest = rest.filter((n) => n !== name);
        if (!key) {
            rest.push(name);
            continue;
        }
        if (!byKey.has(key)) byKey.set(key, { key, label: key, items: [] });
        byKey.get(key).items.push(name);
    }
    for (const g of byKey.values()) {
        g.items = applyOrder(g.items, itemOrder[g.key]);
        if (labels[g.key]) g.label = labels[g.key];
    }
    const pos = new Map(order.map((k, i) => [k, i]));
    const list = [...byKey.values()].filter((g) => g.items.length);
    list.sort((a, b) => (pos.get(a.key) ?? 1e6) - (pos.get(b.key) ?? 1e6));
    return { groups: list, loose: rest };
}

// --- folding old versions

const FOLD_AT = 3;

/**
 * Rows for a folder's names. In a family (same name, other versions) with
 * FOLD_AT or more older versions, only the newest shows and the others fold
 * into one "older" row. Names in `keep` (current preset) always show.
 * Returns [{ name }] or [{ older: [names], family }].
 */
export function foldVersions(items, keep = new Set()) {
    const families = new Map();
    for (const n of items) {
        const k = familyKey(n);
        if (!k) continue;
        if (!families.has(k)) families.set(k, []);
        families.get(k).push(n);
    }
    const out = [];
    const done = new Set();
    for (const n of items) {
        const k = familyKey(n);
        const members = k ? families.get(k) : null;
        if (!members || members.length < 2) {
            out.push({ name: n });
            continue;
        }
        if (done.has(k)) continue;
        done.add(k);
        const sorted = members.slice().sort(newerFirst);
        const shown = sorted.filter((m, i) => i === 0 || keep.has(m));
        const older = sorted.filter((m) => !shown.includes(m));
        for (const m of shown) out.push({ name: m });
        if (older.length < FOLD_AT) for (const m of older) out.push({ name: m });
        else out.push({ older, family: k });
    }
    return out;
}

// --- my folders (tree)

/** folders [{ id, name, parentId }] -> { ordered, depth, parentOf }. Loops and missing parents go to the top. */
export function folderTree(folders) {
    const byId = new Map(folders.map((f) => [f.id, f]));
    const parentOf = new Map();
    for (const f of folders) {
        let p = f.parentId && byId.has(f.parentId) ? f.parentId : '';
        let hops = 0;
        for (let cur = p; cur; cur = byId.get(cur)?.parentId || '') {
            if (cur === f.id || ++hops > folders.length) {
                p = '';
                break;
            }
        }
        parentOf.set(f.id, p);
    }
    const kids = new Map([['', []]]);
    for (const f of folders) kids.set(f.id, []);
    for (const f of folders) kids.get(parentOf.get(f.id)).push(f);
    const ordered = [];
    const depth = new Map();
    const walk = (pid, d) => {
        for (const f of kids.get(pid)) {
            ordered.push(f);
            depth.set(f.id, d);
            walk(f.id, d + 1);
        }
    };
    walk('', 0);
    return { ordered, depth, parentOf };
}

// --- colors

/** Calm folder colors (OKLCH lightness 0.66, chroma 0.11, 14 hues). */
export const FOLDER_COLORS = ['#cd7576', '#c97c57', '#bc863e', '#a5923a', '#869d4d', '#5fa56c', '#33a88d', '#10a6ad', '#33a0c5', '#5d96d3', '#818bd5', '#a081ca', '#b779b4', '#c67596'];

function hashText(text) {
    let h = 0x811c9dc5;
    for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
    return h >>> 0;
}

/**
 * Give folders without a color one, remembered in `memory` (id -> color).
 * A new color avoids the folders right above and below (and colors next to
 * theirs on the wheel) and prefers the least used, starting at a place set by
 * the folder id. Returns true if something was added.
 */
export function assignColors(folders, memory) {
    const N = FOLDER_COLORS.length;
    // any remembered color is kept (colors copied from breeze come from another palette)
    const known = (f) => f.ownColor || (/^#[0-9a-f]{6}$/i.test(memory[f.id] ?? '') ? memory[f.id] : '');
    const used = new Map(FOLDER_COLORS.map((c) => [c, 0]));
    for (const f of folders) {
        const c = known(f);
        if (used.has(c)) used.set(c, used.get(c) + 1);
    }
    let added = false;
    folders.forEach((f, i) => {
        if (known(f)) return;
        const near = [folders[i - 1], folders[i + 1]].filter(Boolean).map((x) => FOLDER_COLORS.indexOf(known(x))).filter((k) => k >= 0);
        const apart = (k) => near.every((j) => Math.min(Math.abs(k - j), N - Math.abs(k - j)) >= 2);
        const start = hashText(f.id) % N;
        const choices = FOLDER_COLORS.map((c, k) => ({ c, k })).filter((x) => apart(x.k));
        choices.sort((x, y) => used.get(x.c) - used.get(y.c) || ((x.k - start + N) % N) - ((y.k - start + N) % N));
        const pick = choices[0]?.c ?? FOLDER_COLORS[start];
        memory[f.id] = pick;
        used.set(pick, used.get(pick) + 1);
        added = true;
    });
    return added;
}

const LEAD_PICTO = /^\s*((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\p{Emoji_Modifier}|[\ufe0f\u20e3]|\u200d(?:\p{Extended_Pictographic}))*)/u;
const emojiColors = new Map();

/** Color of the emoji a name starts with (drawn once on a small canvas), or ''. Grey for colorless emoji. */
export function emojiColor(name) {
    const m = String(name ?? '').match(LEAD_PICTO);
    if (!m) return '';
    const e = m[1];
    if (emojiColors.has(e)) return emojiColors.get(e);
    let color = '';
    try {
        const size = 28;
        const cv = document.createElement('canvas');
        cv.width = cv.height = size;
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.font = `${size - 6}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(e, size / 2, size / 2 + 1);
        const px = g.getImageData(0, 0, size, size).data;
        let x = 0;
        let y = 0;
        let weight = 0;
        let solid = 0;
        for (let i = 0; i < px.length; i += 4) {
            if (px[i + 3] < 128) continue;
            solid++;
            const r = px[i] / 255;
            const gr = px[i + 1] / 255;
            const b = px[i + 2] / 255;
            const max = Math.max(r, gr, b);
            const span = max - Math.min(r, gr, b);
            if (span < 0.12) continue;
            let hue = max === r ? ((gr - b) / span + 6) % 6 : max === gr ? (b - r) / span + 2 : (r - gr) / span + 4;
            hue *= Math.PI / 3;
            x += Math.cos(hue) * span;
            y += Math.sin(hue) * span;
            weight += span;
        }
        if (solid) {
            if (weight / solid < 0.08) color = '#8f95a3';
            else color = hsl(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, 0.5, 0.6);
        }
    } catch {
        color = '';
    }
    emojiColors.set(e, color);
    return color;
}

function hsl(h, s, l) {
    const a = s * Math.min(l, 1 - l);
    const ch = (n) => {
        const k = (n + h / 30) % 12;
        const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return Math.round(v * 255).toString(16).padStart(2, '0');
    };
    return `#${ch(0)}${ch(8)}${ch(4)}`;
}

// --- Korean-friendly search

const CHOSUNG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
// two-consonant jamo a keyboard makes from two initials typed in a row
const PAIRS = { 'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ', 'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ' };
const SYL0 = 0xac00;
const SYL_N = 11172;

/** Prepare text for searching: lowercase, no spaces, NFC. */
export function searchText(text) {
    return nfc(text).toLowerCase().replace(/\s+/g, '').replace(/[ㄳㄵㄶㄺㄻㄼㄽㄾㄿㅀㅄ]/g, (c) => PAIRS[c]);
}

/** One query letter against one text letter: an initial matches its syllables, a syllable without final matches while typing. */
function letterHit(q, t) {
    if (q === t) return true;
    const ti = t.charCodeAt(0) - SYL0;
    if (ti < 0 || ti >= SYL_N) return false;
    const cho = CHOSUNG.indexOf(q);
    if (cho >= 0) return Math.floor(ti / 588) === cho;
    const qi = q.charCodeAt(0) - SYL0;
    if (qi < 0 || qi >= SYL_N || qi % 28 !== 0) return false;
    return Math.floor(qi / 28) === Math.floor(ti / 28);
}
const needsLoose = (q) => [...q].some((c) => CHOSUNG.includes(c) || ((c.charCodeAt(0) - SYL0) >= 0 && (c.charCodeAt(0) - SYL0) < SYL_N && (c.charCodeAt(0) - SYL0) % 28 === 0));

/** Does prepared text t contain prepared query q (initials and half-typed syllables allowed)? */
export function searchHit(t, q) {
    if (!q) return true;
    if (!needsLoose(q)) return t.includes(q);
    for (let i = 0; i + q.length <= t.length; i++) {
        let k = 0;
        while (k < q.length && letterHit(q[k], t[i + k])) k++;
        if (k === q.length) return true;
    }
    return false;
}

/** Memo text to HTML: links open in a new tab. */
export function memoHtml(text, esc) {
    return String(text ?? '')
        .split(/(https?:\/\/[^\s<>"']+)/g)
        .map((part, i) => (i % 2 ? `<a href="${esc(part)}" target="_blank" rel="noopener noreferrer">${esc(part)}</a>` : esc(part)))
        .join('')
        .replace(/\n/g, '<br>');
}

// --- renaming many at once

const BAD_CHARS = /[\\/:*?"<>|\u0000-\u001f\u0080-\u009f]/;
const RESERVED = /^(\.+|(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?)$/i;
/** A name the server would refuse or change as a file name. */
export const badName = (s) => BAD_CHARS.test(s) || RESERVED.test(s) || /[. ]$/.test(s) || new TextEncoder().encode(s).length > 255;

/** Apply tidy rules: emoji (remove), underscore (to space), copy (drop a trailing "(1)"), find -> replace. */
export function tidyName(name, { emoji = false, underscore = false, copy = false, find = '', replace = '' } = {}) {
    let t = String(name);
    if (find) {
        const n = nfc(t);
        const f = nfc(find);
        if (n.includes(f)) t = n.split(f).join(replace);
    }
    if (emoji) t = t.replace(PICTO, '');
    if (underscore) t = t.replace(/_+/g, ' ');
    if (copy) t = t.replace(/\s*\(\d+\)\s*$/, '');
    return t.replace(/\s+/g, ' ').trim();
}

/** Plan for renaming `chosen` with `rule`: [{ from, to, problem }] (problem: '' | 'empty' | 'bad' | 'taken' | 'clash'). */
export function renamePlan(chosen, all, rule, fixedTo = null) {
    const others = new Set(all.filter((n) => !chosen.includes(n)).map(sameKey));
    const plan = chosen.map((from) => ({ from, to: fixedTo ?? tidyName(from, rule), problem: '' }));
    const count = new Map();
    for (const p of plan) count.set(sameKey(p.to), (count.get(sameKey(p.to)) ?? 0) + 1);
    for (const p of plan) {
        if (!p.to) p.problem = 'empty';
        else if (badName(p.to)) p.problem = 'bad';
        else if (others.has(sameKey(p.to)) && sameKey(p.to) !== sameKey(p.from)) p.problem = 'taken';
        else if (count.get(sameKey(p.to)) > 1) p.problem = 'clash';
    }
    return plan;
}

/** All but the newest of each family (pick old versions at once). */
export function olderVersions(names) {
    const families = new Map();
    for (const n of names) {
        const k = familyKey(n);
        if (!k) continue;
        if (!families.has(k)) families.set(k, []);
        families.get(k).push(n);
    }
    const out = [];
    for (const list of families.values()) if (list.length > 1) out.push(...list.slice().sort(newerFirst).slice(1));
    return out;
}
