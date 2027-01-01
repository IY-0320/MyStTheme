// Faults found by reading the code (0.1.167), each done the way it happens in use.
// Usage: ST_URL=... SHOT_DIR=... node tests/sweep.cjs   (PART=theme or data runs one half)
const { boot, option, BASE, FILE } = require('./sky-kit.cjs');
const PART = process.env.PART || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function theme(t) {
    const { page, check } = t;
    await t.openChat();
    await wait(1200);

    // the bolt keeps the <i> other extensions dress
    const wrapped = () => page.evaluate(() => !!document.querySelector('#mst-in-quick > .mst-sk-fi svg'));
    check('the bolt has its wrapper', await wrapped());
    await page.locator('#mst-in-quick').tap(); await wait(500);
    await page.evaluate(() => document.querySelector('#mst-in-quick').click()); await wait(500);
    check('... and still after the panel was open', await wrapped());

    // a tap on the chat and at once one on the input
    await page.evaluate(() => { document.querySelector('#send_textarea').blur(); });
    await page.evaluate(async () => {
        const m = document.querySelector('#chat .last_mes .mes_text');
        m.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); m.click();
        await new Promise((r) => setTimeout(r, 150));
        document.querySelector('#send_textarea').focus();
    });
    await wait(700);
    check('a tap on the chat, then quickly on the input: the input stays', await page.evaluate(() => !document.documentElement.classList.contains('mst-tuck')));
    await page.evaluate(() => document.querySelector('#send_textarea').blur());

    // the row is measured once for each state, not at each reply
    const cost = () => page.evaluate(async () => {
        const row = document.querySelector('#nonQRFormItems'); let n = 0;
        const real = Element.prototype.getBoundingClientRect;
        Element.prototype.getBoundingClientRect = function () { if (row.contains(this) && this !== row) n++; return real.call(this); };
        const stop = document.querySelector('#mes_stop');
        for (const on of [true, false]) {
            stop.style.display = on ? 'flex' : 'none';
            if (on) document.body.dataset.generating = 'true'; else delete document.body.dataset.generating;
            await new Promise((r) => setTimeout(r, 300));
        }
        Element.prototype.getBoundingClientRect = real;
        return n;
    });
    const size = () => page.evaluate(() => ['mst-sk-lines', 'mst-sk-two'].filter((c) => document.querySelector('#send_form').classList.contains(c)).join(' '));
    const wide = await size(); // with many extensions the row may take lines of its own from the start
    await page.evaluate(() => { for (let i = 0; i < 9; i++) { const b = document.createElement('div'); b.className = 'zz-more interactable fa-solid fa-star'; b.id = `zz${i}`; document.getElementById('rightSendForm').prepend(b); } });
    await wait(700);
    const one = await cost(); const two = await cost(); const three = await cost();
    check('the input row is not measured again for a state it knows', one > 0 && two === 0 && three === 0, `${one}, ${two}, ${three}`);
    await page.evaluate(() => document.querySelectorAll('.zz-more').forEach((e) => e.remove()));
    await wait(500);
    check('and its size comes back when the buttons go', (await size()) === wide, `${wide} / ${await size()}`);

    // the loading screen only for a chat that opens
    const cover = () => page.evaluate(async () => { let seen = false; for (let i = 0; i < 12; i++) { seen ||= !!document.querySelector('.mst-sk-cover'); await new Promise((r) => setTimeout(r, 100)); } return seen; });
    await page.evaluate(async (BASE) => {
        const { openEntry } = await import(`${BASE}/modules/dream-theme/sky/library-data.js`);
        void openEntry(() => ({ getCurrentChatId: () => 'a', characters: [{ avatar: 'x.png' }], characterId: 5, selectCharacterById: async () => {} }), { name: 'x', index: 0, id: 'x.png' });
    }, BASE);
    check('a character that cannot be opened now: no loading screen', !await cover());
    await page.evaluate(() => { document.querySelectorAll('.mst-sk-cover').forEach((e) => e.parentElement.click()); });
    await page.evaluate(() => {
        document.body.dataset.generating = 'true';
        const row = document.createElement('div'); row.className = 'character_select zz-row'; row.setAttribute('data-chid', '999'); row.setAttribute('chid', '999'); document.querySelector('#rm_print_characters_block').append(row);
        row.addEventListener('click', (e) => e.stopPropagation()); row.click(); row.remove();
    });
    check('a tap on another character while a reply comes: no loading screen', !await cover());
    await page.evaluate(() => { delete document.body.dataset.generating; document.querySelectorAll('.mst-sk-cover').forEach((e) => e.parentElement.click()); });

    // the first swipe on a page of shapes, from the first choice
    await page.waitForSelector('#mst-settings.mst-sk-set', { state: 'attached' });
    await page.evaluate(() => document.querySelector('#mst-entry .mst-entry-head').click());
    await page.evaluate(() => document.querySelector('.mst-tab[data-tab="look"]').click()); await wait(300);
    await page.evaluate(() => document.querySelector('[data-shape="skyQuick"]').click()); await wait(700);
    await page.evaluate(() => { const s = document.querySelector('.mst-sk-shots'); s.scrollTo({ left: s.children[1].offsetLeft - (s.clientWidth - s.children[1].offsetWidth) / 2 }); });
    await wait(700);
    const quick = await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].options.skyQuick);
    check('the first swipe chooses the next shape', quick !== 'pills', quick);
    await option(page, 'skyQuick', 'pills');
}

