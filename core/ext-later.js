// 확장 나중에 켜기 (user 2026-12-22): SillyTavern switches extensions on one after another and waits for
// each one's script, which was half of the start time on the user's phone (4.4s of 8.9s). The extensions
// chosen in the tools tab (settings.later) are taken out of that queue: when SillyTavern adds their
// <script>, it is kept aside and reported as loaded, and the real one is added once the first screen is up.
//
// Nothing happens when the list is empty. If SillyTavern changes how it adds the scripts, none is
// recognised and everything starts as usual. This has to run before MST's own script counts as loaded,
// so it is imported by index.js directly.

import { wrap } from './patch.js';
import { createLogger } from './log.js';

const log = createLogger('ext-later');
const OWNER = 'ext-later';
const READY_LIMIT_MS = 60000; // a listener of another extension that never finishes must not hold these back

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
export function startExtLater(names) {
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

    // Things that happen once around the start. An extension that comes later gets them right after it
    // loads, only for the listeners it added itself. (APP_READY / APP_INITIALIZED: SillyTavern does this.)
    const seen = new Map();
    const once = [T.EXTENSION_SETTINGS_LOADED, T.SETTINGS_LOADED_AFTER, T.SETTINGS_LOADED, T.CHARACTER_PAGE_LOADED, T.CHAT_CHANGED, T.CHAT_LOADED].filter(Boolean);
    const notes = once.map((type) => {
        const note = (...args) => { seen.delete(type); seen.set(type, args); };
        eventSource.on(type, note);
        return [type, note];
    });
    const listeners = (type) => (Array.isArray(eventSource.events?.[type]) ? eventSource.events[type] : []);

    const load = async ({ name, node }) => {
        const before = new Map(once.map((type) => [type, new Set(listeners(type))]));
        const run = { name, src: node.src, start: performance.now(), end: 0, failed: false };
        laterRuns.push(run);
        await new Promise((resolve) => {
            node.onload = resolve;
            node.onerror = () => { run.failed = true; resolve(); };
            document.body.appendChild(node);
        });
        run.end = performance.now();
        if (run.failed) { log.warn(`${name} did not load`); return; }
        await wait(50); // most extensions set themselves up in a jQuery(() => …) that runs just after
        for (const [type, args] of [...seen]) {
            for (const fn of listeners(type).filter((f) => !before.get(type).has(f))) {
                try { await fn.apply(eventSource, args); } catch (error) { log.warn(`${name}: ${type} failed`, error); }
            }
        }
    };

    eventSource.on(T.APP_READY, () => {
        // not awaited: SillyTavern calls the APP_READY listeners one by one, and only when all are done
        // does it start answering late listeners. Before that a late extension would never hear APP_READY.
        (async () => {
            const done = () => !eventSource.autoFireLastArgs || eventSource.autoFireLastArgs.has(T.APP_READY);
            const until = performance.now() + READY_LIMIT_MS;
            while (!done() && performance.now() < until) await wait(50);
            if (!done()) eventSource.autoFireLastArgs.set(T.APP_READY, []);
            for (const off of undo) off();
            for (const item of kept) {
                await idle(1000);
                await load(item);
            }
            for (const [type, note] of notes) eventSource.removeListener(type, note);
            if (kept.length) log.info(`switched on after the start: ${laterRuns.map((r) => `${r.name} ${Math.round(r.end - r.start)}ms`).join(', ')}`);
        })().catch((error) => log.error('Late extensions failed', error));
    });
}
