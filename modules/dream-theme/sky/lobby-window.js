// The new sky corridor's start screen: the white arched window with its two wings open, drawn as SVG (354 x 435).
//
// Only the right place for the picture is left open (HOLE, in the same units). The colours are the names
// --w0 (lightest) to --w5 (shade), --w4 for lines from lobby.css, mixed from the chosen paper, so it suits every colour set.

const n = (v) => +v.toFixed(1);

/** The opening behind the wings: x, y, width, height. */
export const HOLE = [57, 22, 240, 378];

// One wing, seen from the side: the free edge (x 3) is nearer to us, the hinge (x 55.5) farther away.
const FREE = 3;
const HINGE = 55.5;
const HORIZON = 175;
/** Height of a level line at x: lines run together toward the hinge. */
const level = (y, x) => y + (HORIZON - y) * 0.09 * ((x - FREE) / (HINGE - FREE));
/** The wing's own quarter arch, `inset` inside its edge. */
const arch = (x, inset = 0) => 130 - (127 - inset * 1.7) * Math.sqrt(Math.max(0, 1 - ((x - 17) / (38.5 - inset * 0.55)) ** 2));

const line = (from, to, fn, steps = 14) => Array.from({ length: steps + 1 }, (_, i) => {
    const x = from + ((to - from) * i) / steps;
    return `${n(x)} ${n(fn(x))}`;
}).join('L');

/** One pane between two uprights; `top` null means it ends in the arch. `g` moves every side inward. */
function pane([x1, x2], top, bottom, g = 0) {
    const a = x1 + g;
    const b = x2 - g;
    const upper = top === null ? line(a, b, (x) => arch(x, 6 + g)) : line(a, b, (x) => level(top + g, x), 1);
    return `M${upper}L${line(b, a, (x) => level(bottom - g, x), 1)}Z`;
}

const PANES = [[20.5, 34], [38.2, 50]].flatMap((x) => [[x, null, 142], [x, 150, 271], [x, 279, 408]]);

function wing() {
    const body = `M${FREE} 5L7 3H17L${line(17, HINGE, (x) => arch(x))}L${HINGE} ${n(level(431, HINGE))}L${FREE} 431Z`;
    const holes = PANES.map((p) => pane(...p)).join('');
    const bevel = PANES.map((p) => `<path d="${pane(...p, -1.7)}" stroke="var(--w3)" stroke-width=".7"/><path d="${pane(...p, -0.7)}" stroke="var(--w0)" stroke-width=".8"/><path d="${pane(...p, 0.2)}" stroke="var(--w4)" stroke-width=".7"/>`).join('');
    const glass = PANES.map((p, i) => {
        const [[x1, x2], top, bottom] = p;
        const y = top ?? 62;
        const mid = y + (bottom - y) * (i % 3 === 1 ? 0.3 : 0.45);
        return `<path d="${pane(...p)}" fill="url(#mst-sk-glassy)"/><path d="M${n(x1 + 1)} ${n(mid + 20)}L${n(x2 - 1)} ${n(mid - 8)}V${n(mid + 6)}L${n(x1 + 1)} ${n(mid + 34)}Z" fill="#fff" opacity=".3"/>`;
    }).join('');
    const under = (x) => level(431, x);
    return `${glass}<path d="${body}${holes}" fill="url(#mst-sk-wood)" fill-rule="evenodd"/><path d="${body}${holes}" fill="url(#mst-sk-wane)" fill-rule="evenodd"/>
        <path d="M${FREE} 5L6.4 4V${n(under(6.4))}L${FREE} 431Z" fill="var(--w3)" opacity=".55"/>
        <path d="M6.6 4V${n(under(6.6))}" stroke="var(--w0)" stroke-width=".9"/>
        <path d="M${line(18, 54, (x) => arch(x, 2.2))}" stroke="var(--w3)" stroke-width=".7"/>
        <path d="M${line(18, 53, (x) => arch(x, 3.4))}" stroke="var(--w0)" stroke-width=".8"/>
        ${bevel}
        <path d="M8 ${n(under(8) - 8)}L54 ${n(under(54) - 8)}" stroke="var(--w3)" stroke-width=".6"/><path d="M8 ${n(under(8) - 7)}L54 ${n(under(54) - 7)}" stroke="var(--w0)" stroke-width=".8"/>
        <path d="M${HINGE} 130V${n(under(HINGE))}" stroke="var(--w4)" stroke-width="1.2" opacity=".8"/>
        <path d="M${n(HINGE - 1.4)} 128V${n(under(HINGE - 1.4))}" stroke="var(--w3)" stroke-width="1.6" opacity=".6"/>
        <path d="${body}" stroke="var(--w4)" stroke-width=".7" opacity=".75"/>
        <path d="M14 7.4h4.6v3H14Z" fill="var(--w4)"/>
        <g stroke-linecap="round"><path d="M12 213h4.4v5H12ZM12 243h4.4v5H12Z" fill="var(--w4)" stroke="var(--w4)" stroke-width=".6"/>
        <path d="M14.6 215.500C24.5 217 24.5 244 14.6 245.5" stroke="var(--w4)" stroke-width="2.6"/><path d="M15.3 215C23.8 217.5 23.8 243 15.3 245" stroke="var(--w1)" stroke-width="1"/></g>`;
}

