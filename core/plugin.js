// Talks to the optional MST server plugin (SillyTavern/plugins/mst, installed with server-plugin/install.sh).
// Today: tells it whether SillyTavern's start cover should be the dream pool (dream theme on and its
// loading screens on). Without the plugin every call quietly does nothing.

import { getModuleState, onModuleState } from './loader.js';
import { getModuleRecord } from './settings.js';

const BASE = '/api/plugins/mst';
// The plugin version this extension version ships with (server-plugin/mst/index.mjs VERSION).
const PLUGIN_LATEST = '0.1.8';
let info;       // undefined: not asked yet, null: no plugin, object: { version, splash, look }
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

/** Which start screen: the sky corridor's colours, or null for the classic pool. */
function wantLook() {
    const o = getModuleRecord('dream-theme')?.options;
    return o?.design === 'sky' ? { color: o.skyColor || 'dawn', night: o.skyTime === 'night' } : null;
}

async function syncSplash() {
    const now = await pluginInfo();
    if (!now) return;
    const on = wantSplash();
    if (on === null) return;
    const look = wantLook();
    // a plugin before 0.1.8 does not know looks and says nothing about them
    const sameLook = !('look' in now) || JSON.stringify(now.look) === JSON.stringify(look);
    if (now.splash === on && (sameLook || !on)) return;
    try {
        const res = await fetch(`${BASE}/splash`, {
            method: 'POST',
            headers: SillyTavern.getContext().getRequestHeaders(),
            body: JSON.stringify({ on, look }),
        });
        if (res.ok) info = { ...now, splash: on, ...('look' in now ? { look } : {}) };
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
    pluginInfo().then(tellIfOld);
}

const newer = (a, b) => {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
};

/** An installed plugin older than the one in this extension: say so once a day (the files are copied, not pulled). */
function tellIfOld(now) {
    if (!now?.version || !newer(PLUGIN_LATEST, now.version)) return;
    const key = 'mst-plugin-told';
    const day = new Date().toDateString();
    if (localStorage.getItem(key) === `${PLUGIN_LATEST}|${day}`) return;
    localStorage.setItem(key, `${PLUGIN_LATEST}|${day}`);
    globalThis.toastr?.info(`MST 서버 플러그인 새 판(${PLUGIN_LATEST})이 있어요. 터묵스에서 설치 명령을 한 번 더 실행하고 실리태번을 껐다 켜 주세요. (지금 ${now.version})`, 'MyStTheme', { timeOut: 12000 });
}
