// MyStTheme file vault (service worker, served by the MST server plugin with scope "/").
//
// SillyTavern sends its files with "max-age=0", so on every start the browser asks the server again
// for each of ~700 files. On a phone that runs the server too (Termux) those questions queue up
// behind each other. The vault keeps SillyTavern's own files and the extensions' files in the
// browser and hands them out without asking.
//
// Kept safe by:
// - only program files (scripts, styles, fonts, pictures of the UI) and the version answer are kept; settings, chats,
//   characters, backgrounds, user.css and every /api/ call always go to the server;
// - on every page load the plugin's fingerprint (SillyTavern's and each extension's version marks)
//   is compared: anything updated empties the vault, so old and new files are never mixed;
// - MST tells the vault "alive" on every start. Two loads in a row without it (MST off, removed,
//   or failed) make the vault empty itself and go away;
// - the plugin gone (fingerprint 404) also removes the vault.

const FILES = 'mst-files-v1';
const META = 'mst-meta-v1';
const FP_URL = '/api/plugins/mst/fingerprint';

// which addresses may be kept
const KEEP_PREFIX = ['/scripts/', '/lib/', '/css/', '/img/', '/webfonts/', '/locales/'];
const KEEP_EXACT = new Set(['/lib.js', '/script.js', '/style.css']);
const NEVER = new Set(['/css/user.css']);
const KEEP_EXT = /\.(?:m?js|css|woff2?|ttf|otf|svg|png|webp|jpe?g|gif|ico|json|html|wasm)$/i;

// SillyTavern's version answer runs six git commands on the server each time (0.7s on the user's
// phone, waited for by JS-Slash-Runner); it changes only with SillyTavern's own git state, which the
// fingerprint follows (HEAD, index, FETCH_HEAD, ORIG_HEAD of the SillyTavern folder)
const KEEP_ANSWERS = new Set(['/version']);

function keepable(url) {
    if (url.origin !== self.location.origin) return false;
    const p = decodeURIComponent(url.pathname);
    if (KEEP_ANSWERS.has(p) && !url.search) return true;
    if (NEVER.has(p)) return false;
    if (!KEEP_EXACT.has(p) && !KEEP_PREFIX.some((x) => p.startsWith(x))) return false;
    // an extension may keep data as .json in its own folder and rewrite it: only its program files
    if (p.startsWith('/scripts/extensions/third-party/') && /\.json$/i.test(p)) return false;
    return KEEP_EXT.test(p);
}

async function readMeta() {
    try {
        const res = await (await caches.open(META)).match('/meta');
        return res ? await res.json() : {};
    } catch {
        return {};
    }
}

async function writeMeta(meta) {
    const cache = await caches.open(META);
    await cache.put('/meta', new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
}

async function goAway(why) {
    await caches.delete(FILES);
    await caches.delete(META);
    await self.registration.unregister();
    console.info(`[MyStTheme] file vault removed: ${why}`);
}

// --- the check that runs once per page load (and once per wake-up of this worker)

let check = null; // Promise<boolean>: may the vault be used now
let useVault = false;

async function verify(isLoad) {
    const meta = await readMeta();
    // two loads in a row without MST (a quick refresh before MST started counts only once)
    let misses = meta.misses || 0;
    if (isLoad && meta.started) misses = meta.alive ? 0 : misses + 1;
    if (misses >= 2) {
        await goAway('MST did not start on the last two loads');
        return false;
    }
    let fp = '';
    try {
        const res = await fetch(FP_URL, { cache: 'no-store', credentials: 'same-origin' });
        if (res.status === 404) {
            await goAway('MST server plugin not found');
            return false;
        }
        if (!res.ok) return false; // e.g. not signed in yet: just pass everything through
        fp = (await res.json()).fingerprint || '';
    } catch {
        return false;
    }
    if (!fp) return false;
    if (meta.fp !== fp) {
        // something was updated: start over, never mix old and new files
        await caches.delete(FILES);
        if (meta.fp) console.info('[MyStTheme] file vault emptied: SillyTavern or an extension changed');
    }
    await writeMeta({ fp, started: true, misses, alive: isLoad ? false : Boolean(meta.alive) });
    return true;
}

function ensure(isLoad) {
    if (isLoad || !check) {
        check = verify(isLoad).then((ok) => (useVault = ok), () => (useVault = false));
    }
    return check;
}

async function fromVault(request) {
    await ensure(false);
    if (!useVault) return fetch(request);
    const cache = await caches.open(FILES);
    const hit = await cache.match(request, { ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok && res.status === 200 && res.type === 'basic' && !res.redirected && !res.headers.get('Cache-Control')?.includes('no-store')) {
        cache.put(request, res.clone()).catch(() => {});
    }
    return res;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    if (req.mode === 'navigate') {
        // the page itself always comes from the server; it starts this load's check
        event.waitUntil(ensure(true));
        return;
    }
    let url;
    try { url = new URL(req.url); } catch { return; }
    if (!keepable(url)) return;
    event.respondWith(fromVault(req).catch(() => fetch(req)));
});

self.addEventListener('message', (event) => {
    const msg = event.data;
    if (msg === 'alive') {
        event.waitUntil(readMeta().then((meta) => writeMeta({ ...meta, alive: true, misses: 0 })));
    } else if (msg === 'clear') {
        event.waitUntil(goAway('switched off in MST'));
    }
});
