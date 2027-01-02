// New sky portraits in an isolated test profile. No real AI or image requests.
const { chromium } = require('playwright');
const { S22U } = require('./device.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const BASE = '/scripts/extensions/third-party/MyStTheme';
const URL_ = process.env.ST_URL || 'http://127.0.0.1:8000/';

async function run(browser) {
    const page = await browser.newPage(S22U);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(URL_, { timeout: 90000 });
    await page.waitForFunction(() => window.SillyTavern?.getContext().extensionSettings.MyStTheme
        && !document.getElementById('preloader'), null, { timeout: 120000 });
    await page.evaluate(async base => {
        const c = SillyTavern.getContext();
        const mods = c.extensionSettings.MyStTheme.modules;
        const loader = await import(base + '/core/loader.js');
        for (const m of Object.values(mods)) m.enabled = false;
        await loader.syncModules();
        const theme = mods['dream-theme'];
        const ch = c.characters.find(x => x.avatar === 'default_Seraphina.png');
        const file = 'MST sky3';
        const now = Date.now();
        const extra = (n) => ({ mst_portrait: { url: '/characters/default_Seraphina.png?' + n, at: now - n * 86400000 } });
        const first = '창문을 열어 두고 와도 돼.';
        const last = '창밖으로 구름이 천천히 흘러갔다. 복도 끝의 불은 꺼져 있었지만, 바닥에는 아직 오후의 빛이 길게 남아 있었다.\n\n'.repeat(3);
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} },
            { name: ch.name, is_user: false, send_date: now, mes: first, extra: extra(1) },
            { name: 'User', is_user: true, send_date: now, mes: '여기 원래 이렇게 조용했어?' },
            { name: ch.name, is_user: false, send_date: now, mes: last, extra: extra(0),
                swipes: [last, '다른 답'], swipe_id: 0, swipe_info: [{ extra: extra(0) }, { extra: extra(2) }] }];
        await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({
            ch_name: ch.name, file_name: file, chat, avatar_url: ch.avatar, force: true,
        }) });
        await c.selectCharacterById(c.characters.indexOf(ch));
        await c.openCharacterChat(file);
        theme.enabled = true;
        Object.assign(theme.options ??= {}, { design: 'sky', skyPortrait: 'album', skyTime: 'day', tapHide: true });
        theme.data ??= {};
        theme.data.side = { naiAuto: false, open: true };
        await loader.syncModules();
        window.skyMode = value => {
            theme.options.skyPortrait = value;
            loader.notifyOptionChange('dream-theme', 'skyPortrait');
        };
    }, BASE);
    const shot = async id => {
        if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', 'sky3-' + id + '.png') });
    };
    for (const mode of ['album', 'beside', 'stage', 'melt']) {
        await page.evaluate(m => window.skyMode(m), mode);
        await page.waitForSelector('.mst-sk-portrait.mst-sk-' + mode);
        await page.waitForTimeout(300);
        const state = await page.evaluate(() => {
            const q = s => document.querySelector(s);
            const area = q('#chat');
            const photo = q('.mst-sk-portrait .mst-sk-photo');
            area.scrollTop = 0;
            q('#chat .last_mes')?.scrollIntoView({ block: 'start' });
            return {
                pictures: document.querySelectorAll('.mst-sk-portrait').length,
                outside: !q('.mes_text .mst-sk-portrait, .mes[is_user="true"] .mst-sk-portrait, #mst-side'),
                wide: area.scrollWidth - area.clientWidth,
                room: area.clientHeight, frame: photo.offsetHeight,
            };
        });
        console.log(mode, state);
        assert.equal(state.pictures, ['stage', 'melt'].includes(mode) ? 1 : 2);
        assert.ok(state.outside && state.wide < 2 && state.room > 100 && state.frame > 70);
        await shot(mode);
        if (mode === 'stage') {
            await page.locator('#mst-sk-stage .mst-sk-photo').click();
            await page.getByRole('button', { name: '접기', exact: true }).click();
            assert.equal(await page.locator('#mst-sk-stage').evaluate(el => el.offsetHeight), 44);
            await page.getByRole('button', { name: '그림 펼치기' }).click();
            await page.waitForSelector('#mst-sk-stage .mst-sk-photo');
        }
    }
    await page.locator('.mst-sk-photo').click();
    await page.getByRole('button', { name: '꿈 앨범', exact: true }).click();
    assert.equal(await page.locator('.mst-sk-grid button').count(), 2);
    await shot('gallery');
    await page.locator('.mst-sk-grid button').last().click();
    await page.getByRole('button', { name: '이 답으로', exact: true }).click();
    assert.equal(await page.locator('#mst-sk-album[open]').count(), 0);
    await page.evaluate(() => window.skyMode('album'));
    await page.locator('.last_mes .mst-sk-album > div button').click();
    await page.waitForSelector('#mst-side-pick .mst-side-auto input');
    await page.locator('#mst-side-pick .mst-side-x').click();
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const msg = c.chat[2];
        msg.swipe_id = 1;
        msg.extra = { ...msg.swipe_info[1].extra };
        await c.eventSource.emit(c.eventTypes.MESSAGE_SWIPED, 2);
    });
    await page.waitForSelector('.last_mes .mst-sk-photo img[src$="?2"]');
    const generated = await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const opts = c.extensionSettings;
        const sb = opts.autopic2, cm = opts.connectionManager;
        const calls = [];
        const orig = window.fetch, send = c.ConnectionManagerRequestService.sendRequest;
        const side = opts.MyStTheme.modules['dream-theme'].data.side;
        try {
            opts.autopic2 = { profileId: 'test', library: [{ name: 'Seraphina', appearance: 'pink hair' }] };
            opts.connectionManager = { profiles: [{ id: 'test' }] };
            c.ConnectionManagerRequestService.sendRequest = async () => ({ content: 'smile' });
            window.fetch = async (url, init) => {
                if (url === '/api/images/upload') return Response.json({}); // no copy: the address of the drawn one is used
                if (url !== '/api/plugins/autopic2/generate') return orig.call(window, url, init);
                const { config } = JSON.parse(init.body);
                calls.push([config.width, config.height]);
                return Response.json({ status: 'done', url: '/characters/default_Seraphina.png?generated' });
            };
            const emit = type => c.eventSource.emit(c.eventTypes.MESSAGE_RECEIVED, 2, type);
            await emit('normal');
            side.naiAuto = true;
            for (const type of ['continue', 'appendFinal', 'extension', 'command', 'normal']) await emit(type);
            await new Promise(resolve => setTimeout(resolve, 3600)); // SceneBook is let in first
            return { calls, url: c.chat[2].extra.mst_portrait?.url };
        } finally {
            side.naiAuto = false;
            window.fetch = orig;
            c.ConnectionManagerRequestService.sendRequest = send;
            opts.connectionManager = cm;
            opts.autopic2 = sb;
        }
    });
    assert.equal(generated.calls.length, 1);
    assert.ok(generated.url.endsWith('?generated'));
    await page.evaluate(async base => {
        SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].enabled = false;
        await (await import(base + '/core/loader.js')).syncModules();
    }, BASE);
    assert.equal(await page.locator('#mst-sk-stage, #mst-sk-album, .mst-sk-portrait, .mst-sk-stop').count(), 0);
    assert.deepEqual(errors, []);
    console.log('all checks passed');
}

(async () => {
    const browser = await chromium.launch();
    try { await run(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