/** The whole window, and the soft shade the frame throws on the picture. */
export function windowSvg() {
    const [x, y, w, h] = HOLE;
    const r = w / 2;
    const cx = x + r;
    const cy = y + r;
    const foot = y + h;
    const arc = (rad, to) => `M${n(cx - rad)} ${to}V${cy}A${rad} ${rad} 0 0 1 ${n(cx + rad)} ${cy}V${to}`;
    const hole = `${arc(r, foot)}Z`;
    const side = wing();
    return `<svg class="mst-sk-lbsvg" viewBox="0 0 354 435" fill="none" aria-hidden="true">
        <defs>
            <linearGradient id="mst-sk-wood"><stop offset="0" style="stop-color:var(--w1)"/><stop offset=".12" style="stop-color:var(--w0)"/><stop offset=".3" style="stop-color:var(--w1)"/><stop offset=".62" style="stop-color:var(--w1)"/><stop offset="1" style="stop-color:var(--w5)"/></linearGradient>
            <linearGradient id="mst-sk-glassy" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".5" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/></linearGradient>
            <linearGradient id="mst-sk-frame" x2="0" y2="1"><stop offset="0" style="stop-color:var(--w0)"/><stop offset=".3" style="stop-color:var(--w1)"/><stop offset="1" style="stop-color:var(--w1)"/></linearGradient>
            <linearGradient id="mst-sk-wane" x2="0" y2="1"><stop offset=".55" stop-opacity="0"/><stop offset="1" stop-opacity=".07"/></linearGradient>
            <linearGradient id="mst-sk-under" x2="0" y2="1"><stop offset="0" stop-opacity=".3"/><stop offset="1" stop-opacity="0"/></linearGradient>
            <clipPath id="mst-sk-hole"><path d="${hole}"/></clipPath>
        </defs>
        <g clip-path="url(#mst-sk-hole)" stroke="#000"><path d="${hole}" stroke-width="22" opacity=".05"/><path d="${hole}" stroke-width="12" opacity=".08"/><path d="${hole}" stroke-width="5" opacity=".16"/></g>
        <path d="M44 ${foot + 19}H310L296 ${foot + 30}H58Z" fill="url(#mst-sk-under)"/>
        <path d="${arc(r + 15, foot + 16)}Z${hole}" fill="url(#mst-sk-frame)" fill-rule="evenodd"/>
        <path d="${arc(r + 14.7, foot)}" stroke="var(--w4)" stroke-width=".7" opacity=".7"/>
        <path d="${arc(r + 11.5, foot)}" stroke="var(--w3)" stroke-width=".8"/><path d="${arc(r + 10.5, foot)}" stroke="var(--w0)" stroke-width="1.2"/>
        <path d="${arc(r + 6.5, foot)}" stroke="var(--w3)" stroke-width="1"/><path d="${arc(r + 5.2, foot)}" stroke="var(--w0)" stroke-width="1.4"/>
        <path d="${arc(r + 2.4, foot)}" stroke="var(--w2)" stroke-width="2.6"/><path d="${arc(r + .4, foot)}" stroke="var(--w4)" stroke-width=".9"/>
        <path d="M55 ${foot - 2}H299L305 ${foot + 5}H49Z" fill="var(--w0)"/><path d="M55 ${foot - 2}H299" stroke="var(--w4)" stroke-width=".8"/>
        <path d="M46 ${foot + 5}H308V${foot + 13}H46Z" fill="var(--w1)"/><path d="M46 ${foot + 5.3}H308" stroke="var(--w3)" stroke-width=".8"/><path d="M46 ${foot + 8.5}H308" stroke="var(--w2)" stroke-width=".9"/>
        <path d="M42 ${foot + 13}H312V${foot + 19}H42Z" fill="var(--w2)"/><path d="M42 ${foot + 13.3}H312" stroke="var(--w3)" stroke-width=".8"/><path d="M42 ${foot + 19}H312" stroke="var(--w4)" stroke-width=".9"/>
        <g>${side}</g><g transform="matrix(-1 0 0 1 354 0)">${side}</g>
    </svg>`;
}
