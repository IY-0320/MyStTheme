// Album covers for the music look: one picture per person.
//
// A picture chosen in the settings (kept small, by name, in the module's data) comes first; it can also be
// a character card's picture ('card:<avatar file>', for a person whose name is not the card's name).
// Without a choice the avatar of the character card with that name is used. Nobody's picture = no cover, the record alone.
// An avatar is read once per page and shrunk, so the card never keeps a full-size picture decoded.

const SIZE = 336; // 112px at 3x
const keyOf = (name) => String(name || '').trim().toLowerCase();
const made = new Map(); // avatar file -> blob url ('' while loading or when it failed)

export function store(data) {
    if (!data.covers || typeof data.covers !== 'object' || Array.isArray(data.covers)) data.covers = {};
    return data.covers;
}

/** A square of the picture, a little above the middle (faces), as a canvas. */
async function square(blob) {
    const bmp = await createImageBitmap(blob);
    const side = Math.min(bmp.width, bmp.height);
    const cv = document.createElement('canvas');
    cv.width = cv.height = Math.min(SIZE, side);
    const g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) * 0.15, side, side, 0, 0, cv.width, cv.height);
    bmp.close();
    return cv;
}

export const shrink = async (file) => (await square(file)).toDataURL('image/webp', 0.85);

export const ownCover = (data, name) => (Object.hasOwn(store(data), keyOf(name)) ? data.covers[keyOf(name)] : '');
/** The address of a chosen cover ('' while a card's picture is still loading). */
export const picture = (own, onReady) => (own.startsWith('card:') ? load(own.slice(5), onReady) : own);
export function coverOf(data, name, onReady) {
    const own = ownCover(data, name);
    return own ? picture(own, onReady) : avatarOf(name, onReady);
}

/** The choice that gives this person the bot card's picture: '' = found by name, 'card:…' = the open
 *  character's card, null = there is no card. */
export function cardChoice(name) {
    if (cardOf(name)) return '';
    const c = SillyTavern.getContext();
    const avatar = c.characters?.[c.characterId]?.avatar;
    return avatar && avatar !== 'none' ? `card:${avatar}` : null;
}

/** The avatar file of the card with this name (the open character first), or ''. */
function cardOf(name) {
    const c = SillyTavern.getContext();
    const list = c.characters || [];
    const same = (x) => x && keyOf(x.name) === keyOf(name);
    const avatar = (same(list[c.characterId]) ? list[c.characterId] : list.find(same))?.avatar;
    return !avatar || avatar === 'none' ? '' : avatar;
}

/** The card picture's address, or '' — then onReady is called once if it arrives later. */
export function avatarOf(name, onReady) {
    const avatar = cardOf(name);
    return avatar ? load(avatar, onReady) : '';
}

function load(avatar, onReady) {
    if (made.has(avatar)) return made.get(avatar);
    made.set(avatar, '');
    (async () => {
        const res = await fetch(`/characters/${encodeURIComponent(avatar)}`);
        if (!res.ok) return;
        const cv = await square(await res.blob());
        const blob = await new Promise((r) => cv.toBlob(r, 'image/webp', 0.88));
        if (!blob || !made.has(avatar)) return;
        made.set(avatar, URL.createObjectURL(blob));
        onReady?.();
    })().catch(() => {});
    return '';
}

/** Read avatars again (the picture may have been changed). */
export function forget() {
    made.forEach((url) => url && URL.revokeObjectURL(url));
    made.clear();
}

export function setCover(data, name, url) {
    if (url) store(data)[keyOf(name)] = url; else delete store(data)[keyOf(name)];
}
