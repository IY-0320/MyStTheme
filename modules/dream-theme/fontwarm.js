// Windows blinked the first time they opened: their words needed pieces of the theme's web fonts that were
// not fetched yet (Korean fonts come in many small unicode-range pieces), so the text showed in a fallback
// font and then swapped. Once SillyTavern is idle, fetch just the pieces for the characters the page and
// MST's own files use, plus the icon and code fonts SillyTavern's windows use. Once per page, in small steps.

import { getModuleState } from '../../core/loader.js';

const THEME_FAMILIES = ['Gowun Dodum', 'Gaegu'];
const OTHER_FONTS = ['900 16px "Font Awesome 6 Free"', '400 16px "Font Awesome 6 Brands"', '16px "Noto Sans Mono"'];

const PLACES = ['#top-settings-holder', '#movingDivs', '#form_sheld', '#leftNavPanel', 'body > [id^="mst-"]'];

const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 300));
const nextIdle = () => new Promise((r) => idle(r));

/** Every non-ASCII character in a text, once. */
function charsOf(text, into) {
    for (const ch of text) if (ch.charCodeAt(0) > 0x7f) into.add(ch);
}

/**
 * @param {any} ctx
 * @param {string[]} [families] the design's own fonts
 */
export function warmFonts(ctx, families = THEME_FAMILIES) {
    let stopped = false;
    ctx.cleanup(() => { stopped = true; });

    const run = async () => {
        await nextIdle();
        if (stopped) return;
        const chars = new Set();
        // the drawers and bars, closed ones included (textContent reads hidden parts too); not the chat itself,
        // whose words are on screen already and can be long
        for (const sel of PLACES) {
            for (const el of document.querySelectorAll(sel)) charsOf(el.textContent || '', chars);
            await nextIdle();
            if (stopped) return;
        }
        // MST's own files: windows draw their words from these when they open. The resource list can be full
        // on a big setup, so the files of the modules that are on are added by name too.
        const base = new URL('../../', import.meta.url).href;
        const own = new Set(performance.getEntriesByType('resource')
            .map((e) => e.name.split('?')[0])
            .filter((u) => u.startsWith(base) && u.endsWith('.js')));
        for (const id of (await import('../../core/registry.js')).MODULES.map((m) => m.id)) {
            if (getModuleState(id)?.status === 'on') own.add(`${base}modules/${id}/index.js`);
        }
        for (const url of own) {
            if (stopped) return;
            try {
                const res = await fetch(url, { cache: 'force-cache' });
                if (res.ok) charsOf(await res.text(), chars);
            } catch { /* skip */ }
            await nextIdle();
        }
        const text = [...chars].join('') + 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        for (const family of families) {
            if (stopped) return;
            try { await document.fonts.load(`16px "${family}"`, text); } catch { /* skip */ }
            await nextIdle();
        }
        // two small pictures SillyTavern's drawers use the first time they open
        for (const src of ['/img/down-arrow.svg', '/img/times-circle.svg']) {
            const img = new Image();
            img.src = src;
            img.decode?.().catch(() => {});
        }
        for (const font of OTHER_FONTS) {
            if (stopped) return;
            try { await document.fonts.load(font, 'a\uf000'); } catch { /* skip */ }
            await nextIdle();
        }
    };
    // once SillyTavern is up, MST's other modules are on (their words are read too) and it has settled
    let timer = 0;
    ctx.on(ctx.st().eventTypes.APP_READY, () => { if (!timer && !stopped) timer = setTimeout(run, 6000); });
    ctx.cleanup(() => clearTimeout(timer));
}
