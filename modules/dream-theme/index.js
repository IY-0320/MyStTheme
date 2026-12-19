// Dreamcore theme, "sky corridor" (A set). Phone only for now.
//
// Stage 1 (this file): the base look.
//   - SillyTavern's own theme colors are switched to the pastel set while the
//     module runs (style.css, with !important so the person's saved theme stays
//     untouched underneath and comes back when the module is off). The shared
//     MST tokens (ui/tokens.css) follow those colors, so every MST window does too.
//   - A drawn background: sky, clouds, faded rainbow, checker floor, arch door,
//     small line icons, film grain, a slow light leak and faint sparkles.
//     No image files. It is one fixed layer behind the app that never repaints
//     while the chat scrolls. Option: keep SillyTavern's own background picture
//     and only lay the grain and light over it.
//   - Body font (Gowun Dodum). Picking fonts comes later.
//   - Phone feel: no tap delay, no tap flash, calmer scrolling, no blur behind
//     panels and no text shadow (both repaint on every scroll), fewer transitions.
//
// Stage 2-1: the chat screen (chat.js + chat.css): bubbles, the bottom row
// (regenerate, dial, continue), the input pill, a long-press menu on bubbles,
// and a steady screen height with the keyboard lifting only the input (kb.js).
//
// Stage 2-2: the left side panel (side.js + side.css): picture (card, gallery
// image or clip, expression image from the latest reply's {{img::…}} tag),
// name, 바꾸기, four shortcuts, ‹ to close.
//
// Stage 3: the dial opens a half moon of seven buttons and a toolbox (dial.js +
// dial.css). The top bar is hidden (option): everything on it is in the toolbox.
//
// Stage 4: the quick reply panel with folders (qr.js), the preset panel
// (preset.js), and "꺼내기" to choose the side panel's shortcuts (side.js).
// The toolbox list is shared (tools.js). SillyTavern's quick reply bar is hidden.

// Everything is scoped under html.mst-dream, so switching the module off
// removes all of it at once.

import { startChat } from './chat.js';
import { startKeyboard } from './kb.js';
import { startSide } from './side.js';
import { startDial } from './dial.js';
import { startTuck } from './tuck.js';
import { startQuick } from './qr.js';
import { startPreset } from './preset.js';
import { startDrawers } from './drawers.js';
import { startLobby } from './lobby.js';
import { startLoading } from './loading.js';
import { startMotion } from './motion.js';
import { startToastFaces } from './toastkao.js';

const FONT_URL = 'https://fonts.googleapis.com/css2?family=Gaegu&family=Gowun+Dodum&family=VT323&display=swap';

