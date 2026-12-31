// The ≡ button's switch, the theme's own switch, the wand menu's look and the line icons of the input row.
const { boot, option } = require('./sky-kit.cjs');
(async () => {
    const t = await boot('sky-wand', { tapHide: false });
    const { page, check, shot, finish, words } = t;
    await t.openChat();
    await page.waitForTimeout(800);
    const tap = async (sel) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.tap(); await page.waitForTimeout(350); };
    const seen = (sel) => page.evaluate((s) => !!document.querySelector(s)?.getClientRects().length, sel);
    const saved = (k) => page.evaluate((k) => SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].options[k], k);
    const root = (c) => page.evaluate((c) => document.documentElement.classList.contains(c), c);

    // ---- icons: a button with the "Ad" sign, by class and as another extension's inline choice
    await page.evaluate(() => {
        const a = document.createElement('div'); a.id = 'other_ad'; a.className = 'fa-solid fa-ad interactable'; a.title = 'Ad';
        const b = document.createElement('div'); b.id = 'other_ad_2'; b.className = 'fa-solid interactable'; b.title = 'Ad 2'; b.style.setProperty('--x-glyph', '"\uf641"');
        document.getElementById('rightSendForm').prepend(a, b);
    });
    await page.waitForTimeout(400);
    const line = (sel) => page.evaluate((s) => { const c = getComputedStyle(document.querySelector(s), '::before'); return [c.content, (c.maskImage || c.webkitMaskImage).slice(0, 14)].join(' '); }, sel);
    for (const s of ['#extensionsMenuButton', '#other_ad', '#other_ad_2']) check(`${s} is a line icon`, (await line(s)) .startsWith('"" url("data:'), await line(s));

    // ---- ≡
    check('the ≡ button is away at first', !(await seen('#options_button')));
    await shot('row');
    const openLook = async () => { await page.evaluate(() => document.querySelector('#mst-entry .mst-entry-head').click()); await page.waitForTimeout(400); await tap('.mst-tab[data-tab="look"]'); };
    const shut = async () => { await page.evaluate(() => document.querySelector('#mst-settings [data-action="close"]').click()); await page.waitForTimeout(300); };
    await openLook();
    await shot('look');
    await tap('[data-toggle="st"]');
    check('its switch brings it back', await seen('#options_button') && await saved('skyStMenu') === true && await page.locator('[data-toggle="st"]').getAttribute('aria-checked') === 'true');
    await tap('[data-page="put"]');
    await page.waitForSelector('.mst-sk-putlist');
    const inList = () => page.evaluate(() => [...document.querySelectorAll('.mst-sk-putlist > div')].map((d) => d.textContent.trim()).some((x) => x.includes('≡')));
    check('and it stands in the list of buttons', await inList());
    await page.evaluate(() => [...document.querySelectorAll('.mst-sk-putlist > div')].find((d) => d.textContent.includes('≡')).querySelector('[data-out]').click());
    check('taken out there, the switch follows', !(await inList()) && await saved('skyStMenu') === false && !(await seen('#options_button')));
    await page.evaluate(() => document.querySelector('[data-add="st"]').click());
    check('put in again there', await inList() && await saved('skyStMenu') === true && await seen('#options_button'));
    await tap('.mst-sk-set-back');
    await tap('[data-toggle="st"]');
    check('and off again', !(await seen('#options_button')) && await saved('skyStMenu') === false);

    // ---- the theme off and on
    await tap('[data-toggle="on"]');
    await page.waitForTimeout(900);
    const on = () => page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].enabled);
    check('the theme goes off from its own screen', !(await root('mst-dream')) && !(await root('mst-sky')) && await on() === false);
    check('SillyTavern has its own ≡ back', await page.evaluate(() => getComputedStyle(document.getElementById('options_button')).display !== 'none' && !document.getElementById('options_button').classList.contains('mst-sk-put-off')));
    await shot('off');
    const back = page.locator('[data-role="enabled"][data-module="dream-theme"]');
    check('the switch to bring it back is in sight', await back.isVisible());
    if (process.env.RELOAD !== '0') {
        await page.waitForTimeout(2500);
        await page.reload();
        await page.waitForFunction(() => { try { return !!SillyTavern.getContext().extensionSettings.MyStTheme && !document.getElementById('preloader') && !!document.querySelector('#mst-entry .mst-entry-head'); } catch { return false; } }, null, { timeout: 60000 });
        await page.waitForTimeout(1500);
        check('still off after a reload', !(await root('mst-dream')) && await on() === false);
        await openLook();
    }
    await back.scrollIntoViewIfNeeded();
    await back.tap();
    await page.waitForTimeout(1500);
    check('on again', await root('mst-sky') && await on() === true);
    check('the screen has the theme back', await seen('[data-toggle="on"]'));
    await shot('on-again');
    await shut();
    await t.openChat();
    await page.waitForTimeout(900);

    // ---- the wand menu
    await page.evaluate(() => {
        const rows = [['fa-book-open', '긴 이름을 가진 다른 기능의 설정 열기'], ['fa-layer-group', '층 관리'], ['fa-code-compare', '비교'], ['fa-toolbox', '모음'], ['fa-scissors', '자르기'], ['fa-id-card-clip', '이름표'], ['fa-panorama', '그림']];
        for (const [i, [fa, name]] of rows.entries()) {
            const d = document.createElement('div'); d.id = `other_row_${i}`; d.className = 'list-group-item flex-container flexGap5 interactable';
            d.innerHTML = `<div class="fa-solid ${fa} extensionsMenuExtensionButton"></div><span>${name}</span>`;
            document.getElementById('extensionsMenu').append(d);
        }
        const p = document.createElement('div'); p.id = 'other_row_pic'; p.className = 'list-group-item flex-container flexGap5';
        p.innerHTML = '<div class="extensionsMenuExtensionButton"><img alt="" src="/img/ai4.png" style="width:20px;height:20px"></div><span>그림을 가진 기능</span>';
        const h = document.createElement('div'); h.id = 'other_row_hidden'; h.className = 'list-group-item'; h.style.display = 'none'; h.textContent = '숨은 줄';
        document.getElementById('extensionsMenu').append(p, h);
    });
    const rowsOf = () => page.evaluate(() => {
        const m = document.getElementById('extensionsMenu'); const b = m.getBoundingClientRect(); const f = document.getElementById('send_form').getBoundingClientRect();
        const rows = [...m.querySelectorAll(':scope > .extension_container > div, :scope > div:not(.extension_container)')].filter((r) => r.getClientRects().length);
        return { inside: b.left >= 0 && b.right <= innerWidth && b.top >= 0, above: b.bottom <= f.bottom, small: rows.filter((r) => r.getBoundingClientRect().height < 43).map((r) => r.id), faint: rows.filter((r) => Number(getComputedStyle(r).opacity) < 1).map((r) => r.id),
            hidden: !!document.getElementById('other_row_hidden').getClientRects().length, scroll: m.scrollHeight > m.clientHeight, n: rows.length,
            solid: [...m.querySelectorAll('[class*="fa-"]')].filter((e) => e.getClientRects().length && getComputedStyle(e, '::before').content !== '""').map((e) => e.className),
            x: new Set(rows.map((r) => Math.round((r.querySelector('span') ?? r).getBoundingClientRect().left))).size, box: [b.left, b.top, b.right, b.bottom].map(Math.round) };
    });
    for (const [color, time] of [['dawn', 'day'], ['dawn', 'night'], ['film', 'day'], ['film', 'night'], ['mist', 'day'], ['mist', 'night']]) {
        await option(page, 'skyColor', color); await option(page, 'skyTime', time);
        await page.waitForTimeout(500);
        await tap('#extensionsMenuButton'); await page.waitForTimeout(700);
        const r = await rowsOf();
        if (color === 'dawn') {
            check(`the wand menu is on the screen (${time})`, r.inside && r.above, JSON.stringify(r.box));
            check(`rows as wide as a finger, in full ink (${time})`, !r.small.length && !r.faint.length, JSON.stringify([r.small, r.faint]));
            check(`a row that is hidden stays hidden (${time})`, !r.hidden);
            check(`all known icons are lines (${time})`, !r.solid.length, r.solid.join(' | '));
        }
        const w = await words('#extensionsMenu');
        check(`readable (${color} ${time})`, !w.length, JSON.stringify(w).slice(0, 300));
        await shot(`wand-${color}-${time}`);
        await page.touchscreen.tap(190, 40); await page.waitForTimeout(500);
        check(`a tap outside shuts it (${color} ${time})`, !(await seen('#extensionsMenu')));
    }
    // a row still does what it did
    await page.evaluate(() => { window.__hit = 0; document.getElementById('other_row_6').addEventListener('click', () => { window.__hit++; }); });
    await tap('#extensionsMenuButton'); await page.waitForTimeout(500);
    await tap('#other_row_6');
    check('a tap on a row reaches its extension', await page.evaluate(() => window.__hit) === 1);
    await finish();
})();
