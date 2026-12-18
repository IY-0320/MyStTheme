// Dreamcore theme 0.1.57: the ST Tailor script's ⌃ quick reply button opens MST's quick reply panel, the closed
// side panel tab has a 48px touch area and opens on finger lift, window pictures are fetched ahead. Android phone.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/theme17.cjs
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

(async () => {
    const browser = await chromium.launch();
    const context = await browser.newContext(require('./device.cjs').S22U);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const pics = new Set();
    page.on('request', (r) => { const m = r.url().match(/img\/(ph-[a-z]+)\.webp/); if (m) pics.add(m[1]); });
    console.log('\n[phone]');
    await page.goto(ST_URL);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.().extensionSettings?.MyStTheme, null, { timeout: 60000 });
    await page.waitForTimeout(2000);
    await page.evaluate(async (BASE) => {
        const c = SillyTavern.getContext();
        const mods = c.extensionSettings.MyStTheme.modules;
        for (const rec of Object.values(mods)) rec.enabled = false;
        mods['dream-theme'].enabled = true;
        const l = await import(`${BASE}/core/loader.js`);
        await l.syncModules();
        await c.selectCharacterById(c.characters.findIndex((x) => x.avatar === 'default_Seraphina.png'));
    }, BASE);
    await page.waitForTimeout(2000);

    // a stand-in for the Tailor button, with Tailor's own click handler
    const qr = await page.evaluate(async () => {
        const b = document.createElement('button');
        b.id = 'stt-qr-toggle'; b.className = 'stt-qr-toggle'; b.type = 'button';
        b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20"></svg>';
        let tailor = 0; b.addEventListener('click', () => { tailor++; });
        document.getElementById('leftSendForm').prepend(b);
        b.click();
        await new Promise((r) => setTimeout(r, 200));
        const opened = !!document.getElementById('mst-qr') && !document.getElementById('mst-qr').hidden;
        b.click();
        await new Promise((r) => setTimeout(r, 200));
        const closed = document.getElementById('mst-qr')?.hidden;
        b.remove();
        return { opened, closed, tailor };
    });
    check('Tailor ⌃ button opens and closes the MST quick reply panel', qr.opened && qr.closed, JSON.stringify(qr));
    check('Tailor\'s own handler does not also run (its bar is hidden here)', qr.tailor === 0, String(qr.tailor));

    // ST-QuickActions' ⌃ arrow (a div next to the wand, with its own click handler), in a chat and in the lobby
    const stqa = async (id = 'stqa_qr_arrow') => page.evaluate(async (id) => {
        const b = document.createElement('div');
        b.id = id; b.className = 'fa-solid interactable fa-chevron-up';
        let own = 0; b.addEventListener('click', () => { own++; });
        document.getElementById('leftSendForm').append(b);
        b.click();
        await new Promise((r) => setTimeout(r, 200));
        const opened = !!document.getElementById('mst-qr') && !document.getElementById('mst-qr').hidden;
        b.click();
        await new Promise((r) => setTimeout(r, 200));
        const closed = document.getElementById('mst-qr')?.hidden;
        b.remove();
        return { opened, closed, own };
    }, id);
    const qa = await stqa();
    check('QuickActions ⌃ arrow opens and closes the MST quick reply panel', qa.opened && qa.closed && qa.own === 0, JSON.stringify(qa));
    const sq = await stqa('qr_toggle_button');
    check('SimpleQRBarToggle chevron opens and closes the MST quick reply panel', sq.opened && sq.closed && sq.own === 0, JSON.stringify(sq));
    await page.evaluate(() => document.querySelector('#option_close_chat')?.click());
    await page.waitForTimeout(1500);
    const qaLobby = await stqa();
    check('QuickActions ⌃ arrow works in the lobby too', qaLobby.opened && qaLobby.closed && qaLobby.own === 0, JSON.stringify(qaLobby));
    await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.selectCharacterById(c.characters.findIndex((x) => x.avatar === 'default_Seraphina.png')); });
    await page.waitForTimeout(1500);

    // side tab
    await page.evaluate(() => { document.documentElement.classList.remove('mst-side-open'); document.documentElement.classList.add('mst-side-closed'); });
    await page.waitForTimeout(200);
    const tab = await page.evaluate(() => {
        const t = document.getElementById('mst-side-tab'); const r = t.getBoundingClientRect();
        const a = getComputedStyle(t, '::after');
        // a tap 40px from the edge, beside the thin tab, still lands on it
        const hit = document.elementFromPoint(r.left + 40, r.top + r.height / 2);
        return { w: Math.round(r.width), after: a.width, hit: t.contains(hit) || hit === t, x: r.left, y: r.top + r.height / 2 };
    });
    check('tab: thin to look at, 48px touch area', tab.w <= 24 && tab.after === '48px' && tab.hit, JSON.stringify(tab));
    await page.evaluate(({ x, y }) => {
        const t = document.getElementById('mst-side-tab');
        t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x + 30, clientY: y }));
        t.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x + 32, clientY: y + 2 }));
    }, tab);
    await page.waitForTimeout(200);
    check('tab opens on finger lift (no click needed)', await page.evaluate(() => document.documentElement.classList.contains('mst-side-open')));

    // 0.1.62: a tap on the tab opens the panel and presses nothing inside it (the 캐릭터 button sits under the finger)
    await page.evaluate(() => {
        const c = SillyTavern.getContext();
        const d = c.extensionSettings.MyStTheme.modules['dream-theme'];
        document.documentElement.classList.remove('mst-side-open'); document.documentElement.classList.add('mst-side-closed');
        if (d.data?.side) d.data.side.open = false;
        document.getElementById('right-nav-panel').classList.remove('openDrawer');
    });
    await page.waitForTimeout(300);
    const tp = await page.evaluate(() => { const t = document.getElementById('mst-side-tab').getBoundingClientRect(); return { x: t.left + t.width / 2, y: t.top + t.height / 2 }; });
    await page.touchscreen.tap(tp.x, tp.y);
    await page.waitForTimeout(1000);
    const ghost = await page.evaluate(() => ({ open: document.documentElement.classList.contains('mst-side-open'), right: document.getElementById('right-nav-panel').classList.contains('openDrawer') }));
    check('tab tap opens the panel and nothing under the finger', ghost.open && !ghost.right, JSON.stringify(ghost));
    // window pictures fetched ahead
    await page.waitForTimeout(1500);
    check('window photo strips fetched before any window opens', pics.size >= 5, [...pics].join(','));

    await page.evaluate(async (BASE) => { const c = SillyTavern.getContext(); c.extensionSettings.MyStTheme.modules['dream-theme'].enabled = false; const l = await import(`${BASE}/core/loader.js`); await l.syncModules(); }, BASE);
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => { const b = document.createElement('button'); b.id = 'stt-qr-toggle'; let n = 0; b.addEventListener('click', () => n++); document.body.append(b); b.click(); b.remove(); return n; });
    check('theme off: Tailor button works as before', after === 1, String(after));
    check('no page errors', errors.length === 0, errors.join(' / '));
    await browser.close();
    console.log(failed ? `${failed} failed` : 'all passed');
    process.exit(failed ? 1 : 0);
})();
