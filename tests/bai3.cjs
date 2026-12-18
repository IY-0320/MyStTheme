// World book phone layout 0.1.61: a closed entry is two short lines, depth shows only for @D, SillyTavern's open toggle
// still works, turning it off restores the original. User's phone.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/bai3.cjs
const { chromium } = require('playwright');
const { S22U } = require('./device.cjs');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

(async () => {
    const browser = await chromium.launch();
    const page = await (await browser.newContext(S22U)).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    console.log('\n[phone]');
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2000);
    const set = (on) => page.evaluate(async ({ BASE, on }) => {
        const c = SillyTavern.getContext();
        const mods = c.extensionSettings.MyStTheme.modules;
        for (const rec of Object.values(mods)) rec.enabled = false;
        mods['wi-phone'].enabled = on;
        await (await import(`${BASE}/core/loader.js`)).syncModules();
    }, { BASE, on });
    await set(false);
    await page.evaluate(() => document.querySelector('#WI-SP-button .drawer-toggle').click());
    await page.waitForTimeout(800);
    await page.selectOption('#world_editor_select', { label: 'Eldoria' });
    await page.waitForTimeout(2000);
    const h = () => page.evaluate(() => document.querySelector('#world_popup_entries_list .world_entry .inline-drawer-header').getBoundingClientRect().height);
    const before = await h();
    await set(true);
    await page.waitForTimeout(400);
    const after = await h();
    check('closed entry shorter', after < before * 0.75 && after < 110, `${Math.round(before)} -> ${Math.round(after)} px`);
    const rows = await page.evaluate(() => {
        const hd = document.querySelector('#world_popup_entries_list .world_entry .inline-drawer-header');
        const top = (sel) => Math.round(hd.querySelector(sel).getBoundingClientRect().top);
        return { title: top('textarea[name="comment"]'), state: top('select[name="entryStateSelector"]'), pos: top('select[name="position"]'), del: top('.delete_entry_button'), order: top('input[name="order"]') };
    });
    check('line 1: title and state; line 2: position, order, buttons', rows.title === rows.state && rows.pos > rows.title && Math.abs(rows.del - rows.pos) < 12 && Math.abs(rows.order - rows.pos) < 4, JSON.stringify(rows));
    const depth = await page.evaluate(async () => {
        const hd = document.querySelector('#world_popup_entries_list .world_entry .inline-drawer-header');
        const box = () => hd.querySelector('input[name="depth"]').closest('.world_entry_form_control');
        const hidden = getComputedStyle(box()).display === 'none';
        const sel = hd.querySelector('select[name="position"]');
        const old = sel.value;
        sel.value = [...sel.options].find((o) => o.textContent.includes('@D'))?.value ?? '4';
        jQuery(sel).trigger('input').trigger('change');
        await new Promise((r) => setTimeout(r, 600));
        const shown = getComputedStyle(box()).display !== 'none';
        sel.value = old;
        jQuery(sel).trigger('input').trigger('change');
        await new Promise((r) => setTimeout(r, 600));
        return { hidden, shown };
    });
    check('depth hidden for ↑Char, shown for @D', depth.hidden && depth.shown, JSON.stringify(depth));
    await page.evaluate(() => document.querySelector('#world_popup_entries_list .world_entry .inline-drawer-toggle').click());
    await page.waitForTimeout(600);
    const opened = await page.evaluate(() => getComputedStyle(document.querySelector('#world_popup_entries_list .world_entry .inline-drawer-content')).display !== 'none');
    check('the ▾ still opens the entry', opened);
    await set(false);
    await page.waitForTimeout(400);
    const back = await page.evaluate(() => getComputedStyle(document.querySelector('#world_popup_entries_list .world_entry .inline-drawer-header')).display);
    check('off: SillyTavern layout back', back === 'flex', back);
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
    console.log(failed ? `\n${failed} failed` : '\nall passed');
    process.exit(failed ? 1 : 0);
})();
