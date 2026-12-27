// The new sky corridor: notices.
//
// SillyTavern's toastr makes the boxes; toasts.css turns them into glass pills. Two things need code:
//   - the ✕: toastr has its own close button, only switched off in SillyTavern's settings. Switching it on
//     (in memory, nothing is saved) keeps toastr's own rules for closing. A notice that says no to it stays so.
//   - the line that follows the pill's edge a little late, drawn to the size of each pill once. The CSS shows
//     it on the newest notice only.

import { icon } from './icons.js';

const SHORT = 26; // a notice of so many letters without a title is set like a title

function late(w, h) {
    const W = w + 18;
    const H = h + 18;
    const f1 = (n) => +n.toFixed(1);
    const a = f1(W * 0.6);
    const b = f1(W * 0.37);
    const dot = (x, y, r) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}"/>`;
    return `<svg class="mst-sk-late" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M${a} 4h15M${a + 23} 4H${f1(W - 46)}Q${f1(W - 9)} 5 ${f1(W - 3)} ${f1(Math.min(H * 0.45, 39))}M${b} ${f1(H - 4)}h-15M${f1(b - 23)} ${f1(H - 4)}H46Q9 ${f1(H - 5)} 3 ${f1(Math.max(H * 0.55, H - 39))}"/>${dot(64, 4, 3.6)}${dot(75, 4, 2.2)}${dot(83, 4, 1.4)}${dot(W - 64, H - 4, 3.6)}${dot(W - 75, H - 4, 2.2)}${dot(W - 83, H - 4, 1.4)}</svg>`;
}

export function startToasts(ctx) {
    const o = window.toastr?.options;
    if (o) {
        const had = { closeButton: o.closeButton, closeHtml: o.closeHtml };
        o.closeButton = true;
        o.closeHtml = `<button type="button" aria-label="알림 닫기">${icon('x', 20)}</button>`;
        ctx.cleanup(() => {
            o.closeButton = had.closeButton;
            if (had.closeHtml === undefined) delete o.closeHtml;
            else o.closeHtml = had.closeHtml;
        });
    }

    function dress(toast) {
        if (toast.querySelector(':scope > .mst-sk-late')) return;
        const words = toast.querySelector(':scope > .toast-message');
        if (words && !toast.querySelector(':scope > .toast-title') && !words.childElementCount && words.textContent.trim().length <= SHORT) words.classList.add('mst-sk-short');
        const r = toast.getBoundingClientRect();
        if (r.width) toast.insertAdjacentHTML('beforeend', late(Math.round(toast.offsetWidth), Math.round(toast.offsetHeight)));
    }

    // toastr makes its box anew each time, and SillyTavern moves it into an open popup and back
    const inBox = new MutationObserver((records) => {
        for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1 && n.classList.contains('toast')) dress(n);
        find(); // the last notice takes the box with it, and SillyTavern puts a new one in the open popup
    });
    let box = null;
    function find() {
        const next = document.getElementById('toast-container');
        if (!next || next === box) return;
        box = next;
        inBox.disconnect();
        inBox.observe(box, { childList: true });
        for (const t of box.children) if (t.classList.contains('toast')) dress(t);
    }
    const outside = new MutationObserver(find);
    outside.observe(document.body, { childList: true });
    find();
    // a container made inside an open popup is not a child of <body>
    ctx.on(ctx.st().eventTypes.POPUP_OPENED ?? 'popup_opened', find);
    ctx.on(ctx.st().eventTypes.POPUP_CLOSED ?? 'popup_closed', find);

    ctx.cleanup(() => {
        inBox.disconnect();
        outside.disconnect();
        document.querySelectorAll('.mst-sk-late').forEach((el) => el.remove());
        document.querySelectorAll('.toast .mst-sk-short').forEach((el) => el.classList.remove('mst-sk-short'));
    });
}
