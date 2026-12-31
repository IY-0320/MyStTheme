// Dreamcore theme, the new "sky corridor" design (phone only for now).
//
// Same module as the classic design (id dream-theme, so saved settings, side panel and pictures carry
// over); the option "design" picks the folder (core/registry.js `variant`). It is being built in steps:
// design/sky-redesign/PLAN.md says what is new, what still borrows the classic parts, and what is next.
//
//   - html classes: mst-dream (the theme is on; other modules look for it) and mst-sky (this design).
//     mst-sky-night while the night colours are used, mst-think-<style> for the reasoning box.
//   - Colours and line drawings are custom properties (--sk-*) in one <style> made here from palettes.js
//     and draw.js, so only the chosen colour set and shapes are loaded. sky/*.css only uses the names.
//   - Parts that must work from the start are plain imports; the windows (quick replies, presets, toolbox,
//     library) are fetched when they are first opened (`lazy`), the rest just after (`PARTS`). A part that
//     fails to load is logged and the others go on.
//   - Classic code still in use: chat.js (message menu, regenerate, continue), kb.js, tuck.js, side.js
//     (picker, shortcuts, lobby), portrait.js, drawers.js, the timing in loading.js, and the plain logic of tools.js.

import { startChat } from '../chat.js';
import { startKeyboard } from '../kb.js';
import { startPictures } from './pictures.js';
import { startSide } from '../side.js';
import { startTuck } from '../tuck.js';
import { startDrawers } from '../drawers.js';
import { startSkyLoading } from './loading.js';
import { startMenu } from './menu.js';
import { startTrail } from './trail.js';
import { startInputRow } from './inputrow.js';
import { keepDrawers } from '../../drawer-keep/index.js';
import { startLobby } from './lobby.js';
import { clearGlass, makeGlass } from './glass.js';
import { PALETTES } from './palettes.js';
import { labelled, mark, meltOrbit, nightStars, orbitEnd, orbitTop, plate, sceneBreak } from './draw.js';

const FONT_URL = 'https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=Gowun+Dodum&display=swap';
const THINK = ['plate', 'orbit', 'moonlit'];
const REPLY = ['bubble', 'band', 'open'];

// parts that dress what SillyTavern shows: file -> what it exports (each is called with ctx once)
const PARTS = { toasts: 'startToasts', wait: 'startWait', message: 'startMessage', stamp: 'startStamp', ask: 'startAsk', drawers: 'startDrawerLooks', settings: 'startSettings', editbar: 'startEditBar' };

const picture = (name) => `url("${new URL(`./img/${name}.webp`, import.meta.url).href}")`;

/** Every --sk-* value for the chosen colours and shapes. */
function variables(options) {
    const set = Object.hasOwn(PALETTES, options.skyColor) ? options.skyColor : 'dawn';
    const night = options.skyTime === 'night';
    const p = PALETTES[set];
    const c = night ? p.night : p.day;
    const paper = night ? `color-mix(in srgb, ${p.night.lo} 72%, ${p.night.hi})` : p.paper;
    const line = `${c.sub}${night ? '55' : '66'}`;
    const starColor = night ? '#FFFFFF' : c.sub;
    const panel = night ? `${c.lo}E0` : `${p.paper}EE`;
    // the person's own colours for the chat (settings-pages.js), for this time of day
    const own = (key, plain) => {
        const x = options.skyInk?.[night ? 'night' : 'day']?.[key];
        return typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x : plain;
    };
    const v = {
        lo: c.lo, hi: c.hi, ink: c.ink, dlg: c.dlg, th: c.th, quo: c.quo,
        // small words sit on the lighter night panels too: a step closer to the ink there
        sub: night ? `color-mix(in srgb, ${c.sub} 60%, ${c.ink})` : c.sub,
        print: p.paper, printink: p.day.ink,
        paper,
        soft: night ? `color-mix(in srgb, ${p.night.hi} 80%, ${p.night.lo})` : `color-mix(in srgb, ${p.day.lo} 55%, ${p.paper})`,
        cink: own('ink', c.ink), cdlg: own('dlg', c.dlg), cth: own('th', c.th), cquo: own('quo', c.quo),
        bubble: own('me', panel), reply: own('bot', panel),
        bar: night ? `${c.lo}E6` : p.paper,
        line, star: starColor, track: `${c.sub}66`,
        main: p.accents[0], danger: night ? '#F6C9CC' : '#8E3B45',
        swon: night ? c.sub : p.accents[0], swdot: night ? p.night.lo : '#FBF9F6', // a switch that is on
        pick: night ? p.paper : c.ink, pickink: night ? p.day.ink : p.paper, // a chosen pill
        edge: c.lo, nlo: p.night.lo, nhi: p.night.hi, nink: p.night.ink,
        bg: picture(`${set}-${night ? 'night' : 'day'}`),
        sea: picture(`${set}-sea${night ? '-night' : ''}`),
        moon: picture('moon'),
        plate: plate(panel, line),
        break: sceneBreak(options.skyBreak),
        mark: mark(c.dlg), markbad: mark(night ? '#F6C9CC' : '#8E3B45'),
    };
    if (options.skyPortrait === 'melt') v['melt-orbit'] = meltOrbit(p.paper);
    if (options.skyThink === 'orbit') Object.assign(v, { orbit: orbitTop(starColor), orbitend: orbitEnd(starColor) });
    if (options.skyThink === 'moonlit') Object.assign(v, { sky: picture(`${set}-${night ? 'night' : 'day'}`), stars: nightStars(starColor), daybreak: p.daybreak });
    return { v, edge: c.lo, night };
}

