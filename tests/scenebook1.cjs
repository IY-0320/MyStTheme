// Status board next to the real SceneBook extension (third-party folder "SceneBook-add", its picture server
// is faked here): the hidden Memoria line must wait for the analysis and the drawing, and the picture must
// still be there afterwards, also when the status is made again and after a reload.
// PART=theme: the sky theme is on as well and draws a portrait through the same server, as on the phone.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/scenebook1.cjs   (SceneBook has to be installed there)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

// SceneBook's helper model: slow, always one scene after paragraph 2
const THEME = process.env.PART === 'theme';
let analyses = 0;
const helper = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
        const json = (x, ms = 0) => setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); }, ms);
        if (req.url.endsWith('/models')) return json({ object: 'list', data: [{ id: 'fake-model', object: 'model' }] });
        if (/image tags for a single character portrait/.test(body)) return json({ id: 'x', object: 'chat.completion', model: 'fake-model', choices: [{ index: 0, message: { role: 'assistant', content: 'smile, looking at viewer, pink background' }, finish_reason: 'stop' }] }, 300);
        analyses++;
        json({ id: 'x', object: 'chat.completion', model: 'fake-model', choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify({ scenes: [{ title: 'rain', after: 2, evidence: 'The rain kept falling', prompt: 'no humans, train station, rain, night, street lamp', negative: '', characters: [] }] }) }, finish_reason: 'stop' }] }, 4000);
    });
});

const info = (page) => page.evaluate(() => {
    const c = SillyTavern.getContext();
    const id = c.chat.length - 1;
    const m = c.chat[id];
    const views = Object.values(m.extra?.autopic2?.views || {});
    const el = document.querySelector(`#chat > .mes[mesid="${id}"]`);
    const fig = el?.querySelector('.ap2-figure:not(.ap2-pending):not(.ap2-failed)');
    return {
        id, mark: /mst-status/.test(m.mes), status: !!m.extra?.mst_status, current: views.some((v) => v.source === m.mes && v.slots?.length === 1), views: views.length,
        auto: views[0]?.automatic?.status, autoSame: views[0]?.automatic?.source === m.mes, error: views[0]?.automatic?.error || '',
        fig: !!fig, after: (fig?.previousElementSibling?.textContent || '').slice(0, 12), pending: !!el?.querySelector('.ap2-pending'),
        toasts: [...document.querySelectorAll('#toast-container .toast-message')].map((x) => x.textContent), badge: document.getElementById('ap2-status')?.textContent,
        swipe: m.swipes?.[m.swipe_id ?? 0] === m.mes, gap: el?.querySelector('.mst-status, .custom-mst-status')?.getBoundingClientRect().height ?? 0,
        infoSame: Object.values(m.swipe_info?.[m.swipe_id ?? 0]?.extra?.autopic2?.views || {}).some((v) => v.source === m.mes),
    };
});

