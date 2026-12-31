// The windows with real things in them: a new chat from a chosen greeting, past chats with the chat files module,
// SillyTavern's backups, and a group with a member. Usage as in the other sky tests.
const { boot } = require('./sky-kit.cjs');
(async () => {
    const { page: p, option, check, shot, finish, openChat } = await boot('polish');
    await openChat();
    await p.waitForTimeout(500);
    await p.evaluate(async () => { document.getElementById('unimportantYes').click(); document.getElementById('rm_button_selected_ch').click(); });
    await p.waitForTimeout(700);
    const end = await p.evaluate(() => innerHeight - document.querySelector('.mst-sk-character .mst-sk-bar').getBoundingClientRect().bottom);
    check('the buttons touch the bottom', Math.abs(end) < 1, String(end));
    // two greetings more, then start with the second one
    await p.evaluate(() => { const c = SillyTavern.getContext(); const ch = c.characters[c.characterId]; ch.data.alternate_greetings = ['두 번째 인사', '세 번째 인사']; });
    const before = await p.evaluate(() => SillyTavern.getContext().getCurrentChatId());
    await p.click('.mst-sk-character [data-act="greetings"]');
    await p.click('.mst-sk-greeting [data-act="next"]');
    await p.waitForTimeout(200);
    await shot('begin');
    await p.click('.mst-sk-bar [data-act="begin"]');
    await p.waitForSelector('dialog[open]');
    await shot('beginask');
    await p.locator('dialog[open]').last().locator('.popup-button-ok').click({ force: true });
    await p.waitForTimeout(2500);
    const after = await p.evaluate(() => { const c = SillyTavern.getContext(); return { id: c.getCurrentChatId(), n: c.chat.length, mes: c.chat[0].mes, sw: c.chat[0].swipe_id, all: c.chat[0].swipes?.length, dom: document.querySelector('#chat .mes_text')?.textContent.trim() }; });
    check('a new chat opens with the chosen greeting', after.id !== before && after.n === 1 && after.mes === '두 번째 인사' && after.dom === '두 번째 인사', JSON.stringify({ before, after }));
    // chat files module
    await p.evaluate(async () => { const l = await import('/scripts/extensions/third-party/MyStTheme/core/loader.js'); SillyTavern.getContext().extensionSettings.MyStTheme.modules['chat-files'].enabled = true; await l.syncModules(); $('#option_select_chat').trigger('click'); });
    await p.waitForTimeout(2200);
    await shot('files');
    await p.click('.mst-sk-ptfoot [data-act="many"]');
    await p.waitForTimeout(400);
    await shot('filesmany');
    check('choosing several', await p.isVisible('[data-cf="delmany"]') && !await p.isVisible('.mst-sk-ptfoot'));
    await p.click('.mst-cf-bar [data-cf="select"]');
    await p.click('.mst-sk-ptfoot [data-act="backups"]');
    await p.waitForTimeout(700);
    await shot('backups');
    await p.click('.mst-sk-pt [data-act="close"]');
    await p.waitForTimeout(400);
    // a group with people
    const gid = await p.evaluate(async () => {
        const c = SillyTavern.getContext();
        const r = await fetch('/api/groups/create', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: '밤 산책', members: c.characters.slice(0, 3).map((x) => x.avatar), avatar_url: '', allow_self_responses: false, activation_strategy: 0, generation_mode: 0, disabled_members: [c.characters[1]?.avatar], fav: false, chat_id: 'g1', chats: ['g1'] }) });
        const g = await r.json();
        await c.getCharacters?.();
        await c.openGroupChat?.(g.id, 'g1').catch(() => {});
        return g.id;
    });
    await p.waitForTimeout(1500);
    await p.evaluate((id) => { document.getElementById('unimportantYes').click(); setTimeout(() => { document.getElementById('rm_button_characters').click(); setTimeout(() => document.querySelector(`.group_select[data-grid="${id}"], .group_select[grid="${id}"], .group_select`)?.click(), 400); }, 300); }, gid);
    await p.waitForTimeout(2500);
    await p.evaluate(() => { if (!document.getElementById('right-nav-panel').classList.contains('openDrawer')) document.getElementById('unimportantYes').click(); setTimeout(() => document.getElementById('rm_button_selected_ch').click(), 300); });
    await p.waitForTimeout(1200);
    await shot('people');
    check('the group shows its people', await p.locator('.mst-sk-member').count() > 0);
    await p.evaluate(async (id) => { const c = SillyTavern.getContext(); await fetch('/api/groups/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ id }) }); }, gid);
    await finish();
})().catch((e) => { console.error(e); process.exit(1); });
