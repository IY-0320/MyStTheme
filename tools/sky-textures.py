"""Makes the pictures of the sky corridor redesign (modules/dream-theme/sky/img) from noise.

Nothing here comes from a photo: the repository is public, so the person's reference pictures
stay in the private design repository and these textures are computed to have the same feel.
Colours come from design/sky-redesign/pal.json. Same seed, same pictures.
Usage: python3 tools/sky-textures.py
"""
import json
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'modules/dream-theme/sky/img')
PAL = json.load(open(os.path.join(ROOT, 'design/sky-redesign/pal.json')))
ROSE = {'dawn': '#F0B9C4', 'film': '#F3C6A8', 'mist': '#A9D3DC'}   # the light that tints the day water
rng = np.random.default_rng(61)


def smooth(t):
    return t * t * (3 - 2 * t)


def value_noise(x, y, seed):
    """Smooth value noise at any coordinates, 0..1."""
    g = np.random.default_rng(seed).random((256, 256))
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = smooth(x - x0), smooth(y - y0)
    at = lambda i, j: g[j & 255, i & 255]
    top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
    low = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx
    return top * (1 - fy) + low * fy


def fbm(x, y, seed, octaves=5, gain=.5):
    total, amp, size = 0, 1, 0
    for o in range(octaves):
        total = total + amp * value_noise(x * 2 ** o + o * 17.3, y * 2 ** o + o * 9.1, seed + o)
        size += amp
        amp *= gain
    return total / size


def stretch(a, lo=1, hi=99):
    p, q = np.percentile(a, [lo, hi])
    return np.clip((a - p) / (q - p), 0, 1)


def rgb(c):
    return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)


def ramp(a, lo, hi):
    return Image.fromarray(np.uint8(rgb(lo) + (rgb(hi) - rgb(lo)) * a[..., None]))


def save(im, name, q):
    im.save(os.path.join(OUT, name + '.webp'), quality=q, method=6)


def dust(w=500, h=1026):
    """Drifting star dust: soft bent clouds, thin streaks and grains that gather where it is bright."""
    y, x = np.mgrid[0:h, 0:w] / 150
    wx, wy = fbm(x * .8, y * .8, 11, 4), fbm(x * .8 + 5, y * .8 + 3, 23, 4)
    cloud = stretch(fbm(x * .7 + 2.6 * wx, y * .95 + 2.2 * wy, 37, 6, .52))
    vein = 1 - np.abs(2 * fbm(x * .55 + 2.1 * wy, y * .8 + 2.4 * wx, 53, 3) - 1)
    streak = np.clip((stretch(vein) - .9) / .1, 0, 1) * cloud
    grain = rng.random((h, w))
    fine = (grain > .97 - .22 * cloud ** 2.2) * (.35 + .65 * rng.random((h, w)))
    big = np.asarray(Image.fromarray(np.uint8(255 * (rng.random((h, w)) > .9985 - .002 * cloud))).filter(ImageFilter.GaussianBlur(.8)), float) / 255
    base = .08 + .6 * cloud ** 1.35 + .2 * streak + .3 * fine * (.25 + cloud) + 1.5 * big + .05 * (grain - .5)
    return np.clip(base, 0, 1)


def cells(x, y, seed):
    """Distance to the border between the two nearest scattered points: 0 on a border."""
    r = np.random.default_rng(seed)
    jx, jy = r.random((64, 64)), r.random((64, 64))
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    d1, d2 = np.full(x.shape, 9.), np.full(x.shape, 9.)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            cx, cy = x0 + i, y0 + j
            d = np.hypot(cx + jx[cy & 63, cx & 63] - x, cy + jy[cy & 63, cx & 63] - y)
            d2 = np.where(d < d1, d1, np.minimum(d2, d))
            d1 = np.minimum(d1, d)
    return d2 - d1


def water(w=600, h=467):
    """Light on shallow water: thin bright lines, smaller towards the top (further away)."""
    v, u = np.mgrid[0:h, 0:w] / h
    far = 1.75 - 1.0 * v                                  # smaller towards the top
    x, y = (u - .64) * far * 3.2 + 9, 6.2 * (v - .29 * v * v) * 1.5 + 4
    wx, wy = fbm(x * .7, y * .7, 71, 5) - .5, fbm(x * .7 + 7, y * .7 + 2, 83, 5) - .5
    a = cells(x + 2.1 * wx, y + 1.9 * wy, 97)
    b = cells(x * 1.9 + 2.6 * wy, y * 1.9 + 2.4 * wx, 131)
    glow = stretch(fbm(x * .5 + wx, y * .6 + wy, 151, 4))
    lines = np.exp(-(a * 11)) * (.35 + .65 * glow) + .45 * np.exp(-(b * 9)) * glow
    return np.clip(.24 + .36 * glow + .55 * lines + .03 * (rng.random((h, w)) - .5), 0, 1)