async function data(t) {
    const { page, check } = t;
    const on = (ids) => page.evaluate(async ({ BASE, ids }) => {
        const m = SillyTavern.getContext().extensionSettings.MyStTheme.modules;
        for (const id of ids) (m[id] ??= { enabled: false, options: {} }).enabled = true;
        const l = await import(`${BASE}/core/loader.js`); await l.syncModules();
        return ids.map((id) => l.getModuleState(id)?.status).join();
    }, { BASE, ids });
    check('modules on', await on(['wi-replace', 'recent-direct', 'floor-manager']) === 'on,on,on');

    // app in the background: a reply does not pile up
    const got = await page.evaluate(async (BASE) => {
        const { observe } = await import(`${BASE}/core/observer.js`);
        const box = document.createElement('div'); document.body.append(box); let calls = 0;
        const off = observe(box, () => { calls++; }, { childList: true });
        const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        for (let i = 0; i < 8; i++) { box.innerHTML = '<p>x</p>'; await new Promise((r) => setTimeout(r, 200)); }
        await new Promise((r) => setTimeout(r, 700));
        delete document.hidden; window.requestAnimationFrame = raf; off(); box.remove(); return calls;
    }, BASE);
    check('changes are handled while no frames come', got >= 2 && got <= 5, String(got));

    // a chat opened from the recent list is the character's chat next time too
    await t.openChat(); await wait(800);
    const card = () => page.evaluate(async () => { const c = SillyTavern.getContext(); return (await (await fetch('/api/characters/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ avatar_url: 'default_Seraphina.png' }) })).json()).chat; });
    await page.evaluate(async () => {
        const c = SillyTavern.getContext(); const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: 'zz-older', chat: [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }, { name: ch.name, is_user: false, send_date: Date.now() - 1e8, mes: 'older' }], avatar_url: ch.avatar, force: true }) });
        await c.openCharacterChat('zz-older');
    });
    await wait(1500);
    check('(the card points to the older chat)', await card() === 'zz-older', await card());
    await page.evaluate(() => $('#option_close_chat').trigger('click'));
    await page.waitForSelector('#chat .recentChat', { timeout: 15000, state: 'attached' }); await wait(500);
    const row = await page.evaluate((FILE) => { const r = [...document.querySelectorAll('#chat .recentChat')].find((x) => x.getAttribute('data-file')?.replace(/\.jsonl$/, '') === FILE); r?.click(); return !!r; }, FILE);
    check('(the newer chat is in the list)', row);
    await wait(4500);
    check('the tapped chat is open', await page.evaluate(() => SillyTavern.getContext().getCurrentChatId()) === FILE);
    check('and the card points to it', await card() === FILE, await card());

    // the lorebook after "replace all" and one more edit
    await page.evaluate(async () => {
        const c = SillyTavern.getContext(); const e = (uid, content) => ({ uid, key: ['k'], keysecondary: [], comment: `e${uid}`, content, constant: false, selective: true, order: 100, position: 0, disable: false, displayIndex: uid });
        await fetch('/api/worldinfo/edit', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: 'zz-sweep', data: { entries: { 0: e(0, 'apple one'), 1: e(1, 'apple two') } } }) });
        await c.updateWorldInfoList();
        $('#world_editor_select').val(String(c.getWorldInfoNames().indexOf('zz-sweep'))).trigger('change');
    });
    await page.waitForSelector('#world_popup_entries_list .world_entry', { state: 'attached', timeout: 10000 }); await wait(800);
    await page.evaluate(() => { const b = document.querySelector('.mst-wr'); b.querySelector('.mst-wr-bar').click(); b.querySelector('[data-f="find"]').value = 'apple'; b.querySelector('[data-f="find"]').dispatchEvent(new Event('input', { bubbles: true })); b.querySelector('[data-f="repl"]').value = 'pear'; b.querySelector('[data-f="repl"]').dispatchEvent(new Event('input', { bubbles: true })); b.querySelector('[data-act="replace"]').click(); });
    await wait(700); await page.evaluate(() => document.querySelector('dialog.popup[open] .popup-button-ok')?.click()); await wait(1500);
    const book = () => page.evaluate(async () => { const c = SillyTavern.getContext(); const d = await (await fetch('/api/worldinfo/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: 'zz-sweep' }) })).json(); return Object.values(d.entries).map((e) => `${e.order}:${e.content}`).join(' | '); });
    check('replace all is saved', await book() === '100:pear one | 100:pear two', await book());
    await page.evaluate(() => { const i = document.querySelector('#world_popup_entries_list .world_entry input[name="order"]'); $(i).val('77').trigger('input').trigger('change'); }); await wait(2500);
    const after = await book();
    check('and stays after the next edit in the editor', /pear one/.test(after) && /pear two/.test(after) && /77:/.test(after), after);
    await page.evaluate(async () => { const c = SillyTavern.getContext(); $('#world_editor_select').val('').trigger('change'); await fetch('/api/worldinfo/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: 'zz-sweep' }) }); await c.updateWorldInfoList(); });
}

(async () => {
    const t = await boot('sweep');
    if (PART !== 'data') await theme(t);
    if (PART !== 'theme') await data(t);
    await t.finish();
})().catch((e) => { console.log('Error', String(e.stack || e).slice(0, 700)); process.exit(1); });
