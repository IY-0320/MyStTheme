// The new sky corridor: quick replies (pills, moon, cards) and presets (title, stars). Everything is really pressed.
// Names are invented. Run like the other sky tests; `fill` and `presets` are shared with picture scripts.
const { boot } = require('./sky-kit.cjs');

/** Quick reply sets: folders, a folder in a folder, loose, hidden, icon-only and one-letter buttons. */
const fill = (page, { folders = 3, many = false, sets = true } = {}) => page.evaluate(async ({ folders, many, sets }) => {
    const a = globalThis.quickReplyApi;
    for (const n of a.listGlobalSets()) a.removeGlobalSet(n);
    for (const n of ['창가', '그림자', '산책', '물결', '맨 버튼', '빈 세트', '종소리']) if (a.getSetByName(n)) await a.deleteSet(n);
    const wait = () => new Promise((r) => setTimeout(r, 30));
    const make = async (set, list) => {
        await a.createSet(set, { disableSend: true });
        for (const [label, o = {}] of list) { a.createQuickReply(set, label, { message: `/setglobalvar key=mstq ${label}`, ...o }); await wait(); }
    };
    const extra = many ? Array.from({ length: 19 }, (_, i) => [['먼 산', '바람 소리', '다시 걷기', '해 질 녘', '귓속말'][i % 5] + (i + 2)]) : [];
    await make('산책', [['🌊 물가'], ['🌊 물가(밤)'], ['🐚✨ 조개 줍기(혼자)'], ['🐚✨ 조개 줍기(둘이)'], ['오후'],
        ['지도 펴기', { icon: 'fa-map', showLabel: false }], ['7', { message: '비 오는 날의 짧은 인사' }], ['편지함', { icon: 'fa-envelope', showLabel: false }], ['Stay?'], ['잠깐 쉬어 가기'],
        ['숨은 버튼', { isHidden: true }], ['🕯️ 불 끄기'], ['말투 상자', { message: '' }], ...extra]);
    await make('물결', [['잔잔하게'], ['%%parent%% 부르기', { message: '/setglobalvar key=mstq %%parent%%' }], ['지금 이 장면을 창밖에서 바라본 시선으로 다시']]);
    await make('종소리', [['한 번'], ['두 번']]);
    a.createContextItem('산책', '말투 상자', '물결', false);
    const F = [['🖋️ 산책길', ['산책']], ['🔔 종', ['종소리', '물결']], ['창가2', ['종소리']], ['D', ['물결']], ['계절과 날씨', ['종소리']], ['속마음', ['물결']], ['장면 바꾸기', ['산책']], ['아주 긴 이름을 가진 폴더도 여기에 있어요', ['종소리']]].slice(0, folders);
    await make('창가', [...F.map(([l]) => [l, { message: l.includes('종') ? '/setglobalvar key=mstq 폴더' : '' }]), ['이어서'], ['다시 써 줘']]);
    for (const [l, s] of F) for (const x of s) a.createContextItem('창가', l, x, false);
    await make('맨 버튼', [['하나'], ['둘'], ['셋'], ['넷 다섯 여섯 일곱 여덟 아홉'], ['열', { icon: 'fa-star', showLabel: true }]]);
    a.addGlobalSet('창가', true);
    if (sets) { a.addGlobalSet('맨 버튼', true); }
    const d = SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'];
    d.data ??= {}; d.data.qr = {};
}, { folders, many, sets });

