// The new sky corridor's line drawings (name plate, moon orbit, scene dividers), as SVG text.
// They are drawn in the chosen colours and handed to the CSS as custom properties, so only the
// ones in use exist. Shapes come from the approved mockups (design/sky-redesign).

const f1 = (n) => +n.toFixed(1);
const rad = (a) => (a * Math.PI) / 180;

/** A four-pointed star. */
export const star = (x, y, r, attrs) => `<path d="M${x} ${f1(y - r)}Q${f1(x + r * 0.14)} ${f1(y - r * 0.14)} ${f1(x + r)} ${y}Q${f1(x + r * 0.14)} ${f1(y + r * 0.14)} ${x} ${f1(y + r)}Q${f1(x - r * 0.14)} ${f1(y + r * 0.14)} ${f1(x - r)} ${y}Q${f1(x - r * 0.14)} ${f1(y - r * 0.14)} ${x} ${f1(y - r)}Z" ${attrs}/>`;

export const svgUrl = (w, h, inner, extra = '') => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${extra}>${inner}</svg>`)}")`;

/** The notched plate with a second line inside, as a 60x60 picture for border-image (slice 20). */
export function plate(fill, line) {
    const r = 12;
    const o = (i) => `M${r + i} ${i}H${60 - r - i}A${r} ${r} 0 0 0 ${60 - i} ${r + i}V${60 - r - i}A${r} ${r} 0 0 0 ${60 - r - i} ${60 - i}H${r + i}A${r} ${r} 0 0 0 ${i} ${60 - r - i}V${r + i}A${r} ${r} 0 0 0 ${r + i} ${i}Z`;
    return svgUrl(60, 60, `<path d="${o(1)}" fill="${fill}" stroke="${line}"/><path d="${o(5)}" fill="none" stroke="${line}" stroke-width=".8"/>`);
}

/** The moon's path over the reasoning box, and the line that closes it when it is open. */
export const orbitTop = (c) => svgUrl(390, 56, `<path d="M-8 44C84 6 270 2 398 36" fill="none" stroke="${c}" stroke-width="1.3" vector-effect="non-scaling-stroke"/>${star(318, 18, 9, `fill="${c}"`)}${star(338, 27, 5, `fill="${c}"`)}`, 'preserveAspectRatio="none"');
export const orbitEnd = (c) => svgUrl(390, 34, `<path d="M-8 6C120 34 300 32 398 2" fill="none" stroke="${c}" stroke-width="1.3" vector-effect="non-scaling-stroke"/>${star(76, 20, 8, `fill="${c}"`)}`, 'preserveAspectRatio="none"');
export const nightStars = () => svgUrl(50, 52, star(10, 17, 5, 'fill="#fff"') + star(23, 36, 3.5, 'fill="#fff"') + star(40, 13, 3.5, 'fill="#fff"'));

/** The star at the start of a notice. */
export const mark = (c) => svgUrl(24, 24, star(12, 12, 11, `fill="${c}"`));

/* ---------- scene dividers (300 x 48) ---------- */

const C = '#000'; // used as a mask: the colour comes from the CSS
const S = `fill="none" stroke="${C}"`;
const F = `fill="${C}"`;
const dot = (x, y, r) => `<circle cx="${f1(x)}" cy="${y}" r="${f1(r)}" ${F}/>`;
const taper = (x1, x2, y, h) => `<path ${F} d="M${x1} ${y}L${x2} ${y - h / 2}V${y + h / 2}Z"/>`;
const ray = (x, y, a, r1, r2, w) => {
    const c = Math.cos(rad(a));
    const s = Math.sin(rad(a));
    return `<path ${F} d="M${f1(x + c * r1 - s * w)} ${f1(y + s * r1 + c * w)}L${f1(x + c * r2)} ${f1(y + s * r2)}L${f1(x + c * r1 + s * w)} ${f1(y + s * r1 - c * w)}Z"/>`;
};
const burst = (x, y, n, r1, r2, r3, w) => Array.from({ length: n }, (_, i) => ray(x, y, (i * 360) / n - 90, r1, i % 2 ? r3 : r2, w)).join('');
const crescent = (x, y, r, turn = 0) => `<path ${F} transform="translate(${x} ${y}) rotate(${turn})" d="M${f1(-r * 0.62)} ${f1(-r * 0.79)}A${r} ${r} 0 1 0 ${f1(r * 0.62)} ${f1(-r * 0.79)}A${f1(r * 0.82)} ${f1(r * 0.82)} 0 1 1 ${f1(-r * 0.62)} ${f1(-r * 0.79)}Z"/>`;
const mirror = (h) => `${h}<g transform="matrix(-1 0 0 1 300 0)">${h}</g>`;
const leaf = (x, y, a, L, W) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})"><path d="M0 0C${f1(L * 0.28)} ${-W} ${f1(L * 0.7)} ${f1(-W * 0.8)} ${L} 0C${f1(L * 0.66)} ${f1(W * 0.7)} ${f1(L * 0.3)} ${W} 0 0Z" ${S}/><path d="M0 0Q${f1(L * 0.45)} ${f1(-W * 0.18)} ${f1(L * 0.8)} 0" ${S} stroke-width=".7"/></g>`;
const wave = (x1, x2, y, h) => {
    let d = `M${x1} ${y}`;
    for (let x = x1; x <= x2; x += 1) d += `L${x} ${f1(y + Math.sin((x - x1) * 0.5) * h * (0.12 + (0.88 * (x - x1)) / (x2 - x1)))}`;
    return `<path d="${d}" ${S} stroke-width="1.3"/>`;
};

