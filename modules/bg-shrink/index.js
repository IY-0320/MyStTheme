// Background image, smaller.
//
// SillyTavern draws the chat background as a CSS background-image on #bg1.
// Backgrounds are often 4K PNGs: decoding them costs a lot of memory on phones
// and tablets, and every repaint of the page has to composite them.
//
// When #bg1 gets an image that is much larger than the screen, this module
// draws a copy at screen size (times the pixel ratio, capped) and shows that
// copy instead. The original file on the server is never touched.
// - Animated formats (gif, webp, apng) and videos are left alone.
// - The copy is WebP where the browser can make it, JPEG otherwise
//   (iOS Safari cannot encode WebP), PNG if the image has transparency.
// - The original value is kept and put back when the module is switched off
//   or when SillyTavern sets a new background.

const MAX_DPR = 2;
const MIN_GAIN = 1.5; // only shrink when the image has at least 1.5x the pixels needed
const CACHE_SIZE = 4;

/** @type {null | { ctx: any, bg: HTMLElement, original: string, shown: string, job: number }} */
let s = null;
/** url+size -> blob url */
const cache = new Map();

function cssUrl(value) {
    const m = /^url\(\s*(['"]?)(.*?)\1\s*\)$/.exec(String(value || '').trim());
    return m ? m[2] : null;
}

function skippable(url) {
    if (!url || url.startsWith('blob:') || url.startsWith('data:')) return true;
    return /\.(gif|webp|apng|avif|mp4|webm|svg)(?:[?#]|$)/i.test(url);
}

function targetSize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const w = Math.max(window.screen?.width || 0, window.innerWidth);
    const h = Math.max(window.screen?.height || 0, window.innerHeight);
    // The screen may rotate: size for the long side in both directions.
    const side = Math.ceil(Math.max(w, h) * dpr);
    return { w: side, h: side };
}

function loadImage(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`could not load ${url}`));
        img.src = url;
    });
}

function toBlob(canvas, type, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

function hasAlpha(ctx2d, w, h) {
    // Sample a small grid; enough to tell photos from cut-outs.
    const step = Math.max(1, Math.floor(Math.min(w, h) / 24));
    const data = ctx2d.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
            if (data[(y * w + x) * 4 + 3] < 250) return true;
        }
    }
    return false;
}

async function shrink(url) {
    const target = targetSize();
    const key = `${url}|${target.w}`;
    if (cache.has(key)) return cache.get(key);

    const img = await loadImage(url);
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    // Fit so the image still covers target x target (background-size: cover on any rotation).
    const scale = Math.max(target.w / iw, target.h / ih);
    if (!iw || !ih || scale * scale * MIN_GAIN > 1) return null; // not big enough to be worth it

    const w = Math.round(iw * scale);
    const h = Math.round(ih * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c2d = canvas.getContext('2d', { willReadFrequently: true });
    c2d.imageSmoothingEnabled = true;
    c2d.imageSmoothingQuality = 'high';
    c2d.drawImage(img, 0, 0, w, h);

    let blob = null;
    if (hasAlpha(c2d, w, h)) {
        blob = await toBlob(canvas, 'image/webp', 0.9);
        if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/png');
    } else {
        blob = await toBlob(canvas, 'image/webp', 0.85);
        if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.88);
    }
    canvas.width = canvas.height = 0; // free the canvas memory right away (Safari keeps it otherwise)
    if (!blob) return null;

    const out = URL.createObjectURL(blob);
    cache.set(key, out);
    while (cache.size > CACHE_SIZE) {
        const [oldKey, oldUrl] = cache.entries().next().value;
        cache.delete(oldKey);
        if (!s || s.shown !== `url("${oldUrl}")`) URL.revokeObjectURL(oldUrl);
    }
    s?.ctx.log.info(`background ${iw}x${ih} → ${w}x${h}, ${Math.round(blob.size / 1024)} KB ${blob.type}`);
    return out;
}

/** The dream theme draws its own sky over the picture (unless told to show SillyTavern's). */
const covered = () => {
    const c = document.documentElement.classList;
    return c.contains('mst-dream') && !c.contains('mst-dream-stbg');
};

async function handle() {
    if (!s) return;
    const current = s.bg.style.backgroundImage;
    if (current === s.shown) return; // our own write
    // SillyTavern changed the background: forget the old one.
    s.original = current;
    s.shown = '';
    if (covered()) return;
    const url = cssUrl(current);
    if (skippable(url)) return;

    const job = ++s.job;
    try {
        const small = await shrink(url);
        if (!s || job !== s.job || s.bg.style.backgroundImage !== current || !small) return;
        s.shown = `url("${small}")`;
        s.bg.style.backgroundImage = s.shown;
        s.shown = s.bg.style.backgroundImage; // keep the browser's normalised spelling
    } catch (err) {
        s?.ctx.log.warn(`background left as is: ${err.message}`);
    }
}

function restore() {
    if (!s) return;
    if (s.shown && s.bg.style.backgroundImage === s.shown) s.bg.style.backgroundImage = s.original;
    s.shown = '';
}

export async function enable(ctx) {
    const bg = document.getElementById('bg1');
    if (!bg) throw new Error('#bg1 not found');
    s = { ctx, bg, original: bg.style.backgroundImage, shown: '', job: 0 };
    ctx.observe(bg, () => handle(), { attributes: true, attributeFilter: ['style'] });
    let was = covered();
    ctx.observe(document.documentElement, () => {
        if (covered() === was) return;
        was = !was;
        if (!was) handle();
    }, { attributes: true, attributeFilter: ['class'] });
    handle();
}

export async function disable() {
    restore();
    s = null;
    for (const url of cache.values()) URL.revokeObjectURL(url);
    cache.clear();
}
