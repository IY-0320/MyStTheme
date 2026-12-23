// Dreamcore theme, left side panel of the chat screen (stage 2-2).
//
//   - Picture in an arch frame, the character's name, "바꾸기", four shortcuts.
//   - Picture: when the latest reply has an image tag {{img::happy.png}}, the
//     matching expression image from the character's sprite folder (the same
//     folder SillyTavern's expressions and the Character Assets extension use,
//     including that extension's linked folder and asset preset). Otherwise the
//     picture picked with "바꾸기": the card picture or a gallery image / clip
//     (GIF, animated WebP, mp4/webm play muted in a loop).
//   - ‹ closes the panel, a small tab opens it again. Open/closed is remembered.
//   - Group chats: the character who spoke last.
//   - NovelAI picture (nai.js): drawn after each reply (option) or with
//     "지금 그리기"; kept on the message, shown before everything else.
//   - Shortcuts (stage 4): "＋ 꺼내기" picks up to five, from the four fixed ones
//     and everything in the toolbox (tools.js). 메뉴 = the toolbox, 빠른 = the
//     quick reply panel, 프리셋 = the preset panel (set by index.js in hooks).

import { buildPortrait, cannotDraw, drawPicture, findPerson, sceneBook } from './nai.js';
import { collectTools, runTool, openDrawer as openTopDrawer, GROUPS } from './tools.js';

const IC = {
    cloud: 'M7 18h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7 9.5 4.25 4.25 0 0 0 7 18z',
    sparkle: 'M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z',
    moon: 'M15 4a8 8 0 1 0 5 13 7 7 0 0 1-5-13z',
    heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
    book: 'M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5zM5 20.5A2.5 2.5 0 0 0 7.5 23H19M9 7h6',
    quill: 'M20 4c-6 1-10 5-12 11l-2 5 5-2c6-2 10-6 11-12zM8 15l4-4',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    dial: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
    wand: 'M4 20L15 9M13 7l4 4M17 3v3M15.5 4.5h3M20 8v2M19 9h2M10 4v2M9 5h2',
};

// fixed shortcuts that open a SillyTavern drawer
const DRAWER_OF = { preset: 'ai-config-button', lore: 'WI-SP-button', format: 'advanced-formatting-button', conn: 'sys-settings-button', detail: 'ai-config-button' };

// The four fixed shortcuts; the rest come from the toolbox (tools.js).
const FIXED = [
    { id: 'menu', label: '메뉴', full: '전체 메뉴', icon: 'cloud', title: '전체 도구판' },
    { id: 'quick', label: '빠른', full: '빠른 (퀵리플)', icon: 'sparkle', title: '퀵리플 판' },
    { id: 'preset', label: '프리셋', full: '프리셋 (세부 값)', icon: 'moon', title: 'AI 응답 세부 값' },
    { id: 'char', label: '캐릭터', full: '캐릭터', icon: 'heart', title: '캐릭터 카드' },
    { id: 'lore', label: '로어북', full: '로어북', icon: 'book', title: '로어북' },
    { id: 'format', label: '서식', full: '서식', icon: 'quill', title: '서식' },
    { id: 'conn', label: '연결', full: '연결', icon: 'link', title: '연결 (API)' },
    { id: 'detail', label: '세부 값', full: '세부 값', icon: 'dial', title: 'AI 응답 세부 값' },
    { id: 'wand', label: '마법봉', full: '마법봉 (확장 메뉴 목록)', icon: 'wand', title: '마법봉 목록' },
];
const DEFAULT_SHORTS = ['menu', 'quick', 'preset', 'char'];
const MAX_SHORTS = 5;