const NAMES = ['비 오는 밤', '꿈결 문체', '차분한 소설', '짧은 대화', '아주 길고 긴 이름을 가진 프리셋이라서 한 줄에는 도저히 다 들어가지 않는 것'];
/** Presets with invented names, the second one chosen, ten switches. */
const presets = (page, more = 0) => page.evaluate(async ({ NAMES, more }) => {
    const c = SillyTavern.getContext();
    $('#main_api').val('openai').trigger('change');
    await new Promise((r) => setTimeout(r, 500));
    const pm = c.getPresetManager('openai');
    const list = [['main', '본문 지시', 1], ['charDescription', '캐릭터 설명', 1], ['personaDescription', '내 페르소나', 1], ['worldInfoBefore', '로어북 앞', 1], ['dialogueExamples', '예시 대화', 0], ['worldInfoAfter', '로어북 뒤', 1], ['p1', '문체 안내', 1], ['p2', '감정 묘사를 천천히, 자세하게 쓰기', 1], ['p3', '짧은 답', 0], ['chatHistory', '대화 기록', 1], ['p4', '표시되지 않는 표식', 1]];
    const names = [...NAMES, ...Array.from({ length: more }, (_, i) => `물결 ${i + 1}`)];
    const base = structuredClone(c.chatCompletionSettings);
    for (let i = 0; i < names.length; i++) {
        const p = { ...base, temperature: 0.8 + i * 0.1, temp_openai: 0.8 + i * 0.1, chat_completion_source: 'custom', custom_model: i % 2 ? 'dream-writer-2' : '', prompts: list.map(([identifier, name]) => ({ identifier, name, role: 'system', content: name, marker: /[A-Z]/.test(identifier) || identifier === 'p4', system_prompt: false })), prompt_order: [{ character_id: 100001, order: list.map(([identifier, , on]) => ({ identifier, enabled: !!on })) }] };
        if (!pm.getAllPresets().includes(names[i])) await pm.savePreset(names[i], p);
    }
    await pm.selectPreset(pm.findPreset('꿈결 문체'));
    await new Promise((r) => setTimeout(r, 900));
}, { NAMES, more });

module.exports = { fill, presets, NAMES };

if (require.main === module) (async () => {
    const { page: p, openChat, option, check, shot, finish } = await boot('quick');
    await openChat();
    await fill(p, { folders: 8, many: true });
    const pause = () => p.waitForTimeout(360);
    async function look(name, sel) {
        await p.waitForSelector(sel);
        await pause();
        await shot(name);
        check(name + ' fits', await p.locator(sel).evaluate(x => x.scrollWidth <= x.clientWidth + 2 && x.getBoundingClientRect().left >= -1));
    }
    for (const [width, time, color] of [[360, 'day', 'dawn'], [430, 'night', 'mist']]) {
        await p.setViewportSize({ width, height: 790 });
        await option('skyColor', color);
        await option('skyTime', time);
        for (const kind of ['pills', 'moon', 'cards']) {
            await option('skyQuick', kind);
            await p.click('.mst-sk-quick');
            await look(kind + width, '#mst-sk-qr');
            if (kind === 'pills') {
                await p.locator('.mst-sk-qname').first().click();
                await look('folder' + width, '.mst-sk-qone');
            }
            const q = p.locator('#mst-sk-qr button[title="오후"]');
            if (await q.count()) {
                await q.first().click();
                await pause();
                check('a send-disabled reply fills the input', (await p.inputValue('#send_textarea')).trim().endsWith('오후'));
                await p.fill('#send_textarea', '');
            } else check(kind + ' lists replies', false);
            await p.keyboard.press('Escape');
            await pause();
        }
        if (time === 'day') await presets(p);
        for (const kind of ['title', 'stars']) {
            await option('skyPreset', kind);
            await p.click('#mst-sk-menu');
            await p.click('[data-go="preset"]');
            await look(kind + width, '#mst-sk-preset');
            const sw = p.locator('#mst-sk-preset [data-pm]').first();
            const before = await sw.getAttribute('aria-checked');
            await sw.click();
            await pause();
            check('prompt switched', await sw.getAttribute('aria-checked') !== before);
            await sw.click();
            await p.click('#mst-sk-preset [data-act="more"]:visible');
            await p.locator('.mst-sk-pitem').filter({ hasText: NAMES[4] }).first().click();
            await pause();
            check('long preset selected', await p.evaluate(n => SillyTavern.getContext().getPresetManager('openai').getSelectedPresetName() === n, NAMES[4]));
            await shot('long-' + kind + width);
            await p.click('#mst-sk-preset .mst-sk-x');
            await pause();
        }
    }
    await finish();
})().catch(e => { console.error(e); process.exit(1); });
