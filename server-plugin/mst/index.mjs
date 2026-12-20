// MyStTheme server plugin (SillyTavern/plugins/mst).
//
// Step 1: the start screen. SillyTavern loads data/_css/user.css on its very
// first page, before any script. One line at the top of that file imports
// /api/plugins/mst/splash.css, which turns SillyTavern's own start cover
// (#preloader) into the dream pool from the first frame, hides the logo /
// "Initializing…" window on top of it and its full-screen blur on the way out.
// The extension tells this plugin whether the dream theme (and its loading
// screens) is on; when it is off, splash.css is empty.
// Nothing in SillyTavern's own request handling is changed.
//
// Step 2: the stash (user 2026-12-20: start-up was slow because SillyTavern sends every chat
// completion preset and UI theme at each start). Moves chosen preset / theme files into
// <user data>/mst-stash/<kind>/, where SillyTavern does not read them, and back. Files are only
// moved, never deleted or changed; a name must be one of the files listed in that folder.
//
// Step 3: one part of the settings answer. SillyTavern's Quick Reply extension and its world info list
// fetch the whole /api/settings/get (every preset, theme and settings.json: 12MB for the user) only
// to read the quick reply sets or the world info names. /settings-part sends just that part, built the
// same way SillyTavern builds it; the extension's 요청 줄이기 module sends those two requests here.
//
// Step 4: a faster chat read (user 2026-12-20: opening a 17MB chat was slow). SillyTavern's
// /api/chats/get parses every line of the chat file and then turns it all back into text to send.
// /chat-get and /group-chat-get find the same file the same way and send the lines as they are,
// joined into one list. Read only: nothing is written. Anything unusual (no such file, odd names)
// answers 409 and the extension then asks SillyTavern itself.

import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const info = {
    id: 'mst',
    name: 'MyStTheme',
    description: 'MyStTheme helper: dream pool start screen, preset and theme stash, lighter settings reads.',
};

const VERSION = '0.1.8';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const STATE_FILE = path.join(HERE, 'state.json');
const MARK = '/* MyStTheme plugin: start screen */';
const IMPORT_LINE = `${MARK}\n@import url("/api/plugins/mst/splash.css");\n`;
const TAG = '[MyStTheme]';

// Same list as the extension's modules/dream-theme/kaomoji.js; one is picked for each start.
const KAOMOJI = [
    '⸜( ◜࿁◝ )⸝', '(˵ ͡° ͜ʖ ͡°˵)', '( ˘ ³˘)♡', '₍ᐢ. .ᐢ₎', '(っ˘ω˘ς )', 'ʕ•ᴥ•ʔ',
    '( ˶ˆᗜˆ˵ )', '(*ˊᗜˋ*)', '(˶ᵔ ᵕ ᵔ˶)', '( ˙꒳˙ )', 'ฅ^•ﻌ•^ฅ', '(๑•̀ㅂ•́)و✧',
    '( ⁰ ▱ ⁰ )', '(｡•́︿•̀｡)', '(っ◔◡◔)っ', '(⊙_⊙)?', '( ´ ▽ ` )', '(づ｡◕‿‿◕｡)づ',
    '(ᵕ—ᴗ—)', '(・・ )?', '⊂(・▽・⊂)', '( ˘͈ ᵕ ˘͈ )', '(°ロ°) !', '(˘ᵕ˘)zZ',
];
const pick = () => KAOMOJI[Math.floor(Math.random() * KAOMOJI.length)];

// The start screen's pictures, put inside splash.css so they arrive with it: fetched on their own they
// popped in a moment after the first frame (user 2026-12-19). Read from the extension's folder,
// wherever SillyTavern keeps it; if it is not found the plain address is left (the picture still loads).
const IMG_URL = /url\("\/scripts\/extensions\/third-party\/MyStTheme\/modules\/dream-theme\/img\/([\w-]+)\.webp"\)/g;
const pictureCache = new Map();

