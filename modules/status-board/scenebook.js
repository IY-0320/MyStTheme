// Living next to SceneBook (its saved data key is `autopic2`), which draws pictures for replies.
//
// SceneBook compares the reply text letter by letter: when it changes while a reply is analysed or drawn,
// the work is given up, and finished pictures are kept under a key made from the whole text. So before the
// status board changes a reply (the hidden Memoria line) it waits until SceneBook is quiet, and then moves
// that reply's pictures to the new text. SceneBook's own code is never touched.

const DATA = 'autopic2';
const BADGE_ID = 'ap2-status';

/** The key SceneBook files a reply's pictures under (swipe number + FNV-1a of the text's code points). */
export function viewKey(text, swipe = 0) {
    let h = 2166136261;
    for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return `${swipe}-${(h >>> 0).toString(36)}`;
}

/** Is SceneBook analysing or drawing, or has it a window open that belongs to a reply? */
export function busy(id) {
    const badge = document.getElementById(BADGE_ID)?.textContent || '';
    if (/분석 중|생성 중/.test(badge)) return true;
    if (document.querySelector('dialog.ap2-dialog[open]')) return true;
    return !!document.querySelector(`#chat > .mes[mesid="${id}"] .ap2-pending`);
}

export const present = () => !!document.getElementById(BADGE_ID);

function carryIn(extra, swipe, before, after) {
    const views = extra?.[DATA]?.views;
    if (!views || typeof views !== 'object') return;
    const from = viewKey(before, swipe);
    const view = views[from];
    if (!view || view.source !== before) return;
    const to = viewKey(after, swipe);
    delete views[from];
    views[to] = view;
    view.source = after;
    // the plan of this reply was handled already; it must not run again for the new text
    if (view.automatic?.source === before) view.automatic.source = after;
}

/** Move the pictures of the current swipe from the old reply text to the new one. */
export function carry(m, before, after) {
    if (before === after) return;
    const swipe = m.swipe_id ?? 0;
    carryIn(m.extra, swipe, before, after);
    const info = m.swipe_info?.[swipe];
    if (info?.extra && info.extra !== m.extra) carryIn(info.extra, swipe, before, after);
}