(async () => {
    const kids = [[5006, 0], [5007, 600]].map(([PORT, STATUS_MS]) => spawn(process.execPath, [path.join(__dirname, 'fake-ai.cjs')], { env: { ...process.env, PORT, STATUS_MS, STEP_MS: 1 }, stdio: 'ignore' }));
    helper.listen(5008);
    const browser = await chromium.launch();
    try {
        const page = await (await browser.newContext(require('./device.cjs').S22U)).newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e)));
        const all = [];
        let drawn = 0;
        const order = [];
        let busy = 0;
        let refused = 0;
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
        await page.route('**/user/images/autopic2/**', (r) => r.fulfill({ contentType: 'image/png', body: png }));
        await page.route('**/api/plugins/autopic2/**', async (r) => {
            const route = r.request().url().split('/autopic2/')[1];
            if (route.startsWith('health')) return r.fulfill({ json: { ok: true, version: '0.6.0', hasKey: true, schema: 1 } });
            if (route.startsWith('generate')) {
                const b = r.request().postDataJSON();
                if (busy) { refused++; return r.fulfill({ status: 409, json: { error: '다른 이미지가 생성 중입니다.', code: 'BUSY' } }); }
                busy++;
                const mine = b.scene.title === 'MST 그림';
                order.push(mine ? 'portrait' : 'scene');
                if (!mine) drawn++;
                await new Promise((x) => setTimeout(x, 4000));
                busy--;
                return r.fulfill({ json: { id: b.id, url: `/user/images/autopic2/${b.id}.png`, scene: b.scene, config: b.config, seed: 1 } });
            }
            return r.fulfill({ json: { references: [], jobs: [], items: [] } });
        });
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.SillyTavern?.getContext?.()?.extensionSettings?.MyStTheme, null, { timeout: 60000 });
        await page.waitForFunction(() => document.getElementById('ap2-status'), null, { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(1500);
        check('SceneBook is running', await page.evaluate(() => !!document.getElementById('ap2-status')));
        await page.evaluate(async ({ BASE, THEME }) => {
            const c = SillyTavern.getContext();
            const cm = c.extensionSettings.connectionManager;
            cm.profiles = (cm.profiles || []).filter((p) => !/^mst-sb/.test(p.id));
            for (const [id, port] of [['mst-sb-test', 5007], ['mst-sb-draw', 5008]]) cm.profiles.push({ id, name: id, mode: 'cc', api: 'custom', model: 'fake-model', 'api-url': `http://127.0.0.1:${port}/v1` });
            c.extensionSettings.autopic2 = { ...c.extensionSettings.autopic2, promptInjection: true, automatic: 'generate', planSource: 'separate', separateProfileId: 'mst-sb-draw', placement: 'inline', every: 1 };
            const mods = c.extensionSettings.MyStTheme.modules;
            for (const rec of Object.values(mods)) rec.enabled = false;
            Object.assign(mods['status-board'], { enabled: true, data: { profile: 'mst-sb-test' } });
            mods['edit-helper'].enabled = true;
            Object.assign(mods['edit-helper'].options, { bottomButtons: true });
            Object.assign(mods['status-board'].options, { auto: true, float: false, memoria: true });
            if (THEME) {
                mods['dream-theme'].enabled = true;
                Object.assign(mods['dream-theme'].options ??= {}, { design: 'sky', skyPortrait: 'beside' });
                ((mods['dream-theme'].data ??= {}).side ??= {}).naiAuto = true;
            }
            await (await import(`${BASE}/core/loader.js`)).syncModules();
            $('#main_api').val('openai').trigger('change');
            $('#chat_completion_source').val('custom').trigger('change');
            $('#custom_api_url_text').val('http://127.0.0.1:5006/v1').trigger('input');
            $('#custom_model_id').val('fake-model').trigger('input');
            $('#stream_toggle').prop('checked', true).trigger('change');
            $('#api_button_openai').trigger('click');
        }, { BASE, THEME });
        await page.waitForFunction(() => SillyTavern.getContext().onlineStatus === 'Valid', null, { timeout: 20000 });
        // modules start a little after SillyTavern does; a reply sent before that gets no status
        await page.waitForFunction(async (B) => !!(await import(`${B}/modules/status-board/index.js`))._test.state()?.css && (await import(`${B}/core/loader.js`)).getModuleState('status-board')?.status === 'on', BASE, { timeout: 20000, polling: 200 });
        await page.evaluate(async () => {
            const c = SillyTavern.getContext();
            const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
            const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }, { name: ch.name, is_user: false, send_date: Date.now(), mes: 'Hello.' }];
            await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: 'mst-sbtest', chat, avatar_url: ch.avatar, force: true }) });
            await c.selectCharacterById(c.characters.indexOf(ch));
            await c.openCharacterChat('mst-sbtest');
        });
        await page.waitForTimeout(1000);
        await page.fill('#send_textarea', 'Hello there.');
        await page.click('#send_but');
        const watch = async (ms, done) => {
            const end = Date.now() + ms;
            let x;
            while (Date.now() < end) {
                x = await info(page);
                all.push(...x.toasts);
                if (done(x)) break;
                await page.waitForTimeout(250);
            }
            return x;
        };
        let x = await watch(20000, (i) => i.status && /분석 중/.test(i.badge || ''));
        check('status is ready while SceneBook analyses', x.status && !x.mark, JSON.stringify([x.badge, x.mark]));
        x = await watch(20000, (i) => i.fig);
        check('picture drawn, no line written before it', x.fig && !x.mark && x.auto !== 'failed', JSON.stringify([x.auto, x.error]));
        const where = x.after;
        x = await watch(15000, (i) => i.mark);
        check('line written after the picture', x.mark && x.swipe, '');
        await page.waitForTimeout(1500);
        x = await info(page);
        check('SceneBook still knows the picture', x.current && x.views === 1 && x.autoSame && x.infoSame, JSON.stringify([x.views, x.autoSame, x.infoSame]));
        check('no "reply changed" notice', !all.some((t) => /변경|바뀌/.test(t)), [...new Set(all)].join(' | ').slice(0, 200));
        if (THEME) {
            const rec = () => page.evaluate(() => SillyTavern.getContext().chat.at(-1).extra?.mst_portrait?.url);
            for (let i = 0; i < 60 && !(await rec()); i++) await page.waitForTimeout(250);
            check('the scene is drawn first, then the portrait, none refused', order.join() === 'scene,portrait' && !refused, `${order} ${refused}`);
            check('the portrait is kept although the hidden line came meanwhile', !!(await rec()) && await page.evaluate(() => !!document.querySelector('#chat > .mes:last-child .mst-sk-beside img')), await rec());
        }
        // 🔄 on the status: the line changes, the picture stays
        const old = await page.evaluate(() => SillyTavern.getContext().chat.at(-1).mes);
        await page.evaluate(async (BASE) => { (await import(`${BASE}/modules/status-board/index.js`))._test.make(SillyTavern.getContext().chat.length - 1); }, BASE);
        await page.waitForFunction((o) => SillyTavern.getContext().chat.at(-1).mes !== o, old, { timeout: 20000 }).catch(() => {});
        await page.waitForTimeout(1500);
        x = await info(page);
        check('status made again: picture kept, new line', x.fig && x.current && x.mark && (await page.evaluate(() => SillyTavern.getContext().chat.at(-1).mes)) !== old, '');
        // reload: from the file
        await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.saveChat(); await c.reloadCurrentChat(); });
        await page.waitForTimeout(2500);
        x = await info(page);
        check('picture shown after a reload, same place', x.fig && x.current && x.after === where, `${where} / ${x.after}`);
        check('hidden line takes no room', x.gap === 0, String(x.gap));
        check('analysed and drawn once', analyses === 1 && drawn === 1, `${analyses}/${drawn}`);
        // chat closed before the line was written: written when it opens again
        await page.evaluate(async (BASE) => { const c = SillyTavern.getContext(); const R = await import(`${BASE}/modules/status-board/request.js`); const S = await import(`${BASE}/modules/status-board/scenebook.js`); const m = c.chat.at(-1); const o = m.mes; m.mes = R.stripMark(o); m.swipes[m.swipe_id] = m.mes; S.carry(m, o, m.mes); await c.saveChat(); await c.reloadCurrentChat(); }, BASE);
        x = await watch(15000, (i) => i.mark);
        await page.waitForTimeout(1000);
        x = await info(page);
        check('missing line written when the chat opens', x.mark && x.fig && x.current, '');
        // the edit box of a reply with a picture still gets its confirm / cancel buttons
        await page.evaluate(() => document.querySelector('#chat > .mes:last-child .mes_edit').click());
        await page.waitForTimeout(2500);
        const ed = await page.evaluate(() => {
            const el = document.querySelector('#chat > .mes:last-child');
            const bar = el.querySelector('.mst-eh-buttons');
            bar?.scrollIntoView({ block: 'center' });
            return { fig: !!el.querySelector('.ap2-figure'), bar: !!bar, next: bar?.previousElementSibling?.classList.contains('edit_textarea'), h: bar?.getBoundingClientRect().height || 0 };
        });
        check('edit buttons shown above the picture', ed.fig && ed.bar && ed.next && ed.h > 20, JSON.stringify(ed));
        await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', 'scenebook1-edit.png') });
        await page.evaluate(() => document.querySelector('#chat > .mes:last-child .mst-eh-done')?.click());
        await page.waitForTimeout(1500);
        x = await info(page);
        check('confirmed from the bottom button, picture kept', x.fig && x.current && !(await page.evaluate(() => !!document.querySelector('.edit_textarea'))), '');
        check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
        await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', 'scenebook1.png') });
    } finally {
        await browser.close();
        kids.forEach((k) => k.kill());
        helper.close();
    }
    console.log(failed ? `\n${failed} failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
