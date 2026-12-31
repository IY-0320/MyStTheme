// Dreamcore loading screens, from the user's two designs:
//  - "dream pool": kept for the scene list; at start it is drawn by the MST server plugin (server-plugin/mst),
//  - "dream town" while another chat opens (shown only if it takes longer than SHOW_AFTER ms).
// A tap closes either one at once. Nothing from SillyTavern's own files: events and clicks only.

import { pickKaomoji } from './kaomoji.js';

const SHOW_AFTER = 300;
const MIN_SHOWN = 700;
const GIVE_UP = 12000;

const SCENES = {
    pool: {
        title: '물 아래로 내려가는 중',
        sub: '물결이 잦아들면 들어갈게',
        html: `<div class="mst-ld-water"></div><div class="mst-ld-glint mst-glint"></div><div class="mst-ld-arch"></div>
            <div class="mst-ld-shard mst-ld-s1"></div><div class="mst-ld-shard mst-ld-s2"></div>`,
    },
    town: {
        title: '골목을 지나는 중',
        sub: '길에 무지개가 번졌어',
        html: `<div class="mst-ld-cloud mst-ld-tc1"></div><div class="mst-ld-cloud mst-ld-tc2"></div>
            <div class="mst-ld-ground"></div><div class="mst-ld-house"></div>
            <div class="mst-ld-road"></div><div class="mst-ld-hedge"></div>`,
    },
};

// Taps that open a chat: SillyTavern's recent chats, chat files, character and group lists, MST's character list.
const OPENERS = '.recentChat, .select_chat_block, #rm_print_characters_block .character_select, #rm_print_characters_block .group_select, .mst-cs [data-act="openchat"]';
const NOT_OPENERS = 'button, .menu_button, .recentChatPinned, [class*="fa-"], input, textarea';

/**
 * @param {any} ctx
 * @param {{ prepare: (hit: Element) => void, html: () => string }} [look] another design's screen instead of the town
 */
export function startLoading(ctx, look) {
    const st = () => ctx.st();
    const el = document.createElement('div');
    el.id = 'mst-loading';
    el.hidden = true;
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
    ctx.cleanup(() => el.remove());

    let shownAt = 0;
    let showTimer = 0;
    let giveUp = 0;
    let closeTimer = 0;
    let lastKao = '';

    const clearTimers = () => { clearTimeout(showTimer); clearTimeout(giveUp); clearTimeout(closeTimer); showTimer = giveUp = closeTimer = 0; };
    ctx.cleanup(clearTimers);

    const paint = (kind) => {
        el.dataset.scene = look ? 'sky' : kind;
        if (look) { el.innerHTML = look.html(); return; }
        const s = SCENES[kind];
        el.innerHTML = `<div class="mst-ld-stage">${s.html}
            <div class="mst-ld-kao">${lastKao = pickKaomoji(lastKao)}</div>
            <div class="mst-ld-title">${s.title}</div>
            <div class="mst-ld-sub">${s.sub}</div>
            <div class="mst-ld-bar"><i></i></div></div>
            <div class="mst-ld-noise"></div>`;
    };

    const show = (kind) => {
        showTimer = 0;
        if (ctx.options.loading === false) return;
        paint(kind);
        el.hidden = false;
        el.classList.remove('mst-ld-out');
        shownAt = Date.now();
        giveUp = setTimeout(hide, GIVE_UP);
    };

    const hide = () => {
        clearTimeout(showTimer);
        showTimer = 0;
        if (el.hidden) return;
        clearTimeout(giveUp);
        const wait = Math.max(0, MIN_SHOWN - (Date.now() - shownAt));
        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => {
            el.classList.add('mst-ld-out');
            closeTimer = setTimeout(() => { el.hidden = true; el.classList.remove('mst-ld-out'); el.innerHTML = ''; }, 380);
        }, wait);
    };

    const schedule = (kind) => {
        if (!el.hidden || showTimer) return;
        showTimer = setTimeout(() => show(kind), SHOW_AFTER);
    };

    ctx.listen(el, 'click', () => { clearTimers(); el.hidden = true; el.innerHTML = ''; });

    // The start pool is no longer drawn here: the extension starts too late, so it only flashed for a
    // moment just before entering. The MST server plugin paints it from SillyTavern's first frame instead,
    // and holdStartCover keeps it up until the first screen is drawn.
    holdStartCover(ctx, !look);

    // another chat: wait for the chat to change and its messages to be drawn
    ctx.on(st().eventTypes.CHAT_CHANGED, () => requestAnimationFrame(() => requestAnimationFrame(hide)));

    ctx.listen(document, 'click', (e) => {
        const t = e.target instanceof Element ? e.target : null;
        const hit = t?.closest(OPENERS);
        if (!hit || t.closest(NOT_OPENERS) && !t.closest('.mst-cs [data-act="openchat"]')) return;
        if (isCurrent(hit, st())) return;
        if (document.body.dataset.generating === 'true') return; // SillyTavern does not change the chat now
        if (look && el.hidden && !showTimer && ctx.options.loading !== false) look.prepare(hit);
        schedule('town');
    }, true);
    return { schedule: () => { if (ctx.options.loading !== false) schedule('town'); }, hide };
}