function extensionImgDirs() {
    const root = process.cwd();
    const data = path.resolve(globalThis.DATA_ROOT || './data');
    const dirs = [path.join(root, 'public', 'scripts', 'extensions', 'third-party', 'MyStTheme')];
    try {
        for (const user of fs.readdirSync(data)) dirs.push(path.join(data, user, 'extensions', 'MyStTheme'));
    } catch { /* no data folder */ }
    return dirs.map((d) => path.join(d, 'modules', 'dream-theme', 'img'));
}

function inlinePictures(css) {
    const dirs = extensionImgDirs();
    return css.replace(IMG_URL, (whole, name) => {
        for (const dir of dirs) {
            const file = path.join(dir, `${name}.webp`);
            try {
                const st = fs.statSync(file);
                const hit = pictureCache.get(file);
                if (hit && hit.mtime === st.mtimeMs) return hit.url;
                const url = `url("data:image/webp;base64,${fs.readFileSync(file).toString('base64')}")`;
                pictureCache.set(file, { mtime: st.mtimeMs, url });
                return url;
            } catch { /* not in this folder */ }
        }
        return whole;
    });
}

function readState() {
    try {
        const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
        return { splash: s?.splash !== false, plainLocal: s?.plainLocal !== false };
    } catch {
        return { splash: true, plainLocal: true };
    }
}

function writeState(state) {
    try {
        fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
    } catch (e) {
        console.warn(`${TAG} could not save state: ${e.message}`);
    }
}

function userCssPath() {
    const root = path.resolve(globalThis.DATA_ROOT || './data');
    return path.join(root, '_css', 'user.css');
}

/** Put the import line at the top of data/_css/user.css (after a @charset), once. */
function ensureImport() {
    const file = userCssPath();
    try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
        if (text.includes('/api/plugins/mst/splash.css')) return;
        const m = text.match(/^\s*@charset[^;]*;\s*/i);
        const head = m ? m[0] : '';
        fs.writeFileSync(file, head + IMPORT_LINE + text.slice(head.length));
        console.log(`${TAG} start screen line added to ${file}`);
    } catch (e) {
        console.warn(`${TAG} could not edit ${file}: ${e.message}`);
    }
}

/** Read a small JSON body without relying on a body parser being in place. */
function readJson(req) {
    if (req.body && typeof req.body === 'object' && Object.keys(req.body).length) return Promise.resolve(req.body);
    return new Promise((resolve) => {
        let raw = '';
        req.on('data', (c) => { raw += c; if (raw.length > 10_000) req.destroy(); });
        req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
        req.on('error', () => resolve({}));
    });
}

const STASH_KINDS = { presets: 'openAI_Settings', themes: 'themes' };

function stashDirs(req, kind) {
    const dirs = req.user?.directories;
    const key = STASH_KINDS[kind];
    if (!dirs || !key || !dirs[key]) return null;
    return { active: dirs[key], stash: path.join(dirs.root, 'mst-stash', kind) };
}

/** The .json files of a folder: name (without .json) and size. */
function listJson(dir) {
    try {
        return fs.readdirSync(dir).filter((f) => path.extname(f) === '.json').map((f) => {
            let size = 0;
            try { size = fs.statSync(path.join(dir, f)).size; } catch { /* gone */ }
            return { name: f.slice(0, -5), size };
        }).sort((a, b) => b.size - a.size);
    } catch {
        return [];
    }
}

function stashList(req) {
    const out = {};
    for (const kind of Object.keys(STASH_KINDS)) {
        const d = stashDirs(req, kind);
        if (d) out[kind] = { active: listJson(d.active), stashed: listJson(d.stash) };
    }
    return out;
}

