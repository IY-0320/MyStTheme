// Preset folders: the detail window (preset-folders/detail.js).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/conv7.cjs
// Saves test Chat Completion presets per case and removes them (and their
// trash copies) at the end.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const CASES = [
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
    { name: 'phone', context: require('./device.cjs').S22U },
];
const namesFor = (n) => [`PFW-${n} Alpha`, `PFW-${n} Beta`, `PFW-${n} Gamma`, `PFW-${n} Delta_one`];

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const setModules = (page, map) => page.evaluate(async ({ map, BASE }) => {
    const c = SillyTavern.getContext();
    for (const rec of Object.values(c.extensionSettings.MyStTheme.modules)) rec.enabled = false;
    for (const [id, on] of Object.entries(map)) c.extensionSettings.MyStTheme.modules[id].enabled = on;
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, BASE });

const presets = (page, list, del) => page.evaluate(async ({ list, del }) => {
    const c = SillyTavern.getContext();
    const preset = structuredClone(c.chatCompletionSettings);
    for (const name of list) {
        await fetch(`/api/presets/${del ? 'delete' : 'save'}`, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ apiId: 'openai', name, preset }) });
    }
}, { list, del });

async function boot(page) {
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
}

const M = (page, fn, arg) => page.evaluate(async ({ src, arg, BASE }) => {
    const m = await import(`${BASE}/modules/preset-folders/model.js`);
    // eslint-disable-next-line no-new-func
    return new Function('M', 'arg', `return (${src})(M, arg)`)(m, arg);
}, { src: fn.toString(), arg, BASE });

const options = (page) => page.$$eval('#settings_preset_openai option', (o) => o.map((x) => x.textContent));
const vis = (page, sel) => page.locator(`${sel} >> visible=true`).first();

