// Module loader. Decides which modules should run on this device, imports only
// those, and starts / stops them when settings change.

import { bootMarks } from './boot-mark.js';
import { MODULES, getModuleMeta } from './registry.js';
import { getModuleRecord } from './settings.js';
import { createContext } from './context.js';
import { createLogger } from './log.js';

const log = createLogger('loader');

/**
 * Module states
 *   off           not loaded
 *   loading       importing / enabling
 *   on            running
 *   error         failed; stays off until the next change or reload
 *   needs-reload  switched off in settings, but the module cannot stop by itself
 * @typedef {'off'|'loading'|'on'|'error'|'needs-reload'} ModuleStatus
 */

/** @type {Map<string, {status: ModuleStatus, mod?: any, ctx?: any, link?: HTMLLinkElement, error?: string}>} */
const states = new Map(MODULES.map((m) => [m.id, { status: 'off' }]));
const listeners = new Set();

/** @type {{ baseUrl: string, device: any, safe: boolean }} */
let env = null;
let syncing = Promise.resolve();
// Convenience modules wait until SillyTavern is ready (user 2026-12-20: starting them while SillyTavern
// switched its extensions on one by one kept those waiting). Speed and look modules start right away,
// so they can act on the first screen. A module can ask to start early with `early: true`.
let holdLater = true;
const startsLater = (meta) => meta.category === 'convenience' && !meta.early;

function setState(id, patch) {
    const next = { ...states.get(id), ...patch };
    states.set(id, next);
    for (const fn of listeners) {
        try { fn(id, next); } catch { /* ignore */ }
    }
}

function toast(kind, text) {
    globalThis.toastr?.[kind]?.(text, 'MyStTheme');
}

/** @param {{ baseUrl: string, device: any, safe: boolean }} environment */
export function initLoader(environment) {
    env = environment;
}

/** Should this module run right now (settings, device, requirements)? */
export function shouldRun(id, seen = new Set()) {
    if (!env || env.safe) return false;
    const meta = getModuleMeta(id);
    const record = getModuleRecord(id);
    if (!meta || !record?.enabled) return false;
    if (!record.devices[env.device.kind]) return false;
    if (seen.has(id)) return false;
    seen.add(id);
    return (meta.requires ?? []).every((req) => shouldRun(req, seen));
}

/**
 * Folder with the module's index.js and style.css. A module with several designs (registry `variant`)
 * keeps each in its own subfolder, so only the chosen one is fetched.
 */
function folderOf(meta) {
    const sub = meta.variant?.(getModuleRecord(meta.id).options) || '';
    return `modules/${meta.id}/${sub ? `${sub}/` : ''}`;
}

function loadCss(meta) {
    if (!meta.css) return Promise.resolve(null);
    return new Promise((resolve, reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = new URL(`${folderOf(meta)}style.css`, env.baseUrl).href;
        link.dataset.mstModule = meta.id;
        link.onload = () => resolve(link);
        link.onerror = () => {
            link.remove();
            reject(new Error(`style.css of ${meta.id} could not be loaded`));
        };
        document.head.appendChild(link);
    });
}

// Module files asked for together (user 2026-12-20: each module's start was almost all waiting for
// its file, one file after another while the server was busy with SillyTavern's own files).
// The modules still switch on one by one in their usual order.
const fetched = new Map();
function fetchModule(meta) {
    const file = `${folderOf(meta)}index.js`;
    let p = fetched.get(file);
    if (!p) {
        p = import(new URL(file, env.baseUrl).href);
        p.catch(() => fetched.delete(file)); // start() reports the error; a later try fetches again
        fetched.set(file, p);
    }
    return p;
}