// Small line icons that float in the background: [left %, top %, size px, color, rotate deg, path]
const ICONS = [
    [84, 14, 18, '#C7A6D9', 0, 'M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z'],
    [36, 36, 16, '#E3A8BE', -12, 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'],
    [77, 50, 22, '#9FB6D6', 0, 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
    [51, 62, 12, '#E3C38E', 0, 'M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z'],
    [10, 83, 22, '#B9A4DC', 10, 'M12 8v10M12 10C9 5 4 5 4 9s4 5 8 3M12 10c3-5 8-5 8-1s-4 5-8 3M12 13c-3 0-6 2-5 5s4 1 5-3M12 13c3 0 6 2 5 5s-4 1-5-3'],
    [90, 76, 14, '#A9C7BE', 0, 'M12 4l2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 15.8 7.4 18.3l.9-5.2-3.8-3.6 5.2-.7z'],
];

// Odd little lines that float in the empty space (weirdcore decoration, one per load)
const WC_CAPTIONS = [
    '출구는 저쪽이에요 →',
    '아무도 없는데 불이 켜져 있어',
    '너 아직 자고 있어',
    '이 복도는 어디로 이어질까',
    '물이 따뜻해요. 들어와요.',
    '돌아갈 수 없어도 괜찮아',
    '전에도 여기 왔었지?',
];

function sceneHtml() {
    const icons = ICONS.map(([x, y, size, color, rot, d]) => `<svg class="mst-dream-icon" viewBox="0 0 24 24" style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;stroke:${color};transform:rotate(${rot}deg)"><path d="${d}"></path></svg>`).join('');
    return `<div class="mst-dream-rainbow"></div>
        <div class="mst-dream-floor"><div class="mst-dream-tiles"></div></div>
        <div class="mst-dream-arch"></div>
        ${icons}
        <div class="mst-dream-grain"></div>
        <div class="mst-dream-leak"></div>
        <div class="mst-dream-sparkle"></div>
        <div class="mst-wc-cap">${WC_CAPTIONS[Math.floor(Math.random() * WC_CAPTIONS.length)]}</div>
        <div class="mst-wc-band"></div>
        <div class="mst-wc-vignette"></div>`;
}

function applyOptions(ctx) {
    const root = document.documentElement.classList;
    root.toggle('mst-dream-stbg', ctx.options.background === 'st');
    root.toggle('mst-dream-noscene', !ctx.options.scene);
    // motion: 'gentle' (still, with a short moment now and then; motion.js), 'live' (always moving), 'still'
    const mode = ctx.options.motionMode || 'gentle';
    root.toggle('mst-dream-still', mode === 'still');
    root.toggle('mst-dream-gentle', mode === 'gentle');
    root.toggle('mst-dream-noswipe', ctx.options.swipes === false);
    root.toggle('mst-dream-notop', !ctx.options.topBar);
    root.toggle('mst-dream-in1', ctx.options.inputRows === 'single');
    root.toggle('mst-dream-nodeco', ctx.options.weirdDeco === false);
    root.toggle('mst-dream-nosend', ctx.options.sendBtn === false);
    root.toggle('mst-dc-gap', ctx.options.dcPlace !== 'inside');
}

// The keyboard part can be switched on and off on its own: it runs with its own
// cleanup list so turning the option off undoes only that part.
let kbPart = null;
// the chat screen's hooks (chat.js), for options that rebuild its buttons
let chatApi = null;

function syncKeyboard(ctx) {
    if (ctx.options.kbStable && !kbPart) {
        const disposers = [];
        const sub = Object.create(ctx);
        sub.cleanup = (fn) => (disposers.push(fn), fn);
        sub.listen = (target, type, handler, options) => {
            target.addEventListener(type, handler, options);
            return sub.cleanup(() => target.removeEventListener(type, handler, options));
        };
        sub.rootClass = (name) => {
            document.documentElement.classList.add(name);
            return sub.cleanup(() => document.documentElement.classList.remove(name));
        };
        startKeyboard(sub);
        kbPart = () => {
            while (disposers.length) disposers.pop()();
        };
    } else if (!ctx.options.kbStable && kbPart) {
        kbPart();
        kbPart = null;
    }
}

export async function enable(ctx) {
    ctx.rootClass('mst-dream');
    ctx.cleanup(() => document.documentElement.classList.remove('mst-dream-stbg', 'mst-dream-noscene', 'mst-dream-still', 'mst-dream-gentle', 'mst-dream-noswipe', 'mst-dream-notop', 'mst-dream-in1', 'mst-dream-nodeco', 'mst-dream-nosend'));
    applyOptions(ctx);

    // Window and drawer photo strips are drawn the first time a window opens; a picture that is only fetched
    // then shows up a moment late and the window looks like it blinks. Fetch and decode them now, when idle.
    const PRELOAD = ['ph-balloons', 'ph-chairs', 'ph-exit', 'ph-office', 'ph-pinkhouse', 'arch', 'cloud1', 'cloud2', 'cloud3'];
    const kept = [];
    const preload = () => {
        for (const n of PRELOAD) {
            const img = new Image();
            img.src = new URL(`./img/${n}.webp`, import.meta.url).href;
            img.decode?.().catch(() => {});
            kept.push(img); // held so the decoded picture stays in memory while the theme is on
        }
    };
    (window.requestIdleCallback ?? ((f) => setTimeout(f, 800)))(preload);
    ctx.cleanup(() => { kept.length = 0; });

    const font = document.createElement('link');
    font.rel = 'stylesheet';
    font.href = FONT_URL;
    font.dataset.mstModule = 'dream-theme';
    document.head.appendChild(font);
    ctx.cleanup(() => font.remove());
    import('./fontwarm.js').then((m) => m.warmFonts(ctx)).catch(() => {});

    // The phone's status bar and the strip under the input take the page's theme color
    // (SillyTavern sets a dark grey one); match the sky so the top and bottom do not stand out.
    const meta = document.querySelector('meta[name="theme-color"]');
    // SillyTavern writes its blur tint there whenever a theme is applied: keep ours on top and give
    // back the latest one it wrote when the theme turns off.
    if (meta) {
        const OURS = '#E8E8EE';
        let theirs = meta.getAttribute('content');
        const keep = new MutationObserver(() => {
            const now = meta.getAttribute('content');
            if (now === OURS) return;
            theirs = now;
            meta.setAttribute('content', OURS);
        });
        meta.setAttribute('content', OURS);
        keep.observe(meta, { attributes: true, attributeFilter: ['content'] });
        ctx.cleanup(() => { keep.disconnect(); meta.setAttribute('content', theirs ?? ''); });
    }

    const scene = document.createElement('div');
    scene.id = 'mst-dream-scene';
    scene.setAttribute('aria-hidden', 'true');
    scene.innerHTML = sceneHtml();
    const bg = document.getElementById('bg1');
    if (bg?.parentElement) bg.after(scene);
    else document.body.prepend(scene);
    ctx.cleanup(() => scene.remove());

    // weirdcore layers: static and haze over the chat (under the buttons; the scan band is in the scene),
    // and the SVG filters for the water wobble (used from deco.css by url(#id))
    const over = document.createElement('div');
    over.id = 'mst-wc-over';
    over.setAttribute('aria-hidden', 'true');
    over.innerHTML = '<div class="mst-wc-static"></div><div class="mst-wc-haze"></div>';
    document.getElementById('sheld')?.append(over);
    ctx.cleanup(() => over.remove());
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    defs.id = 'mst-wc-defs';
    defs.setAttribute('aria-hidden', 'true');
    defs.setAttribute('width', '0');
    defs.setAttribute('height', '0');
    defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    defs.innerHTML = `
        <filter id="mst-wc-wave" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012 0.04" numOctaves="2" seed="3" result="t"/>
            <feDisplacementMap in="SourceGraphic" in2="t" scale="7" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
        <filter id="mst-wc-wave-still" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012 0.04" numOctaves="2" seed="3" result="t"/>
            <feDisplacementMap in="SourceGraphic" in2="t" scale="5" xChannelSelector="R" yChannelSelector="G"/>
        </filter>`;
    document.body.append(defs);
    ctx.cleanup(() => defs.remove());

    // Pictures that only show once something is opened (the reasoning sky): fetch and decode them now,
    // or the first opening blinks while they load (user 2026-12-19).
    for (const f of ['rs-moonsky.webp', 'rs-strip.webp']) {
        const img = new Image();
        img.src = new URL(`./img/${f}`, import.meta.url).href;
        img.decode?.().catch(() => {});
    }

    const chat = startChat(ctx);
    chatApi = chat;
    startTuck(ctx);
    const side = startSide(ctx);
    const quick = startQuick(ctx);
    const preset = startPreset(ctx);
    startDrawers(ctx);
    startLobby(ctx);
    startLoading(ctx);
    startMotion(ctx);
    startToastFaces(ctx);
    const dial = startDial(ctx, side);
    if (chat?.hooks) chat.hooks.onDial = () => dial.open();
    if (side?.hooks) {
        side.hooks.menu = () => dial.openTools();
        side.hooks.quick = () => {
            preset?.close();
            quick?.toggle();
        };
        side.hooks.preset = () => {
            quick?.close();
            preset?.toggle();
        };
    }
    syncKeyboard(ctx);
    ctx.cleanup(() => {
        kbPart?.();
        kbPart = null;
    });
}

export async function disable() {
    // Everything registered through ctx is removed by the loader.
}

export function onOptionChange(ctx, key) {
    if (key === 'loading') import('../../core/plugin.js').then((m) => m.refreshSplash()).catch(() => {});
    if (key === 'tapHide') {
        if (ctx.options.tapHide === false) document.documentElement.classList.remove('mst-tuck', 'mst-untuck');
    }
    if (key === 'dcPins') chatApi?.hooks?.syncPins?.();
    if (key === 'kbStable') syncKeyboard(ctx);
    else applyOptions(ctx);
}
