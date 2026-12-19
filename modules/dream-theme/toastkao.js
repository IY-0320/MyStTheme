// A small face in front of each notification's title, one per kind (design sample 9, 2026-12-19).
// toastr makes #toast-container on the first toast and removes it when the last one closes, so this
// watches only the body's direct children for the container and the container's direct children for toasts.

const KAO = Object.freeze({
    info: '( ˘ω˘ )',
    success: '(｡•̀ᴗ-)✧',
    warning: '(°ロ°;)',
    error: '( ⊙ _ ⊙ )',
});

function kindOf(toast) {
    for (const k of Object.keys(KAO)) if (toast.classList.contains(`toast-${k}`)) return k;
    return 'info';
}

function dress(toast) {
    if (!(toast instanceof HTMLElement) || !toast.classList.contains('toast') || toast.dataset.mstKao) return;
    toast.dataset.mstKao = '1';
    const face = document.createElement('span');
    face.className = 'mst-kao';
    face.textContent = KAO[kindOf(toast)];
    let title = toast.querySelector(':scope > .toast-title');
    if (!title) {
        // no title: the face gets a line of its own above the message
        title = document.createElement('div');
        title.className = 'toast-title mst-kao-only';
        const msg = toast.querySelector(':scope > .toast-message');
        toast.insertBefore(title, msg ?? null);
    }
    title.prepend(face);
}

export function startToastFaces(ctx) {
    let stopBox = null;

    const watchBox = () => {
        const box = document.getElementById('toast-container');
        if (!box) return;
        if (stopBox?.box === box) return;
        stopBox?.();
        box.querySelectorAll(':scope > .toast').forEach(dress);
        const stop = ctx.observe(box, (records) => {
            for (const r of records) r.addedNodes.forEach(dress);
        }, { childList: true });
        stopBox = stop;
        stopBox.box = box;
    };

    watchBox();
    ctx.observe(document.body, () => watchBox(), { childList: true });
    ctx.cleanup(() => {
        stopBox?.();
        document.querySelectorAll('#toast-container .mst-kao, #toast-container .mst-kao-only').forEach((el) => el.remove());
    });
}
