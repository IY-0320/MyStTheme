// Start-up milestones for the "시작 시간 보기" tool (ui/speed-check.js). Kept tiny: three numbers
// (ms since the page started loading) and a bigger resource timing buffer so the report can see every
// file SillyTavern fetched while starting. Nothing else runs; nothing is changed on the page.

export const bootMarks = { mstStart: 0, appReady: 0, firstChat: 0, firstWhere: '', bufferFull: false, scripts: [], longTasks: [], modules: [] };

export function startBootMarks() {
    bootMarks.mstStart = performance.now();
    try {
        performance.setResourceTimingBufferSize?.(2000);
        performance.addEventListener?.('resourcetimingbufferfull', () => { bootMarks.bufferFull = true; }, { once: true });
    } catch { /* old browser: the report says less */ }

    // SillyTavern adds each extension's <script id="<name>-js"> when it switches that one on, one after
    // another: note when each is added (until SillyTavern is ready), for the per-extension times.
    let watch = null;
    try {
        watch = new MutationObserver((list) => {
            const t = performance.now();
            for (const r of list) for (const n of r.addedNodes) {
                if (n.tagName === 'SCRIPT' && n.id?.endsWith('-js') && n.src?.includes('/scripts/extensions/')) bootMarks.scripts.push({ src: n.src, t });
            }
        });
        watch.observe(document.head, { childList: true });
        watch.observe(document.body, { childList: true });
    } catch { /* the report falls back to file timings */ }

    // main-thread long tasks while starting (to tell "the phone was busy" from "waiting for files")
    let busy = null;
    try {
        busy = new PerformanceObserver((list) => {
            for (const e of list.getEntries()) bootMarks.longTasks.push([e.startTime, e.duration]);
        });
        busy.observe({ type: 'longtask', buffered: true });
    } catch { /* not supported: the report leaves it out */ }

    const { eventSource, eventTypes } = SillyTavern.getContext();
    const paint = (where) => requestAnimationFrame(() => requestAnimationFrame(() => {
        if (bootMarks.firstChat) return;
        bootMarks.firstChat = performance.now();
        bootMarks.firstWhere = where;
    }));
    // CHAT_CHANGED comes after the messages are on the page
    eventSource.once?.(eventTypes.CHAT_CHANGED, () => paint('채팅'));
    // starting in the lobby sends no CHAT_CHANGED: then the lobby is the first screen
    eventSource.once?.(eventTypes.APP_READY, () => {
        bootMarks.appReady = performance.now();
        watch?.disconnect();
        setTimeout(() => busy?.disconnect(), 3000);
        setTimeout(() => {
            const c = SillyTavern.getContext();
            if (!bootMarks.firstChat && c.characterId === undefined && !c.groupId) paint('로비');
        }, 300);
    });
}