/** The tap is on the chat that is already open: nothing will load. */
function isCurrent(hit, c) {
    const chatId = String(c.getCurrentChatId?.() ?? '');
    const file = (hit.getAttribute('file_name') || hit.dataset.file || '').replace(/\.jsonl$/, '');
    if (file) return file === chatId;
    const group = hit.dataset.grid || hit.dataset.group; // the open group's own row shows its settings
    if (group) return String(c.groupId ?? '') === group;
    const chid = hit.getAttribute('chid') ?? hit.getAttribute('data-chid');
    if (chid != null && c.characterId != null) return String(c.characterId) === String(chid);
    return false;
}

const HOLD_MAX = 3000;
const IMG_WAIT = 700;
const QUIET = 200;
const QUIET_MAX = 1500;

/**
 * SillyTavern takes its start cover (#preloader, painted as the pool by the MST server plugin) away as
 * soon as its loader closes, before the lobby's recent chats and the side picture are drawn: the user
 * saw the screen change twice (user 2026-12-19). Put the cover straight back (a MutationObserver runs
 * before the next paint, so no frame goes without it), with the loader's words and bar, and fade it out
 * once the first screen is drawn (at most HOLD_MAX ms). A tap lets go at once.
 */
function holdStartCover(ctx, water) {
    const pre = document.getElementById('preloader');
    if (!pre || ctx.options.loading === false) return;
    if (!/arch|data:image/.test(getComputedStyle(pre).backgroundImage)) return; // plugin start screen off
    const parent = pre.parentNode;
    const next = pre.nextSibling;
    const loader = document.querySelector('#loader.splash-screen');
    // the bar may be drawn by two pseudo elements: each goes on from where it was
    const moving = () => loader?.querySelector('#load-spinner')?.getAnimations({ subtree: true }) ?? [];
    const began = new Map(moving().map((a) => [a.animationName, a.startTime]));

    if (water) {
        const glint = document.createElement('div');
        glint.className = 'mst-glint mst-pre-glint';
        pre.append(glint);
    }

    let held = false;
    let done = false;
    let capTimer = 0;
    const release = () => {
        if (done) return;
        done = true;
        mo.disconnect();
        clearTimeout(capTimer);
        if (!pre.isConnected) return;
        pre.classList.add('mst-pre-out');
        setTimeout(() => pre.remove(), 500);
    };
    ctx.cleanup(() => { if (!done) { done = true; mo.disconnect(); clearTimeout(capTimer); } });

    const firstScreenDrawn = async () => {
        const t0 = Date.now();
        // the lobby's recent chats or the open chat's messages
        while (!document.querySelector('#chat .mes') && Date.now() - t0 < HOLD_MAX) {
            await new Promise((r) => setTimeout(r, 50));
        }
        // then until the page holds still (the side panel and the lobby fill in a moment later)
        await new Promise((resolve) => {
            let quiet = 0;
            const end = Date.now() + QUIET_MAX;
            const mo2 = new MutationObserver((list) => {
                if (list.some((m) => !pre.contains(m.target))) { clearTimeout(quiet); quiet = setTimeout(done2, QUIET); }
            });
            const done2 = () => { mo2.disconnect(); clearTimeout(quiet); clearTimeout(cap2); resolve(); };
            const cap2 = setTimeout(done2, Math.max(0, end - Date.now()));
            mo2.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style', 'class', 'data-src'] });
            quiet = setTimeout(done2, QUIET);
        });
        // Do not force offscreen album prints to decode on startup.
        const imgs = [...document.querySelectorAll('#chat img, #mst-side img, #mst-sk-stage .mst-sk-photo img')]
            .filter(i => !i.complete && !(i.loading === 'lazy' && i.closest('.mst-sk-portrait')));
        await Promise.race([Promise.all(imgs.map((i) => i.decode?.().catch(() => {}))), new Promise((r) => setTimeout(r, IMG_WAIT))]);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    };

    const mo = new MutationObserver(() => {
        if (done || pre.isConnected) return;
        parent.insertBefore(pre, next?.parentNode === parent ? next : parent.firstChild);
        if (held) return;
        held = true;
        pre.classList.add('mst-pre-held'); // its own layer, so the fade out is cheap
        if (loader) {
            // SillyTavern blurs and hides the loader on its way out: undo that, it now lives on the cover
            loader.style.filter = '';
            loader.style.opacity = '';
            pre.append(loader);
            for (const a of moving()) if (began.get(a.animationName) != null) a.startTime = began.get(a.animationName);
        }
        capTimer = setTimeout(release, HOLD_MAX);
        pre.addEventListener('click', release, { once: true });
        firstScreenDrawn().then(release);
    });
    mo.observe(parent, { childList: true });
}