const TAG_RE = /\{\{img::\s*([^}]+?)\s*\}\}/gi;
const VIDEO_RE = /\.(mp4|webm|m4v|mov)(\?|$)/i;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const norm = (s) => String(s ?? '').toLowerCase().replace(/\.(png|webp|gif|jpe?g|avif|bmp)$/i, '').replace(/[\s_\-.]/g, '');
const svg = (d, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true"><path d="${d}"></path></svg>`;

function fileOf(path) {
    try {
        return decodeURIComponent(String(path).split('?')[0].split('/').pop());
    } catch {
        return String(path).split('?')[0].split('/').pop();
    }
}

/** SillyTavern's html transform shifts fixed elements: measure and correct. */
function fixTransform(el, left, top) {
    const r = el.getBoundingClientRect();
    const dx = r.left - left;
    const dy = r.top - top;
    if (Math.abs(dx) > 0.5) el.style.left = `${Math.round(left - dx)}px`;
    if (Math.abs(dy) > 0.5) el.style.top = `${Math.round(top - dy)}px`;
}

export function startSide(ctx) {
    const st = () => ctx.st();
    const root = document.documentElement;
    const sheld = document.getElementById('sheld');
    if (!sheld) return null;

    const data = ctx.data();
    if (!data.side || typeof data.side !== 'object') data.side = {};
    const side = data.side;
    if (typeof side.open !== 'boolean') side.open = true;
    if (typeof side.followTags !== 'boolean') side.followTags = true;
    if (!side.pick || typeof side.pick !== 'object') side.pick = {};
    // where each picture sits in the frame: { [url]: { x, y, z } } (object-position %, zoom)
    if (!side.fit || typeof side.fit !== 'object') side.fit = {};
    if (typeof side.naiAuto !== 'boolean') side.naiAuto = true;
    if (!side.looks || typeof side.looks !== 'object') side.looks = {};
    if (!Array.isArray(side.shorts)) side.shorts = [...DEFAULT_SHORTS];
    if (!side.shortInfo || typeof side.shortInfo !== 'object') side.shortInfo = {};

    /** Set by index.js: the toolbox, the quick reply panel, the preset panel. */
    const hooks = { menu: null, quick: null, preset: null };

    /* ---------- DOM ---------- */

    const panel = document.createElement('div');
    panel.id = 'mst-side';
    panel.innerHTML = `
        <div class="mst-side-photo" data-src=""></div>
        <div class="mst-side-busytag" role="button" aria-live="polite" title="누르면 그리기를 멈춰요">그리는 중…</div>
        <div class="mst-side-name"></div>
        <button type="button" class="mst-side-change">바꾸기</button>
        <div class="mst-side-short"></div>
        <button type="button" class="mst-side-close" aria-label="세로창 닫기" title="세로창 닫기">‹</button>`;
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = 'mst-side-tab';
    tab.setAttribute('aria-label', '세로창 열기');
    tab.title = '세로창 열기';
    tab.innerHTML = '<span class="mst-side-face"></span><span>›</span>';
    sheld.prepend(panel, tab);
    ctx.cleanup(() => {
        panel.remove();
        tab.remove();
    });

    const photo = panel.querySelector('.mst-side-photo');
    panel.querySelector('.mst-side-busytag').addEventListener('click', () => {
        const stop = document.querySelector('#toast-container .action-loader-toast[data-slug="sd-image-generation"] .action-loader-stop');
        if (stop) stop.click();
    });
    ctx.cleanup(() => document.documentElement.classList.remove('mst-side-drawing'));
    const shortEl = panel.querySelector('.mst-side-short');
    const nameEl = panel.querySelector('.mst-side-name');
    const face = tab.querySelector('.mst-side-face');

    function setOpen(open) {
        side.open = open;
        root.classList.toggle('mst-side-open', open);
        root.classList.toggle('mst-side-closed', !open);
        ctx.saveData();
        requestAnimationFrame(placeTabs);
    }
    root.classList.toggle('mst-side-open', side.open);
    root.classList.toggle('mst-side-closed', !side.open);
    ctx.cleanup(() => root.classList.remove('mst-side-open', 'mst-side-closed'));

    // both tabs (closed face tab, open ‹ handle) sit at one height: just above the bottom row (↻ dial →)
    const formSheld = document.getElementById('form_sheld');
    function placeTabs() {
        if (!formSheld) return;
        const top = formSheld.getBoundingClientRect().top - sheld.getBoundingClientRect().top - 64;
        if (top > 120) sheld.style.setProperty('--mst-tab-c', `${Math.round(top - 8 - 42)}px`);
    }
    if (formSheld && typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(placeTabs);
        ro.observe(formSheld);
        ro.observe(sheld);
        ctx.cleanup(() => ro.disconnect());
    }
    placeTabs();
    ctx.cleanup(() => sheld.style.removeProperty('--mst-tab-c'));

    ctx.listen(panel.querySelector('.mst-side-close'), 'click', () => setOpen(false));
    ctx.listen(tab, 'click', () => setOpen(true));
    // In the web view app a quick tap on the edge sometimes gives no click (the edge swipe eats it):
    // open on lifting the finger too, unless it moved like a scroll.
    let down = null;
    ctx.listen(tab, 'pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    // the click that follows such a lift lands on the panel that just opened (on its 캐릭터 button, say): swallow it
    let swallowUntil = 0;
    ctx.listen(tab, 'pointerup', (e) => {
        if (down && Math.abs(e.clientX - down.x) < 12 && Math.abs(e.clientY - down.y) < 12 && !root.classList.contains('mst-side-open')) {
            setOpen(true);
            swallowUntil = performance.now() + 700;
        }
        down = null;
    });
    ctx.listen(document, 'click', (e) => {
        if (performance.now() > swallowUntil) return;
        swallowUntil = 0;
        if (e.target instanceof Element && e.target.closest('#mst-side-tab')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
    }, true);
    ctx.listen(tab, 'pointercancel', () => { down = null; });
    ctx.listen(panel.querySelector('.mst-side-change'), 'click', (e) => {
        e.stopPropagation();
        openPicker();
    });
    ctx.listen(panel.querySelector('.mst-side-short'), 'click', (e) => {
        const b = e.target.closest('button[data-short]');
        if (!b) return;
        e.stopPropagation();
        // on the side panel the moon opens SillyTavern's AI response drawer; the half moon's 프리셋 keeps the preset panel
        const key = b.dataset.short;
        if (DRAWER_OF[key]) openTopDrawer(DRAWER_OF[key]);
        else runShortcut(key);
    });

    /* ---------- shortcuts ---------- */

    const fixedOf = (id) => FIXED.find(f => f.id === id);
    const iconHtml = (key) => {
        const f = fixedOf(key);
        if (f) return svg(IC[f.icon]);
        return `<i class="${esc(side.shortInfo[key]?.icon || 'fa-solid fa-circle')}"></i>`;
    };
    const shortLabel = (key) => fixedOf(key)?.label ?? side.shortInfo[key]?.label ?? key;

    function drawShorts() {
        shortEl.innerHTML = side.shorts.map(key => {
            const f = fixedOf(key);
            return `<button type="button" data-short="${esc(key)}" title="${esc(f?.title ?? shortLabel(key))}">${iconHtml(key)}<span>${esc(shortLabel(key))}</span></button>`;
        }).join('') + '<button type="button" class="mst-side-more" data-short="more" title="세로창에 꺼내 놓을 메뉴 고르기">＋ 꺼내기</button>';
    }
    drawShorts();

    function runShortcut(id) {
        if (id === 'more') return openShorts();
        if (id === 'wand') return openWand();
        if (id === 'char') return openTopDrawer('rightNavHolder');
        if (id !== 'preset' && DRAWER_OF[id]) return openTopDrawer(DRAWER_OF[id]);
        if (id === 'menu' || id === 'quick' || id === 'preset') {
            const fn = hooks[id];
            if (fn) fn();
            return;
        }
        if (!runTool(st(), id)) toastr.info(`"${shortLabel(id)}"은(는) 지금은 쓸 수 없어요.`);
    }

    /* ---------- who and which picture ---------- */

    function speaker() {
        const c = st();
        if (c.groupId) {
            for (let i = c.chat.length - 1; i >= 0; i--) {
                const m = c.chat[i];
                if (!m || m.is_user || m.is_system) continue;
                const ch = c.characters.find(x => x.avatar === m.original_avatar) ?? c.characters.find(x => x.name === m.name);
                if (ch) return { ch, msg: m, id: i };
            }
            const group = c.groups?.find(g => g.id === c.groupId);
            const first = group?.members?.[0];
            const ch = c.characters.find(x => x.avatar === first);
            return ch ? { ch, msg: null, id: -1 } : null;
        }
        const ch = c.characters?.[c.characterId];
        if (!ch) return null;
        let msg = null;
        let id = -1;
        for (let i = c.chat.length - 1; i >= 0; i--) {
            const m = c.chat[i];
            if (m && !m.is_user && !m.is_system) {
                msg = m;
                id = i;
                break;
            }
        }
        return { ch, msg, id };
    }

    /** Sprite folder: Character Assets link / preset, then SillyTavern's expression override, then the name. */
    function spriteFolder(ch) {
        const es = st().extensionSettings;
        const ca = es['character-assets']?.characterAssets?.[ch.name];
        if (ca) {
            const base = String(ca.linkedCharacter || '').trim() || ch.name;
            return ca.activeAssetPreset ? `${base}/${ca.activeAssetPreset}` : base;
        }
        const avatarName = String(ch.avatar || '').replace(/\.[^/.]+$/, '');
        const override = es.expressionOverrides?.find?.(e => e.name === avatarName);
        return override?.path || ch.name;
    }

    const spriteCache = new Map();
    async function sprites(folder) {
        if (spriteCache.has(folder)) return spriteCache.get(folder);
        const job = fetch(`/api/sprites/get?name=${encodeURIComponent(folder)}`, { cache: 'no-cache' })
            .then(r => (r.ok ? r.json() : []))
            .then(list => (Array.isArray(list) ? list : []))
            .catch(() => []);
        spriteCache.set(folder, job);
        return job;
    }

    function lastTag(msg) {
        if (!msg?.mes) return null;
        let last = null;
        for (const m of String(msg.mes).matchAll(TAG_RE)) last = m[1];
        return last;
    }

    function matchSprite(list, tag) {
        const want = norm(tag);
        if (!want) return null;
        const named = list.map(s => ({ s, n: norm(fileOf(s.path)) }));
        return (named.find(x => x.n === want)
            ?? list.map(s => ({ s, n: norm(s.label) })).find(x => x.n === want)
            ?? named.find(x => x.n.startsWith(want) && /^\d*$/.test(x.n.slice(want.length)))
        )?.s ?? null;
    }

    const cardUrl = (ch) => `/characters/${encodeURIComponent(ch.avatar)}`;
    const thumbUrl = (ch) => st().getThumbnailUrl?.('avatar', ch.avatar) ?? cardUrl(ch);

    function galleryFolder(ch) {
        return st().extensionSettings.gallery?.folders?.[ch.avatar] ?? ch.name;
    }

    async function sanitized(name) {
        try {
            const r = await fetch('/api/files/sanitize-filename', { method: 'POST', headers: st().getRequestHeaders(), body: JSON.stringify({ fileName: name }) });
            if (r.ok) return (await r.json()).fileName || name;
        } catch { /* use the name as is */ }
        return name;
    }

    async function galleryItems(ch) {
        const folder = galleryFolder(ch);
        try {
            const r = await fetch('/api/images/list', {
                method: 'POST',
                headers: st().getRequestHeaders(),
                body: JSON.stringify({ folder, type: 0b011, sortField: 'date', sortOrder: 'desc' }),
            });
            const files = r.ok ? await r.json() : [];
            const safe = await sanitized(folder);
            return (Array.isArray(files) ? files : []).map(f => ({ file: f, url: `user/images/${encodeURIComponent(safe)}/${encodeURIComponent(f)}` }));
        } catch {
            return [];
        }
    }

    function pickedUrl(ch) {
        const p = side.pick[ch.avatar];
        if (p?.src === 'gallery' && p.url) return p.url;
        return cardUrl(ch);
    }

    function showMedia(url) {
        if (photo.dataset.src === url) return;
        photo.dataset.src = url;
        const video = VIDEO_RE.test(url);
        photo.innerHTML = video
            ? `<video src="${esc(url)}" autoplay muted loop playsinline></video>`
            : `<img src="${esc(url)}" alt="" decoding="async">`;
        applyFit(photo.firstElementChild, url);
    }

    const fitOf = (url) => ({ x: 50, y: 15, z: 1, ...(side.fit[url] || {}) });
    function applyFit(el, url) {
        if (!el) return;
        const f = fitOf(url);
        el.style.objectPosition = `${f.x}% ${f.y}%`;
        el.style.transformOrigin = `${f.x}% ${f.y}%`;
        el.style.transform = f.z > 1 ? `scale(${f.z})` : '';
    }

    // the persona in use: from SillyTavern's persona list (the selected one), else the default persona
    let personaNow = '';
    let meTries = 0;
    function persona() {
        const sel = document.querySelector('#user_avatar_block .avatar-container.selected[data-avatar-id]');
        return sel?.getAttribute('data-avatar-id') || personaNow || st().powerUserSettings?.default_persona || '';
    }

    let seq = 0;
    async function refresh() {
        const my = ++seq;
        const who = speaker();
        if (!who) {
            const me = persona();
            panel.classList.toggle('mst-side-me', !!me);
            if (me) {
                meTries = 0;
                // the lobby: nobody to show, so the panel shows me (the persona)
                panel.classList.remove('mst-side-empty');
                nameEl.textContent = st().name1 || '';
                face.style.backgroundImage = `url("${st().getThumbnailUrl?.('persona', me) ?? `User Avatars/${encodeURIComponent(me)}`}")`;
                showMedia(`User Avatars/${encodeURIComponent(me)}`);
                return;
            }
            nameEl.textContent = '';
            photo.dataset.src = '';
            photo.innerHTML = '';
            face.style.backgroundImage = '';
            panel.classList.add('mst-side-empty');
            // SillyTavern draws its persona list a little after start: look again soon
            if (meTries++ < 8) setTimeout(later, 1500);
            return;
        }
        meTries = 0;
        panel.classList.remove('mst-side-empty', 'mst-side-me');
        const { ch, msg } = who;
        nameEl.textContent = ch.name;
        face.style.backgroundImage = `url("${thumbUrl(ch)}")`;
        let url = pickedUrl(ch);
        const nai = msg?.extra?.mst_portrait?.url;
        const tag = side.followTags && !nai ? lastTag(msg) : null;
        if (nai) url = nai;
        else if (tag) {
            const hit = matchSprite(await sprites(spriteFolder(ch)), tag);
            if (my !== seq) return;
            if (hit) url = hit.path;
        }
        showMedia(url);
    }

    let timer = 0;
    const later = () => {
        clearTimeout(timer);
        timer = setTimeout(() => refresh().catch(err => ctx.log.error('Side panel refresh failed', err)), 60);
    };
    ctx.cleanup(() => clearTimeout(timer));
    const ev = st().eventTypes;
    ctx.on(ev.CHAT_CHANGED, () => {
        spriteCache.clear();
        later();
    });
    if (ev.PERSONA_CHANGED) ctx.on(ev.PERSONA_CHANGED, (id) => { if (typeof id === 'string') personaNow = id; later(); });
    for (const name of ['MESSAGE_RECEIVED', 'MESSAGE_SWIPED', 'MESSAGE_EDITED', 'MESSAGE_DELETED', 'MESSAGE_UPDATED', 'GENERATION_ENDED', 'CHARACTER_EDITED']) {
        if (ev[name]) ctx.on(ev[name], later);
    }
    refresh().catch(err => ctx.log.error('Side panel refresh failed', err));

    /* ---------- NovelAI picture ---------- */

    let drawing = false;
    let pending = null;
    let warned = false;

    function characterOf(c, msg) {
        if (c.groupId) return c.characters.find(x => x.avatar === msg.original_avatar) ?? c.characters.find(x => x.name === msg.name) ?? null;
        return c.characters?.[c.characterId] ?? null;
    }

    async function draw(id, manual) {
        const c = st();
        const why = cannotDraw(c);
        if (why) {
            if (manual || !warned) toastr.info(why, 'MST 세로창 NAI 그림');
            warned = true;
            return;
        }
        if (drawing) {
            pending = { id, manual };
            return;
        }
        const msg = c.chat?.[id];
        if (!msg || msg.is_user || msg.is_system) return;
        const ch = characterOf(c, msg);
        if (!ch) return;
        const chatId = c.getCurrentChatId?.();
        const swipe = msg.swipe_id ?? 0;
        drawing = true;
        photo.classList.add('mst-side-busy');
        // SillyTavern's own "Generating an image..." toast is hidden while this panel draws (side.css);
        // the tag under the picture takes its place, and tapping it presses that toast's stop button.
        document.documentElement.classList.add('mst-side-drawing');
        try {
            const look = side.looks[ch.avatar];
            const p = await buildPortrait(ctx, { ch, msg, looks: side.looks });
            if (side.looks[ch.avatar] !== look) ctx.saveData();
            const url = await drawPicture(st(), p.prompt, p.negative);
            if (!url) throw new Error('그림 주소를 받지 못했어요');
            const now = st();
            if (now.getCurrentChatId?.() !== chatId || now.chat?.[id] !== msg) return;
            const rec = { url, prompt: p.prompt, at: Date.now() };
            const info = Array.isArray(msg.swipe_info) ? msg.swipe_info[swipe] : null;
            if (info) {
                info.extra ??= {};
                info.extra.mst_portrait = rec;
            }
            if ((msg.swipe_id ?? 0) === swipe) {
                msg.extra ??= {};
                msg.extra.mst_portrait = rec;
            }
            await now.saveChat?.();
            later();
        } catch (err) {
            ctx.log.error('NAI picture failed', err);
            toastr.warning(String(err?.message ?? err), 'NAI 그림을 못 그렸어요');
        } finally {
            drawing = false;
            photo.classList.remove('mst-side-busy');
            document.documentElement.classList.remove('mst-side-drawing');
            if (pending) {
                const next = pending;
                pending = null;
                draw(next.id, next.manual);
            }
        }
    }

    const SKIP_TYPES = new Set(['quiet', 'impersonate', 'first_message', 'continue', 'command']);
    if (ev.MESSAGE_RECEIVED) {
        ctx.on(ev.MESSAGE_RECEIVED, (id, type) => {
            if (!side.naiAuto || SKIP_TYPES.has(type)) return;
            const n = Number(id);
            if (Number.isInteger(n)) draw(n, false);
        });
    }

    /* ---------- 바꾸기 ---------- */

    let pickerEl = null;
    let shadeEl = null;
    const HOLD_MS = 550;
    function closePicker() {
        pickerEl?.remove();
        shadeEl?.remove();
        pickerEl = null;
        shadeEl = null;
    }
    ctx.cleanup(closePicker);
    ctx.on(ev.CHAT_CHANGED, closePicker);

    async function openPicker() {
        closePicker();
        const who = speaker();
        if (!who) {
            toastr.info('캐릭터를 먼저 골라 주세요.');
            return;
        }
        const { ch, msg, id } = who;
        const cur = side.pick[ch.avatar];
        const msgNai = !!msg?.extra?.mst_portrait?.url;
        const c = st();
        const sb = sceneBook(c);
        const naiNote = cannotDraw(c) || (sb
            ? (findPerson(sb.library, ch.name) ? `씬북+ 인물 "${findPerson(sb.library, ch.name).name}" 외형과 씬북+ 그림체로 그려요.` : '씬북+ 인물 목록에 이 캐릭터가 없어서, 외형은 카드 설명에서 한 번 뽑아 써요.')
            : '씬북+ 설정이 없어서 카드 설명으로 그려요.');
        shadeEl = document.createElement('div');
        shadeEl.id = 'mst-side-shade';
        shadeEl.addEventListener('click', closePicker);
        pickerEl = document.createElement('div');
        pickerEl.id = 'mst-side-pick';
        pickerEl.innerHTML = `
            <div class="mst-side-pick-head"><b>${esc(ch.name)} 그림 바꾸기</b><button type="button" class="mst-side-x" aria-label="닫기">✕</button></div>
            <div class="mst-side-pick-sub">NAI 그림 <small>(씬북+ 그림체·인물 외형으로)</small></div>
            <div class="mst-side-nai">
                <button type="button" class="mst-side-draw">지금 그리기</button>
                ${msgNai ? '<button type="button" class="mst-side-undraw">이 답의 NAI 그림 빼기</button>' : ''}
            </div>
            <label class="mst-side-check mst-side-auto"><input type="checkbox" ${side.naiAuto ? 'checked' : ''}><span>답이 올 때마다 자동으로 그리기</span></label>
            <div class="mst-side-note mst-side-nai-note">${esc(naiNote)}</div>
            <button type="button" class="mst-side-fitbtn">지금 그림 위치 맞추기</button>
            <div class="mst-side-pick-sub">카드 사진</div>
            <div class="mst-side-grid"><button type="button" class="mst-side-cell${!cur || cur.src !== 'gallery' ? ' on' : ''}" data-src="card"><img src="${esc(thumbUrl(ch))}" alt=""></button></div>
            <div class="mst-side-pick-sub mst-side-gal-head"><span>갤러리 <small>(꾹 누르면 여러 개 지우기)</small></span><button type="button" class="mst-side-up">＋ 올리기</button></div>
            <input type="file" class="mst-side-file" accept="image/*,video/*" multiple hidden>
            <div class="mst-side-grid mst-side-gallery"><div class="mst-side-note">불러오는 중…</div></div>
            <div class="mst-side-delbar" hidden><button type="button" class="mst-side-delgo" disabled>지우기 (0개)</button><button type="button" class="mst-side-delno">취소</button></div>
            <label class="mst-side-check mst-side-tags"><input type="checkbox" ${side.followTags ? 'checked' : ''}><span>답에 표정 태그(<span class="mst-side-tag">{{img::이름}}</span>)가 있으면 그 표정 에셋 먼저 보여 주기</span></label>`;
        document.body.append(shadeEl, pickerEl);
        place();

        pickerEl.querySelector('.mst-side-x').addEventListener('click', closePicker);
        pickerEl.querySelector('.mst-side-fitbtn').addEventListener('click', () => {
            const url = photo.dataset.src;
            if (!url) {
                toastr.info('지금 보이는 그림이 없어요.');
                return;
            }
            openFit(url);
        });
        pickerEl.querySelector('.mst-side-draw').addEventListener('click', () => {
            closePicker();
            if (id < 0) {
                toastr.info('그릴 답이 없어요.');
                return;
            }
            draw(id, true);
        });
        // The reply's own NAI picture comes first, so a manual pick drops it.
        const dropNai = async () => {
            if (!msg?.extra?.mst_portrait) return;
            delete msg.extra.mst_portrait;
            const info = Array.isArray(msg.swipe_info) ? msg.swipe_info[msg.swipe_id ?? 0] : null;
            if (info?.extra?.mst_portrait) delete info.extra.mst_portrait;
            await st().saveChat?.();
        };
        pickerEl.querySelector('.mst-side-undraw')?.addEventListener('click', async () => {
            closePicker();
            await dropNai();
            later();
        });
        pickerEl.querySelector('.mst-side-auto input').addEventListener('change', (e) => {
            side.naiAuto = e.target.checked;
            ctx.saveData();
        });
        pickerEl.querySelector('.mst-side-tags input').addEventListener('change', (e) => {
            side.followTags = e.target.checked;
            ctx.saveData();
            later();
        });
        // Gallery: hold a picture to start choosing several to delete; ＋ 올리기 adds files.
        // Both use SillyTavern's own gallery (the same folder and calls as its Gallery window).
        const galBox = pickerEl.querySelector('.mst-side-gallery');
        const delBar = pickerEl.querySelector('.mst-side-delbar');
        const delGo = pickerEl.querySelector('.mst-side-delgo');
        const EMPTY = '<div class="mst-side-note">갤러리가 비어 있어요. 위의 ＋ 올리기로 그림·움짤(GIF)·짧은 영상(MP4)을 넣을 수 있어요.</div>';
        let choosing = false;
        const chosen = new Set();
        function showChoice() {
            for (const cell of galBox.querySelectorAll('.mst-side-cell')) cell.classList.toggle('picked', chosen.has(cell.dataset.url));
            delGo.textContent = `지우기 (${chosen.size}개)`;
            delGo.disabled = !chosen.size;
        }
        function startChoosing(cell) {
            choosing = true;
            chosen.clear();
            if (cell) chosen.add(cell.dataset.url);
            pickerEl.classList.add('mst-side-choosing');
            delBar.hidden = false;
            showChoice();
        }
        function stopChoosing() {
            choosing = false;
            chosen.clear();
            pickerEl?.classList.remove('mst-side-choosing');
            delBar.hidden = true;
            showChoice();
        }
        pickerEl.querySelector('.mst-side-delno').addEventListener('click', stopChoosing);
        delGo.addEventListener('click', async () => {
            const urls = [...chosen];
            if (!urls.length) return;
            const c = st();
            const what = `${urls.length}개를 갤러리에서 지울까요?`;
            const yes = c.callGenericPopup ? await c.callGenericPopup(what, c.POPUP_TYPE.CONFIRM) : window.confirm(what);
            if (!yes || !pickerEl) return;
            delGo.disabled = true;
            let done = 0;
            const failed = [];
            for (const url of urls) {
                try {
                    const r = await fetch('/api/images/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ path: url }) });
                    if (!r.ok) throw new Error(await r.text());
                    await c.eventSource.emit(c.eventTypes.MEDIA_ATTACHMENT_DELETED, url);
                    done++;
                    galBox.querySelector(`.mst-side-cell[data-url="${CSS.escape(url)}"]`)?.remove();
                } catch (err) {
                    failed.push(String(err?.message ?? err));
                }
            }
            if (done) toastr.success(`${done}개를 갤러리에서 지웠어요.`);
            if (failed.length) toastr.error(failed[0], `${failed.length}개를 못 지웠어요`);
            if (!galBox.querySelector('.mst-side-cell')) galBox.innerHTML = EMPTY;
            // the shown picture was one of them: back to the card picture
            const p = side.pick[ch.avatar];
            if (p?.src === 'gallery' && urls.includes(p.url) && !galBox.querySelector(`.mst-side-cell[data-url="${CSS.escape(p.url)}"]`)) {
                side.pick[ch.avatar] = { src: 'card' };
                pickerEl?.querySelector('.mst-side-cell[data-src="card"]')?.classList.add('on');
                ctx.saveData();
                later();
            }
            stopChoosing();
        });

        let hold = null;
        let held = false;
        const endHold = () => {
            if (hold) clearTimeout(hold.timer);
            hold = null;
        };
        pickerEl.addEventListener('pointerdown', (e) => {
            endHold();
            held = false;
            const cell = e.target.closest('.mst-side-cell[data-src="gallery"]');
            if (!cell || choosing || e.button > 0) return;
            hold = { x: e.clientX, y: e.clientY, timer: setTimeout(() => {
                hold = null;
                held = true;
                startChoosing(cell);
            }, HOLD_MS) };
        });
        pickerEl.addEventListener('pointermove', (e) => {
            if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) endHold();
        });
        for (const type of ['pointerup', 'pointercancel', 'pointerleave']) pickerEl.addEventListener(type, endHold);
        // no "save image" menu on a long press
        pickerEl.addEventListener('contextmenu', (e) => {
            if (e.target.closest('.mst-side-cell[data-src="gallery"]')) e.preventDefault();
        });

        // ＋ 올리기
        const fileIn = pickerEl.querySelector('.mst-side-file');
        fileIn.addEventListener('cancel', (e) => e.stopPropagation()); // must not close a popup around it
        const upBtn = pickerEl.querySelector('.mst-side-up');
        upBtn.addEventListener('click', () => fileIn.click());
        fileIn.addEventListener('change', async () => {
            const files = [...fileIn.files];
            fileIn.value = '';
            if (!files.length) return;
            const c = st();
            upBtn.disabled = true;
            upBtn.textContent = '올리는 중…';
            let done = 0;
            const failed = [];
            const have = new Set([...galBox.querySelectorAll('.mst-side-cell')].map(x => x.title));
            for (const file of files) {
                try {
                    let ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] || file.type.split('/')[1] || '').toLowerCase();
                    if (ext === 'quicktime') ext = 'mov';
                    let base = file.name.replace(/\.[^.]*$/, '').replace(/\./g, '_') || String(Date.now());
                    if (have.has(`${base}.${ext}`)) base = `${base}_${Date.now()}`;
                    const data = await new Promise((resolve, reject) => {
                        const fr = new FileReader();
                        fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
                        fr.onerror = () => reject(fr.error);
                        fr.readAsDataURL(file);
                    });
                    const r = await fetch('/api/images/upload', {
                        method: 'POST',
                        headers: c.getRequestHeaders(),
                        body: JSON.stringify({ image: data, format: ext, ch_name: galleryFolder(ch), filename: base }),
                    });
                    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || r.statusText);
                    have.add(`${base}.${ext}`);
                    done++;
                } catch (err) {
                    failed.push(`${file.name}: ${err?.message ?? err}`);
                }
            }
            if (!pickerEl) return;
            upBtn.disabled = false;
            upBtn.textContent = '＋ 올리기';
            if (done) toastr.success(`${done}개를 갤러리에 올렸어요.`);
            if (failed.length) toastr.error(failed[0], `${failed.length}개를 못 올렸어요`);
            if (done) await fillGallery();
        });

        pickerEl.addEventListener('click', (e) => {
            const cell = e.target.closest('.mst-side-cell');
            if (!cell) return;
            if (held) {
                held = false;
                return;
            }
            if (choosing) {
                if (cell.dataset.src !== 'gallery') return;
                const url = cell.dataset.url;
                if (chosen.has(url)) chosen.delete(url);
                else chosen.add(url);
                showChoice();
                return;
            }
            side.pick[ch.avatar] = cell.dataset.src === 'gallery' ? { src: 'gallery', url: cell.dataset.url } : { src: 'card' };
            ctx.saveData();
            closePicker();
            dropNai().finally(later);
        });

        async function fillGallery() {
            const items = await galleryItems(ch);
            if (!pickerEl) return;
            const picked = side.pick[ch.avatar];
            galBox.innerHTML = items.length
                ? items.map(it => {
                    const on = picked?.src === 'gallery' && picked.url === it.url ? ' on' : '';
                    const media = VIDEO_RE.test(it.file)
                        ? `<video src="${esc(it.url)}" muted loop playsinline autoplay></video>`
                        : `<img src="${esc(it.url)}" alt="" loading="lazy" decoding="async">`;
                    return `<button type="button" class="mst-side-cell${on}" data-src="gallery" data-url="${esc(it.url)}" title="${esc(it.file)}">${media}</button>`;
                }).join('')
                : EMPTY;
            showChoice();
        }
        await fillGallery();
        place();
    }

    /* ---------- 위치 맞추기: drag the picture inside a frame-shaped preview ---------- */

    function openFit(url) {
        closePicker();
        const frame = photo.getBoundingClientRect();
        const ratio = frame.width > 20 && frame.height > 20 ? frame.width / frame.height : 88 / 300;
        const f = fitOf(url);
        shadeEl = document.createElement('div');
        shadeEl.id = 'mst-side-shade';
        shadeEl.addEventListener('click', closePicker);
        pickerEl = document.createElement('div');
        pickerEl.id = 'mst-side-pick';
        pickerEl.className = 'mst-side-fitwin';
        const video = VIDEO_RE.test(url);
        pickerEl.innerHTML = `
            <div class="mst-side-pick-head"><b>그림 위치 맞추기</b><button type="button" class="mst-side-x" aria-label="닫기">✕</button></div>
            <div class="mst-side-note">그림을 손가락으로 끌어서 틀에 보일 곳을 정해요.</div>
            <div class="mst-side-fitbox" style="aspect-ratio:${ratio.toFixed(4)}">${video
                ? `<video src="${esc(url)}" autoplay muted loop playsinline></video>`
                : `<img src="${esc(url)}" alt="" draggable="false">`}</div>
            <label class="mst-side-zoom"><span>확대</span><input type="range" min="1" max="3" step="0.05" value="${f.z}"></label>
            <div class="mst-side-nai">
                <button type="button" class="mst-side-fitreset">처음대로</button>
                <button type="button" class="mst-side-draw mst-side-fitsave">저장</button>
            </div>`;
        document.body.append(shadeEl, pickerEl);
        place();

        const box = pickerEl.querySelector('.mst-side-fitbox');
        const media = box.firstElementChild;
        const zoom = pickerEl.querySelector('.mst-side-zoom input');
        const show = () => {
            media.style.objectPosition = `${f.x}% ${f.y}%`;
            media.style.transformOrigin = `${f.x}% ${f.y}%`;
            media.style.transform = f.z > 1 ? `scale(${f.z})` : '';
        };
        show();

        // how far the picture can travel in each direction, in box pixels
        const room = () => {
            const bw = box.clientWidth;
            const bh = box.clientHeight;
            const nw = media.naturalWidth || media.videoWidth || bw;
            const nh = media.naturalHeight || media.videoHeight || bh;
            const cover = Math.max(bw / nw, bh / nh);
            return { x: nw * cover * f.z - bw, y: nh * cover * f.z - bh };
        };
        let drag = null;
        box.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            box.setPointerCapture?.(e.pointerId);
            drag = { x: e.clientX, y: e.clientY, fx: f.x, fy: f.y };
        });
        box.addEventListener('pointermove', (e) => {
            if (!drag) return;
            const r = room();
            const clamp = (v) => Math.min(100, Math.max(0, v));
            if (r.x > 1) f.x = clamp(drag.fx - ((e.clientX - drag.x) / r.x) * 100);
            if (r.y > 1) f.y = clamp(drag.fy - ((e.clientY - drag.y) / r.y) * 100);
            show();
        });
        const end = () => { drag = null; };
        box.addEventListener('pointerup', end);
        box.addEventListener('pointercancel', end);
        zoom.addEventListener('input', () => {
            f.z = Number(zoom.value) || 1;
            show();
        });
        pickerEl.querySelector('.mst-side-x').addEventListener('click', closePicker);
        pickerEl.querySelector('.mst-side-fitreset').addEventListener('click', () => {
            f.x = 50;
            f.y = 15;
            f.z = 1;
            zoom.value = '1';
            show();
        });
        pickerEl.querySelector('.mst-side-fitsave').addEventListener('click', () => {
            const r = (v) => Math.round(v * 10) / 10;
            if (f.x === 50 && f.y === 15 && f.z === 1) delete side.fit[url];
            else side.fit[url] = { x: r(f.x), y: r(f.y), z: r(f.z * 10) / 10 };
            ctx.saveData();
            if (photo.dataset.src === url) applyFit(photo.firstElementChild, url);
            closePicker();
        });
        media.addEventListener('load', place, { once: true });
    }

    /* ---------- 꺼내기 ---------- */

    /** The wand menu (SillyTavern's extensions menu) as a list; a tap presses that item. */
    function openWand() {
        closePicker();
        const items = collectTools(st()).filter(t => t.group === 'wand');
        shadeEl = document.createElement('div');
        shadeEl.id = 'mst-side-shade';
        shadeEl.addEventListener('click', closePicker);
        pickerEl = document.createElement('div');
        pickerEl.id = 'mst-side-pick';
        pickerEl.className = 'mst-side-wand';
        pickerEl.innerHTML = `
            <div class="mst-side-pick-head"><button type="button" class="mst-side-x mst-side-back" aria-label="닫기">‹</button><b>마법봉</b></div>
            ${items.length
                ? items.map((t, i) => `<button type="button" class="mst-side-srow" data-i="${i}"><span class="mst-side-sicon"><i class="${esc(t.icon)}"></i></span><span class="mst-side-slabel">${esc(t.label)}</span></button>`).join('')
                : '<div class="mst-side-note">마법봉에 든 것이 없어요.</div>'}`;
        document.body.append(shadeEl, pickerEl);
        pickerEl.querySelector('.mst-side-back').addEventListener('click', closePicker);
        pickerEl.addEventListener('click', (e) => {
            const b = e.target.closest('.mst-side-srow');
            if (!b) return;
            const it = items[Number(b.dataset.i)];
            closePicker();
            it?.run();
        });
        place();
    }

    function openShorts() {
        closePicker();
        const tools = collectTools(st(), { all: true });
        for (const t of tools) side.shortInfo[t.key] = { label: t.label, icon: t.icon };
        const row = (key, label, icon) => `<button type="button" class="mst-side-srow${side.shorts.includes(key) ? ' on' : ''}" data-key="${esc(key)}" role="switch"><span class="mst-side-sicon">${icon}</span><span class="mst-side-slabel">${esc(label)}</span><i class="mst-side-sw"></i></button>`;
        const groups = [`<div class="mst-side-pick-sub">바로가기</div>${FIXED.map(f => row(f.id, f.full, svg(IC[f.icon]))).join('')}`];
        for (const [g, name] of GROUPS) {
            const list = tools.filter(t => t.group === g);
            if (list.length) groups.push(`<div class="mst-side-pick-sub">${esc(name)}</div>${list.map(t => row(t.key, t.label, `<i class="${esc(t.icon)}"></i>`)).join('')}`);
        }
        shadeEl = document.createElement('div');
        shadeEl.id = 'mst-side-shade';
        shadeEl.addEventListener('click', closePicker);
        pickerEl = document.createElement('div');
        pickerEl.id = 'mst-side-pick';
        pickerEl.className = 'mst-side-shorts';
        pickerEl.innerHTML = `
            <div class="mst-side-pick-head"><button type="button" class="mst-side-x mst-side-back" aria-label="닫기">‹</button><b>꺼내 놓을 메뉴</b><span class="mst-side-count"></span></div>
            <div class="mst-side-note">켠 메뉴가 왼쪽 세로창에 버튼으로 나와요. 다섯 개까지 꺼낼 수 있어요.</div>
            <div class="mst-side-preview"></div>
            ${groups.join('')}`;
        document.body.append(shadeEl, pickerEl);
        const preview = () => {
            pickerEl.querySelector('.mst-side-count').textContent = `${side.shorts.length}/${MAX_SHORTS}`;
            pickerEl.querySelector('.mst-side-preview').innerHTML = side.shorts.map(k => `<span>${iconHtml(k)}<small>${esc(shortLabel(k))}</small></span>`).join('')
                || '<small class="mst-side-note">아무것도 꺼내지 않았어요.</small>';
        };
        preview();
        pickerEl.querySelector('.mst-side-back').addEventListener('click', closePicker);
        pickerEl.addEventListener('click', (e) => {
            const b = e.target.closest('.mst-side-srow');
            if (!b) return;
            const key = b.dataset.key;
            const at = side.shorts.indexOf(key);
            if (at >= 0) side.shorts.splice(at, 1);
            else if (side.shorts.length >= MAX_SHORTS) {
                toastr.info('다섯 개까지만 꺼낼 수 있어요. 하나를 먼저 꺼 주세요.');
                return;
            } else side.shorts.push(key);
            b.classList.toggle('on', at < 0);
            ctx.saveData();
            preview();
            drawShorts();
        });
        place();
    }

    function place() {
        if (!pickerEl) return;
        const vw = window.innerWidth;
        const vh = window.visualViewport?.height ?? window.innerHeight;
        const w = pickerEl.offsetWidth;
        const h = pickerEl.offsetHeight;
        const left = Math.max(8, (vw - w) / 2);
        const top = Math.max(8, (vh - h) / 2);
        pickerEl.style.left = `${left}px`;
        pickerEl.style.top = `${top}px`;
        fixTransform(pickerEl, left, top);
        fixTransform(shadeEl, 0, 0);
    }

    return { refresh, openPicker, closePicker, runShortcut, setOpen, openShorts, hooks };
}
