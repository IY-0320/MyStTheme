// Pause animations of status cards (iframes inside messages) that are off screen.
//
// Cards drawn by Tavern Helper / regex scripts are same-origin iframes. Off
// screen they keep repainting endless CSS animations, which costs CPU on a
// phone even when nothing is happening. When an iframe leaves the screen (with
// half a screen of margin), its document gets a style that pauses all CSS
// animations, and playing media are paused. Coming back undoes both, so the
// animation continues where it stopped. Cross-origin iframes cannot be touched
// and are left alone. A card that reloads loses the style, so it is re-applied
// on 'load'.

const STYLE_ID = 'mst-frame-pause';
const PAUSE_CSS = '*, *::before, *::after { animation-play-state: paused !important; }';

/** @type {null | { io: IntersectionObserver, frames: Set<HTMLIFrameElement>, paused: WeakMap<HTMLIFrameElement, HTMLMediaElement[]>, onLoad: (e: Event) => void }} */
let s = null;

function docOf(frame) {
    try {
        return frame.contentDocument;
    } catch {
        return null; // cross-origin
    }
}

function pause(frame) {
    const doc = docOf(frame);
    if (!doc?.head) return;
    if (!doc.getElementById(STYLE_ID)) {
        const style = doc.createElement('style');
        style.id = STYLE_ID;
        style.textContent = PAUSE_CSS;
        doc.head.appendChild(style);
    }
    const media = Array.from(doc.querySelectorAll('video, audio')).filter((m) => !m.paused);
    for (const m of media) m.pause();
    s.paused.set(frame, media);
}

function resume(frame) {
    const doc = docOf(frame);
    doc?.getElementById(STYLE_ID)?.remove();
    for (const m of s.paused.get(frame) ?? []) {
        m.play().catch(() => { /* autoplay rules may refuse; leave it paused */ });
    }
    s.paused.delete(frame);
}

function track(frame) {
    if (s.frames.has(frame)) return;
    s.frames.add(frame);
    s.io.observe(frame);
    frame.addEventListener('load', s.onLoad);
}

function untrack(frame) {
    if (!s.frames.has(frame)) return;
    s.frames.delete(frame);
    s.io.unobserve(frame);
    frame.removeEventListener('load', s.onLoad);
}

function scan(node, fn) {
    if (!(node instanceof Element)) return;
    if (node.tagName === 'IFRAME') fn(node);
    else if (node.firstElementChild) node.querySelectorAll('iframe').forEach(fn);
}

export async function enable(ctx) {
    const chat = document.getElementById('chat');
    if (!chat) throw new Error('#chat not found');

    s = {
        frames: new Set(),
        paused: new WeakMap(),
        io: new IntersectionObserver((entries) => {
            for (const e of entries) {
                const frame = /** @type {HTMLIFrameElement} */ (e.target);
                if (e.isIntersecting) resume(frame);
                else pause(frame);
            }
        }, { root: chat, rootMargin: '50% 0px 50% 0px' }),
        onLoad: (e) => {
            // A reloaded card lost our style: let the observer decide again.
            const frame = /** @type {HTMLIFrameElement} */ (e.currentTarget);
            s?.io.unobserve(frame);
            s?.io.observe(frame);
        },
    };

    ctx.observe(chat, (records) => {
        if (!s) return;
        for (const r of records) {
            r.addedNodes.forEach((n) => scan(n, track));
            r.removedNodes.forEach((n) => scan(n, untrack));
        }
    }, { childList: true, subtree: true });

    chat.querySelectorAll('iframe').forEach(track);
}

export async function disable() {
    if (!s) return;
    for (const frame of [...s.frames]) {
        resume(frame);
        untrack(frame);
    }
    s.io.disconnect();
    s = null;
}
