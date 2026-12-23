// MyStTheme entry point. Kept small: it reads settings, detects the device and
// starts the loader, which imports only the modules switched on for this device.

import { captureGlobalErrors, createLogger } from './core/log.js';
import { checkSafeMode, markBootStable } from './core/safe-mode.js';
import { loadSettings, getSettings } from './core/settings.js';
import { detectDevice, resolveKind, applyDeviceClasses, watchWidthClasses } from './core/device.js';
import { initLoader, syncModules, releaseLaterModules } from './core/loader.js';
import { startBootMarks } from './core/boot-mark.js';
import { startExtLater } from './core/ext-later.js';
import { startUpdateLater } from './core/update-later.js';

const BASE_URL = new URL('./', import.meta.url).href;
const log = createLogger('core');

/** Shared, mutable device info (kind changes when the override changes). */
const device = { ...detectDevice(), kind: 'pc' };

/** Apply the device override from settings and restart modules accordingly. */
export function applyDeviceOverride() {
    device.kind = resolveKind(device, getSettings().device);
    applyDeviceClasses(device, device.kind);
    return syncModules();
}

async function main() {
    captureGlobalErrors(BASE_URL);
    try { startBootMarks(); } catch { /* only for the start-time report */ }
    const safe = checkSafeMode();
    loadSettings();

    device.kind = resolveKind(device, getSettings().device);
    applyDeviceClasses(device, device.kind);
    watchWidthClasses();
    let onNow = () => {};
    const allOn = new Promise((resolve) => { onNow = resolve; });
    // before anything here waits: SillyTavern goes on to the next extension right after this script
    if (!safe.active) try { startExtLater(getSettings().later, allOn); } catch (error) { log.error('Putting extensions off failed', error); }
    if (!safe.active && getSettings().updateLater) try { startUpdateLater(); } catch (error) { log.error('Putting the update check off failed', error); }
    document.documentElement.classList.toggle('mst-safe-mode', safe.active);

    initLoader({ baseUrl: BASE_URL, device, safe: safe.active });
    log.info(`start: device=${device.kind} (detected ${device.detectedKind}), safe=${safe.active ? safe.reason : 'off'}`);

    // Modules start right away (before the app is ready) so optimizations can
    // act on the first chat render.
    const modulesStarted = syncModules();

    const { eventSource, eventTypes } = SillyTavern.getContext();
    // APP_READY fires immediately for listeners added after it happened.
    const afterReady = async () => {
        try {
            const { mountPanel } = await import('./ui/panel.js');
            await mountPanel({ baseUrl: BASE_URL, device, safe, applyDeviceOverride });
        } catch (error) {
            log.error('Settings panel failed to load', error);
        }
        await modulesStarted;
        // convenience modules: once the first screen is drawn and the page is quiet
        await new Promise((resolve) => {
            const go = () => resolve();
            if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 1500 });
            else setTimeout(go, 300);
        });
        await releaseLaterModules();
        onNow();
        if (!safe.active) markBootStable();
        if (!safe.active) import('./core/plugin.js').then((m) => m.initPlugin()).catch((e) => log.warn('Plugin link failed', e));
        // the start time of this load, for the "last 5 starts" line of the boot report
        import('./core/boot-mark.js').then(({ bootMarks }) => {
            if (!bootMarks.appReady) return;
            let hist = [];
            try { hist = JSON.parse(localStorage.getItem('mst-boot-history') || '[]'); } catch { /* start over */ }
            hist.push({ at: Date.now(), ready: Math.round(bootMarks.appReady) });
            localStorage.setItem('mst-boot-history', JSON.stringify(hist.slice(-10)));
        }).catch(() => {});
        // 0.1.112's file vault (taken out in 0.1.114): remove it from this device if it is still there
        if (!localStorage.getItem('mst-vault-cleaned') && 'serviceWorker' in navigator) {
            localStorage.setItem('mst-vault-cleaned', '1');
            navigator.serviceWorker.getRegistrations().then(async (regs) => {
                for (const r of regs) if ([r.active, r.waiting, r.installing].some((w) => w?.scriptURL.includes('/api/plugins/mst/sw.js'))) await r.unregister();
                for (const name of await caches.keys()) if (name.startsWith('mst-files') || name.startsWith('mst-meta')) await caches.delete(name);
            }).catch(() => {});
        }
        // 0.1.111 had a "tiny account picture" button, taken out in 0.1.112: put the picture back once
        if (!localStorage.getItem('mst-avatar-restored')) {
            localStorage.setItem('mst-avatar-restored', '1');
            import('./ui/speed-check.js').then((m) => m.tinyAccountPicture(false)).then((msg) => log.info(`account picture: ${msg}`)).catch(() => {});
        }
    };
    // not returned: SillyTavern waits for each listener before it tells the next extension
    eventSource.on(eventTypes.APP_READY, () => {
        afterReady().catch((error) => log.error('After-start work failed', error)).finally(onNow);
    });
}

main().catch((error) => log.error('Start failed', error));