async function start(meta) {
    setState(meta.id, { status: 'loading', error: undefined });
    const t0 = performance.now();
    let ctx = null;
    let link = null;
    try {
        const [mod, cssLink] = await Promise.all([
            fetchModule(meta),
            loadCss(meta),
        ]);
        link = cssLink;
        const t1 = performance.now();
        if (typeof mod.enable !== 'function') throw new Error('index.js has no enable()');
        ctx = createContext(meta, { baseUrl: env.baseUrl, device: env.device });
        await mod.enable(ctx);
        setState(meta.id, { status: 'on', mod, ctx, link });
        bootMarks.modules.push({ id: meta.id, start: t0, loaded: t1, end: performance.now() });
        log.info(`${meta.id} on`);
    } catch (error) {
        log.error(`${meta.id} failed to start`, error);
        await ctx?.dispose();
        link?.remove();
        setState(meta.id, { status: 'error', mod: undefined, ctx: undefined, link: undefined, error: error?.message ?? String(error) });
        toast('error', `'${meta.name}' 모듈을 켜지 못했어요. 이번에는 꺼 둘게요.`);
    }
}

async function stop(meta) {
    const state = states.get(meta.id);
    if (typeof state.mod?.disable !== 'function') {
        setState(meta.id, { status: 'needs-reload' });
        return;
    }
    try {
        await state.mod.disable(state.ctx);
    } catch (error) {
        log.error(`${meta.id} disable() failed`, error);
    }
    await state.ctx?.dispose();
    state.link?.remove();
    setState(meta.id, { status: 'off', mod: undefined, ctx: undefined, link: undefined });
    log.info(`${meta.id} off`);
}

async function runSync() {
    for (const meta of MODULES) {
        const status = states.get(meta.id).status;
        if (shouldRun(meta.id) && !(holdLater && startsLater(meta)) && (status === 'off' || status === 'error' || (status === 'loading' && !states.get(meta.id).mod))) fetchModule(meta);
    }
    // `first`: must be there before SillyTavern's next extensions ask the server for things
    for (const meta of [...MODULES.filter((m) => m.first), ...MODULES.filter((m) => !m.first)]) {
        const state = states.get(meta.id);
        const want = shouldRun(meta.id);
        if (want && holdLater && startsLater(meta) && state.status === 'off') {
            setState(meta.id, { status: 'loading', error: undefined });
        } else if (want && (state.status === 'off' || state.status === 'error' || (state.status === 'loading' && !holdLater && !state.mod))) {
            await start(meta);
        } else if (want && state.status === 'needs-reload') {
            // Switched back on before the reload: it never stopped.
            setState(meta.id, { status: 'on' });
        } else if (!want && state.status === 'loading' && !state.mod) {
            setState(meta.id, { status: 'off' }); // was waiting to start, switched off meanwhile
        } else if (!want && state.status === 'on') {
            await stop(meta);
        }
    }
}

/**
 * Bring running modules in line with the settings. Calls are queued, so it is
 * safe to call after every change.
 */
export function syncModules() {
    syncing = syncing.then(runSync, runSync);
    return syncing;
}

/** SillyTavern is ready and its first screen drawn: start the convenience modules too. */
export function releaseLaterModules() {
    if (!holdLater) return syncing;
    holdLater = false;
    return syncModules();
}

/** Restart a running module (e.g. after an option change it has no handler for). */
export function restartModule(id) {
    syncing = syncing.then(async () => {
        const meta = getModuleMeta(id);
        const state = states.get(id);
        if (!meta || state.status !== 'on') return;
        if (typeof state.mod?.disable !== 'function') {
            setState(id, { status: 'needs-reload' });
            return;
        }
        await stop(meta);
        if (shouldRun(id)) await start(meta);
    });
    return syncing;
}

/** Tell a running module that one of its options changed. */
export function notifyOptionChange(id, key) {
    const state = states.get(id);
    const other = getModuleMeta(id)?.variantKey === key;
    // chosen again while the last choice is still loading: start over once it is there
    if (other && state?.status === 'loading') { restartModule(id); return; }
    if (state?.status !== 'on') return;
    if (other) {
        restartModule(id); // another design: other files
    } else if (typeof state.mod?.onOptionChange === 'function') {
        try {
            state.mod.onOptionChange(state.ctx, key);
        } catch (error) {
            log.error(`${id} onOptionChange() failed`, error);
        }
    } else {
        restartModule(id);
    }
}

/** @param {string} id */
export function getModuleState(id) {
    return states.get(id);
}

/** @param {(id: string, state: object) => void} fn */
export function onModuleState(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
