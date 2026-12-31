// Shared DOM observation. Modules that watch the same element with the same
// options share one MutationObserver, and callbacks run at most once per frame
// with the records collected since the last run.

import { createLogger } from './log.js';

const log = createLogger('observer');

/** @type {Map<string, {target: Node, observer: MutationObserver, subs: Set<Function>, queue: MutationRecord[], scheduled: boolean, timer: any}>} */
const groups = new Map();
const targetIds = new WeakMap();
let nextTargetId = 1;
const HIDDEN_MS = 500;

function keyFor(target, options) {
    if (!targetIds.has(target)) targetIds.set(target, nextTargetId++);
    const opts = Object.keys(options).sort().map((k) => `${k}=${JSON.stringify(options[k])}`).join('&');
    return `${targetIds.get(target)}|${opts}`;
}

function flush(group) {
    group.scheduled = false;
    clearTimeout(group.timer);
    group.timer = 0;
    if (!group.queue.length) return;
    const records = group.queue;
    group.queue = [];
    for (const fn of [...group.subs]) {
        try {
            fn(records);
        } catch (error) {
            log.error('A mutation callback failed', error);
        }
    }
}

/**
 * Watch a node. Returns a function that stops watching.
 * @param {Node} target
 * @param {(records: MutationRecord[]) => void} callback
 * @param {MutationObserverInit} [options]
 */
export function observe(target, callback, options = { childList: true, subtree: true }) {
    const key = keyFor(target, options);
    let group = groups.get(key);
    if (!group) {
        const created = { target, subs: new Set(), queue: [], scheduled: false, timer: 0, observer: null };
        created.observer = new MutationObserver((records) => {
            created.queue.push(...records);
            // No frames come while the app is in the background. A reply that goes on there would pile up
            // every version of itself (the records hold the nodes) until the app is back.
            if (document.hidden) created.timer ||= setTimeout(() => flush(created), HIDDEN_MS);
            if (!created.scheduled) {
                created.scheduled = true;
                requestAnimationFrame(() => flush(created));
            }
        });
        created.observer.observe(target, options);
        groups.set(key, created);
        group = created;
    }
    group.subs.add(callback);

    return () => {
        const g = groups.get(key);
        if (!g) return;
        g.subs.delete(callback);
        if (g.subs.size === 0) {
            g.observer.disconnect();
            groups.delete(key);
        }
    };
}

/** For the panel: how many observers are running. */
export function observerCount() {
    return groups.size;
}