let paint = null; // set by enable: writes the variables again after an option change
let chatApi = null;
let pictureApi = null;
let kbPart = null;

function applyOptions(ctx) {
    const root = document.documentElement.classList;
    const o = ctx.options;
    root.toggle('mst-sky-night', o.skyTime === 'night');
    for (const t of THINK) root.toggle(`mst-think-${t}`, (THINK.includes(o.skyThink) ? o.skyThink : 'plate') === t);
    for (const t of REPLY) root.toggle(`mst-reply-${t}`, (REPLY.includes(o.skyReply) ? o.skyReply : 'bubble') === t);
    root.toggle('mst-dream-noswipe', o.swipes === false);
    root.toggle('mst-dream-notop', !o.topBar);
    root.toggle('mst-dream-in1', o.inputRows === 'single');
    root.toggle('mst-dream-nosend', o.sendBtn === false);
    root.toggle('mst-dc-gap', o.dcPlace !== 'inside');
    // how many buttons sit beside the ⋯: the time under the person's bubble makes room for them
    document.documentElement.style.setProperty('--sk-pins', String(Array.isArray(o.dcPins) ? o.dcPins.length : 0));
    paint?.();
}

/** The keyboard part has its own cleanup list, so its option can switch it alone. */
function syncKeyboard(ctx) {
    if (ctx.options.kbStable && !kbPart) {
        const undo = [];
        const sub = Object.create(ctx);
        sub.cleanup = (fn) => (undo.push(fn), fn);
        sub.listen = (target, type, handler, options) => {
            target.addEventListener(type, handler, options);
            return sub.cleanup(() => target.removeEventListener(type, handler, options));
        };
        sub.rootClass = (name) => {
            document.documentElement.classList.add(name);
            return sub.cleanup(() => document.documentElement.classList.remove(name));
        };
        startKeyboard(sub);
        kbPart = () => { while (undo.length) undo.pop()(); };
    } else if (!ctx.options.kbStable && kbPart) {
        kbPart();
        kbPart = null;
    }
}

/** The phone's own bars take the page's theme colour: keep ours there, give SillyTavern's back at the end. */
function keepThemeColor(ctx) {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return () => {};
    let ours = '';
    let theirs = meta.getAttribute('content');
    const keep = new MutationObserver(() => {
        const now = meta.getAttribute('content');
        if (now === ours) return;
        theirs = now;
        meta.setAttribute('content', ours);
    });
    keep.observe(meta, { attributes: true, attributeFilter: ['content'] });
    ctx.cleanup(() => { keep.disconnect(); meta.setAttribute('content', theirs ?? ''); });
    return (color) => { ours = color; meta.setAttribute('content', color); };
}

