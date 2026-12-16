// Character search that waits for the input method.
//
// While a Korean / Japanese / Chinese input method is composing, every key
// fires an 'input' event and SillyTavern re-filters (and redraws) the whole
// character list for half-typed syllables. Here 'input' events that happen
// during composition are stopped before SillyTavern sees them, and a single
// 'input' is sent when composition ends.

const SEARCH_ID = 'character_search_bar';

export async function enable(ctx) {
    const isSearch = (el) => el instanceof HTMLElement && el.id === SEARCH_ID;

    // Capture on document runs before SillyTavern's own listener on the input.
    ctx.listen(document, 'input', (event) => {
        if (isSearch(event.target) && /** @type {InputEvent} */ (event).isComposing) {
            event.stopImmediatePropagation();
        }
    }, true);

    ctx.listen(document, 'compositionend', (event) => {
        if (!isSearch(event.target)) return;
        // Some browsers fire the last composing 'input' after compositionend; send ours after it.
        setTimeout(() => {
            event.target.dispatchEvent(new Event('input', { bubbles: true }));
        }, 0);
    }, true);
}

export async function disable() {
    // Listeners are removed through ctx.
}
