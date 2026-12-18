// "Now and then" motion for the weirdcore decoration (default mode, html.mst-dream-gentle).
// Anything that animates forever keeps the phone redrawing 60 times a second and makes it hot, so the
// decoration stands still and this plays one short moment every MIN..MAX ms. Nothing runs between moments.
// Skipped while the page is hidden, while the AI is writing, right after a scroll, and with reduce-motion.

const MIN = 10000;
const MAX = 18000;
const QUIET_AFTER_SCROLL = 1500;

// one short moment each; `mes` ones go on a bubble that is on screen
const MOMENTS = [
    { cls: 'mst-wc-bx', mes: true, ms: 1300 },
    { cls: 'mst-wc-bn', mes: true, ms: 600 },
    { cls: 'mst-wc-bq', mes: true, ms: 500, needs: '.mes_text :is(blockquote, pre)' },
    { cls: 'mst-wc-b-band', ms: 1900 },
    { cls: 'mst-wc-b-static', ms: 1100 },
    { cls: 'mst-wc-b-rec', ms: 1700, needs: '#mst-side .mst-side-photo' },
    { cls: 'mst-wc-b-cap', ms: 2500, needs: '#mst-dream-scene .mst-wc-cap' },
    { cls: 'mst-wc-b-sway', ms: 2700 },
];

export function startMotion(ctx) {
    const root = document.documentElement;
    const st = () => ctx.st();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let timer = 0;
    let undo = 0;
    let writingSince = 0; // a dry run may start without ending: give up after 3 minutes
    let lastScroll = 0;
    let lastPick = -1;

    const clear = () => {
        for (const m of MOMENTS) {
            if (m.mes) document.querySelectorAll(`#chat .mes.${m.cls}`).forEach((el) => el.classList.remove(m.cls));
            else root.classList.remove(m.cls);
        }
    };

    const onScreenMes = (needs) => {
        const h = window.innerHeight;
        return [...document.querySelectorAll('#chat > .mes')].filter((el) => {
            if (needs && !el.querySelector(needs)) return false;
            const r = el.getBoundingClientRect();
            return r.bottom > 0 && r.top < h && r.height > 0;
        });
    };

    const play = () => {
        if (!root.classList.contains('mst-dream-gentle') || root.classList.contains('mst-dream-nodeco')) return;
        if (document.hidden || (writingSince && Date.now() - writingSince < 180000) || reduce?.matches || Date.now() - lastScroll < QUIET_AFTER_SCROLL) return;
        const ok = MOMENTS.map((m, i) => i).filter((i) => {
            const m = MOMENTS[i];
            if (i === lastPick) return false;
            if (m.mes) return onScreenMes(m.needs).length > 0;
            return !m.needs || !!document.querySelector(m.needs);
        });
        if (!ok.length) return;
        const i = ok[Math.floor(Math.random() * ok.length)];
        const m = MOMENTS[i];
        lastPick = i;
        if (m.mes) {
            const list = onScreenMes(m.needs);
            const el = list[Math.floor(Math.random() * list.length)];
            el.classList.add(m.cls);
            undo = setTimeout(() => el.classList.remove(m.cls), m.ms);
        } else {
            root.classList.add(m.cls);
            undo = setTimeout(() => root.classList.remove(m.cls), m.ms);
        }
    };

    const next = () => {
        timer = setTimeout(() => { play(); next(); }, MIN + Math.random() * (MAX - MIN));
    };
    next();

    const ev = st().eventTypes;
    ctx.on(ev.GENERATION_STARTED, () => { writingSince = Date.now(); });
    for (const e of [ev.GENERATION_ENDED, ev.GENERATION_STOPPED]) if (e) ctx.on(e, () => { writingSince = 0; });
    const chat = document.getElementById('chat');
    if (chat) ctx.listen(chat, 'scroll', () => { lastScroll = Date.now(); }, { passive: true });

    ctx.cleanup(() => { clearTimeout(timer); clearTimeout(undo); clear(); });
}
