// Counts "heavy" CSS rules on the page: body:has(…) / html:has(…) / :root:has(…) in the first part of a
// selector. One such rule makes the browser recheck the whole page's styles on almost every change.
// Also counts the ones breeze's server plugin already rewrote (they come back if breeze goes away),
// and other :has(…) rules (lighter). Runs once when asked; reads the style sheets, changes nothing.

const HEAVY_HEAD = /^(?:body|html|:root)(?![\w-])/i;

/** Split a selector list at top-level commas. */
function splitList(text) {
    const out = [];
    let depth = 0, start = 0, quote = '';
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
        if (c === '"' || c === "'") quote = c;
        else if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') depth--;
        else if (c === ',' && depth === 0) { out.push(text.slice(start, i).trim()); start = i + 1; }
    }
    out.push(text.slice(start).trim());
    return out.filter(Boolean);
}

/** The first compound (up to the first combinator outside brackets). */
function firstCompound(sel) {
    let depth = 0;
    for (let i = 0; i < sel.length; i++) {
        const c = sel[i];
        if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') depth--;
        else if (depth === 0 && (c === ' ' || c === '>' || c === '+' || c === '~')) return sel.slice(0, i);
    }
    return sel;
}

/** @returns {'heavy'|'rewritten'|'has'|null} */
function kindOf(selectorText) {
    let kind = null;
    for (const sel of splitList(selectorText)) {
        const head = firstCompound(sel);
        if (HEAVY_HEAD.test(head) && head.includes(':has(')) return 'heavy';
        if (HEAVY_HEAD.test(head) && (head.includes('breeze-pad') || /:where\(\.[\w-]+\)/.test(head))) kind = 'rewritten';
        else if (!kind && sel.includes(':has(')) kind = 'has';
    }
    return kind;
}

function sourceOf(sheet) {
    let top = sheet;
    while (top.parentStyleSheet) top = top.parentStyleSheet;
    const node = top.ownerNode;
    const href = sheet.href || top.href || '';
    const ext = href.match(/\/scripts\/extensions\/third-party\/([^/]+)\//);
    if (ext) return `확장: ${decodeURIComponent(ext[1])}`;
    if (/\/css\/user\.css/.test(href) || /\/api\/plugins\//.test(href)) return '서버 사용자 CSS (data/_css/user.css)';
    if (node?.id === 'custom-style') return '실리태번 사용자 CSS (테마 칸)';
    if (href) return `실리태번 파일: ${href.replace(location.origin, '').split('?')[0]}`;
    if (node?.id) return `스타일 #${node.id}`;
    return '이름 없는 스타일 (확장·스크립트가 만든 것)';
}

export function countHeavyCss() {
    const result = { heavy: 0, rewritten: 0, has: 0, unread: 0, bySource: new Map(), examples: [] };
    const seenSheets = new Set();
    const walk = (rules, sheet) => {
        for (const rule of rules) {
            if (rule.styleSheet) { visit(rule.styleSheet); continue; } // @import
            if (rule.selectorText) {
                const kind = kindOf(rule.selectorText);
                if (kind) {
                    result[kind]++;
                    if (kind !== 'has') {
                        const src = sourceOf(sheet);
                        const row = result.bySource.get(src) || { heavy: 0, rewritten: 0 };
                        row[kind]++;
                        result.bySource.set(src, row);
                        if (kind === 'heavy' && result.examples.length < 5) result.examples.push(rule.selectorText.slice(0, 120));
                    }
                }
            }
            if (rule.cssRules?.length) walk(rule.cssRules, sheet); // @media, @supports, @layer, nesting
        }
    };
    const visit = (sheet) => {
        if (!sheet || seenSheets.has(sheet)) return;
        seenSheets.add(sheet);
        let rules;
        try { rules = sheet.cssRules; } catch { result.unread++; return; }
        if (rules) walk(rules, sheet);
    };
    for (const sheet of document.styleSheets) visit(sheet);
    for (const sheet of document.adoptedStyleSheets ?? []) visit(sheet);
    return result;
}

/** Plain Korean report. SillyTavern's own files are counted apart: everyone has those. */
export function heavyCssReport() {
    const r = countHeavyCss();
    let core = 0;
    let added = 0;
    for (const [src, row] of r.bySource) {
        if (src.startsWith('실리태번 파일')) core += row.heavy + row.rewritten;
        else added += row.heavy + row.rewritten;
    }
    const lines = [];
    lines.push(`무거운 규칙: ${r.heavy}개`);
    lines.push(`breeze가 이미 가볍게 바꿔 둔 규칙: ${r.rewritten}개 (breeze를 지우면 무거운 규칙으로 돌아와요)`);
    lines.push(`  그중 실리태번 본체에 원래 있는 것: ${core}개 (누구에게나 있어요)`);
    lines.push(`  그중 테마·확장·사용자 CSS에서 온 것: ${added}개`);
    lines.push(`가벼운 :has 규칙: ${r.has}개 (크게 상관없어요)`);
    if (r.unread) lines.push(`못 읽은 스타일 파일: ${r.unread}개 (다른 주소에서 온 것)`);
    if (r.bySource.size) {
        lines.push('', '어디서 왔나:');
        for (const [src, row] of [...r.bySource].sort((a, b) => (b[1].heavy + b[1].rewritten) - (a[1].heavy + a[1].rewritten))) {
            lines.push(`- ${src}: 무거운 ${row.heavy} / breeze가 바꾼 ${row.rewritten}`);
        }
    }
    if (r.examples.length) lines.push('', '예:', ...r.examples.map((x) => `  ${x}`));
    const verdict = added === 0
        ? '테마·확장에서 온 무거운 규칙이 없어요. 실리태번 본체 것만 있어요.'
        : `테마·확장에서 온 무거운 규칙이 ${added}개 있어요. 이 결과를 복사해서 알려 주세요.`;
    return { text: [verdict, '', ...lines].join('\n'), added, core, result: r };
}
