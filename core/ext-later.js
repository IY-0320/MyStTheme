// 확장 나중에 켜기 (user 2026-12-22): SillyTavern switches extensions on one after another and waits for
// each one's script, which was half of the start time on the user's phone (4.4s of 8.9s). The extensions
// chosen in the tools tab (settings.later) are taken out of that queue: when SillyTavern adds their
// <script>, it is kept aside and reported as loaded, and the real one is added once the first screen is up.
//
// Nothing happens when the list is empty. If SillyTavern changes how it adds the scripts, none is
// recognised and everything starts as usual. This has to run before MST's own script counts as loaded,
// so it is imported by index.js directly.

import { callStack, wrap } from './patch.js';
import { createLogger } from './log.js';

const log = createLogger('ext-later');
const OWNER = 'ext-later';
const READY_LIMIT_MS = 60000; // a listener of another extension that never finishes must not hold these back
const LOAD_LIMIT_MS = 20000;  // one whose file never arrives must not hold back the next one
const REST_MS = 300;          // longest pause before each one, so taps and scrolling get through
const SETUP_MS = 10000;       // how long after its script one may still be setting itself up
const MST_LIMIT_MS = 10000;   // longest wait for MST's own modules
const SEND_LIMIT_MS = 8000;   // longest a sent message waits for them

/** What was put off in this page load: { name, src, start, end, failed }. For the panel and the report. */
export const laterRuns = [];

/** 'third-party/Folder' (or a built-in's folder) from the address of an extension file. */
export function extensionName(src) {
    try {
        const m = new URL(src, location.href).pathname.match(/^\/scripts\/extensions\/((?:third-party\/)?[^/]+)\//);
        return m ? decodeURIComponent(m[1]) : '';
    } catch {
        return '';
    }
}

/** @returns {string} why this extension cannot be put off, or '' */
export function cannotWait(manifest) {
    if (manifest?.generate_interceptor) return 'prompt';
    // SillyTavern calls this hook itself, right after the script: that import would load it anyway
    if (manifest?.hooks && typeof manifest.hooks === 'object' && manifest.hooks.activate) return 'hook';
    return '';
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const idle = (timeout) => new Promise((r) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => r(), { timeout });
    else setTimeout(r, Math.min(timeout, 200));
});

