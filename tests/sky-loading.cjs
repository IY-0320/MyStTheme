// Sky corridor loading: the start screen (MST server plugin 0.1.8, must be installed in the test SillyTavern),
// ten scenes that do not repeat, colours by set and time, and the screen between two chats.
// Usage: ST_URL=http://127.0.0.1:8000/ SHOT_DIR=... node tests/sky-loading.cjs
const fs = require('fs');
const path = require('path');
const { boot } = require('./sky-kit.cjs');
const SKY = path.join(__dirname, '../modules/dream-theme/sky');
const cover = JSON.parse(fs.readFileSync(path.join(SKY, 'cover.json'), 'utf8'));

(async () => {
    const { page: p, option, check, shot, finish } = await boot('loading');
    const { PALETTES } = await import(path.join(SKY, 'palettes.js'));
    for (const [k, c] of Object.entries(cover.colors)) {
        check(`${k}: the start screen's colours are the palette's`, c.veil === PALETTES[k].night.lo && c.words === PALETTES[k].night.ink && c.moon === PALETTES[k].paper);
        check(`${k}: ten pictures`, cover.scenes.every((s) => fs.existsSync(path.join(SKY, `img/load/${k}-${s.id}.webp`))));
    }
    const css = () => p.evaluate(() => fetch('/api/plugins/mst/splash.css', { cache: 'no-store' }).then((r) => r.text()));
    const ping = () => p.evaluate(() => fetch('/api/plugins/mst/ping', { cache: 'no-store' }).then((r) => r.json()));
    const synced = async (color, night) => { for (let i = 0; i < 30; i++) { const l = (await ping()).look; if (l?.color === color && l.night === night) return true; await p.waitForTimeout(100); } return false; };

    await option('skyColor', 'film');
    await option('skyTime', 'night');
    check('colour and time reach the plugin', await synced('film', true), JSON.stringify(await ping()));
    let last = '';
    const seen = new Set();
    let again = 0;
    let whole = true;
    for (let i = 0; i < 40; i++) {
        const text = await css();
        const title = text.match(/#preloader::before[^}]*content: "([^"]+)"/)?.[1];
        const dim = /linear-gradient\(color-mix/.test(text);
        const scene = cover.scenes.find((s) => s.title === title);
        whole &&= !!scene && !/__[A-Z]+__/.test(text) && text.includes(cover.colors.film.veil) && dim === (scene.time === 'day');
        if (title === last) again++;
        last = title;
        seen.add(title);
    }
    check('every start: filled in, daylight pictures darker at night', whole);
    check('never the same scene twice in a row', again === 0);
    check('all the scenes come round', seen.size >= 9, String(seen.size));

    // a real start, for the chosen colours
    for (const [color, time] of [['film', 'night'], ['dawn', 'day'], ['mist', 'day']]) {
        await option('skyColor', color);
        await option('skyTime', time);
        await synced(color, time === 'night');
        await p.evaluate(() => { SillyTavern.getContext().saveSettingsDebounced(); });
        await p.waitForTimeout(1800);
        // quick starts in a row would switch MST's safe mode on: forget them
        await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/mst.*(safe|boot|crash|start)/i.test(k)) localStorage.removeItem(k); for (const k of Object.keys(sessionStorage)) if (/mst.*(safe|boot|crash|start)/i.test(k)) sessionStorage.removeItem(k); });
        await p.reload({ waitUntil: 'commit' });
        await p.waitForSelector('#loader.splash-screen #load-spinner', { timeout: 40000 });
        await p.waitForTimeout(500);
        const at = await p.evaluate(() => {
            const bar = document.querySelector('#load-spinner').getBoundingClientRect();
            const cs = (sel, pseudo) => getComputedStyle(document.querySelector(sel), pseudo);
            return { left: bar.left, right: innerWidth - bar.right, bottom: innerHeight - bar.bottom, h: bar.height, moon: cs('#load-spinner', '::after').backgroundImage.includes('data:'), logo: document.querySelector('.splash-logo')?.checkVisibility() ?? false, words: cs('#preloader', '::before').bottom, glint: !!document.querySelector('.mst-pre-glint') };
        });
        check(`${color} ${time}: the moon's line at the bottom`, at.left === 26 && Math.round(at.right) === 26 && Math.round(at.bottom) === 40 && at.h === 3 && at.moon && !at.logo && !at.glint, JSON.stringify(at));
        const apart = await p.evaluate(async () => {
            let worst = 0;
            for (let i = 0; i < 400 && document.querySelector('#load-spinner'); i++) {
                const el = document.querySelector('#load-spinner');
                const at = (ps) => new DOMMatrix(getComputedStyle(el, ps).transform);
                if (el.checkVisibility()) worst = Math.max(worst, Math.abs(at('::before').a * el.clientWidth - at('::after').e));
                if (document.querySelector('.mst-pre-held') && i > 20) break;
                await new Promise((r) => requestAnimationFrame(r));
            }
            return worst;
        });
        check(`${color} ${time}: the line ends at the moon, before and after the hand-over`, apart < 2, String(apart));
        await shot(`loading-start-${color}-${time}`);
        await p.waitForFunction(() => !document.getElementById('preloader') && document.querySelector('#mst-loading'), null, { timeout: 30000 });
        check(`${color} ${time}: the start screen leaves`, true);
    }

    // between two chats
    const state = () => p.evaluate(() => { const el = document.getElementById('mst-loading'); return el.hidden ? 'hidden' : el.dataset.scene; });
    const tap = (attrs) => p.evaluate((attrs) => {
        const d = document.createElement('div');
        d.className = 'recentChat';
        for (const [k, v] of Object.entries(attrs)) d.setAttribute(k, v);
        document.body.append(d);
        d.click();
        d.remove();
    }, attrs);
    await p.waitForTimeout(1500);
    for (const [width, time] of [[360, 'day'], [430, 'night']]) {
        await p.setViewportSize({ width, height: 790 });
        await option('skyTime', time);
        await tap({ 'data-file': '비 오는 날의 아주 길고 긴 대화 이름이라서 한 줄에 다 들어가지 않는 것', 'data-avatar': 'default_Seraphina.png' });
        await p.waitForTimeout(120);
        check('a fast open shows nothing', await state() === 'hidden');
        await p.waitForTimeout(700);
        const v = await p.evaluate(() => {
            const el = document.querySelector('.mst-sk-cover');
            const r = document.getElementById('mst-loading').getBoundingClientRect();
            return el && { title: el.querySelector('b').textContent, full: r.left === 0 && r.top === 0 && Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight, over: el.querySelector('p').scrollWidth > innerWidth - 52, pic: getComputedStyle(el).backgroundImage.includes('/img/load/') };
        });
        check(`${width}: whose chat it is, over the whole screen`, v?.title === 'Seraphina에게 가는 중' && v.full && !v.over && v.pic, JSON.stringify(v));
        await shot(`loading-chat${width}`);
        await p.click('#mst-loading');
        check('a tap closes it', await state() === 'hidden');
        await p.waitForTimeout(400);
    }
    await tap({ 'data-file': 'unknown', 'data-avatar': 'nobody.png' });
    await p.waitForTimeout(700);
    check('no name: the chat file still opens a screen', await state() === 'sky');
    await p.click('#mst-loading');
    await p.evaluate(() => window.dispatchEvent(new CustomEvent('mst:chat-opening', { detail: { name: '봄바람' } })));
    await p.waitForTimeout(700);
    check('from the library', await p.textContent('.mst-sk-cover b') === '봄바람에게 가는 중');
    await p.evaluate(async () => { const c = SillyTavern.getContext(); await c.eventSource.emit(c.eventTypes.CHAT_CHANGED, c.getCurrentChatId()); });
    await p.waitForTimeout(1500);
    check('gone when the chat is there', await state() === 'hidden');
    await option('loading', false);
    await tap({ 'data-file': 'x1', 'data-avatar': 'default_Seraphina.png' });
    await p.waitForTimeout(500);
    check('option off: nothing', await state() === 'hidden');
    await option('loading', true);
    await option('design', 'sky');
    await finish();
})();
