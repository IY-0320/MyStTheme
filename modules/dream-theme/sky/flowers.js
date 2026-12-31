// The new sky corridor: wild flowers in a row, for a screen where nothing was found.
// Drawn in the text colour; the leaves are filled with the paper colour so stems do not show through.

const f1 = (n) => +n.toFixed(1);
const deg = (r) => (r * 180) / Math.PI;
const rad = (a) => (a * Math.PI) / 180;
const LINE = 'fill="none" stroke="currentColor"';
const LEAF = 'fill="var(--sk-paper)" stroke="currentColor"';

const leaf = (x, y, a, L, W) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})"><path d="M0 0C${f1(L * 0.28)} ${-W} ${f1(L * 0.7)} ${f1(-W * 0.8)} ${L} 0C${f1(L * 0.66)} ${f1(W * 0.7)} ${f1(L * 0.3)} ${W} 0 0Z" ${LEAF}/><path d="M0 0Q${f1(L * 0.45)} ${f1(-W * 0.18)} ${f1(L * 0.8)} 0" ${LINE} stroke-width=".7"/></g>`;

/** A bent twig from A over B to C with n leaves; `berry` makes every third one a berry. */
export function twig(A, B, C, n, L, W, berry, full = false) {
    const one = full ? (...a) => leaf(...a).replace(LEAF, 'fill="currentColor"').replace(/<path d="M0 0Q[^>]*>/, '') : leaf;
    const at = (t) => [0, 1].map((i) => (1 - t) ** 2 * A[i] + 2 * t * (1 - t) * B[i] + t * t * C[i]);
    const turn = (t) => deg(Math.atan2(2 * (1 - t) * (B[1] - A[1]) + 2 * t * (C[1] - B[1]), 2 * (1 - t) * (B[0] - A[0]) + 2 * t * (C[0] - B[0])));
    let out = `<path d="M${A}Q${B} ${C}" ${LINE}/>`;
    for (let i = 0; i < n; i++) {
        const t = 0.2 + (0.74 * i) / n;
        const [x, y] = at(t);
        const side = i % 2 ? 1 : -1;
        const k = 0.72 + 0.5 * Math.sin(Math.PI * (t * 0.8 + 0.1)) - 0.25 * t;
        if (berry && i % 3 === 2) {
            const a = rad(turn(t) + side * 48);
            const p = [x + Math.cos(a) * L * 0.62, y + Math.sin(a) * L * 0.62].map(f1);
            out += `<path d="M${f1(x)} ${f1(y)}L${p}" ${LINE} stroke-width=".8"/><circle cx="${p[0]}" cy="${p[1]}" r="2.6" ${LEAF}/>`;
        } else out += one(x, y, turn(t) + side * 44, f1(L * k), f1(W * k));
    }
    return out + one(...C, turn(1), f1(L * 0.85), f1(W * 0.8));
}

/** One flower of height h on x, its head leaning b to the side. */
const flower = (x, h, b) => `<path d="M${x} 150Q${x + b * 0.3} ${150 - h * 0.5} ${x + b} ${150 - h}" ${LINE}/>`
    + [-34, 0, 34].map((a) => leaf(x + b, 150 - h, -90 + a + b * 0.3, 17, 4.5)).join('')
    + leaf(x + b * 0.2, 150 - h * 0.36, -150, 17, 4) + leaf(x + b * 0.45, 150 - h * 0.6, -28, 17, 4);

/** @returns {string} the drawing as SVG text (320 x 156, narrower where there is less room) */
export const flowers = () => `<svg class="mst-sk-flowers" viewBox="0 0 320 156" width="320" height="156" style="max-width:100%;height:auto" aria-hidden="true">${twig([96, 150], [88, 90], [112, 34], 9, 27, 5.5, false)}${twig([214, 150], [226, 104], [206, 58], 7, 24, 5, true)}${flower(152, 126, 12)}${flower(174, 62, -4)}${flower(66, 70, -14)}${flower(258, 92, 14)}${leaf(128, 150, -112, 40, 7)}${leaf(236, 150, -60, 34, 7)}${leaf(44, 150, -120, 28, 6)}<path d="M2 150H318" ${LINE} stroke-width="1.3"/></svg>`;
