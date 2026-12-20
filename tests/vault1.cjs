// File vault (modules/file-vault + server-plugin/mst/sw.js): program files are kept and handed out
// without asking the server, data never is, an update empties the vault, MST missing twice makes it go
// away, switching the module off removes it and what it kept.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const ST_DATA = process.env.ST_DATA;
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${info ? ` (${info})` : ''}`); if (!ok) fails++; };
(async () => {
    const ping = await fetch(new URL('/api/plugins/mst/ping', ST_URL)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!ping || ping.version < '0.1.6') { console.log('  skip: MST server plugin 0.1.6 not installed'); return; }
    const b = await chromium.launch();
    const c = await b.newContext();
    const p = await c.newPage();
    const open = async () => { await p.waitForSelector('#mst-entry', { state: 'attached', timeout: 90000 }); await p.waitForTimeout(2500); };
    const setVault = (on) => p.evaluate(async (on) => {
        const c = SillyTavern.getContext(); const mods = c.extensionSettings.MyStTheme.modules;
        mods['file-vault'] = mods['file-vault'] || { options: {} }; mods['file-vault'].enabled = on; c.saveSettingsDebounced();
        const l = await import('/scripts/extensions/third-party/MyStTheme/core/loader.js'); await l.syncModules();
        await new Promise((r) => setTimeout(r, 1500));
    }, on);
    const kept = () => p.evaluate(async () => (await caches.has('mst-files-v1')) ? (await (await caches.open('mst-files-v1')).keys()).map((r) => new URL(r.url).pathname) : []);
    await p.goto(ST_URL); await open();
    await setVault(true);
    await p.reload(); await open();
    await p.reload(); await open();
    check('page is looked after by the vault', await p.evaluate(() => !!navigator.serviceWorker.controller));
    let k = await kept();
    check('program files are kept', k.length > 100 && k.includes('/script.js'), `${k.length} files`);
    check('version answer is kept', k.includes('/version'));
    check('no data is kept (api, user.css, characters, backgrounds, thumbnails, chats)', !k.some((x) => /^\/(api|characters|backgrounds|thumbnail|chats|user|User Avatars)\b/.test(x) || x === '/css/user.css'), k.filter((x) => /^\/(api|characters|backgrounds|thumbnail)/.test(x)).slice(0, 3).join(' '));

    // a kept file is handed out without the server: the server sees no request for it
    const seen = [];
    p.on('request', (r) => { if (r.url().endsWith('/script.js')) seen.push(r.url()); });
    const fromNet = [];
    const cdp = await c.newCDPSession(p); await cdp.send('Network.enable');
    cdp.on('Network.responseReceived', (e) => { if (e.response.url.endsWith('/script.js')) fromNet.push(e.response.fromServiceWorker); });
    await p.reload(); await open();
    check('script.js came from the vault', fromNet.length > 0 && fromNet.every(Boolean), JSON.stringify(fromNet));

    // an update (an extension's manifest changes) empties the vault before anything is handed out
    await p.evaluate(async () => { const cc = await caches.open('mst-files-v1'); await cc.put('/scripts/mst-sentinel.js', new Response('1')); });
    const man = path.join(__dirname, '..', 'manifest.json');
    const t = new Date();
    fs.utimesSync(man, t, t);
    await p.reload(); await open();
    k = await kept();
    check('after an update the old files are gone', !k.includes('/scripts/mst-sentinel.js'));
    check('and the vault fills again', k.length > 100, `${k.length} files`);

    // two loads in a row without MST: the vault removes itself
    await p.evaluate(async () => {
        const cc = await caches.open('mst-files-v1'); await cc.put('/scripts/mst-sentinel.js', new Response('1'));
        const m = await caches.open('mst-meta-v1'); const meta = await (await m.match('/meta')).json();
        await m.put('/meta', new Response(JSON.stringify({ ...meta, alive: false, misses: 1 })));
    });
    await p.reload(); await open();
    k = await kept();
    check('MST missing twice: the vault emptied itself', !k.includes('/scripts/mst-sentinel.js'));

    // switching the module off removes the worker and what it kept
    await setVault(false);
    const after = await p.evaluate(async () => ({ regs: (await navigator.serviceWorker.getRegistrations()).length, caches: (await caches.keys()).filter((x) => x.startsWith('mst-')) }));
    check('switched off: no worker, nothing kept', after.regs === 0 && after.caches.length === 0, JSON.stringify(after));
    await p.reload(); await open();
    check('after off the page is not looked after', await p.evaluate(() => !navigator.serviceWorker.controller));
    await b.close();
    console.log(fails ? `${fails} check(s) failed` : 'all checks passed');
    process.exitCode = fails ? 1 : 0;
})();
