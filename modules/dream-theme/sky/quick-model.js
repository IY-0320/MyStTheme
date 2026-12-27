// Quick replies of the new sky corridor: what SillyTavern's Quick Reply extension holds, and how it runs.
// No drawing here (quick.js). A button with a context menu (/qr-contextadd) is a folder, as in the classic panel.

const api = () => globalThis.quickReplyApi ?? null;

export { api };

const linksOf = (qr) => (qr?.contextList ?? []).filter((l) => l?.set);
export const isFolder = (qr) => linksOf(qr).length > 0;

/** The sets SillyTavern shows on its bar now: global first, then this chat's and this character's. */
export function barSets() {
    const s = api()?.settings;
    if (!s) return [];
    const out = new Map();
    for (const list of [s.config, s.chatConfig, s.charConfig]) {
        for (const link of list?.setList ?? []) {
            if (link?.set && link.isVisible && !out.has(link.set.name)) out.set(link.set.name, link.set);
        }
    }
    return [...out.values()];
}

export function setNames() {
    try {
        return api()?.listSets() ?? [];
    } catch {
        return [];
    }
}

/** What stands directly in a set. */
export const topItems = (set) => (set?.qrList ?? []).filter((qr) => !qr.isHidden).map((qr) => ({
    qr, set, folder: isFolder(qr), message: qr.message ?? '', labels: [], trail: [], run: () => qr.execute(),
}));

/** What a folder holds, one part per linked set. Messages chain the way SillyTavern's own menu chains them. */
export function folderParts(folder) {
    const links = linksOf(folder.qr);
    return links.filter((l) => !folder.trail.includes(l.set)).map((link) => {
        // a set linked to a button of its own shows only its hidden buttons that have an icon (SillyTavern's rule)
        const own = link.set.qrList.includes(folder.qr);
        const items = link.set.qrList.filter((q) => (own ? q.isHidden && !!q.icon : !q.isHidden)).map((qr) => {
            const message = (link.isChained && folder.message && qr.message ? `${folder.message} | ` : '') + (qr.message ?? '');
            const labels = [...folder.labels, folder.qr.label];
            return { qr, set: link.set, folder: isFolder(qr), message, labels, trail: [...folder.trail, link.set], run: () => runInside(link.set, qr, message, labels) };
        });
        return { name: link.set.name, items };
    });
}

function runInside(set, qr, message, labels) {
    const copy = Object.assign(Object.create(Object.getPrototypeOf(qr)), qr);
    copy.message = message.replace(/%%parent(-\d+)?%%/g, (_, i) => labels.slice(parseInt(i ?? '-1'))[0]);
    return set.execute(copy);
}

const EMOJI = /^(?:(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u20E3|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*)+/u;

/**
 * How a button is named: { emoji, fa, name, faint, hint }.
 * faint: the name is SillyTavern's hidden label of an icon-only button. hint: more words for names that say too little.
 */
export function face(qr) {
    const label = String(qr.label ?? '').replace(/\s+/g, ' ').trim();
    const emoji = EMOJI.exec(label)?.[0] ?? '';
    let name = label.slice(emoji.length).trim();
    const title = String(qr.title ?? '').replace(/\s+/g, ' ').trim();
    const message = String(qr.message ?? '').replace(/\s+/g, ' ').trim();
    const words = title || (message.startsWith('/') ? '' : message);
    let faint = !!qr.icon && !qr.showLabel;
    let hint = '';
    if (!name) {
        name = words.slice(0, 40) || (emoji || qr.icon ? '' : message.slice(0, 40) || '이름 없음');
        faint = true;
    } else if (name.length < 2 && words && words !== name) hint = words.slice(0, 40);
    return { emoji, fa: String(qr.icon ?? '').replace(/[^\w -]/g, ''), name, faint, hint };
}

/** Rough width of a name in pixels, so a long one can take a whole line without measuring. */
export function widthOf(f, size = 15) {
    let w = f.emoji ? [...f.emoji.replace(/[\uFE0F\u200D]/g, '')].length * size * 1.4 + 7 : 0;
    if (f.fa) w += 29;
    for (const c of `${f.name}${f.hint ? `  ${f.hint}` : ''}`) w += /[\u1100-\uFFDC]/.test(c) ? size * 0.95 : size * 0.54;
    return w;
}