def mix(im, colour, a):
    return Image.blend(im, Image.new('RGB', im.size, tuple(int(c) for c in rgb(colour))), a)


def moon(s=208):
    y, x = np.mgrid[0:s, 0:s] / (s / 2) - 1
    r2 = x * x + y * y
    z = np.sqrt(np.clip(1 - r2, 0, 1))
    px, py = x / (z + .55) * 1.6 + 5, y / (z + .55) * 1.6 + 5
    q = .9 * (fbm(px * 1.4, py * 1.4, 5, 4) - .5)
    dark = np.zeros((s, s))                               # the dark plains: soft blots at places of our own
    for a, b, rr, k in ((-.42, -.34, .36, 1), (-.62, .02, .27, .85), (.02, -.5, .25, .95), (.3, -.36, .27, 1), (.5, -.1, .2, .85),
                        (.66, -.42, .13, .8), (-.3, .1, .22, .7), (-.24, .5, .2, .8), (-.5, .42, .14, .6), (.24, .02, .14, .5)):
        d = np.hypot(x - a + .5 * q, y - b - .4 * q) / rr
        dark = np.maximum(dark, k * smooth(np.clip(1.5 - 1.25 * d + 1.3 * (fbm(px * 3, py * 3, 229, 5, .6) - .5), 0, 1)))
    light = .95 - .31 * dark + .2 * (fbm(px * 5, py * 5, 223, 5, .6) - .5)
    for _ in range(26):                                   # a few young craters: a soft bright spot
        a, b = rng.uniform(-.8, .8, 2)
        light = light + .1 * np.exp(-(np.hypot(x - a, y - b) / rng.uniform(.015, .04)) ** 2)
    light = light * (.86 + .14 * z)
    tint = np.stack([light * 246 - 14 * dark, light * 244 - 10 * dark, light * 246 + 6 * dark], -1)
    alpha = np.clip((1 - np.sqrt(r2)) * s / 2, 0, 1) * 255
    return Image.fromarray(np.uint8(np.clip(np.dstack([tint, alpha]), 0, 255)), 'RGBA')


def polaroid(w=480, h=588):
    """An old instant photo: worn white border, a see-through window where the picture sits."""
    y, x = np.mgrid[0:h, 0:w] / 90
    stain = stretch(fbm(x, y, 307, 6, .6))
    edge = np.minimum.reduce([x, y, (w / 90 - x), (h / 90 - y)])
    shade = 1 - .055 * stain ** 2 - .09 * np.exp(-edge * 9) * (.4 + stain) + .02 * (rng.random((h, w)) - .5)
    paper = np.stack([shade * 250, shade * 249, shade * 243 - 5 * stain], -1)
    alpha = np.full((h, w), 255.)
    x0, y0, x1, y1 = round(w * .058), round(h * .06), round(w * .945), round(h * .808)
    alpha[y0:y1, x0:x1] = 0
    im = Image.fromarray(np.uint8(np.clip(np.dstack([paper, alpha]), 0, 255)), 'RGBA')
    d = ImageDraw.Draw(im)
    d.rectangle([x0 - 1, y0 - 1, x1, y1], outline=(120, 118, 122, 120))
    return im


def tape(w=230, h=88):
    s = 3
    m = Image.new('L', (w * s, h * s), 0)
    left = [(x, y) for y in range(6, h - 5, 5) for x in (4 + (y // 5 % 2) * 4,)]
    right = [(w - 5 - (y // 5 % 2) * 4, y - 1) for y in range(h - 6, 5, -5)]
    ImageDraw.Draw(m).polygon([(a * s, b * s) for a, b in left + right], fill=255)
    m = np.asarray(m.resize((w, h), Image.LANCZOS), float) / 255
    y, x = np.mgrid[0:h, 0:w] / 40
    fold = 1 - np.abs(2 * fbm(x * .6 + .5 * y, y * .35, 401, 3) - 1)
    tone = 232 + 20 * stretch(fold) ** 5 + 8 * (fbm(x * 3, y * 3, 409, 3) - .5)
    a = m * (150 + 60 * stretch(fold) ** 4)
    return Image.fromarray(np.uint8(np.clip(np.dstack([tone, tone, tone - 3, a]), 0, 255)), 'RGBA')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    d, s = dust(), water()
    for k, p in PAL.items():
        save(ramp(d, p['day']['lo'], p['day']['hi']), k + '-day', 70)
        save(ramp(d, p['night']['lo'], p['night']['hi']), k + '-night', 72)
        save(mix(mix(ramp(np.clip(s * 1.25 + .12, 0, 1), p['s'][0], p['s'][1]), ROSE[k], .16), p['day']['hi'], .2), k + '-sea', 66)
        save(ramp(s ** 1.15, p['night']['lo'], p['s'][3]), k + '-sea-night', 66)
    save(moon(), 'moon', 86)
    save(polaroid(), 'polaroid', 80)
    save(tape(), 'tape', 80)
    print(sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024, 'KB')
