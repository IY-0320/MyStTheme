// Status board + Interpres translator: the status is written in Interpres's story language, translated
// to its view language through Interpres's connection profile, and the card and the floating window
// follow the reply's translation / original view (Interpres globe button); the 🌐 card button overrides.
// Interpres is turned on for this test (page reload) and turned off again at the end.
// Usage: ST_URL=http://127.0.0.1:8000/ node tests/status2.cjs
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000/';
const BASE = '/scripts/extensions/third-party/MyStTheme';
const RP_PORT = 5006;
const SB_PORT = 5007;
const IP_EXT = 'third-party/ST-Interpres-Codeblocks';
const CASES = [
    { name: 'phone', context: require('./device.cjs').S22U },
    { name: 'desktop', context: { viewport: { width: 1300, height: 850 } } },
];

let failed = 0;
const check = (label, ok, extra = '') => {
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`);
    if (!ok) failed++;
};

const ready = (page) => page.waitForFunction(() => window.SillyTavern?.getContext?.()?.extensionSettings?.MyStTheme, null, { timeout: 60000 });

async function setInterpres(page, on) {
    await page.evaluate(async ({ on, IP_EXT }) => {
        const c = SillyTavern.getContext();
        const e = c.extensionSettings;
        e.disabledExtensions = (e.disabledExtensions || []).filter((x) => x !== IP_EXT);
        if (!on) e.disabledExtensions.push(IP_EXT);
        if (on) {
            e.__mstIpBackup = e.__mstIpBackup || structuredClone(e.interpres_codeblocks || {});
            Object.assign(e.interpres_codeblocks ||= {}, { enabled: true, autoIn: true, viewLang: 'ko', storyLang: 'en', apiMode: 'profile', profileId: 'mst-sb-test', skipIfNative: false });
        } else if (e.__mstIpBackup) {
            e.interpres_codeblocks = e.__mstIpBackup;
            delete e.__mstIpBackup;
        }
        // SillyTavern 1.20.1 puts a save off while a custom connection is being made: save until it is on the server
        for (let i = 0; i < 20; i++) {
            await (await import('/script.js')).saveSettings();
            const r = await fetch('/api/settings/get', { method: 'POST', headers: c.getRequestHeaders(), body: '{}' }).then((x) => x.json());
            const saved = JSON.parse(r.settings).extension_settings;
            // both the translator switch and this page's own module switch must be there before the reload
            const same = !!saved.MyStTheme?.modules?.['status-board']?.enabled === !!e.MyStTheme.modules['status-board'].enabled;
            if (!!saved.disabledExtensions?.includes(IP_EXT) === !on && same) break;
            await new Promise((x) => setTimeout(x, 500));
        }
    }, { on, IP_EXT });
    await page.waitForTimeout(800);
}

async function connect(page) {
    await page.evaluate(() => $('#main_api').val('openai').trigger('change'));
    await page.waitForTimeout(400);
    await page.evaluate(() => $('#chat_completion_source').val('custom').trigger('change'));
    await page.waitForTimeout(400);
    await page.evaluate((port) => {
        $('#custom_api_url_text').val(`http://127.0.0.1:${port}/v1`).trigger('input');
        $('#custom_model_id').val('fake-model').trigger('input');
        $('#stream_toggle').prop('checked', true).trigger('change');
        $('#api_button_openai').trigger('click');
    }, RP_PORT);
    await page.waitForFunction(() => SillyTavern.getContext().onlineStatus === 'Valid', null, { timeout: 20000 });
}

async function openChat(page) {
    await page.evaluate(async () => {
        const c = SillyTavern.getContext();
        const ch = c.characters.find((x) => x.avatar === 'default_Seraphina.png');
        const chat = [{ user_name: 'User', character_name: ch.name, chat_metadata: {} }];
        for (let i = 0; i < 4; i++) {
            const user = i % 2 === 1;
            chat.push({ name: user ? 'User' : ch.name, is_user: user, send_date: Date.now(), mes: `[${i}] ` + 'Earlier text. '.repeat(user ? 2 : 10) });
        }
        await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: ch.name, file_name: 'mst-statustest2', chat, avatar_url: ch.avatar, force: true }) });
        await c.selectCharacterById(c.characters.indexOf(ch));
        await c.openCharacterChat('mst-statustest2');
    });
    await page.waitForTimeout(1200);
}

