// Korean-friendly name search shared by modules: initials (ㅊㄱㅍ) and
// half-typed syllables match.

const nfc = (s) => String(s ?? '').normalize('NFC');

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