/** Move one file between the folder SillyTavern reads and the stash. */
function stashMove(req, kind, name, to) {
    const d = stashDirs(req, kind);
    if (!d) return 'unknown kind';
    const from = to === 'stash' ? d.active : d.stash;
    const into = to === 'stash' ? d.stash : d.active;
    // only a file that is really there, by its exact listed name (no paths)
    const file = listJson(from).find((x) => x.name === name);
    if (!file || name.includes('/') || name.includes('\\')) return 'not found';
    const target = path.join(into, `${name}.json`);
    if (fs.existsSync(target)) return 'exists';
    fs.mkdirSync(into, { recursive: true });
    fs.renameSync(path.join(from, `${name}.json`), target);
    return '';
}

/** Parsed .json files of a folder, sorted by file name (as SillyTavern's settings answer has them). */
function readParsed(dir) {
    const out = [];
    let files = [];
    try { files = fs.readdirSync(dir).filter((x) => path.parse(x).ext === '.json').sort(); } catch { return out; }
    for (const f of files) {
        try { out.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))); } catch { /* skip, as SillyTavern does */ }
    }
    return out;
}

function settingsPart(req, part) {
    const dirs = req.user?.directories;
    if (!dirs) return null;
    if (part === 'quickReplyPresets' && dirs.quickreplies) return { quickReplyPresets: readParsed(dirs.quickreplies) };
    if (part === 'world_names' && dirs.worlds) {
        let files = [];
        try { files = fs.readdirSync(dirs.worlds).filter((f) => path.extname(f).toLowerCase() === '.json').sort((a, b) => a.localeCompare(b)); } catch { /* none */ }
        return { world_names: files.map((f) => path.parse(f).name) };
    }
    return null;
}

// --- the chat file as it is (step 4)
let sanitize = null;
try {
    const req = createRequire(path.join(process.cwd(), 'package.json'));
    const mod = req('sanitize-filename');
    sanitize = typeof mod === 'function' ? mod : mod?.default;
} catch { /* no fast chat read then */ }

const plainName = (x) => typeof x === 'string' && x.length > 0 && x.length < 1000
    && !/[\x00/\\]/.test(x) && x !== '.' && x !== '..';