/** @param {string[]} names chosen extensions */
export function startExtLater(names, mstOn = Promise.resolve()) {
    const chosen = new Set((Array.isArray(names) ? names : []).filter((n) => typeof n === 'string' && !n.endsWith('/MyStTheme')));
    if (!chosen.size) return;
    const ctx = SillyTavern.getContext();
    const { eventSource, eventTypes: T } = ctx;
    const kept = [];

    const put = (node, run) => {
        const name = extensionName(node.src || node.href);
        if (!chosen.has(name) || cannotWait(ctx.getExtensionManifest?.(name))) return false;
        run(name);
        // SillyTavern only waits for this call, then goes on with the next extension
        queueMicrotask(() => node.onload?.(new Event('load')));
        return true;
    };
    const undo = [
        wrap(OWNER, document.body, 'appendChild', (original) => function (node, ...rest) {
            if (node?.tagName === 'SCRIPT' && node.id?.endsWith('-js') && put(node, (name) => kept.push({ name, node }))) return node;
            return original.call(this, node, ...rest);
        }, 'document.body.appendChild'),
        // its style sheet loads as usual, without the start waiting for it
        wrap(OWNER, document.head, 'appendChild', (original) => function (node, ...rest) {
            const out = original.call(this, node, ...rest);
            if (node?.tagName === 'LINK' && node.id?.endsWith('-css')) put(node, () => {});
            return out;
        }, 'document.head.appendChild'),
    ];

    // Things that happen once around the start. An extension that comes later hears the ones it missed
    // when it begins to listen. (APP_READY / APP_INITIALIZED: SillyTavern does this itself.)
    const seen = new Map(); // event → { args, count }, oldest first
    const notes = [T.EXTENSION_SETTINGS_LOADED, T.SETTINGS_LOADED_AFTER, T.SETTINGS_LOADED, T.CHARACTER_PAGE_LOADED, T.CHAT_CHANGED, T.CHAT_LOADED].filter(Boolean).map((type) => {
        const note = (...args) => {
            const count = (seen.get(type)?.count ?? 0) + 1;
            seen.delete(type);
            seen.set(type, { args, count });
        };
        eventSource.on(type, note);
        return [type, note];
    });

    // Extensions often listen only a while after their script has loaded (page parts first, or the real
    // file imported by a small one). So each new listener is looked at: did a late extension add it?
    const settingUp = new Map(); // extension folder → { until, last }: still setting itself up
    const added = []; // { type, fn, count } listeners of late extensions, in order
    const tell = async () => {
        for (const [type, { args, count }] of [...seen]) {
            for (const item of added.filter((x) => x.type === type && !x.told)) {
                item.told = true;
                if (item.count !== count) continue; // it happened again since: heard by itself
                try { await item.fn.apply(eventSource, args); } catch (error) { log.warn(`${type} failed for a late listener`, error); }
            }
        }
    };
    const noticeListener = (type, fn) => {
        const now = performance.now();
        const stack = callStack();
        for (const [folder, state] of settingUp) {
            if (now > state.until || !stack.includes(folder)) continue;
            state.last = now;
            if (added.some((x) => x.type === type && x.fn === fn)) return;
            added.push({ type, fn, count: seen.get(type)?.count ?? 0, told: false });
            if (seen.has(type)) setTimeout(tell, 50); // after the rest of its set-up
            return;
        }
    };
    const watchListeners = () => {
        for (const name of ['on', 'makeFirst', 'makeLast']) {
            if (typeof eventSource[name] !== 'function') continue;
            undo.push(wrap(OWNER, eventSource, name, (original) => function (type, fn) {
                const out = original.call(this, type, fn);
                noticeListener(type, fn);
                return out;
            }, `eventSource.${name}`));
        }
    };

    let hurry = () => {};
    const hurried = new Promise((resolve) => { hurry = resolve; });
    const load = async ({ name, node }) => {
        const run = { name, src: node.src, start: performance.now(), end: 0, failed: false };
        laterRuns.push(run);
        const state = { until: Infinity, last: 0 };
        settingUp.set(new URL(node.src, location.href).pathname.match(/^\/scripts\/extensions\/(?:third-party\/)?[^/]+\//)[0], state);
        await Promise.race([new Promise((resolve) => {
            node.onload = resolve;
            node.onerror = () => { run.failed = true; resolve(); };
            document.body.appendChild(node);
        }), wait(LOAD_LIMIT_MS)]);
        run.end = performance.now();
        state.until = run.end + SETUP_MS;
        if (run.failed) log.warn(`${name} did not load`);
        return { run, state };
    };
    /** Has it finished setting itself up, as far as one can tell? */
    const settled = ({ run, state }) => {
        const now = performance.now();
        return run.failed || (state.last ? now - state.last > 300 : now - run.end > 1000);
    };

    // the start is over: every APP_READY listener has finished
    let ready = false;
    const startOver = () => ready && (!eventSource.autoFireLastArgs || eventSource.autoFireLastArgs.has(T.APP_READY));
    let finished = () => {};
    const allOn = new Promise((resolve) => { finished = resolve; });
    // A message sent before all are on waits for them: SillyTavern waits for this listener before it
    // builds the prompt, so an extension that changes or translates messages does not miss one.
    const holdMessage = async (...args) => {
        // args[2]: SillyTavern's own trial run. Before the start is over nothing may wait here: these are
        // switched on after it, so a message sent by an APP_READY listener would wait for itself.
        if (args[2] || !startOver()) return;
        const from = added.length;
        hurry();
        await Promise.race([allOn, wait(SEND_LIMIT_MS)]);
        // SillyTavern chose its listeners for this event before these were there
        for (const item of added.slice(from).filter((x) => x.type === T.GENERATION_STARTED)) {
            try { await item.fn.apply(eventSource, args); } catch (error) { log.warn('a late listener failed', error); }
        }
    };
    if (T.GENERATION_STARTED) eventSource.on(T.GENERATION_STARTED, holdMessage);

    const switchOn = async () => {
        ready = true;
        const until = performance.now() + READY_LIMIT_MS;
        while (!startOver() && performance.now() < until) await wait(50);
        if (!startOver()) eventSource.autoFireLastArgs.set(T.APP_READY, []);
        for (const off of undo.splice(0)) off();
        if (!kept.length) return;
        // MST's own modules first, so functions are wrapped in the usual order
        await Promise.race([mstOn, wait(MST_LIMIT_MS)]);
        watchListeners();
        const all = [];
        for (const item of kept) {
            await Promise.race([idle(REST_MS), hurried]);
            all.push(await load(item));
        }
        log.info(`switched on after the start: ${laterRuns.map((r) => `${r.name} ${Math.round(r.end - r.start)}ms`).join(', ')}`);
        while (!all.every(settled)) await wait(50);
        finished();
        await wait(Math.max(0, ...all.map((x) => x.state.until - performance.now())));
    };
    eventSource.on(T.APP_READY, () => {
        // not awaited: SillyTavern calls the APP_READY listeners one by one, and only when all are done
        // does it start answering late listeners. Before that a late extension would never hear APP_READY.
        switchOn().catch((error) => log.error('Late extensions failed', error)).finally(() => {
            finished();
            for (const off of undo.splice(0)) off();
            for (const [type, note] of notes) eventSource.removeListener(type, note);
            if (T.GENERATION_STARTED) eventSource.removeListener(T.GENERATION_STARTED, holdMessage);
        });
    });
}