/** What the card on the reply and the floating window show. */
const shown = (page) => page.evaluate(() => {
    const c = SillyTavern.getContext();
    const id = c.chat.length - 1;
    const m = c.chat[id];
    const txt = (root) => root?.querySelector('.sb-root')?.textContent?.replace(/\s+/g, ' ') || '';
    const card = txt(document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`)?.shadowRoot);
    const float = txt(document.querySelector('.mst-sb-float .mst-sb-card')?.shadowRoot);
    const flat = (x) => (x ? { ...x, values: x.persons?.[0]?.values, tr: x.tr ? { ...x.tr, values: x.tr.persons?.[0]?.values } : x.tr } : null);
    return { id, card, float, status: flat(m.extra?.mst_status), display: !!m.extra?.display_text, original: !!m.extra?.interpres_codeblocks_original };
});

const lastTask = (port) => fetch(`http://127.0.0.1:${port}/v1/last`).then((r) => r.json()).catch(() => null);

async function runCase(browser, { name, context }) {
    console.log(`\n[${name}]`);
    const ctx = await browser.newContext(context);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await ready(page);
    await page.waitForTimeout(1500);
    await page.evaluate(({ port }) => {
        const c = SillyTavern.getContext();
        const cm = c.extensionSettings.connectionManager;
        cm.profiles = (cm.profiles || []).filter((p) => p.id !== 'mst-sb-test');
        cm.profiles.push({ id: 'mst-sb-test', name: '상태창 시험', mode: 'cc', api: 'custom', model: 'fake-model', 'api-url': `http://127.0.0.1:${port}/v1` });
        const mods = c.extensionSettings.MyStTheme.modules;
        for (const rec of Object.values(mods)) rec.enabled = false;
        mods['status-board'].enabled = true;
        Object.assign(mods['status-board'].options, { auto: true, place: 'below', float: true, memoria: true });
        mods['status-board'].data = { profile: 'mst-sb-test', float: { open: true, x: -1, y: 90, folded: false } };
    }, { port: SB_PORT });
    await setInterpres(page, true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await ready(page);
    await page.waitForTimeout(2500);
    // modules start a little after SillyTavern does; a reply sent before that gets no status
    await page.waitForFunction(async (B) => !!(await import(`${B}/modules/status-board/index.js`))._test.state()?.css && (await import(`${B}/core/loader.js`)).getModuleState('status-board')?.status === 'on', '/scripts/extensions/third-party/MyStTheme', { timeout: 20000, polling: 200 }).catch(() => {});
    check('status board is on', await page.evaluate(async (B) => (await import(`${B}/core/loader.js`)).getModuleState('status-board')?.status === 'on', BASE), '');
    check('Interpres is on', await page.evaluate(() => !!document.querySelector('#icb_view_lang, [id^="icb_"]')), '');
    await connect(page);
    await openChat(page);

    await page.fill('#send_textarea', 'Hello there.');
    await page.click('#send_but');
    await page.waitForFunction(() => { const c = SillyTavern.getContext(); return !!c.chat[c.chat.length - 1]?.extra?.mst_status?.tr; }, null, { timeout: 40000 }).catch(() => {});
    await page.waitForTimeout(600);
    let v = await shown(page);
    const make = await lastTask(SB_PORT);
    check('status asked in the story language', /English로/.test(JSON.stringify(make?.messages || '')) || !!v.status?.tr, '');
    check('status translated automatically', !!v.status?.tr && /\[번역\]/.test(v.status.tr.values['장소'] || ''), JSON.stringify(v.status?.tr?.values || {}).slice(0, 80));
    check('card shows the translation', /\[번역\] 낡은 역/.test(v.card), v.card.slice(0, 80));
    check('floating window shows the same', /\[번역\] 낡은 역/.test(v.float), v.float.slice(0, 80));
    await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status2-${name}-tr.png`) });

    // Memoria line with Interpres: written after its translation, the stamp follows, the translation stays
    await page.waitForFunction(() => { const c = SillyTavern.getContext(); return /mst-status/.test(c.chat[c.chat.length - 1].mes); }, null, { timeout: 40000 }).catch(() => {});
    const stampInfo = async () => page.evaluate(async (BASE) => {
        const R = await import(`${BASE}/modules/status-board/request.js`);
        const c = SillyTavern.getContext();
        const m = c.chat[c.chat.length - 1];
        return { mark: /mst-status/.test(m.mes), display: m.extra?.display_text || '', ok: m.extra?.interpres_codeblocks_src === R.strHash(String(m.mes)), stamp: m.extra?.interpres_codeblocks_src };
    }, BASE);
    const k1 = await stampInfo();
    check('memoria line written with Interpres on', k1.mark, '');
    check('Interpres stamp follows the new text', k1.ok && !!k1.display, `${k1.stamp}`);
    await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.saveChat(); await c.reloadCurrentChat(); });
    await page.waitForTimeout(4000);
    const k2 = await stampInfo();
    const busy = await page.evaluate(() => !!document.querySelector('#chat .icb_msg_btn.fa-hourglass-half'));
    check('after reload Interpres keeps its translation (no redo)', k2.ok && k2.display === k1.display && !busy, `${k2.ok} ${busy}`);
    v = await shown(page);

    // Interpres globe → original: both follow
    await page.waitForFunction(() => { const c = SillyTavern.getContext(); return !!c.chat[c.chat.length - 1]?.extra?.display_text; }, null, { timeout: 20000 }).catch(() => {});
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .icb_msg_btn`)?.click(), v.id);
    await page.waitForTimeout(800);
    v = await shown(page);
    check('globe → reply shows original', v.original && !v.display, `${v.original} ${v.display}`);
    check('card follows to original', /낡은 역/.test(v.card) && !/\[번역\]/.test(v.card), v.card.slice(0, 60));
    check('floating window follows to original', /낡은 역/.test(v.float) && !/\[번역\]/.test(v.float), v.float.slice(0, 60));

    // 🌐 in the floating window → translation in both, reply stays original
    await page.evaluate(() => document.querySelector('.mst-sb-float .mst-sb-card').shadowRoot.querySelector('[data-sb="tr"]').click());
    await page.waitForTimeout(400);
    v = await shown(page);
    check('🌐 in window shows translation in both', /\[번역\]/.test(v.float) && /\[번역\]/.test(v.card) && v.original, `${v.status?.show}`);

    // globe again → reply translated again, the override is dropped, both show translation
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .icb_msg_btn`)?.click(), v.id);
    await page.waitForFunction(() => { const c = SillyTavern.getContext(); return !!c.chat[c.chat.length - 1]?.extra?.display_text; }, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
    v = await shown(page);
    check('globe again → override dropped, translation shown', !v.status?.show && /\[번역\]/.test(v.card) && /\[번역\]/.test(v.float), `${v.status?.show} ${v.display}`);

    // 🌐 on the card → original in both
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot.querySelector('[data-sb="tr"]').click(), v.id);
    await page.waitForTimeout(400);
    v = await shown(page);
    check('🌐 on card → original in both', !/\[번역\]/.test(v.card) && !/\[번역\]/.test(v.float) && v.status?.show === 'src', `${v.status?.show}`);

    // edit while showing the translation edits the translation
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot.querySelector('[data-sb="tr"]').click(), v.id);
    await page.waitForTimeout(300);
    // 재번역: a new translation, the original untouched, all buttons inside the card
    const b0 = await page.evaluate((id) => {
        const root = document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot;
        const bag = root.querySelector('.bag').getBoundingClientRect();
        const x = SillyTavern.getContext().chat[id].extra.mst_status;
        const btns = [...root.querySelectorAll('.tools button')];
        const out = { tr: x.tr.at, at: x.at, n: btns.length, fits: btns.every((b) => { const r = b.getBoundingClientRect(); return r.left >= bag.left && r.right <= bag.right + 4 && b.scrollWidth <= b.clientWidth + 1 && r.height < 34 && b.querySelector('span').getBoundingClientRect().height < 20; }) };
        // narrower bubbles too (a theme with side margins)
        const slot = document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`);
        out.narrow = [300, 260, 230].map((w) => { slot.style.width = `${w}px`; const g = root.querySelector('.bag').getBoundingClientRect(); return btns.every((b) => { const r = b.getBoundingClientRect(); return r.left >= g.left && r.right <= g.right + 4 && b.scrollWidth <= b.clientWidth + 1 && b.querySelector('span').getBoundingClientRect().height < 20; }); });
        slot.style.width = '';
        root.querySelector('[data-sb="retr"]').click();
        return out;
    }, v.id);
    await page.waitForFunction(({ id, at }) => SillyTavern.getContext().chat[id].extra.mst_status.tr.at > at, { id: v.id, at: b0.tr }, { timeout: 15000 }).catch(() => {});
    const b1 = await page.evaluate((id) => { const x = SillyTavern.getContext().chat[id].extra.mst_status; return { tr: x.tr.at, at: x.at }; }, v.id);
    check('재번역 makes a new translation only', b1.tr > b0.tr && b1.at === b0.at, '');
    check('four buttons fit in the card', b0.n === 4 && b0.fits && b0.narrow.every(Boolean), JSON.stringify(b0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(process.env.SHOT_DIR || '.', `status2-${name}-retr.png`) });
    await page.evaluate((id) => document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot.querySelector('[data-sb="edit"]').click(), v.id);
    await page.waitForSelector('.mst-sb-edit textarea', { timeout: 5000 }).catch(() => {});
    await page.evaluate(() => { document.querySelectorAll('.mst-sb-edit textarea')[1].value = '고친 번역 장소'; });
    await page.click('.popup .popup-button-ok').catch(() => {});
    await page.waitForTimeout(500);
    v = await shown(page);
    check('edit on translation keeps the original', v.status?.tr?.values['장소'] === '고친 번역 장소' && /낡은 역/.test(v.status?.values['장소'] || ''), v.status?.tr?.values?.['장소']);
    check('weather kept after edit', v.status?.weatherKey === 'rain', v.status?.weatherKey);
    // status written in the reading language: no translation request
    await page.evaluate(async (B) => { SillyTavern.getContext().extensionSettings.MyStTheme.modules['status-board'].data.lang = 'ko'; (await import(`${B}/modules/status-board/index.js`))._test.make(SillyTavern.getContext().chat.length - 1); }, BASE);
    await page.waitForFunction((at) => SillyTavern.getContext().chat.at(-1).extra.mst_status.at > at, b1.at, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1800);
    const kk = await page.evaluate((id) => { const x = SillyTavern.getContext().chat[id].extra.mst_status; return { lang: x.lang, tr: !!x.tr, btn: !!document.querySelector(`#chat > .mes[mesid="${id}"] .mst-sb-slot`).shadowRoot.querySelector('[data-sb="tr"], [data-sb="retr"]') }; }, v.id);
    check('status in the reading language is not translated', kk.lang === 'ko' && !kk.tr && !kk.btn && /상태창을 채우는/.test(JSON.stringify(await lastTask(SB_PORT))), JSON.stringify(kk));
    check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

    await setInterpres(page, false);
    await page.evaluate(() => { $('#main_api').val('textgenerationwebui').trigger('change'); const c = SillyTavern.getContext(); c.extensionSettings.MyStTheme.modules['status-board'].enabled = false; c.saveSettingsDebounced(); });
    await page.waitForTimeout(1200);
    await ctx.close();
}

(async () => {
    const fake = path.join(__dirname, 'fake-ai.cjs');
    const ais = [RP_PORT, SB_PORT].map((p) => spawn('node', [fake], { env: { ...process.env, PORT: String(p), STEP_MS: '4' }, stdio: 'ignore' }));
    await new Promise((r) => setTimeout(r, 600));
    const browser = await chromium.launch();
    try {
        for (const c of CASES) await runCase(browser, c);
    } finally {
        await browser.close();
        ais.forEach((a) => a.kill());
    }
    console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
    process.exit(failed ? 1 : 0);
})();