function under(parent, child) {
    const rel = path.relative(parent, child);
    return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/** Path of the chat file the same way SillyTavern finds it, or null when it is anything unusual. */
function chatFile(req, body, group) {
    const dirs = req.user?.directories;
    if (!sanitize || !dirs || !body) return null;
    if (group) {
        if (!plainName(body.id) || !dirs.groupChats) return null;
        const file = path.join(dirs.groupChats, sanitize(`${body.id}.jsonl`));
        return under(dirs.groupChats, file) ? file : null;
    }
    if (!plainName(body.avatar_url) || !plainName(body.file_name) || !dirs.chats) return null;
    const dir = path.join(dirs.chats, body.avatar_url.replace('.png', ''));
    if (!under(dirs.chats, dir)) return null;
    const file = path.join(dir, sanitize(`${body.file_name}.jsonl`));
    return under(dir, file) ? file : null;
}

async function sendChat(req, res, group) {
    const body = await readJson(req);
    const file = chatFile(req, body, group);
    if (!file) return res.status(409).json({ fallback: true });
    let text;
    try { text = await fs.promises.readFile(file, 'utf8'); } catch { return res.status(409).json({ fallback: true }); }
    const lines = text.split('\n').filter((l) => l.trim());
    if (!lines.length) return res.status(409).json({ fallback: true });
    res.set('Cache-Control', [res.get('Cache-Control'), 'no-store'].filter(Boolean).join(', ')); // keep markPlain's no-transform
    res.set('X-MST-Lines', String(lines.length));
    res.type('application/json');
    res.send(`[${lines.join(',')}]`);
}

// --- answers to this phone itself are sent without gzip (user 2026-12-20: "10초 미만").
// SillyTavern gzips every answer (compression()), also the 12MB settings at every start and the whole
// chat file at every chat open, and here the server and the browser are the same phone: it packs and
// the browser unpacks, for nothing. compression() skips an answer marked "Cache-Control: no-transform",
// so API answers to a request from this machine (127.0.0.1 / ::1) get that mark before SillyTavern
// handles them. Other devices (home network, internet) still get gzip. Files that set their own
// Cache-Control (static files, pictures) are left as they are.
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
let plainLocal = true; // from state.json, switched by MST (request-diet option localPlain)
let patched = false;

function markPlain(req, res) {
    try {
        if (!plainLocal || !LOOPBACK.has(req.socket?.remoteAddress)) return;
        if (!String(req.url || '').startsWith('/api/')) return;
        if (req.headers['x-forwarded-for']) return; // through a proxy: not this phone
        res.setHeader('Cache-Control', 'no-transform');
    } catch { /* leave the answer as it is */ }
}

function patchServers() {
    if (patched) return;
    patched = true;
    for (const proto of [http.Server.prototype, https.Server.prototype]) {
        const emit = proto.emit;
        proto.emit = function (event, req, res, ...rest) {
            if (event === 'request' && res) markPlain(req, res);
            return emit.call(this, event, req, res, ...rest);
        };
    }
}

export async function init(router) {
    let state = readState();
    plainLocal = state.plainLocal !== false;
    patchServers();
    const splashCss = fs.readFileSync(path.join(HERE, 'splash.css'), 'utf8');
    ensureImport();
    inlinePictures(splashCss); // read the pictures now, so the first start after a restart is not slow

    router.get('/ping', (_req, res) => {
        res.set('Cache-Control', 'no-store');
        res.json({ version: VERSION, splash: state.splash, plainLocal });
    });

    router.get('/splash.css', (_req, res) => {
        res.set('Cache-Control', 'no-store');
        res.type('text/css').send(state.splash ? inlinePictures(splashCss).replace('__MST_KAOMOJI__', pick()) : '/* MyStTheme start screen: off */\n');
    });

    router.post('/splash', async (req, res) => {
        const body = await readJson(req);
        state = { ...state, splash: body?.on !== false };
        writeState(state);
        res.json({ splash: state.splash });
    });

    router.get('/stash', (req, res) => {
        res.set('Cache-Control', 'no-store');
        res.json(stashList(req));
    });

    router.post('/stash', async (req, res) => {
        const body = await readJson(req);
        const { kind, name, to } = body || {};
        if (typeof name !== 'string' || (to !== 'stash' && to !== 'active')) return res.status(400).json({ error: 'bad request' });
        let error = '';
        try { error = stashMove(req, kind, name, to); } catch (e) { error = e.message; }
        if (error) return res.status(400).json({ error });
        console.log(`${TAG} ${to === 'stash' ? 'stashed' : 'restored'} ${kind}: ${name}`);
        res.json(stashList(req));
    });

    // 0.1.6 had a file vault (service worker). A device that still has it gets this worker on its next
    // update check: it empties what it kept and removes itself.
    router.get('/sw.js', (_req, res) => {
        res.set('Cache-Control', 'no-cache');
        res.set('Service-Worker-Allowed', '/');
        res.type('application/javascript').send(fs.readFileSync(path.join(HERE, 'sw.js'), 'utf8'));
    });

    router.post('/plain-local', async (req, res) => {
        const body = await readJson(req);
        plainLocal = body?.on !== false;
        state = { ...state, plainLocal };
        writeState(state);
        res.json({ plainLocal });
    });

    router.post('/settings-part', async (req, res) => {
        const body = await readJson(req);
        const out = settingsPart(req, body?.part);
        if (!out) return res.status(400).json({ error: 'unknown part' });
        res.set('Cache-Control', 'no-store');
        res.json(out);
    });

    router.post('/chat-get', (req, res) => sendChat(req, res, false).catch(() => res.status(409).end()));
    router.post('/group-chat-get', (req, res) => sendChat(req, res, true).catch(() => res.status(409).end()));

    console.log(`${TAG} plugin ${VERSION} ready (start screen ${state.splash ? 'on' : 'off'}, no gzip to this phone ${plainLocal ? 'on' : 'off'}, fast chat read ${sanitize ? 'on' : 'off'})`);
}

export async function exit() {}