async function touchDrag(page, client, from, to) {
    const a = await from.boundingBox();
    const b = await to.boundingBox();
    const p = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
    const q = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    await page.waitForTimeout(600);
    for (let i = 1; i <= 8; i++) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x + (q.x - p.x) * i / 8, y: p.y + (q.y - p.y) * i / 8 }] });
        await page.waitForTimeout(30);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function run(cs) {
    console.log(`\n[${cs.name}]`);
    const touch = cs.name === 'phone';
    const N = namesFor(cs.name);
    const [A, B, G, DL] = N;
    const A2 = `${A} 2`;
    const browser = await chromium.launch();
    const context = await browser.newContext(cs.context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).split('\n').slice(0, 4).join(' / ')));
    await boot(page);
    await setModules(page, {});
    await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    // leftovers from a run that stopped early
    await presets(page, [...N, `${A} 2`, `PFW-${cs.name} Delta one`], true);
    await presets(page, N, false);
    await page.waitForTimeout(500);
    await boot(page);
    await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    await page.evaluate(() => {
        const rec = SillyTavern.getContext().extensionSettings.MyStTheme.modules['preset-folders'];
        if (rec) delete rec.data;
    });
    const st = await setModules(page, { 'preset-folders': true });
    check('module loads', st[0] === 'on', st[0]);
    await M(page, (m) => { m.D().view = 'mine'; m.save(); });

    // open from the button next to the preset box
    await page.evaluate(() => {
        if (!document.querySelector('#left-nav-panel.openDrawer')) document.querySelector('#ai-config-button .drawer-toggle')?.click();
    });
    await page.waitForTimeout(700);
    const btn = page.locator('#mst-pf-detail-button');
    check('folder button next to the preset box', await btn.count() === 1);
    await btn.scrollIntoViewIfNeeded();
    if (touch) await btn.tap(); else await btn.click();
    await page.waitForSelector('.mst-pfw', { timeout: 3000 });
    await page.waitForTimeout(300);
    const box = await page.evaluate(() => {
        const r = document.querySelector('.mst-pfw').getBoundingClientRect();
        return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, narrow: document.querySelector('.mst-pfw').classList.contains('mst-pfw-narrow') };
    });
    check('window inside the screen', box.l >= -1 && box.t >= -1 && box.r <= box.vw + 1 && box.b <= box.vh + 1, JSON.stringify(box));
    check(touch ? 'phone layout' : 'side layout', box.narrow === touch);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/pfw-${cs.name}-open.png` });
    // the drawer stays open
    check('drawer stays open', await page.evaluate(() => !!document.querySelector('#left-nav-panel.openDrawer')));

    // new folder
    if (touch) await vis(page, '.mst-pfw [data-act="pickfolder"]').tap();
    const tapOrClick = (loc) => (touch ? loc.tap() : loc.click());
    await tapOrClick(vis(page, '.mst-pfw [data-act="newfolder"]'));
    await page.waitForTimeout(200);
    const FOLDER = `시험 폴더 ${cs.name}`;
    await page.fill('.mst-pfw [data-field="fname"]', FOLDER);
    await page.keyboard.press('Tab');
    await page.waitForTimeout(200);
    const fid = await M(page, (m, name) => m.D().folders.find((f) => f.name === name)?.id ?? null, FOLDER);
    check('new folder made and named', !!fid);
    await tapOrClick(vis(page, '.mst-pfw [data-swatch], .mst-pfw .mst-pfw-swatch:nth-child(3)'));
    await page.waitForTimeout(150);
    check('folder color picked', await M(page, (m, id) => /^#/.test(m.D().folders.find((f) => f.id === id)?.color || ''), fid));
    await page.fill('.mst-pfw [data-field="fmemo"]', '폴더 메모');
    await page.waitForTimeout(900);
    check('folder memo saved', await M(page, (m, id) => m.D().folders.find((f) => f.id === id)?.memo, fid) === '폴더 메모');

    // all presets, search
    if (touch && !(await page.locator('.mst-pfw-chips [data-scope=":all"]').isVisible())) await vis(page, '.mst-pfw [data-act="pickfolder"]').tap();
    await tapOrClick(vis(page, '.mst-pfw [data-scope=":all"]'));
    await page.fill('.mst-pfw [data-field="query"]', `PFW-${cs.name}`);
    await page.waitForTimeout(200);
    const listed = await page.$$eval('.mst-pfw-list .mst-pfw-prow', (els) => els.map((e) => e.dataset.name));
    check('search shows the test presets', N.every((n) => listed.includes(n)) && listed.length === N.length, listed.join(', '));

    // open a row, move by menu
    await tapOrClick(page.locator(`.mst-pfw-prow[data-name="${A}"]`));
    await page.waitForSelector('.mst-pfw-openrow');
    await tapOrClick(page.locator('.mst-pfw [data-act="move1"]'));
    await tapOrClick(page.locator('.mst-pfw-menu .mst-pfw-mitem', { hasText: FOLDER }));
    await page.waitForTimeout(200);
    check('moved by menu', await M(page, (m, a) => m.folderOf(a.name, m.build()) === a.id, { name: A, id: fid }));

    // memo
    await page.fill('.mst-pfw [data-field="pmemo"]', '프리셋 메모');
    await page.waitForTimeout(900);
    check('preset memo autosaved', await M(page, (m, n) => m.noteOf(n), A) === '프리셋 메모');

    // rename
    await page.fill('.mst-pfw [data-field="pname"]', A2);
    await tapOrClick(page.locator('.mst-pfw [data-act="rename1"]'));
    await page.waitForFunction((n) => [...document.querySelectorAll('#settings_preset_openai option')].some((o) => o.textContent === n), A2, { timeout: 5000 }).catch(() => {});
    const opts = await options(page);
    check('rename: box shows the new name', opts.includes(A2) && !opts.includes(A));
    const keeps = await M(page, (m, a) => ({ note: m.noteOf(a.to), inFolder: m.folderOf(a.to, m.build()) === a.id }), { to: A2, id: fid });
    check('rename keeps memo and folder', keeps.note === '프리셋 메모' && keeps.inFolder, JSON.stringify(keeps));
    const files = await page.evaluate(async (a) => {
        const c = SillyTavern.getContext();
        const r = await fetch('/api/settings/get', { method: 'POST', headers: c.getRequestHeaders(), body: '{}' });
        const j = await r.json();
        return { old: j.openai_setting_names.includes(a.old), neu: j.openai_setting_names.includes(a.neu) };
    }, { old: A, neu: A2 });
    check('rename: file renamed on the server', !files.old && files.neu, JSON.stringify(files));

    // drag Beta into the folder
    await page.fill('.mst-pfw [data-field="query"]', `PFW-${cs.name}`);
    await page.waitForTimeout(200);
    const rowB = page.locator(`.mst-pfw-prow[data-name="${B}"]`);
    if (touch) {
        const target = page.locator(`.mst-pfw-chips [data-id="${fid}"]`);
        await target.scrollIntoViewIfNeeded();
        const client = await context.newCDPSession(page);
        await touchDrag(page, client, rowB, target);
    } else {
        const target = page.locator(`.mst-pfw-side [data-id="${fid}"]`);
        const a = await rowB.boundingBox();
        const b = await target.boundingBox();
        await page.mouse.move(a.x + 40, a.y + a.height / 2);
        await page.mouse.down();
        for (let i = 1; i <= 10; i++) await page.mouse.move(a.x + 40 + (b.x + 40 - a.x - 40) * i / 10, a.y + a.height / 2 + (b.y + b.height / 2 - a.y - a.height / 2) * i / 10);
        await page.mouse.up();
    }
    await page.waitForTimeout(300);
    check(touch ? 'hold-and-drag into a folder' : 'drag into a folder', await M(page, (m, a) => m.folderOf(a.name, m.build()) === a.id, { name: B, id: fid }));
    check('no ghost left', await page.locator('.mst-pfw-ghost').count() === 0);

    // favorite
    await tapOrClick(page.locator(`.mst-pfw-prow[data-name="${DL}"] .mst-pfw-star`));
    await page.waitForTimeout(150);
    check('star adds to favorites', await M(page, (m, n) => m.D().favorites.includes(n), DL));

    // trash and restore
    await tapOrClick(page.locator(`.mst-pfw-prow[data-name="${G}"]`));
    await tapOrClick(page.locator('.mst-pfw [data-act="trash1"]'));
    await tapOrClick(page.locator('.mst-pfw [data-act="trashyes"]'));
    await page.waitForFunction((n) => ![...document.querySelectorAll('#settings_preset_openai option')].some((o) => o.textContent === n), G, { timeout: 5000 }).catch(() => {});
    check('trash: preset gone from the box', !(await options(page)).includes(G));
    const tl = await M(page, async (m, n) => (await m.trashList()).filter((t) => t.name === n).length, G);
    check('trash: kept in the trash', tl === 1);
    await tapOrClick(page.locator('.mst-pfw [data-act="trashview"]'));
    await page.waitForSelector('.mst-pfw [data-restore]', { timeout: 3000 }).catch(() => {});
    await tapOrClick(vis(page, '.mst-pfw [data-restore]'));
    await page.waitForFunction((n) => [...document.querySelectorAll('#settings_preset_openai option')].some((o) => o.textContent === n), G, { timeout: 5000 }).catch(() => {});
    check('restore: preset back in the box', (await options(page)).includes(G));
    const restoredOk = await page.evaluate(async (n) => {
        const c = SillyTavern.getContext();
        const r = await fetch('/api/settings/get', { method: 'POST', headers: c.getRequestHeaders(), body: '{}' });
        return (await r.json()).openai_setting_names.includes(n);
    }, G);
    check('restore: file back on the server', restoredOk);

    // trash again, then purge from the trash
    await M(page, (m, n) => m.trashPresets([n]), G);
    await page.waitForTimeout(200);
    // leave the trash view and come back so it reads the trash again
    await tapOrClick(page.locator('.mst-pfw [data-act="trashview"]'));
    await page.waitForTimeout(200);
    await tapOrClick(page.locator('.mst-pfw [data-act="trashview"]'));
    await page.waitForSelector('.mst-pfw [data-purge]', { timeout: 3000 }).catch(() => {});
    const path = await M(page, async (m, n) => (await m.trashList()).find((t) => t.name === n)?.path, G);
    await tapOrClick(vis(page, '.mst-pfw [data-purge]'));
    await tapOrClick(page.locator('.mst-pfw [data-act="purgeyes"]'));
    await page.waitForTimeout(800);
    const gone = await M(page, async (m, n) => !(await m.trashList()).some((t) => t.name === n), G);
    const fileGone = await page.evaluate(async (p) => (await fetch(`/${String(p).replace(/^\/+/, "")}`)).status !== 200, path);
    check('purge: gone from the trash and the file deleted', gone && fileGone, path);
    await tapOrClick(page.locator('.mst-pfw [data-act="trashview"]'));

    // tidy names with a preview
    await tapOrClick(page.locator('.mst-pfw [data-act="select"]'));
    await page.fill('.mst-pfw [data-field="query"]', `PFW-${cs.name}`);
    await page.waitForTimeout(200);
    await tapOrClick(page.locator(`.mst-pfw-prow[data-name="${DL}"]`));
    await tapOrClick(page.locator('.mst-pfw [data-act="rename"]'));
    await page.locator('.mst-pfw [data-r="underscore"]').check();
    await page.waitForTimeout(200);
    const pv = await page.$$eval('.mst-pfw-pv', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    check('tidy names: preview shows the new name', pv.some((t) => t.includes(`PFW-${cs.name} Delta one`)), pv.join(' | '));
    await tapOrClick(page.locator('.mst-pfw [data-act="renameyes"]'));
    await page.waitForFunction((n) => [...document.querySelectorAll('#settings_preset_openai option')].some((o) => o.textContent === n), `PFW-${cs.name} Delta one`, { timeout: 5000 }).catch(() => {});
    check('tidy names: renamed', (await options(page)).includes(`PFW-${cs.name} Delta one`));
    check('tidy names: favorite follows', await M(page, (m, n) => m.D().favorites.includes(n), `PFW-${cs.name} Delta one`));
    await tapOrClick(page.locator('.mst-pfw [data-act="select"]'));

    // duplicates (all test presets have the same content)
    await tapOrClick(page.locator('.mst-pfw [data-act="tools"]'));
    await tapOrClick(page.locator('.mst-pfw-menu .mst-pfw-mitem', { hasText: '같은 내용 찾기' }));
    await page.waitForTimeout(1500);
    check('duplicates found', await page.locator('.mst-pfw-list .mst-pfw-prow').count() >= 2);
    await page.screenshot({ path: `${process.env.SHOT_DIR || '.'}/pfw-${cs.name}-dups.png` });

    // window still inside the screen after all that
    const box2 = await page.evaluate(() => {
        const r = document.querySelector('.mst-pfw').getBoundingClientRect();
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
    });
    check('window still inside the screen', box2);

    // the head button of the list popup opens it too
    await tapOrClick(page.locator('.mst-pfw [data-act="close"]'));
    check('close button', await page.locator('.mst-pfw').count() === 0);
    const sel = page.locator('#settings_preset_openai');
    await sel.scrollIntoViewIfNeeded();
    await tapOrClick(sel);
    await page.waitForSelector('.mst-pf-pop', { timeout: 2000 });
    await tapOrClick(page.locator('.mst-pf-pop [data-act="detail"]'));
    await page.waitForTimeout(300);
    check('list head opens the window', await page.locator('.mst-pfw').count() === 1 && await page.locator('.mst-pf-pop').count() === 0);

    await M(page, (m) => m.purge(null)).catch(() => {});
    // module off
    await setModules(page, {});
    await page.waitForTimeout(300);
    check('module off: window and buttons gone', await page.locator('.mst-pfw, #mst-pf-detail-button, #mst-pf-button').count() === 0);
    check('no page errors', errors.length === 0, errors.join(' | '));

    // cleanup
    await page.evaluate(() => {
        const sel = document.getElementById('settings_preset_openai');
        const o = [...sel.options].find((x) => x.textContent === 'Default');
        if (o) $(sel).val(o.value).trigger('change');
    });
    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        delete c.extensionSettings.MyStTheme.modules['preset-folders'].data;
        c.saveSettingsDebounced();
    });
    await page.waitForTimeout(800);
    await presets(page, [A, A2, B, G, DL, `PFW-${cs.name} Delta one`], true);
    await browser.close();
}

(async () => {
    for (const cs of CASES) await run(cs);
    const browser = await chromium.launch();
    const page = await browser.newPage();
    await boot(page);
    await page.evaluate(() => $('#main_api').val('textgenerationwebui').trigger('change'));
    await page.waitForTimeout(1500);
    await browser.close();
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
