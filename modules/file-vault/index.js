// File vault: keeps SillyTavern's and the extensions' program files in the browser, so a start does
// not ask the server again for each of ~700 files (user 2026-12-20: "10초 미만"). The work is done by
// a service worker that the MST server plugin serves (server-plugin/mst/sw.js); this module only
// switches it on, tells it "alive" on every start, and removes it (and what it kept) when switched off.

import { pluginInfo } from '../../core/plugin.js';

const SW_URL = '/api/plugins/mst/sw.js';
const NEED_PLUGIN = '0.1.6';

const newer = (a, b) => {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
};

/** The vault's registration, if there is one. */
async function vaultRegistration() {
    if (!('serviceWorker' in navigator)) return null;
    const regs = await navigator.serviceWorker.getRegistrations();
    return regs.find((r) => [r.active, r.waiting, r.installing].some((w) => w?.scriptURL.includes(SW_URL))) || null;
}

/** Why the vault cannot run here, or '' when it can. */
export async function vaultProblem() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) {
        const port = location.port ? `:${location.port}` : '';
        return `이 주소에서는 파일 보관소를 쓸 수 없어요. 실리태번을 http://127.0.0.1${port} 이나 http://localhost${port} 로 열면 돼요 (포트 번호는 지금 그대로).`;
    }
    const info = await pluginInfo();
    if (!info) return 'MST 서버 플러그인이 없어요. 도구 탭의 설치 명령으로 설치해 주세요.';
    if (newer(NEED_PLUGIN, info.version)) return `MST 서버 플러그인을 ${NEED_PLUGIN} 이상으로 바꿔 주세요 (지금 ${info.version}). 터묵스에서 설치 명령을 한 번 더 실행하고 실리태번을 껐다 켜면 돼요.`;
    return '';
}

export async function enable(ctx) {
    const problem = await vaultProblem();
    if (problem) {
        ctx.log.info(`file vault not started: ${problem}`);
        if (!sessionStorage.getItem('mst-vault-told')) {
            sessionStorage.setItem('mst-vault-told', '1');
            globalThis.toastr?.info(problem, 'MST 파일 보관소', { timeOut: 10000 });
        }
        return;
    }
    try {
        await navigator.serviceWorker.register(SW_URL, { scope: '/', updateViaCache: 'none' });
        const reg = await navigator.serviceWorker.ready;
        reg.active?.postMessage('alive');
        ctx.log.info(navigator.serviceWorker.controller ? 'file vault on (this start used it)' : 'file vault on (used from the next start)');
    } catch (err) {
        ctx.log.warn(`file vault could not start: ${err?.message ?? err}`);
    }
}

export async function disable() {
    const reg = await vaultRegistration();
    if (reg) {
        (reg.active || reg.waiting || reg.installing)?.postMessage('clear');
        await reg.unregister().catch(() => {});
    }
    for (const name of await caches.keys().catch(() => [])) {
        if (name.startsWith('mst-files') || name.startsWith('mst-meta')) await caches.delete(name).catch(() => {});
    }
}
