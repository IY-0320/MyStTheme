// Talks to the optional MST server plugin (SillyTavern/plugins/mst, installed with server-plugin/install.sh).
// Today: tells it whether SillyTavern's start cover should be the dream pool (dream theme on and its
// loading screens on). Without the plugin every call quietly does nothing.

import { getModuleState, onModuleState } from './loader.js';
import { getModuleRecord } from './settings.js';

const BASE = '/api/plugins/mst';
let info;       // undefined: not asked yet, null: no plugin, object: { version, splash }
let timer = 0;

/** @returns {Promise<{version: string, splash: boolean} | null>} */
export async function pluginInfo() {
    if (info !== undefined) return info;
    try {
        const res = await fetch(`${BASE}/ping`, { cache: 'no-store' });
        info = res.ok ? await res.json() : null;
    } catch {
        info = null;
    }
    return info;
}

/**
 * true / false: what the start cover should be. null: leave it (the theme is meant to be on but is
 * not running on this device, e.g. a PC visit must not switch the phone's start screen off).
 */
function wantSplash() {
    const record = getModuleRecord('dream-theme');
    if (!record?.enabled || record.options?.loading === false) return false;
    return getModuleState('dream-theme')?.status === 'on' ? true : null;
}

async function syncSplash() {
    const now = await pluginInfo();
    if (!now) return;
    const on = wantSplash();
    if (on === null || now.splash === on) return;
    try {
        const res = await fetch(`${BASE}/splash`, {
            method: 'POST',
            headers: SillyTavern.getContext().getRequestHeaders(),
            body: JSON.stringify({ on }),
        });
        if (res.ok) info = { ...now, splash: on };
    } catch { /* plugin gone: nothing to do */ }
}

/** Ask for a splash sync soon (debounced). */
export function refreshSplash() {
    clearTimeout(timer);
    timer = setTimeout(syncSplash, 400);
}

/** Start following the dream theme's state. Call once after the modules started. */
export function initPlugin() {
    onModuleState((id) => { if (id === 'dream-theme') refreshSplash(); });
    refreshSplash();
}
