// The new sky corridor's library: what it reads from SillyTavern and what it hands back.
// Drawing is in library.js. Chats are opened the way SillyTavern's own list opens them.

export const SORTS = [['name', '가나다순'], ['recent', '최근 대화순'], ['chats', '대화 많은 순'], ['new', '새로 만든 순']];

const time = (v) => {
    const n = typeof v === 'number' ? v : Date.parse(v ?? '');
    return Number.isFinite(n) ? n : 0;
};
const fav = (x) => x?.fav === true || x?.fav === 'true' || !!x?.data?.extensions?.fav;
const hasPicture = (avatar) => !!avatar && avatar !== 'none';

/** Characters and groups in one shape. faces: small pictures, big: the full one (characters only). */
export function entries(st) {
    const thumb = (a) => st.getThumbnailUrl('avatar', a);
    const out = [];
    (st.characters ?? []).forEach((ch, i) => {
        if (!ch) return;
        out.push({
            key: `c:${ch.avatar}`, group: false, id: ch.avatar, index: i, name: String(ch.name ?? '').trim() || '이름 없음',
            faces: hasPicture(ch.avatar) ? [thumb(ch.avatar)] : [], big: hasPicture(ch.avatar) ? `/characters/${encodeURIComponent(ch.avatar)}` : '',
            fav: fav(ch), last: time(ch.date_last_chat), size: Number(ch.chat_size), made: time(ch.create_date ?? ch.date_added),
        });
    });
    for (const g of st.groups ?? []) {
        if (!g) continue;
        const own = typeof g.avatar_url === 'string' && /^(data:|\/?user)/.test(g.avatar_url) ? g.avatar_url : '';
        const known = new Set((st.characters ?? []).map((c) => c?.avatar));
        out.push({
            key: `g:${g.id}`, group: true, id: String(g.id), index: -1, name: String(g.name ?? '').trim() || '이름 없는 그룹',
            faces: own ? [own] : (g.members ?? []).filter((a) => hasPicture(a) && known.has(a)).slice(0, 4).map(thumb), big: own,
            fav: fav(g), last: time(g.date_last_chat), size: Number(g.chat_size), made: time(g.create_date), chats: Array.isArray(g.chats) ? g.chats.length : 0,
        });
    }
    return out;
}

export function isCurrent(st, e) {
    if (e.group) return String(st.groupId ?? '') === e.id;
    return !st.groupId && st.characterId !== undefined && st.characterId !== null && st.characterId !== '' && Number(st.characterId) === e.index;
}

const byName = (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true, sensitivity: 'base' });
const ORDER = {
    name: byName,
    recent: (a, b) => b.last - a.last || byName(a, b),
    chats: (a, b) => (b.size || 0) - (a.size || 0) || byName(a, b),
    new: (a, b) => b.made - a.made || byName(a, b),
};
export const sorted = (list, by) => list.slice().sort(ORDER[by] ?? byName);

const day = (ms) => new Date(ms).setHours(0, 0, 0, 0);

/** 오늘, 어제, 12월 22일, 2025년 3월 2일 */
export function dayWord(ms) {
    if (!ms) return '';
    const days = Math.round((day(Date.now()) - day(ms)) / 86400000);
    if (days <= 0) return '오늘';
    if (days === 1) return '어제';
    const d = new Date(ms);
    const md = `${d.getMonth() + 1}월 ${d.getDate()}일`;
    return d.getFullYear() === new Date().getFullYear() ? md : `${d.getFullYear()}년 ${md}`;
}

/** 와 or 과 after a name; empty when the last letter is not Korean and it cannot be known. */
export function withParticle(name) {
    const code = name.charCodeAt(name.length - 1) - 0xac00;
    if (code >= 0 && code < 11172) return `${name}${code % 28 ? '과' : '와'}`;
    if (/\d$/.test(name)) return `${name}${/[013678]$/.test(name) ? '과' : '와'}`; // 영 일 삼 육 칠 팔
    return '';
}

/** Open the entry's chat, as a tap in SillyTavern's list does. Resolves to whether it is the open one now. */
export async function openEntry(getSt, e) {
    if (isCurrent(getSt(), e)) return true;
    let there = false;
    try {
        there = await open(getSt, e);
    } finally { // refused (a reply is coming, a save is running): the loading screen must not come up
        if (!there) window.dispatchEvent(new CustomEvent('mst:chat-not-opened'));
    }
    return there;
}

async function open(getSt, e) {
    window.dispatchEvent(new CustomEvent('mst:chat-opening', { detail: { name: e.name } })); // loading.js
    if (!e.group) {
        await getSt().selectCharacterById(e.index);
        return isCurrent(getSt(), e);
    }
    // groups open from a click on any .group_select (SillyTavern listens on the document)
    const el = document.createElement('div');
    el.className = 'group_select';
    el.dataset.grid = e.id;
    el.hidden = true;
    document.body.append(el);
    el.click();
    el.remove();
    for (let i = 0; i < 40 && !isCurrent(getSt(), e); i++) await new Promise((r) => setTimeout(r, 50));
    return isCurrent(getSt(), e);
}