/**
 * The icons inside the input: again and send (→, made by chat.js), continue, quick replies, and the black menu button.
 * Each stands by itself in SillyTavern's own group, with an id and a short name: extensions that arrange the
 * input see, name, order and hide its direct children only (a box around ours was one nameless item to them).
 */
function dressInput(ctx, onMenu, onQuick, press) {
    const row = document.getElementById('mst-dc-row');
    const left = document.getElementById('leftSendForm');
    const send = document.getElementById('send_but');
    if (!row || !left || !send) return null;
    const [again, on] = ['regen', 'cont'].map((act) => row.querySelector(`[data-act="${act}"]`));
    const quick = document.createElement('button');
    quick.type = 'button';
    quick.className = 'mst-sk-quick';
    quick.innerHTML = labelled('bolt', 21, 'fa-solid fa-bolt');
    const more = document.createElement('button');
    more.type = 'button';
    more.innerHTML = labelled('goon', 21, 'fa-solid fa-forward');
    more.dataset.act = 'more';
    on.dataset.act = 'send'; // here → only sends, "continue" has its own
    for (const [b, id, name] of [[again, 'regen', '다시 생성'], [more, 'more', '이어 쓰기'], [on, 'cont', '전송'], [quick, 'quick', '퀵리플']]) {
        b.id = `mst-in-${id}`;
        b.title = name;
        b.classList.add('mst-dc-round', 'mst-sk-ib');
    }
    left.prepend(again, more, on, quick);
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.id = 'mst-sk-menu';
    menu.title = 'MST 메뉴';
    menu.setAttribute('aria-label', '메뉴');
    menu.innerHTML = labelled('menu', 20, 'fa-solid fa-bars-staggered');
    send.before(menu);
    for (const b of [again, more, on]) ctx.listen(b, 'click', (e) => { e.stopPropagation(); press(b); });
    ctx.listen(quick, 'click', (e) => { e.stopPropagation(); onQuick(); });
    ctx.listen(menu, 'click', (e) => { e.stopPropagation(); onMenu(menu); });
    ctx.cleanup(() => { for (const b of [again, more, on, quick, menu]) b.remove(); });
    return menu;
}

/** html classes for SillyTavern's start screen (style.css hides its greeting and keeps the recent chats). */
function watchLobby(ctx) {
    const root = document.documentElement.classList;
    const chat = document.getElementById('chat');
    const update = () => {
        const c = ctx.st();
        root.toggle('mst-lobby', !c.groupId && (c.characterId === undefined || c.characterId === null || c.characterId === ''));
        root.toggle('mst-lb-welcome', !!chat?.querySelector(':scope > .welcomePanel'));
    };
    update();
    if (chat) ctx.observe(chat, update, { childList: true });
    const ev = ctx.st().eventTypes;
    ctx.on(ev.CHAT_CHANGED, update);
    if (ev.APP_READY) ctx.on(ev.APP_READY, update);
    ctx.cleanup(() => root.remove('mst-lobby', 'mst-lb-welcome'));
}

/**
 * A window fetched when it is first opened.
 * @returns {{ open: Function, close: Function, toggle: Function, isOpen: () => boolean }}
 */
function lazy(ctx, load, make) {
    let made = null;
    let coming = null;
    let gone = false;
    ctx.cleanup(() => { gone = true; });
    const get = () => (coming ??= load().then((m) => (gone ? null : (made = make(m)))).catch((err) => {
        coming = null; // the next tap tries again
        ctx.log.error('A window of the theme did not load', err);
        toastr.warning('창을 불러오지 못했어요. 다시 눌러 주세요.');
        return null;
    }));
    return {
        open: () => get().then((w) => w?.open()),
        toggle: () => get().then((w) => w?.toggle()),
        close: () => made?.close(),
        isOpen: () => !!made?.isOpen(),
    };
}

/** @type {Set<(key: string) => void>} parts that want to know about a changed option */
const optionWatchers = new Set();

