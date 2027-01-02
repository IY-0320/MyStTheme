// Portraits drawn through SceneBook's server plugin, with SillyTavern's image generation switched off. The plugin
// is a stand-in that takes one picture at a time, like the real one: nothing is drawn and no AI is asked.
const { boot } = require('./sky-kit.cjs');

(async () => {
    const { page, openChat, option, check, shot, finish } = await boot('nai');
    await option('skyPortrait', 'beside');
    await openChat();
    await page.waitForTimeout(1500);

    const jobs = [];
    const log = { refused: 0, most: 0 };
    let now = 0;
    let took = 700;
    let broken = false;
    await page.route('**/api/plugins/autopic2/**', async (route) => {
        const url = route.request().url();
        if (broken) return route.fulfill({ status: 404, contentType: 'text/html', body: '<h1>Not found</h1>' });
        if (url.endsWith('/jobs')) return route.fulfill({ json: { jobs } });
        if (!url.endsWith('/generate')) return route.fulfill({ json: { hasKey: true, version: '0.5.3' } });
        const body = route.request().postDataJSON();
        if (now) { log.refused++; return route.fulfill({ status: 409, json: { error: '다른 이미지가 생성 중입니다.', code: 'BUSY' } }); }
        now++;
        log.most = Math.max(log.most, now);
        await new Promise((ok) => setTimeout(ok, took));
        now--;
        const job = { id: body.id, status: 'done', url: `/user/images/autopic2/${body.id}.png`, body };
        jobs.push(job);
        if (body.cut) return route.abort(); // the line is cut after it was drawn
        return route.fulfill({ json: job });
    });
    // a tall page with a "face" in the middle of its upper part
    const art = await page.evaluate(() => {
        const c = Object.assign(document.createElement('canvas'), { width: 832, height: 1216 });
        const g = c.getContext('2d');
        g.fillStyle = '#9db4d6'; g.fillRect(0, 0, 832, 1216);
        g.fillStyle = '#35456b'; g.beginPath(); g.ellipse(416, 1130, 330, 420, 0, 0, 7); g.fill();
        g.fillStyle = '#f3dcc8'; g.beginPath(); g.ellipse(416, 430, 165, 215, 0, 0, 7); g.fill();
        g.fillStyle = '#222'; for (const x of [345, 487]) { g.beginPath(); g.arc(x, 430, 20, 0, 7); g.fill(); }
        return c.toDataURL('image/png').split(',')[1];
    });
    await page.route('**/user/images/autopic2/*.png', (route) => route.fulfill({ contentType: 'image/png', body: Buffer.from(art, 'base64') }));

    const before = await page.evaluate(() => {
        const c = SillyTavern.getContext();
        const es = c.extensionSettings;
        es.autopic2 = { ...es.autopic2, model: 'nai-diffusion-5-full', steps: 23, scale: 7, scheduler: 'karras', sampler: 'k_euler_ancestral', look: '', style: 'watercolor, cowboy shot', negative: 'lowres', profileId: 'mst-nai-prof', library: [{ id: 'p', name: 'Seraphina', appearance: '1girl, pink hair', outfit: 'white dress', negative: '' }] };
        es.connectionManager ??= {};
        (es.connectionManager.profiles ??= []).push({ id: 'mst-nai-prof', name: 'test' });
        c.ConnectionManagerRequestService.sendRequest = async () => ({ content: 'smile, looking at viewer, light blue background' });
        es.MyStTheme.modules['dream-theme'].data.side.naiAuto = true;
        delete c.SlashCommandParser.commands.imagine; // the image generation extension is switched off
        window.reply = () => c.eventSource.emit(c.eventTypes.MESSAGE_RECEIVED, c.chat.length - 1, 'normal');
        window.rec = () => c.chat.at(-1).extra?.mst_portrait;
        window.clear = () => { delete c.chat.at(-1).extra.mst_portrait; delete c.chat.at(-1).swipe_info?.[c.chat.at(-1).swipe_id ?? 0]?.extra?.mst_portrait; };
        return JSON.stringify(es.autopic2);
    });
    const drawn = (n) => { const end = Date.now() + 15000; return (async () => { while (jobs.length < n && Date.now() < end) await page.waitForTimeout(100); await page.waitForTimeout(900); })(); };

    await page.evaluate(() => { window.reply(); });
    await drawn(1);
    const one = jobs[0]?.body;
    check('drawn without the image generation extension, with the model of SceneBook', one?.config.model === 'nai-diffusion-5-full' && one.config.steps === 23 && one.config.budgetGuard === true, JSON.stringify(one?.config));
    check('head and chest, no other framing', one?.scene.prompt === 'watercolor, 1girl, pink hair, white dress, smile, looking at viewer, light blue background, solo, upper body, face focus, simple background', one?.scene.prompt);
    const rec = await page.evaluate(() => window.rec());
    check('a light copy is in the gallery of the character', /^\/?user\/images\/Seraphina\/mst-[0-9a-f-]{36}\.webp$/.test(rec?.url || ''), rec?.url);
    check('no notice about the image generation extension', !(await page.evaluate(() => document.querySelector('#toast-container')?.textContent || '')).includes('이미지 생성'));
    const frame = await page.evaluate(() => {
        const img = [...document.querySelectorAll('#chat .mst-sk-beside img')].at(-1);
        const r = img.getBoundingClientRect();
        const k = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight);
        return { shown: img.complete && img.naturalWidth === 832, face: Math.round(330 * k / r.width * 100), left: Math.round((r.width - 330 * k) / 2), src: img.getAttribute('src') };
    });
    check('in the tall frame the whole face is seen and fills most of the width', frame.shown && frame.face > 65 && frame.face < 100 && frame.left > 0, JSON.stringify(frame));
    await page.evaluate(() => [...document.querySelectorAll('#chat .mst-sk-beside')].at(-1).scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(400);
    await shot('beside');
    check('the settings of SceneBook are as they were', before === await page.evaluate(() => JSON.stringify(SillyTavern.getContext().extensionSettings.autopic2)));

    // the look chosen in SceneBook is put in by its own code
    if (await page.evaluate(() => !!document.querySelector('script[src*="/third-party/"][src*="cene"]'))) {
        const style = await page.evaluate(async () => (await (await import('/scripts/extensions/third-party/MyStTheme/modules/dream-theme/draw-scenebook.js')).withLook({ look: 'watercolor', style: 'soft', negative: 'lowres' })).style);
        check('the look of SceneBook', /watercolor \(medium\).*, soft$/.test(style), style);
    }

    // both at once: a picture of SceneBook asked for while a portrait is drawn waits, it is not refused
    took = 1500;
    const book = (id) => page.evaluate((id) => fetch('/api/plugins/autopic2/generate', { method: 'POST', headers: SillyTavern.getContext().getRequestHeaders(), body: JSON.stringify({ id, scene: {}, config: {} }) }).then((r) => r.status), id);
    await page.evaluate(() => { window.clear(); window.reply(); });
    while (!now) await page.waitForTimeout(50);
    check('SceneBook asking meanwhile is not refused', await book('11111111-1111-4111-8111-111111111111') === 200 && !log.refused, String(log.refused));
    await page.waitForTimeout(1200);
    // the other way round: the portrait is refused and asks again
    took = 5000;
    const first = book('22222222-2222-4222-8222-222222222222');
    while (!now) await page.waitForTimeout(50);
    await page.evaluate(() => { window.clear(); window.reply(); });
    await first;
    took = 500;
    await drawn(5);
    check('a refused portrait comes after it', log.refused > 0 && log.most === 1 && !!(await page.evaluate(() => window.rec())), JSON.stringify(log));
    // SceneBook at work on the reply: it goes first
    took = 500;
    const had = jobs.length;
    await page.evaluate(() => { let b = document.getElementById('ap2-status'); if (!b) { b = document.createElement('i'); b.id = 'ap2-status'; document.body.append(b); } b.textContent = '분석 중'; window.clear(); window.reply(); });
    await page.waitForTimeout(2000);
    const held = jobs.length === had && !now;
    await page.evaluate(() => { document.getElementById('ap2-status').textContent = ''; });
    await drawn(had + 1);
    check('while SceneBook analyses, the portrait waits', held && jobs.length === had + 1, `${held} ${jobs.length - had}`);

    // another extension adds a hidden line to the reply while it is drawn
    took = 900;
    await page.evaluate(() => { window.clear(); window.reply(); });
    while (!now) await page.waitForTimeout(50);
    await page.evaluate(() => { const m = SillyTavern.getContext().chat.at(-1); m.mes += '\n<!-- line -->'; if (m.swipes) m.swipes[m.swipe_id ?? 0] = m.mes; });
    await page.waitForTimeout(2200);
    check('a line added to the reply meanwhile does not throw the picture away', !!(await page.evaluate(() => window.rec())));

    // stopped: the answer is let go, but SceneBook still waits for the server to be free
    took = 2000;
    await page.evaluate(() => { window.clear(); window.reply(); });
    while (!now) await page.waitForTimeout(50);
    await page.evaluate(() => document.querySelector('.mst-sk-stop').click());
    await page.waitForTimeout(200);
    const refused = log.refused;
    const after = await book('33333333-3333-4333-8333-333333333333');
    check('stopped: no picture, and SceneBook is still not refused', after === 200 && log.refused === refused && !(await page.evaluate(() => window.rec())));

    // the line is cut while it is drawn: the finished picture is found, not drawn again
    took = 500;
    let cut = true;
    await page.route('**/api/plugins/autopic2/generate', async (route) => {
        if (!cut) return route.fallback();
        cut = false;
        const { id } = route.request().postDataJSON();
        jobs.push({ id, status: 'done', url: `/user/images/autopic2/${id}.png` });
        return route.abort();
    });
    const n = jobs.length;
    await page.evaluate(() => { window.reply(); });
    await page.waitForTimeout(6500);
    check('a cut line: the finished picture is fetched, none is drawn anew', jobs.length === n + 1 && !!(await page.evaluate(() => window.rec())), String(jobs.length - n));

    // the plugin is missing: said once
    broken = true;
    const toasts = () => page.evaluate(() => [...document.querySelectorAll('#toast-container .toast')].filter((t) => /autopic2/.test(t.textContent)).length);
    await page.evaluate(() => { window.clear(); window.reply(); });
    await page.waitForTimeout(4200);
    const said = await toasts();
    await page.evaluate(() => { window.reply(); });
    await page.waitForTimeout(4200);
    check('without the plugin it is said once', said === 1 && await toasts() <= 1, `${said} ${await toasts()}`);
    await finish();
})().catch((e) => { console.log('FAIL', String(e.stack).slice(0, 600)); process.exit(1); });
