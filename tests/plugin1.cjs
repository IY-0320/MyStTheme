// MST server plugin 0.1.0 (server-plugin/mst): SillyTavern's start cover is the dream pool from the first
// (0.1.106) the start screen pictures come inside splash.css since 0.1.98 (data URIs), so the picture check accepts those too.
// frame, the "Initializing…" window shows no logo or words, the extension draws no late pool any more, and
// the extension switches the plugin's start screen with the dream theme. Needs the plugin installed in the
// test SillyTavern (server-plugin/install.sh) and enableServerPlugins: true. Phone (S22 Ultra), slowed CPU.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/plugin1.cjs
const { chromium } = require('playwright');
const { S22U, phoneCpu } = require('./device.cjs');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const SHOT_DIR = process.env.SHOT_DIR || '.';
const BASE = '/scripts/extensions/third-party/MyStTheme';
let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};
const ready = (page) => page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 90000 });
const ping = (page) => page.evaluate(() => fetch('/api/plugins/mst/ping', { cache: 'no-store' }).then((r) => r.json()));

async function setTheme(page, on) {
    await page.evaluate(async ({ BASE, on }) => {
        const c = SillyTavern.getContext();
        const mods = c.extensionSettings.MyStTheme.modules;
        mods['dream-theme'].enabled = on;
        mods['dream-theme'].options.loading = true;
        const l = await import(`${BASE}/core/loader.js`);
        await l.syncModules();
        c.saveSettingsDebounced();
    }, { BASE, on });
    await page.waitForTimeout(2500);
}

