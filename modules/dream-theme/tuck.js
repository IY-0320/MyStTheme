// Dreamcore theme: the input and the row of round buttons stay see-through until touched (user 2026-12-19).
//
// They keep their place (nothing moves), they are only faded out. Touching that place fades them in
// (0.6s); they stay while the box is being typed in, while the dial, the quick replies or the preset
// panel are open, and fade out a few seconds after the last touch once the keyboard is closed.
// While faded, a tap on a button only brings the bar back (so ↻ or → is never pressed by accident);
// a tap on the text box focuses it as usual.

const HIDE_AFTER = 2500;
const OPEN = ['mst-dial-open', 'mst-qr-open', 'mst-preset-open'];

export function startTuck(ctx) {
    const root = document.documentElement;
    const form = document.getElementById('form_sheld');
    if (!form) return { reset() {} };

    let timer = 0;
    let swallow = false;

    const enabled = () => ctx.options.tapHide !== false;
    // the quick replies panel sits inside the input area and shows it while open
    const shown = () => root.classList.contains('mst-fade-show') || OPEN.some((c) => root.classList.contains(c));
    // typing in the box (a tapped button keeps the focus too, that does not count)
    const typing = () => { const a = document.activeElement; return !!a && form.contains(a) && a.matches('textarea, input, [contenteditable]'); };
    const busy = () => typing() || OPEN.some((c) => root.classList.contains(c));

    function apply() {
        root.classList.toggle('mst-fade', enabled());
        if (!enabled()) root.classList.remove('mst-fade-show');
    }

    function show() {
        clearTimeout(timer);
        root.classList.add('mst-fade-show');
    }

    function later() {
        clearTimeout(timer);
        timer = setTimeout(function check() {
            if (busy()) { timer = setTimeout(check, HIDE_AFTER); return; }
            root.classList.remove('mst-fade-show');
        }, HIDE_AFTER);
    }

    apply();
    ctx.cleanup(() => {
        clearTimeout(timer);
        root.classList.remove('mst-fade', 'mst-fade-show');
    });

    ctx.listen(document, 'pointerdown', (e) => {
        if (!enabled()) return;
        const t = e.target;
        if (!(t instanceof Element) || !form.contains(t)) return;
        swallow = !shown() && !t.closest('textarea, input, [contenteditable]');
        show();
    }, true);

    ctx.listen(document, 'pointerup', (e) => {
        if (enabled() && e.target instanceof Element && form.contains(e.target)) later();
    }, true);

    // the tap that only brought the bar back does nothing else
    ctx.listen(form, 'click', (e) => {
        if (!swallow) return;
        swallow = false;
        e.preventDefault();
        e.stopPropagation();
    }, true);

    ctx.listen(document, 'focusin', (e) => { if (enabled() && form.contains(e.target) && typing()) show(); });
    ctx.listen(document, 'focusout', (e) => { if (enabled() && form.contains(e.target)) later(); });

    return {
        reset: () => { apply(); later(); },
        show: () => { if (enabled()) { show(); later(); } },
    };
}
