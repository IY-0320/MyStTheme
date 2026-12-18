// Checks for the features that use SillyTavern internals
// (recent-direct fastList, prompt-list-lite JS parts, worldinfo-lite autocomplete).
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/speed4.cjs
// Needs Seraphina. Switches the API to Chat Completion during the test and back at the end.
const { chromium, devices } = require('playwright');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

async function open(context) {
    const page = await context.newPage();
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(String(e.stack || e).split('\n').slice(0, 6).join(' / ')));
    await page.goto(ST_URL);
    await page.waitForSelector('#mst-settings', { state: 'attached', timeout: 60000 });
    return page;
}

const setModules = (page, map, options = {}) => page.evaluate(async ({ map, options, BASE }) => {
    const c = SillyTavern.getContext();
    for (const [id, on] of Object.entries(map)) {
        c.extensionSettings.MyStTheme.modules[id].enabled = on;
        Object.assign(c.extensionSettings.MyStTheme.modules[id].options, options[id] ?? {});
    }
    c.saveSettingsDebounced();
    const loader = await import(`${BASE}/core/loader.js`);
    await loader.syncModules();
    return Object.keys(map).map((id) => loader.getModuleState(id)?.status);
}, { map, options, BASE });

const allOff = (page) => page.evaluate(async (BASE) => {
    const c = SillyTavern.getContext();
    for (const rec of Object.values(c.extensionSettings.MyStTheme.modules)) rec.enabled = false;
    c.saveSettingsDebounced();
    await (await import(`${BASE}/core/loader.js`)).syncModules();
}, BASE);

const flush = (page) => page.waitForTimeout(2600); // settings save is debounced

