// 확장 업데이트 확인 미루기 (user 2026-12-23): at the first start of a day SillyTavern asks the server to
// run "git fetch" for every extension with auto_update, five at a time, while it is still starting. On the
// user's phone (server and browser on the same phone) that start took 19s. The same questions are held
// here and asked one by one after the start, not while an answer is coming in. The extension manager's own
// checks are never held: opening it lets everything go at once.

import { callStack, wrap } from './patch.js';
import { createLogger } from './log.js';

const log = createLogger('update-later');
const FIRST_MS = 60000; // after the start
const GAP_MS = 3000;    // rest between two questions
const LAST_MS = 10000;  // no more questions for this long: done

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** SillyTavern's own daily check: it passes no abort signal, the extension manager does. */
function isDailyCheck(input, init) {
    if (input !== '/api/extensions/version' || init?.signal) return false;
    return callStack().includes('/scripts/extensions.js');
}

export function startUpdateLater() {
    const { eventSource, eventTypes } = SillyTavern.getContext();
    const held = [];
    let free = false; // everything passes from now on
    let asked = 0;

    const off = wrap('update-later', window, 'fetch', (original) => function (input, init) {
        if (free || !isDailyCheck(input, init)) return original.call(this, input, init);
        return new Promise((resolve, reject) => {
            held.push(() => original.call(window, input, init).then(resolve, reject));
        });
    }, 'window.fetch');

    const letGo = () => {
        free = true;
        off();
        document.removeEventListener('click', onClick, true);
        for (const ask of held.splice(0)) ask();
    };
    const onClick = (event) => { if (event.target?.closest?.('#extensions_details')) letGo(); };
    document.addEventListener('click', onClick, true);

    const run = async () => {
        if (held.length) await wait(FIRST_MS);
        let quiet = 0;
        while (!free && quiet < LAST_MS) {
            if (!held.length) { await wait(500); quiet += 500; continue; }
            quiet = 0;
            if (document.body.dataset.generating) { await wait(1000); continue; }
            asked++;
            await held.shift()(); // never rejects: the outcome goes to SillyTavern
            await wait(GAP_MS);
        }
        if (!free) letGo();
        if (asked) log.info(`extension update check: ${asked} asked after the start`);
    };
    eventSource.on(eventTypes.APP_READY, () => { run().catch((error) => { letGo(); log.error('Update check failed', error); }); });
}