/** Load the page and watch the start: what the cover looks like until it is gone. */
async function watchStart(page, tag) {
    await page.addInitScript(() => {
        window.mstStart = [];
        const t0 = performance.now();
        const poll = setInterval(() => {
            const pre = document.getElementById('preloader');
            const loader = document.querySelector('#loader.splash-screen');
            const pool = document.getElementById('mst-loading');
            const cs = pre && getComputedStyle(pre);
            const msg = loader?.querySelector('.splash-message');
            const logo = loader?.querySelector('.splash-logo');
            window.mstStart.push({
                t: Math.round(performance.now() - t0),
                pre: !!pre,
                bg: cs ? cs.backgroundColor + '|' + /arch\.webp|data:image\/webp/.test(cs.backgroundImage) + '|' + cs.backdropFilter : '',
                kao: pre ? getComputedStyle(pre, '::before').content : '',
                loader: !!loader,
                words: msg ? getComputedStyle(msg).fontSize + '|' + getComputedStyle(msg, '::after').content : '',
                logo: logo ? getComputedStyle(logo).display : '',
                blur: loader ? getComputedStyle(loader).filter : '',
                spin: loader ? getComputedStyle(loader.querySelector('#load-spinner')).transform : '',
                pool: !!pool && !pool.hidden,
            });
            let up = false;
            try { up = !!window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme; } catch { /* SillyTavern not set up yet */ }
            if (up && !pre) clearInterval(poll);
        }, 40);
    });
    const shots = [];
    let stop = false;
    const snap = (async () => {
        await page.waitForTimeout(300);
        for (let i = 0; i < 6 && !stop; i++) {
            const p = `${SHOT_DIR}/p1-${tag}-${i}.png`;
            try { await page.screenshot({ path: p }); shots.push(p); } catch { /* page navigating */ }
            await page.waitForTimeout(900);
        }
    })();
    await page.goto(ST_URL);
    await ready(page);
    await page.waitForFunction(() => !document.getElementById('preloader'), null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(600);
    stop = true;
    await snap;
    return { log: await page.evaluate(() => window.mstStart), shots };
}

(async () => {
    const browser = await chromium.launch();
    const errors = [];

    // 1. the extension switches the plugin with the theme
    {
        const context = await browser.newContext(S22U);
        const page = await context.newPage();
        page.on('pageerror', (e) => errors.push(String(e) + ' @ ' + String(e.stack).split('\n').slice(1, 3).join(' ')));
        await page.goto(ST_URL);
        await ready(page);
        await page.waitForTimeout(2000);
        check('plugin answers', !!(await ping(page)).version, JSON.stringify(await ping(page)));
        await setTheme(page, false);
        check('theme off: plugin start screen off', (await ping(page)).splash === false, JSON.stringify(await ping(page)));
        const css = await page.evaluate(() => fetch('/api/plugins/mst/splash.css', { cache: 'no-store' }).then((r) => r.text()));
        check('theme off: splash.css is empty', !css.includes('#preloader'), css.slice(0, 60));
        await setTheme(page, true);
        const kaos = await page.evaluate(async () => {
            const out = [];
            for (let i = 0; i < 12; i++) {
                const t = await fetch('/api/plugins/mst/splash.css', { cache: 'no-store' }).then((r) => r.text());
                out.push((t.match(/#preloader::before \{[^}]*content: "([^"]*)"/) || [])[1]);
            }
            return out;
        });
        check('start kaomoji changes between visits', new Set(kaos).size > 1 && kaos.every((k) => k && k !== '__MST_KAOMOJI__'), [...new Set(kaos)].slice(0, 4).join(' '));
        check('theme on: plugin start screen on', (await ping(page)).splash === true, JSON.stringify(await ping(page)));
        await context.close();
    }

    // 2. start with the theme on, phone speed
    {
        const context = await browser.newContext(S22U);
        const page = await context.newPage();
        page.on('pageerror', (e) => errors.push(String(e) + ' @ ' + String(e.stack).split('\n').slice(1, 3).join(' ')));
        await phoneCpu(page, 4);
        const { log, shots } = await watchStart(page, 'on');
        // no background at all: the style sheets are still on their way and nothing is painted yet
        const withPre = log.filter((x) => x.pre && !x.bg.startsWith('rgba(0, 0, 0, 0)'));
        console.log('  samples:', log.length, 'with cover:', withPre.length, 'shots:', shots.length);
        const first = withPre[0];
        check('cover is the dream pool from the first sample', !!first && first.bg.startsWith('rgb(226, 229, 236)|true|none'), JSON.stringify(first));
        check('kaomoji on the cover', !!first && first.kao.length > 4 && !first.kao.includes('__MST'), first?.kao);
        check('every sample with the cover is the pool', withPre.every((x) => x.bg.startsWith('rgb(226, 229, 236)|true')), '');
        const withLoader = log.filter((x) => x.loader);
        check('"Initializing…" window seen', withLoader.length > 0, String(withLoader.length));
        check('its logo hidden and its words replaced', withLoader.every((x) => x.logo === 'none' && x.words.startsWith('0px|') && x.words.includes('물결이')), JSON.stringify(withLoader[0]));
        check('loading bar does not turn', withLoader.every((x) => x.spin === 'none'), [...new Set(withLoader.map((x) => x.spin))].join(','));
        check('no blur on the way out', withLoader.every((x) => x.blur === 'none'), [...new Set(withLoader.map((x) => x.blur))].join(','));
        check('the extension draws no late pool', log.every((x) => !x.pool), '');
        await context.close();
    }

    // 3. theme off: SillyTavern's own start screen
    {
        const context = await browser.newContext(S22U);
        const page = await context.newPage();
        await page.goto(ST_URL);
        await ready(page);
        await page.waitForTimeout(2000);
        await setTheme(page, false);
        const page2 = await context.newPage();
        const { log } = await watchStart(page2, 'off');
        const first = log.find((x) => x.pre);
        check('theme off: cover is SillyTavern\'s own', !!first && !first.bg.includes('|true|'), JSON.stringify(first));
        await setTheme(page2, true);
        check('theme back on: plugin on again', (await ping(page2)).splash === true);
        await context.close();
    }

    check('no page errors', errors.length === 0, errors.slice(0, 2).join(' / '));
    await browser.close();
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
