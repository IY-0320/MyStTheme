// Exercise library pagination with in-memory fixtures. Do not create or save cards.
const { boot } = require('./sky-kit.cjs');
(async () => {
    const { page: p, openChat, option, check, shot, finish } = await boot('shelf');
    await openChat();
    const pause = () => p.waitForTimeout(430);
    const go = async name => {
        await p.click('#mst-sk-menu');
        await p.click('#mst-sk-pills [data-go="' + name + '"]');
        await pause();
    };
    const look = async (name, sel) => {
        await p.waitForSelector(sel);
        await pause();
        await shot(name);
        check(name + ' fits', await p.locator(sel).first().evaluate(x => x.scrollWidth <= x.clientWidth + 2 && x.getBoundingClientRect().left >= -1));
    };
    const old = await p.evaluate(() => {
        const { characters, groups } = SillyTavern.getContext();
        const prev = [characters.length, groups.length];
        for (let i = 0; i < 300; i++) characters.push({ name: i === 0 ? '가장 긴 이름을 지닌 캐릭터의 이름이 정말 아주 길어도 두 줄 안에' : '구름 ' + i, avatar: 'sample-' + i + '.png', data: {} });
        groups.push({ id: '99999', name: '봄바람', members: [characters[0].avatar], chats: ['one'] });
        return prev;
    });
    await p.route(/sample-\d+\.png/, route => route.fulfill({ path: process.env.ST_DATA + '/characters/default_Seraphina.png', contentType: 'image/png' }));
    for (const [width, time, color] of [[360, 'day', 'dawn'], [430, 'night', 'film'], [384, 'day', 'mist']]) {
        await p.setViewportSize({ width, height: 790 });
        await option('skyColor', color);
        await option('skyTime', time);
        for (const kind of ['orbit', 'index']) {
            await option('skyTools', kind);
            await go('tools');
            await look(kind + width, '#mst-sk-tools');
            await p.locator('#mst-sk-tools [data-group]').last().click();
            check('tab changes', await p.locator('#mst-sk-tools [data-group]').last().getAttribute('aria-selected') === 'true');
            await p.fill('#mst-sk-tools input', '꿈 앨범');
            check('album reachable', await p.isVisible('[data-tool="mst:album"]').catch(() => false));
            await p.click('#mst-sk-tools .mst-sk-x');
        }
        await go('library');
        for (const view of ['photo', 'names', 'window', 'strip']) {
            await p.click('#mst-sk-library [data-view="' + view + '"]');
            await look(view + width, '.mst-sk-shelf');
            const n = await p.locator('.mst-sk-shelf [data-key]').count();
            check('long list batched ' + n, n > 0 && n < 300);
        }
        await p.click('#mst-sk-library [data-filter="group"]');
        await pause();
        check('group filter', await p.locator('.mst-sk-shelf').getByText('봄바람').count() === 1);
        await p.fill('#mst-sk-library input', '없는이름');
        await look('flowers' + width, '#mst-sk-library .mst-sk-flowers');
        await p.click('#mst-sk-library .mst-sk-x');
    }
    await p.evaluate(([a, b]) => {
        const { characters, groups } = SillyTavern.getContext();
        characters.splice(a);
        groups.splice(b);
    }, old);
    await go('lobby');
    await p.waitForSelector('.mst-sk-lb [data-row]');
    for (const [width, time, color] of [[360, 'day', 'dawn'], [430, 'night', 'film'], [384, 'day', 'mist']]) {
        await p.setViewportSize({ width, height: 790 });
        await option('skyColor', color);
        await option('skyTime', time);
        for (const kind of ['window', 'plates']) {
            await option('skyLobby', kind);
            await look('lobby-' + kind + width, '.mst-sk-lb[data-shape="' + kind + '"]');
        }
    }
    await p.locator('.mst-sk-lb [data-row]').first().click();
    await p.waitForSelector('#chat .last_mes');
    check('open recent chat', !await p.isVisible('.mst-sk-lb'));
    await finish();
})().catch(e => { console.error(e); process.exit(1); });
