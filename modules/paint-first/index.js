// Let a new message show before the extensions react to it.
//
// SillyTavern puts a message on the page and then sends a signal (for example
// "character message rendered"). Its emit runs every listener one after another
// without a break, so the phone cannot draw the new message until all of them
// are done; with many extensions that is a visible stall.
// For the six signals sent right after the page changed, emit waits for one
// drawn frame before the first listener, and between listeners it takes a short
// break only when the listeners so far ran longer than SLICE_MS. Order and
// one-at-a-time waiting stay the same. Hidden tabs are not delayed.

const SIGNALS = ['CHAT_ID_CHANGED', 'MESSAGE_SWIPED', 'USER_MESSAGE_RENDERED', 'CHARACTER_MESSAGE_RENDERED', 'MESSAGE_UPDATED', 'MORE_MESSAGES_LOADED'];
const SLICE_MS = 8;

/** One drawn frame, then a beat; a timer as well in case frames stop (tab hidden mid-wait). */
const frame = () => new Promise((resolve) => {
    let done = false;
    const go = () => { if (!done) { done = true; resolve(); } };
    requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, 50);
});

let stats = null;

export function enable(ctx) {
    const { eventSource, eventTypes } = ctx.st();
    const names = new Set(SIGNALS.map((k) => eventTypes[k]).filter(Boolean));
    stats = { emits: 0, breaks: 0 };

    ctx.wrap(eventSource, 'emit', (original) => async function (event, ...args) {
        if (!names.has(event) || document.hidden) return original.call(this, event, ...args);
        const list = this.events?.[event];
        if (typeof list !== 'object' || !list.length) return original.call(this, event, ...args);
        stats.emits++;
        console.debug('Event emitted: ' + event);
        const listeners = list.slice();
        await frame();
        let since = performance.now();
        for (let i = 0; i < listeners.length; i++) {
            if (i > 0 && performance.now() - since > SLICE_MS && !document.hidden) {
                stats.breaks++;
                await frame();
                since = performance.now();
            }
            try {
                await listeners[i].apply(this, args);
            } catch (err) {
                console.error(err);
                console.trace('Error in event listener');
            }
        }
        if (this.autoFireAfterEmit?.has(event)) this.autoFireLastArgs.set(event, args);
    }, 'SillyTavern eventSource.emit (message signals)');
}

export function disable() {
    stats = null;
}

/** For tests: how often it waited. */
export function paintStats() {
    return stats && { ...stats };
}
