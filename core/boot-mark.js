// Start-up milestones for the "시작 시간 보기" tool (ui/speed-check.js). Kept tiny: three numbers
// (ms since the page started loading) and a bigger resource timing buffer so the report can see every
// file SillyTavern fetched while starting. Nothing else runs; nothing is changed on the page.

export const bootMarks = { mstStart: 0, appReady: 0, firstChat: 0, firstWhere: '', bufferFull: false };

export function startBootMarks() {
    bootMarks.mstStart = performance.now();
    try {
        performance.setResourceTimingBufferSize?.(2000);
        performance.addEventListener?.('resourcetimingbufferfull', () => { bootMarks.bufferFull = true; }, { once: true });
    } catch { /* old browser: the report says less */ }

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
        setTimeout(() => {
            const c = SillyTavern.getContext();
            if (!bootMarks.firstChat && c.characterId === undefined && !c.groupId) paint('로비');
        }, 300);
    });
}