const BREAKS = {
    star: () => mirror(`<path d="M14 24H121" ${S}/>${star(130, 24, 4, F)}`) + star(150, 24, 11, F),
    dots: () => mirror([20, 34, 48, 62, 76, 90, 104, 119].map((x, i) => dot(x, 24, 1.4 + i * 0.42)).join('')) + burst(150, 24, 8, 2, 19, 11, 2.6) + dot(150, 24, 3.2),
    moon: () => mirror(taper(8, 72, 24, 2.2) + dot(77, 24, 1.7) + dot(84, 24, 3) + dot(91, 24, 1.7) + `<path d="M97 24H108M119 24H132" ${S} stroke-dasharray="3 2.5"/>` + star(113, 24, 4, F))
        + crescent(150, 20, 12) + star(150, 15, 4.5, F)
        + [30, 60, 90, 120, 150].map((a, i) => `<path d="M${f1(150 + Math.cos(rad(a)) * 16)} ${f1(20 + Math.sin(rad(a)) * 16)}L${f1(150 + Math.cos(rad(a)) * (i % 2 ? 25 : 29))} ${f1(20 + Math.sin(rad(a)) * (i % 2 ? 25 : 29))}" ${S} stroke-width="1.7" stroke-dasharray="3 2"/>`).join(''),
    wave: () => mirror(wave(8, 121, 24, 8) + dot(121, 24, 3)) + dot(150, 24, 5.5) + burst(150, 24, 16, 8, 19, 14, 1.5),
    phase: () => mirror([12, 22, 32, 42, 52, 62].map((x, i) => dot(x, 24, 1.2 + i * 0.35)).join('') + crescent(80, 24, 7, -90) + star(97, 24, 5, F) + crescent(115, 24, 10, -90)) + dot(150, 24, 9) + burst(150, 24, 24, 11, 17, 14, 0.9),
    ray: () => mirror(taper(6, 142, 24, 2.4)) + burst(150, 24, 16, 2, 20, 12, 2),
    knot: () => mirror(`${crescent(16, 24, 11, 90)}<path d="M27 24H112" ${S} stroke-width="1.4"/>`) + `<path d="M112 24C117 15 123 15 128 24S141 35 150 35S167 33 172 24S183 15 188 24M112 24C117 33 123 33 128 24S141 13 150 13S167 15 172 24S183 33 188 24" ${S} stroke-width="1.4"/>`,
    compass: () => mirror(`<path d="M22 32C4 34 6 14 20 16C44 18 56 32 84 31C108 30 112 14 102 13C95 13 92 20 97 22C101 23 103 18 99 18M102 13C115 10 116 24 126 24" ${S} stroke-width="1.3"/>`) + burst(150, 24, 8, 3, 21, 13, 3.4),
    vine: () => mirror(`<path d="M150 20C126 18 112 22 94 27S50 20 34 20" ${S} stroke-width="1.2"/>${leaf(34, 20, 176, 26, 5)}${leaf(62, 25.4, 132, 20, 5)}${leaf(92, 27, 128, 20, 5)}${leaf(150, 20, 212, 20, 5)}${leaf(150, 20, 140, 24, 6)}`),
    fall: () => `<g ${S} stroke-width="1.3"><path d="M64 12H262M16 24H208M42 36H232"/></g>${star(60, 12, 8, F)}${star(12, 24, 8, F)}${star(38, 36, 8, F)}`,
};

export const sceneBreak = (kind) => svgUrl(300, 48, (BREAKS[kind] ?? BREAKS.star)());

/* ---------- small line icons (24 x 24, stroke follows the text colour) ---------- */

const ICONS = {
    home: '<path d="M4 11l8-7 8 7v9h-5.5v-6h-5v6H4Z"/>',
    book: '<path d="M5 4h4v16H5ZM9 4h4v16H9ZM14 5l3.8-.8L21 19.6l-3.8.8Z"/>',
    bolt: '<path d="M13 3L6 13.500h5L10 21l7.500-11H12Z"/>',
    again: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4h-4"/>',
    list: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="1.700" fill="currentColor"/><circle cx="15" cy="12" r="1.700" fill="currentColor"/><circle cx="8" cy="17" r="1.700" fill="currentColor"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M18.400 5.600l-2.200 2.200M7.800 16.200l-2.200 2.200"/>',
    me: '<circle cx="12" cy="8.500" r="4"/><path d="M4.500 20.500c.600-4.500 3.600-6.500 7.500-6.500s6.900 2 7.500 6.500"/>',
    star: '<path d="M12 3Q13 11 21 12Q13 13 12 21Q11 13 3 12Q11 11 12 3Z"/>',
    menu: '<path d="M5 8h14M5 12h14M5 16h9"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
};
export const icon = (name, size = 22) => `<svg class="mst-sk-i" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICONS[name]}</svg>`;

// The large opening illustration in the melt layout.
export const meltOrbit = (c) => svgUrl(390, 452,
    `<path d="M240 -6C266 66 318 98 396 114M-6 352C90 338 200 356 396 452" stroke="${c}" stroke-width="1.8" fill="none"/>`
    + [[302, 70, 24], [334, 93, 14], [96, 348, 20], [124, 362, 11]].map(([x, y, r]) => star(x, y, r, `fill="${c}"`)).join(''));
