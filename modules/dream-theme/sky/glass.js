// Frosted glass without backdrop-filter (that repaints on every scroll and heats a phone).
//
// The theme's background picture is drawn once into a tiny canvas, blurred by shrinking it and stretching
// it again, and handed to the CSS as --sk-glass (use it with background-size: 100vw var(--mst-app-h) and a
// position that matches the box, or simply `cover`). One small picture per colour set and time of day.

let made = '';

export async function makeGlass(ctx) {
    const root = document.documentElement;
    const src = getComputedStyle(root).getPropertyValue('--sk-bg').match(/url\("(.*?)"\)/)?.[1];
    if (!src) return;
    if (src === made && root.style.getPropertyValue('--sk-glass')) return;
    try {
        const img = new Image();
        img.src = src;
        await img.decode();
        const w = 98;
        const h = 200;
        const small = document.createElement('canvas');
        small.width = 13;
        small.height = 26;
        const s = small.getContext('2d');
        const k = Math.max(13 / img.width, 26 / img.height);
        s.imageSmoothingQuality = 'high';
        s.drawImage(img, (13 - img.width * k) / 2, (26 - img.height * k) / 2, img.width * k, img.height * k);
        const big = document.createElement('canvas');
        big.width = w;
        big.height = h;
        const b = big.getContext('2d');
        b.imageSmoothingQuality = 'high';
        b.drawImage(small, 0, 0, w, h);
        root.style.setProperty('--sk-glass', `url("${big.toDataURL('image/png')}")`);
        made = src;
    } catch (err) {
        ctx.log.error('Glass background failed', err);
    }
}

export function clearGlass() {
    made = '';
    document.documentElement.style.removeProperty('--sk-glass');
}