(async () => {
    const browser = await chromium.launch();

    // ---------------- recent chats from memory
    console.log('\n[recent-direct: fastList]');
    {
        const context = await browser.newContext({ viewport: { width: 1300, height: 850 } });
        let page = await open(context);
        await allOff(page);
        await setModules(page, { 'recent-direct': true });
        await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('mst:recent-chats')) localStorage.removeItem(k); });
        await flush(page);
        await page.reload();
        await page.waitForSelector('#chat .recentChat', { timeout: 20000 });
        await page.waitForTimeout(800);
        check('list stored after first visit', await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('mst:recent-chats'))));

        // A new chat appears on the server; the stored list does not have it yet.
        await page.evaluate(async () => {
            const c = SillyTavern.getContext();
            const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
            const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }, { name: ch.name, is_user: false, send_date: Date.now(), mes: 'mst fresh chat' }];
            await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: 'mst-fresh', chat, avatar_url: ch.avatar, force: true }) });
        });
        const requests = [];
        page.on('request', (r) => { if (r.url().endsWith('/api/chats/recent')) requests.push(r); });
        // Record every list the home screen draws, from the very start of the page.
        await page.addInitScript(() => {
            window.__mstLists = [];
            new MutationObserver(() => {
                const files = [...document.querySelectorAll('#chat .welcomePanel .recentChat')].map((r) => r.getAttribute('data-file')).join(' , ');
                if (files && window.__mstLists[window.__mstLists.length - 1] !== files) window.__mstLists.push(files);
            }).observe(document, { childList: true, subtree: true });
        });
        await page.reload();
        await page.waitForSelector('#chat .recentChat', { timeout: 20000 });
        await page.waitForTimeout(3000);
        const first = (await page.evaluate(() => window.__mstLists[0] ?? '')).split(' , ');
        check('stored list shown first (without the new chat)', !first.includes('mst-fresh'), first.join(' , '));
        await page.waitForFunction(() => [...document.querySelectorAll('#chat .recentChat')].some((r) => r.getAttribute('data-file') === 'mst-fresh'), null, { timeout: 15000 }).catch(() => {});
        const after = await page.evaluate(() => [...document.querySelectorAll('#chat .recentChat')].map((r) => r.getAttribute('data-file')));
        check('home screen redrawn with the new chat', after.includes('mst-fresh'), after.join(' , '));
        check('only one request to the server', requests.length === 1, `${requests.length}`);
        check('one welcome panel on screen', (await page.locator('#chat .welcomePanel').count()) === 1);

        // cleanup the extra chat
        await page.evaluate(async () => {
            const c = SillyTavern.getContext();
            const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
            await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: 'mst-fresh.jsonl', avatar_url: ch.avatar }) });
        });
        await allOff(page);
        await flush(page);
        check('no page errors', page.errors.length === 0, page.errors.join(' | '));
        await context.close();
    }

    // ---------------- prompt manager
    console.log('\n[prompt-list-lite: desktop]');
    {
        const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
        const page = await open(context);
        await allOff(page);
        await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
        await page.waitForTimeout(1500);
        const st = await setModules(page, { 'prompt-list-lite': true });
        check('module on', st[0] === 'on', st[0]);

        const pmCall = (name) => page.evaluate(async (name) => {
            const { promptManager } = await import('/scripts/openai.js');
            promptManager[name]();
        }, name);
        const mark = () => page.evaluate(() => { const r = document.querySelector('#completion_prompt_manager_list > li.completion_prompt_manager_prompt'); if (r) r.dataset.mstMark = '1'; return !!r; });
        const marked = () => page.evaluate(() => !!document.querySelector('#completion_prompt_manager_list [data-mst-mark]'));

        // Panel closed: rebuilding is put off.
        check('rows exist', await mark());
        await pmCall('renderDebounced');
        await page.waitForTimeout(2500);
        check('closed panel: list not rebuilt', await marked());
        await page.click('#leftNavDrawerIcon');
        await page.waitForTimeout(2500);
        check('panel opened: list rebuilt once', !(await marked()));

        // Drag is attached on first press only.
        const hasSortable = () => page.evaluate(() => !!$('#completion_prompt_manager_list').sortable('instance'));
        const before = await hasSortable();
        const rows = page.locator('#completion_prompt_manager_list > li.completion_prompt_manager_prompt_draggable');
        await rows.nth(1).locator('.prompt_manager_prompt_tokens').hover();
        await page.mouse.down();
        const attached = await hasSortable();
        await page.mouse.up();
        check('drag attached only when the list is pressed', !before && attached, `${before} → ${attached}`);

        // Quick toggle: row stays, state flips, saved, list redrawn a moment later.
        await mark();
        const row = page.locator('#completion_prompt_manager_list > li.completion_prompt_manager_prompt[data-mst-mark]');
        const id = await row.getAttribute('data-pm-identifier');
        const getEnabled = () => page.evaluate(async (id) => {
            const { promptManager: pm } = await import('/scripts/openai.js');
            return pm.getPromptOrderEntry(pm.activeCharacter, id)?.enabled;
        }, id);
        const e0 = await getEnabled();
        await row.locator('.prompt-manager-toggle-action').click();
        const e1 = await getEnabled();
        check('toggle: state flipped', e0 !== e1, `${e0} → ${e1}`);
        check('toggle: same row kept (no rebuild yet)', await marked());
        check('toggle: row look updated', (await row.evaluate((r) => r.classList.contains('completion_prompt_manager_prompt_disabled'))) === !e1);
        await page.waitForTimeout(2500);
        check('toggle: list redrawn once afterwards', !(await marked()));
        // switch it back
        await page.locator(`#completion_prompt_manager_list > li[data-pm-identifier="${id}"] .prompt-manager-toggle-action`).click();
        await page.waitForTimeout(2000);
        check('toggle back restored', (await getEnabled()) === e0);

        // Drag line + reorder with the mouse
        const order = () => page.evaluate(() => [...document.querySelectorAll('#completion_prompt_manager_list > li.completion_prompt_manager_prompt_draggable')].map((r) => r.dataset.pmIdentifier));
        const o0 = await order();
        const a = await rows.nth(1).locator('.prompt_manager_prompt_tokens').boundingBox();
        const b = await rows.nth(4).boundingBox();
        await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
        await page.mouse.down();
        await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 10, { steps: 3 });
        await page.mouse.move(a.x + a.width / 2, b.y + b.height - 3, { steps: 8 });
        const line = await page.evaluate(() => { const p = document.querySelector('#completion_prompt_manager_list > li.mst-pm-drop'); return p ? p.getBoundingClientRect().height : null; });
        await page.mouse.up();
        await page.waitForTimeout(800);
        const o1 = await order();
        check('drag shows a thin line', line !== null && line <= 4, String(line));
        check('drag reorders', o1.join() !== o0.join() && o1.length === o0.length);
        // put the order back by reloading the saved settings would be heavy; move it back instead
        const moved = o0[1];
        const from = page.locator(`#completion_prompt_manager_list > li[data-pm-identifier="${moved}"]`);
        const to = rows.nth(1);
        const fa = await from.locator('.prompt_manager_prompt_tokens').boundingBox();
        const ta = await to.boundingBox();
        await page.mouse.move(fa.x + fa.width / 2, fa.y + fa.height / 2);
        await page.mouse.down();
        await page.mouse.move(fa.x + fa.width / 2, fa.y + fa.height / 2 - 10, { steps: 3 });
        await page.mouse.move(fa.x + fa.width / 2, ta.y + 3, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(800);
        check('order restored', (await order()).join() === o0.join());

        await allOff(page);
        await page.evaluate(() => $('#main_api').val('textgenerationwebui').trigger('change'));
        await flush(page);
        check('no page errors', page.errors.length === 0, page.errors.join(' | '));
        await context.close();
    }

    console.log('\n[prompt-list-lite: phone hold-to-drag]');
    {
        const context = await browser.newContext(require('./device.cjs').S22U);
        const page = await open(context);
        await allOff(page);
        await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
        await page.waitForTimeout(1500);
        await setModules(page, { 'prompt-list-lite': true });
        await page.click('#leftNavDrawerIcon');
        await page.waitForTimeout(2500);
        const order = () => page.evaluate(() => [...document.querySelectorAll('#completion_prompt_manager_list > li.completion_prompt_manager_prompt_draggable')].map((r) => r.dataset.pmIdentifier));
        const o0 = await order();
        const rows = page.locator('#completion_prompt_manager_list > li.completion_prompt_manager_prompt_draggable');
        await rows.nth(1).scrollIntoViewIfNeeded();
        const a = await rows.nth(1).locator('.completion_prompt_manager_prompt_name').boundingBox();
        const b = await rows.nth(3).boundingBox();
        const cdp = await context.newCDPSession(page);
        const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
        const x = a.x + a.width / 2;
        const y = a.y + a.height / 2;

        // A quick swipe scrolls / does nothing: no reorder.
        await touch('touchStart', x, y);
        await touch('touchMove', x, y + 40);
        await touch('touchMove', x, y + 80);
        await touch('touchEnd', x, y + 80);
        await page.waitForTimeout(600);
        check('quick swipe does not drag', (await order()).join() === o0.join());

        // Hold, then move: the row moves. (The swipe may have scrolled: measure again.)
        await rows.nth(1).scrollIntoViewIfNeeded();
        const a2 = await rows.nth(1).locator('.completion_prompt_manager_prompt_name').boundingBox();
        const b2 = await rows.nth(3).boundingBox();
        const hx = a2.x + a2.width / 2;
        const hy = a2.y + a2.height / 2;
        await touch('touchStart', hx, hy);
        await page.waitForTimeout(700);
        const holding = await page.evaluate(() => !!document.querySelector('#completion_prompt_manager_list > li.mst-pm-holding'));
        for (let i = 1; i <= 8; i++) await touch('touchMove', hx, hy + ((b2.y + b2.height - 4 - hy) * i) / 8);
        await touch('touchEnd', hx, b2.y + b2.height - 4);
        await page.waitForTimeout(800);
        const o1 = await order();
        check('hold shows the row is picked up', holding);
        check('hold-and-move reorders', o1.join() !== o0.join() && o1.length === o0.length, `${o0.slice(0, 5)} → ${o1.slice(0, 5)}`);
        // restore order by setting it back through the manager
        await page.evaluate(async (o0) => {
            const { promptManager: pm } = await import('/scripts/openai.js');
            const order = pm.getPromptOrderForCharacter(pm.activeCharacter);
            const map = new Map(order.map((p) => [p.identifier, p]));
            const rest = order.filter((p) => !o0.includes(p.identifier));
            const fixed = [...o0.map((id) => map.get(id)).filter(Boolean), ...rest];
            pm.removePromptOrderForCharacter(pm.activeCharacter);
            pm.addPromptOrderForCharacter(pm.activeCharacter, fixed);
            await pm.saveServiceSettings();
            pm.render(false);
        }, o0);
        await page.waitForTimeout(1000);
        check('order restored', (await order()).join() === o0.join());
        await allOff(page);
        await page.evaluate(() => $('#main_api').val('textgenerationwebui').trigger('change'));
        await flush(page);
        check('no page errors', page.errors.length === 0, page.errors.join(' | '));
        await context.close();
    }

    // ---------------- world info autocomplete
    console.log('\n[worldinfo-lite: autocomplete]');
    {
        const context = await browser.newContext({ viewport: { width: 1300, height: 850 } });
        const page = await open(context);
        await allOff(page);
        const handlers = () => page.evaluate(() => ($._data(document.getElementById('WorldInfo'), 'events')?.scroll ?? []).map((h) => String(h.handler).includes('automationId') ? 'st' : (h.handler.name || 'other')));
        const h0 = await handlers();
        await setModules(page, { 'worldinfo-lite': true });
        const h1 = await handlers();
        await setModules(page, { 'worldinfo-lite': false });
        const h2 = await handlers();
        check('SillyTavern handler found at start', h0.includes('st'), h0.join(','));
        check('swapped for the light one', !h1.includes('st') && h1.includes('closeFocusedMenu'), h1.join(','));
        check('put back when off', h2.includes('st') && !h2.includes('closeFocusedMenu'), h2.join(','));
        check('no page errors', page.errors.length === 0, page.errors.join(' | '));
        await context.close();
    }

    await browser.close();
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
