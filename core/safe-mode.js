// Safe mode: start with every module off.
//
// Turned on by
//   - adding ?mst-safe to the address,
//   - the panel button (stored in localStorage until switched off),
//   - automatically, when the page did not finish starting several times in a
//     row (a module that breaks the page on a phone would otherwise lock the
//     user out, because there are no devtools to fix it).

const FLAG_KEY = 'mst:safe';
const BOOT_KEY = 'mst:boot-pending';
const CRASH_LIMIT = 3;
const STABLE_MS = 8000;

function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
}
function write(key, value) {
    try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
    } catch { /* private mode or storage full: safe mode just stays off */ }
}

/**
 * Decide safe mode for this page load and arm the boot guard.
 * @returns {{ active: boolean, reason: 'url'|'manual'|'crash'|null }}
 */
export function checkSafeMode() {
    if (new URLSearchParams(location.search).has('mst-safe')) {
        return { active: true, reason: 'url' };
    }
    if (read(FLAG_KEY) === '1') {
        return { active: true, reason: 'manual' };
    }
    const pending = Number(read(BOOT_KEY)) || 0;
    if (pending >= CRASH_LIMIT) {
        write(BOOT_KEY, null);
        write(FLAG_KEY, '1');
        return { active: true, reason: 'crash' };
    }
    write(BOOT_KEY, String(pending + 1));
    return { active: false, reason: null };
}

/** Call once the app is ready: if it stays up for a while, the start counts as good. */
export function markBootStable() {
    setTimeout(() => write(BOOT_KEY, null), STABLE_MS);
}

/** Turn safe mode on or off for the next load and reload the page. */
export function setSafeModeAndReload(on) {
    write(FLAG_KEY, on ? '1' : null);
    write(BOOT_KEY, null);
    const url = new URL(location.href);
    url.searchParams.delete('mst-safe');
    location.href = url.href;
}

export const SAFE_REASON_TEXT = {
    url: '주소에 ?mst-safe 가 붙어 있어서',
    manual: '설정에서 세이프 모드를 켜서',
    crash: '실리태번이 여러 번 연달아 제대로 켜지지 않아서 자동으로',
};
