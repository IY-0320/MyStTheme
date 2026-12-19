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

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const info = {
    id: 'mst',
    name: 'MyStTheme',
    description: 'MyStTheme helper: dream pool start screen (more to come).',
};

const VERSION = '0.1.3';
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
        return { splash: s?.splash !== false };
    } catch {
        return { splash: true };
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

export async function init(router) {
    let state = readState();
    const splashCss = fs.readFileSync(path.join(HERE, 'splash.css'), 'utf8');
    ensureImport();
    inlinePictures(splashCss); // read the pictures now, so the first start after a restart is not slow

    router.get('/ping', (_req, res) => {
        res.set('Cache-Control', 'no-store');
        res.json({ version: VERSION, splash: state.splash });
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

    console.log(`${TAG} plugin ${VERSION} ready (start screen ${state.splash ? 'on' : 'off'})`);
}

export async function exit() {}