const post = async (st, url, body) => {
    const res = await fetch(url, { method: 'POST', headers: st.getRequestHeaders(), body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`${url} ${res.status}`);
    return res;
};

/** Turn the favourite on or off and let SillyTavern's own list redraw. */
export async function toggleFav(st, e) {
    const next = !e.fav;
    if (e.group) {
        const g = st.groups.find((x) => String(x.id) === e.id);
        if (!g) return;
        g.fav = next;
        try { await post(st, '/api/groups/edit', g); } catch (err) { g.fav = !next; throw err; }
    } else {
        const ch = st.characters[e.index];
        if (!ch) return;
        const star = document.getElementById('favorite_button');
        const editing = document.getElementById('avatar_url_pole')?.value === ch.avatar && document.getElementById('form_create')?.getAttribute('actiontype') === 'editcharacter';
        // the open character's form keeps its own favourite and would write the old one back: press its button
        if (isCurrent(st, e) && star && editing && star.classList.contains('fav_on') !== next) star.click();
        else await post(st, '/api/characters/merge-attributes', { name: ch.name, avatar: ch.avatar, fav: next, data: { extensions: { fav: next } } });
        ch.fav = next;
        if (ch.data) (ch.data.extensions ??= {}).fav = next;
    }
    e.fav = next;
    document.getElementById('character_search_bar')?.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * How many chats each character has: asked only for rows on the screen, three at a time, kept for the session.
 * ask(e) returns the number when it is known, otherwise null and `tell(key, n)` is called later.
 */
export function chatCounts(getSt, tell) {
    const known = new Map();
    const waiting = new Map();
    let running = 0;
    let gone = false;
    async function next() {
        if (gone || running >= 3 || !waiting.size) return;
        const [key, e] = [...waiting.entries()].pop(); // the row that came into view last
        waiting.delete(key);
        running++;
        try {
            const list = await (await post(getSt(), '/api/characters/chats', { avatar_url: e.id, simple: true })).json();
            const n = Array.isArray(list) ? list.length : 0;
            known.set(key, n);
            if (!gone) tell(key, n);
        } catch { /* the row keeps no number */ }
        running--;
        next();
    }
    return {
        ask(e) {
            if (e.group) return e.chats;
            if (e.size === 0) return 0; // SillyTavern already knows there is nothing
            if (known.has(e.key)) return known.get(e.key);
            waiting.set(e.key, e);
            next();
            return null;
        },
        drop: (key) => waiting.delete(key),
        forget: (key) => known.delete(key),
        stop() { gone = true; waiting.clear(); },
    };
}

/**
 * SillyTavern's small pictures are 96 px wide, blurred when they fill half a phone. For the ones on the screen the full
 * picture is shrunk once (one at a time, kept for the session), so no big picture stays in memory.
 */
export function sharpPictures() {
    const made = new Map();
    const queue = [];
    let busy = false;
    let gone = false;
    async function next() {
        if (busy || gone || !queue.length) return;
        const { img, url, width } = queue.pop();
        busy = true;
        try {
            if (img.isConnected && !made.has(url)) {
                const blob = await (await fetch(url)).blob();
                const pic = await createImageBitmap(blob);
                const w = Math.min(width, pic.width);
                const cv = document.createElement('canvas');
                cv.width = w;
                cv.height = Math.round((pic.height * w) / pic.width);
                const g = cv.getContext('2d');
                g.imageSmoothingQuality = 'high';
                g.drawImage(pic, 0, 0, cv.width, cv.height);
                pic.close();
                const small = await new Promise((done) => cv.toBlob(done, 'image/jpeg', 0.88));
                if (small && !gone) made.set(url, URL.createObjectURL(small));
            }
            if (img.isConnected && made.has(url)) img.src = made.get(url);
        } catch { /* the small picture stays */ }
        busy = false;
        next();
    }
    return {
        has: (url) => made.get(url),
        ask(img, url, width) {
            if (!url) return;
            if (made.has(url)) { if (img.src !== made.get(url)) img.src = made.get(url); return; }
            queue.push({ img, url, width });
            next();
        },
        drop(img) {
            const i = queue.findIndex((x) => x.img === img);
            if (i >= 0) queue.splice(i, 1);
        },
        /** A character's picture was changed: make them again when they are needed. */
        forget() { for (const u of made.values()) URL.revokeObjectURL(u); made.clear(); },
        stop() { gone = true; queue.length = 0; for (const u of made.values()) URL.revokeObjectURL(u); made.clear(); },
    };
}