export async function enable(ctx) {
    ctx.rootClass('mst-dream');
    ctx.rootClass('mst-sky');
    ctx.rootClass('mst-dream-still'); // nothing moves on its own (the status board follows this class too)
    ctx.cleanup(() => document.documentElement.classList.remove('mst-sky-night', ...THINK.map((t) => `mst-think-${t}`), ...REPLY.map((t) => `mst-reply-${t}`),
        'mst-dream-noswipe', 'mst-dream-notop', 'mst-dream-in1', 'mst-dream-nosend', 'mst-dc-gap'));

    const sheet = ctx.addStyle('');
    const themeColor = keepThemeColor(ctx);
    let last = '';
    paint = () => {
        const { v, edge, night } = variables(ctx.options);
        const css = `html.mst-sky{color-scheme:${night ? 'dark' : 'light'};${Object.entries(v).map(([k, x]) => `--sk-${k}:${x}`).join(';')}}`;
        if (css === last) return;
        last = css;
        sheet.textContent = css;
        themeColor(edge);
    };
    ctx.cleanup(() => { paint = null; document.documentElement.style.removeProperty('--sk-pins'); });
    applyOptions(ctx);

    const font = document.createElement('link');
    font.rel = 'stylesheet';
    font.href = FONT_URL;
    font.dataset.mstModule = 'dream-theme';
    document.head.append(font);
    ctx.cleanup(() => font.remove());
    import('../fontwarm.js').then((m) => m.warmFonts(ctx, ['Gowun Dodum', 'Gowun Batang'])).catch(() => {});

    ctx.cleanup(() => optionWatchers.clear());
    ctx.watchOption = (fn) => optionWatchers.add(fn);
    chatApi = startChat(ctx);
    ctx.cleanup(() => { chatApi = null; });
    startTuck(ctx);
    const side = startSide(ctx, startPictures);
    pictureApi = side;
    ctx.cleanup(() => { pictureApi = null; });
    const trail = startTrail(ctx);
    keepDrawers(ctx);
    startDrawers(ctx, trail.closed);
    startSkyLoading(ctx);
    watchLobby(ctx);

    const windows = {
        quick: lazy(ctx, () => import('./quick.js'), (m) => m.startQuick(ctx)),
        preset: lazy(ctx, () => import('./preset.js'), (m) => m.startPreset(ctx, trail)),
        tools: lazy(ctx, () => import('./tools.js'), (m) => m.startTools(ctx, trail)),
        library: lazy(ctx, () => import('./library.js'), (m) => m.startLibrary(ctx, trail)),
    };
    /** One window at a time: opening one closes the others. */
    const show = (name) => () => {
        trail.clear(); // the person went somewhere of their own
        for (const [k, w] of Object.entries(windows)) if (k !== name) w.close();
        return windows[name].toggle();
    };
    const go = Object.fromEntries(Object.keys(windows).map((k) => [k, show(k)]));
    if (side?.hooks) Object.assign(side.hooks, { menu: go.tools, quick: go.quick, preset: go.preset });
    startLobby(ctx, go);
    const menu = startMenu(ctx, go, trail.clear);
    if (dressInput(ctx, menu.toggle, go.quick, (b) => chatApi?.hooks?.press?.(b))) startInputRow(ctx, go);

    makeGlass(ctx);
    ctx.cleanup(clearGlass);
    for (const [file, start] of Object.entries(PARTS)) {
        import(`./${file}.js`).then((m) => { if (paint) m[start](ctx); }).catch((err) => ctx.log.error(`Part "${file}" did not start`, err));
    }

    syncKeyboard(ctx);
    ctx.cleanup(() => { kbPart?.(); kbPart = null; });
}

export async function disable() {
    // Everything registered through ctx is removed by the loader.
}

export function onOptionChange(ctx, key) {
    if (key === 'loading' || key === 'skyColor' || key === 'skyTime') import('../../../core/plugin.js').then((m) => m.refreshSplash()).catch(() => {});
    if (key === 'tapHide' && ctx.options.tapHide === false) document.documentElement.classList.remove('mst-tuck', 'mst-untuck');
    if (key === 'skyPortrait') pictureApi?.refresh();
    if (key === 'dcPins') chatApi?.hooks?.syncPins?.();
    if (key === 'kbStable') syncKeyboard(ctx);
    else applyOptions(ctx);
    if (key === 'skyColor' || key === 'skyTime') makeGlass(ctx);
    for (const fn of optionWatchers) {
        try { fn(key); } catch (err) { ctx.log.error('An option change failed', err); }
    }
}
