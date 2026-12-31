// 0.1.156, the person's list of 12-31: things found while using the new sky corridor on the phone.
// Usage: ST_URL=... SHOT_DIR=... [PART=chat|menu|input|windows|people|settings] node tests/sky-fix.cjs
const { boot, setup, BASE } = require('./sky-kit.cjs');
const only = process.env.PART;
const part = (name) => !only || only === name;

(async () => {
    const t = await boot('fix');
    const { page, check, shot } = t;
    await page.setViewportSize({ width: 384, height: 790 });
    await t.openChat();
    await page.waitForTimeout(1500);
    const box = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, sel);
    const last = '#chat .last_mes';

    if (part('chat')) {
        for (const think of ['plate', 'orbit', 'moonlit']) {
            await t.option('skyThink', think);
            await page.waitForTimeout(300);
            const isOpen = () => page.evaluate((s) => document.querySelector(`${s} .mes_reasoning_details`).open, last);
            if (await isOpen()) await page.evaluate((s) => { document.querySelector(`${s} .mes_reasoning_details`).open = false; }, last);
            await page.evaluate((s) => document.querySelector(`${s} .mes_reasoning_summary`).scrollIntoView({ block: 'center' }), last);
            await page.waitForTimeout(300);
            const r = await box(`${last} .mes_reasoning_summary`);
            const res = [];
            for (const at of [0.06, 0.5, 0.95]) {
                const before = await isOpen();
                const now = await box(`${last} .mes_reasoning_summary`);
                await page.touchscreen.tap(now.x + now.w * at, now.y + now.h * 0.55);
                await page.waitForTimeout(350);
                res.push(await isOpen() !== before);
            }
            check(`thoughts (${think}) open by a tap on the left, middle and right`, res.every(Boolean), JSON.stringify(res));
            check(`that tap leaves the input where it is (${think})`, await page.evaluate(() => { const f = document.getElementById('form_sheld').getBoundingClientRect(); return f.bottom <= innerHeight + 2; }));
            const txt = await box(`${last} .mes_text`);
            const d = await box(`${last} .mes_reasoning_details`);
            check(`the thought box stands on the words' column (${think})`, Math.abs(d.x - txt.x) < 6 && Math.abs(d.r - txt.r) < 6, JSON.stringify([d, txt, r]));
        }
        for (const color of ['dawn', 'film', 'mist']) {
            await t.option('skyColor', color);
            await page.evaluate((s) => { const d = document.querySelector(`${s} .mes_reasoning_details`); d.open = true; d.scrollIntoView({ block: 'center' }); }, last);
            await page.waitForTimeout(300);
            const low = await t.words(`${last} .mes_reasoning_details`);
            check(`the day colour of the thought box reads well (${color})`, !low.length, JSON.stringify(low));
            await shot(`daybreak-${color}`);
        }
        await t.option('skyColor', 'dawn');
        for (const reply of ['bubble', 'band', 'open']) {
            await t.option('skyReply', reply);
            await t.option('dcPins', ['edit', 'copy']);
            await page.waitForTimeout(500);
            const v = await page.evaluate((s) => {
                const m = document.querySelector(s);
                const g = (q) => { const e = m.querySelector(q); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; };
                return { mes: m.getBoundingClientRect().toJSON(), block: g('.mes_block'), name: g('.name_text'), text: g('.mes_text'), time: g('.timestamp'), more: g('.mst-dc-more'), pins: g('.mst-dc-pins'), swipe: g('.swipeRightBlock'), left: g('.swipe_left') };
            }, last);
            const hit = (a, b) => a && b && a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1;
            check(`${reply}: the pins are there`, !!v.pins);
            const foot = ['time', 'more', 'pins', 'swipe', 'left'].filter((k) => v[k]);
            check(`${reply}: nothing in the foot overlaps`, foot.every((a, i) => foot.slice(i + 1).every((b) => !hit(v[a], v[b]))), JSON.stringify(v));
            if (reply !== 'open') {
                check(`${reply}: time and buttons are under the words`, v.time.y > v.text.b && v.more.y > v.text.b - 2, JSON.stringify(v));
                check(`${reply}: they stand below the bubble`, v.time.y >= v.block.b - 1 && v.time.b <= v.mes.bottom, JSON.stringify(v));
            }
            await shot(`reply-${reply}`);
        }
        await t.option('skyReply', 'bubble');
        await t.option('dcPins', []);
        await t.option('skyThink', 'orbit');
        await t.option('skyTime', 'night');
        await page.waitForTimeout(400);
        await shot('night');
        await t.option('skyTime', 'day');
        await t.option('skyThink', 'plate');
    }

    if (part('menu')) {
        await page.evaluate(() => {
            window.pressed = [];
            const box = document.querySelector('#chat .last_mes .extraMesButtons');
            for (const [id, title] of [['x-both', '원문·번역 대조 (문단마다)'], ['x-tr', '번역 (짧게 누르면 번역, 길게 누르면 메뉴)'], ['x-re', '재번역'], ['x-scene', '장면 편집'], ['x-pic', '이 답변의 그림 만들기']]) {
                const b = document.createElement('div'); b.className = `mes_button ${id}`; b.title = title; b.onclick = () => window.pressed.push(id); box.prepend(b);
            }
        });
        const more = `${last} > .mst-dc-more`;
        await page.locator(more).scrollIntoViewIfNeeded();
        await page.locator(more).tap();
        await page.waitForTimeout(500);
        await shot('more');
        const labels = await page.evaluate(() => [...document.querySelectorAll('.mst-sk-mbody button')].map((b) => b.textContent.trim()).filter(Boolean));
        check("SillyTavern's own two are still in the list", labels.includes('번역 (기본)') && labels.includes('그림 (기본)'), JSON.stringify(labels));
        const press = async (word) => { await page.evaluate((w) => [...document.querySelectorAll('.mst-sk-mbody button')].find((b) => b.textContent.trim() === w)?.click(), word); await page.waitForTimeout(400); };
        await press('번역');
        await page.locator(more).tap();
        await page.waitForTimeout(500);
        await press(labels.find((l) => /^그림/.test(l) && l !== '그림 (기본)') ?? '그림');
        check("the two big icons press the extensions' buttons", (await page.evaluate(() => window.pressed.join())) === 'x-tr,x-pic', JSON.stringify([await page.evaluate(() => window.pressed.join()), labels]));
    }

    if (part('input')) {
        const row = () => page.evaluate(() => [...document.querySelectorAll('#leftSendForm > *, #rightSendForm > *')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'contents').map((e) => { const r = e.getBoundingClientRect(); return { n: e.dataset.put || e.dataset.act || e.id || e.className.toString().slice(0, 24), x: Math.round(r.x), y: Math.round(r.y + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) }; }).sort((a, b) => a.x - b.x));
        const names = (list) => list.map((x) => x.n);
        await t.option('skyStMenu', true); await page.waitForTimeout(300);
        let now = await row();
        check('≡ and the wand stand in the input', names(now).includes('options_button') && names(now).includes('extensionsMenuButton'), JSON.stringify(now));
        await shot('row');
        await page.locator('#options_button').tap();
        await page.waitForTimeout(500);
        check('≡ opens its menu on the screen', await page.evaluate(() => { const r = document.getElementById('options').getBoundingClientRect(); return r.height > 100 && r.y >= 0 && r.x >= 0 && r.right <= innerWidth; }));
        await page.locator('#options_button').tap();
        await page.waitForTimeout(400);
        await page.locator('#extensionsMenuButton').tap();
        await page.waitForTimeout(500);
        check('the wand opens its menu on the screen', await page.evaluate(() => { const r = document.getElementById('extensionsMenu').getBoundingClientRect(); return r.height > 40 && r.y >= 0 && r.x >= 0 && r.right <= innerWidth + 1; }));
        await page.locator('#extensionsMenuButton').tap();
        await page.waitForTimeout(300);
        // order, tools, places
        await t.option('skyStMenu', false);
        await t.option('skyPut', { list: ['quick', 'wand', { key: 'go:library', label: '서재' }, 'regen'], off: [] });
        await page.waitForTimeout(300);
        now = await row();
        check('the chosen buttons stand in the chosen order', names(now).slice(0, 4).map((n) => n.replace('mst-dc-round mst-sk-tool m', 'quick').slice(0, 5)).length === 4 && now.findIndex((x) => x.n === 'extensionsMenuButton') < now.findIndex((x) => x.n === 'go:library') && now.findIndex((x) => x.n === 'go:library') < now.findIndex((x) => x.n === 'regen') && !names(now).includes('options_button') && !names(now).includes('cont'), JSON.stringify(now));
        await page.locator('[data-put="go:library"]').tap();
        await page.waitForTimeout(1200);
        check('a window put in the row opens', await page.evaluate(() => [...document.querySelectorAll('.mst-sk-win')].some((w) => !w.hidden && w.getClientRects().length)));
        await page.keyboard.press('Escape');
        await page.evaluate(() => document.querySelector('.mst-sk-win:not([hidden]) [data-close], .mst-sk-win:not([hidden]) .mst-sk-x')?.click());
        await page.waitForTimeout(500);
        await t.option('skyPut', { list: [{ key: 'st:option_new_bookmark' }, 5, null, 'nope', 'quick', 'quick'], off: 'x' });
        await page.waitForTimeout(200);
        check('a broken saved list does no harm', names(await row()).length > 0);
        await t.option('skyPut', null);
        // a reply coming, icons of other extensions, the narrowest phone
        await page.setViewportSize({ width: 360, height: 740 });
        await page.evaluate(() => {
            for (let i = 0; i < 3; i++) { const d = document.createElement('div'); d.id = `other_icon_${i}`; d.title = `다른 확장 ${i}`; d.className = 'fa-solid fa-ghost interactable'; document.getElementById(i ? 'rightSendForm' : 'leftSendForm').prepend(d); }
            document.body.dataset.generating = 'true';
            document.querySelector('.mes_stop').style.display = 'flex';
        });
        await page.waitForTimeout(400);
        now = await row();
        const right = now.filter((x) => ['mst-sk-menu', 'send_but', 'other_icon_1', 'other_icon_2'].includes(x.n) || /mes_stop/.test(x.n));
        check('while a reply comes the right side stays one line', new Set(right.map((x) => Math.round(x.y / 12))).size === 1 && right.length >= 3, JSON.stringify(now));
        check('nothing runs off the narrow screen', now.every((x) => x.x >= 0 && x.x + x.w <= 360), JSON.stringify(now));
        await shot('row-busy');
        await t.option('skyPut', { list: ['regen', 'quick'], off: ['ext:other_icon_1'] });
        await page.waitForTimeout(300);
        check("another extension's icon can be taken out", !names(await row()).includes('other_icon_1') && names(await row()).includes('other_icon_2'));
        await page.evaluate(() => { document.getElementById('other_icon_2').style.order = '7'; document.getElementById('nonQRFormItems').setAttribute('data-x-input-layout', 'mine'); });
        await t.option('skyPut', null);
        await page.waitForTimeout(200);
        await page.evaluate(() => { document.getElementById('other_icon_2').style.order = '7'; });
        await t.option('skyPut', { list: ['quick'], off: [] });
        check('a layout set by another extension keeps its order', await page.evaluate(() => document.getElementById('other_icon_2').style.order === '7' && document.getElementById('options_button').style.order === ''));
        await page.evaluate(() => { document.getElementById('nonQRFormItems').removeAttribute('data-x-input-layout'); document.querySelectorAll('[id^="other_icon_"]').forEach((e) => e.remove()); delete document.body.dataset.generating; document.querySelector('.mes_stop').style.display = 'none'; });
        await t.option('skyPut', null);
        await page.setViewportSize({ width: 384, height: 790 });
        await page.waitForTimeout(300);
        await t.option('inputRows', 'single');
        for (const width of [360, 412]) {
            await page.setViewportSize({ width, height: 790 });
            await page.waitForTimeout(400);
            const w = (await box('#send_textarea')).w;
            check(`one-line input: room to type at ${width}`, w >= 130, String(w));
            await shot(`single${width}`);
        }
        await t.option('inputRows', 'double');
        await page.setViewportSize({ width: 384, height: 790 });
        await page.waitForTimeout(300);
        // tucked away, home screen and back
        const inView = () => page.evaluate(() => { const f = document.getElementById('send_textarea').getBoundingClientRect(); return f.bottom <= innerHeight + 2 && f.height > 0; });
        const words = await box(`${last} .mes_text`);
        await page.touchscreen.tap(190, Math.max(200, Math.min(520, words.y + 40)));
        await page.waitForTimeout(700);
        check('a tap on the words tucks the input away', !await inView());
        await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
        await page.waitForTimeout(700);
        check('coming back to the app brings the input back', await inView());
    }

    if (part('windows')) {
        // toolbox -> a drawer -> closed: back in the toolbox
        const up = () => page.evaluate(() => ({ win: [...document.querySelectorAll('.mst-sk-win')].filter((w) => !w.hidden && w.getClientRects().length).map((w) => w.id || w.className), drawer: [...document.querySelectorAll('.openDrawer')].map((d) => d.id) }));
        await page.locator('#mst-sk-menu').tap();
        await page.waitForTimeout(500);
        await page.locator('#mst-sk-pills [data-go="tools"]').tap();
        await page.waitForTimeout(1200);
        check('the toolbox is open', (await up()).win.length === 1, JSON.stringify(await up()));
        await page.evaluate(() => document.querySelector('.mst-sk-win:not([hidden]) [data-group="settings"]').click());
        await page.waitForTimeout(500);
        const key = await page.evaluate(() => [...document.querySelectorAll('.mst-sk-win:not([hidden]) [data-tool^="drawer:"]')].map((b) => b.dataset.tool)[2]);
        check('the toolbox holds a drawer', !!key);
        if (key) {
            await page.evaluate((k) => document.querySelector(`.mst-sk-win:not([hidden]) [data-tool="${k}"]`).click(), key);
            await page.waitForTimeout(1500);
            const mid = await up();
            check('its drawer is open', mid.drawer.length === 1 && !mid.win.length, JSON.stringify(mid));
            await shot('drawer');
            await page.locator('.openDrawer .mst-dx-b').tap();
            await page.waitForTimeout(1600);
            const back = await up();
            check('closing it goes back to the toolbox', back.win.length === 1 && !back.drawer.length, JSON.stringify(back));
            await shot('back');
            await page.locator('.mst-sk-win:not([hidden]) .mst-sk-x').first().tap();
            await page.waitForTimeout(900);
            const end = await up();
            check('closing the toolbox itself ends in the chat', !end.win.length && !end.drawer.length, JSON.stringify(end));
        }
        // two drawers one after the other from outside are no way back; one from a link inside the other is
        await page.evaluate(() => document.querySelector('#sys-settings-button .drawer-toggle').click());
        await page.waitForTimeout(1200);
        await page.evaluate(() => document.querySelector('#WI-SP-button .drawer-toggle').click());
        await page.waitForTimeout(1200);
        await page.locator('.openDrawer .mst-dx-b').tap();
        await page.waitForTimeout(1500);
        check('a drawer opened after another is not a way back', !(await up()).drawer.length, JSON.stringify(await up()));
        await page.evaluate(() => {
            document.querySelector('#sys-settings-button .drawer-toggle').click();
            const b = document.createElement('button'); b.id = 'x-link'; b.textContent = 'x'; b.style.cssText = 'position:absolute;top:120px;left:60px;width:90px;height:60px;z-index:99';
            b.onclick = () => document.querySelector('#WI-SP-button .drawer-toggle').click();
            document.querySelector('#rm_api_block').append(b);
        });
        await page.waitForTimeout(1200);
        await page.locator('#x-link').tap();
        await page.waitForTimeout(1400);
        const linked = (await up()).drawer.join();
        await page.locator('.openDrawer .mst-dx-b').tap();
        await page.waitForTimeout(1500);
        check('a drawer opened from inside another goes back to it', linked === 'WorldInfo' && (await up()).drawer.join() === 'rm_api_block', JSON.stringify([linked, await up()]));
        await page.evaluate(() => document.getElementById('x-link').remove());
        await page.locator('.openDrawer .mst-dx-b').tap();
        await page.waitForTimeout(1200);
        // a tool that opens no window: the next menu is not taken for its window
        await page.locator('#mst-sk-menu').tap();
        await page.waitForTimeout(400);
        await page.locator('#mst-sk-pills [data-go="tools"]').tap();
        await page.waitForTimeout(900);
        await page.evaluate(() => { const f = SillyTavern.getContext(); void f; const el = document.getElementById('option_continue'); el.dataset.was = '1'; });
        await page.evaluate(() => { document.addEventListener('click', (e) => { if (e.target.closest('#options a')) { e.stopImmediatePropagation(); e.preventDefault(); } }, { capture: true, once: true }); });
        await page.evaluate(() => document.querySelector('.mst-sk-win:not([hidden]) [data-group="chat"]').click());
        await page.waitForTimeout(300);
        await page.evaluate(() => (document.querySelector('.mst-sk-win:not([hidden]) [data-tool="st:option_continue"]') ?? document.querySelector('.mst-sk-win:not([hidden]) [data-tool^="st:"]')).click());
        await page.waitForTimeout(1600);
        await page.locator(`${last} > .mst-dc-more`).tap();
        await page.waitForTimeout(600);
        await page.keyboard.press('Escape');
        await page.evaluate(() => document.getElementById('mst-dc-menu-shade')?.click());
        await page.waitForTimeout(1600);
        check('closing the ⋯ menu afterwards stays in the chat', !(await up()).win.length, JSON.stringify(await up()));
        // a window of another extension over a drawer does not close the drawer
        await page.evaluate(() => document.querySelector('#extensions-settings-button .drawer-toggle').click());
        await page.waitForTimeout(1500);
        await page.evaluate(() => {
            const d = document.createElement('div'); d.id = 'other_window'; d.style.cssText = 'position:fixed;left:40px;top:200px;width:200px;height:200px;z-index:9999;background:#fff';
            d.innerHTML = '<button id="other_x" style="width:80px;height:50px">x</button>'; document.body.append(d);
            document.getElementById('other_x').onclick = () => d.remove();
        });
        await page.locator('#other_x').tap();
        await page.waitForTimeout(800);
        check('closing a window over the drawer leaves the drawer open', (await up()).drawer.length === 1 && !await page.$('#other_window'), JSON.stringify(await up()));
        // long names in the extensions drawer
        const covered = await page.evaluate(() => {
            const st = document.createElement('style'); st.id = 'x-pad';
            st.textContent = '#extensions_settings .inline-drawer-header, #extensions_settings2 .inline-drawer-header{padding:6px 10px!important}'; document.head.append(st);
            const out = [];
            for (const h of document.querySelectorAll('#rm_extensions_block .mst-sk-eclipse')) {
                if (!h.getClientRects().length) continue;
                const g = document.createRange(); g.selectNodeContents(h.querySelector('b') ?? h);
                const x = Math.min(...[...g.getClientRects()].filter((q) => q.width > 2).map((q) => q.left)) - h.getBoundingClientRect().left;
                if (x < 50) out.push([h.textContent.trim().slice(0, 20), Math.round(x)]);
            }
            return { out, n: document.querySelectorAll('#rm_extensions_block .mst-sk-eclipse').length };
        });
        check('no name in the extensions window lies under its moon', covered.n > 5 && !covered.out.length, JSON.stringify(covered));
        await shot('ext');
        await page.evaluate(() => document.getElementById('x-pad').remove());
        await page.evaluate(() => document.querySelector('#extensions-settings-button .drawer-toggle').click());
        await page.waitForTimeout(1000);
    }

    if (part('people')) {
        await page.locator('#mst-sk-menu').tap();
        await page.waitForTimeout(500);
        await page.locator('#mst-sk-pills [data-go="tools"]').tap();
        await page.waitForTimeout(900);
        await page.evaluate(() => document.querySelector('.mst-sk-win:not([hidden]) [data-group="settings"]').click());
        await page.waitForTimeout(300);
        await page.evaluate(() => document.querySelector('.mst-sk-win:not([hidden]) [data-tool="drawer:rightNavHolder"]').click());
        await page.waitForTimeout(1500);
        await page.evaluate(() => { const c = SillyTavern.getContext(); if (!document.getElementById('advanced_div').getClientRects().length) document.getElementById('rm_button_selected_ch').click(); void c; });
        await page.waitForTimeout(900);
        await shot('person');
        await page.evaluate(() => document.getElementById('advanced_div').click());
        await page.waitForTimeout(900);
        await shot('advanced');
        const front = () => page.evaluate(() => document.elementFromPoint(192, 420)?.closest('#character_popup, .drawer-content')?.id);
        check('the advanced definitions open in front of the character window', await front() === 'character_popup', String(await front()));
        await page.locator('#character_cross').tap();
        await page.waitForTimeout(700);
        check('closing them leaves the character window', await page.evaluate(() => document.querySelector('#right-nav-panel').classList.contains('openDrawer')) && await front() === 'right-nav-panel', String(await front()));
        // the same two without the theme, the character window taken from MST's own module
        await setup(page, null);
        await page.evaluate(async (B) => {
            const m = SillyTavern.getContext().extensionSettings.MyStTheme.modules;
            m['char-shelf'] ??= { options: {}, devices: { pc: true, tablet: true, phone: true } };
            m['char-shelf'].enabled = true;
            await (await import(`${B}/core/loader.js`)).syncModules();
        }, BASE);
        await page.waitForTimeout(900);
        await page.evaluate(() => { const d = document.querySelector('#right-nav-panel'); if (d.classList.contains('openDrawer')) document.querySelector('#rightNavDrawerIcon').click(); });
        await page.waitForTimeout(700);
        if (!await page.$('.mst-cs')) await page.locator('#rightNavDrawerIcon').tap();
        await page.waitForTimeout(1500);
        check('without the theme the character shelf opens', !!await page.$('.mst-cs'));
        await page.evaluate(() => { if (!document.getElementById('advanced_div').getClientRects().length) document.getElementById('rm_button_selected_ch').click(); });
        await page.waitForTimeout(600);
        await page.locator('#advanced_div').tap();
        await page.waitForTimeout(900);
        await shot('shelf-advanced');
        check('without the theme 📖 opens in front too', await page.evaluate(() => !!document.elementFromPoint(192, 420)?.closest('#character_popup')));
        await page.evaluate(() => document.getElementById('character_cross').click());
        await page.waitForTimeout(700);
        check('and the shelf is still there when it is closed', await page.evaluate(() => !!document.querySelector('.mst-cs')?.getClientRects().length));
        await page.evaluate(async (B) => { SillyTavern.getContext().extensionSettings.MyStTheme.modules['char-shelf'].enabled = false; await (await import(`${B}/core/loader.js`)).syncModules(); }, BASE);
    }

    if (part('settings')) {
        const open = async () => { await page.evaluate(async (B) => { (await import(`${B}/ui/panel.js`)).openPanel?.(); document.querySelector('#mst-settings') ?? 0; }, BASE); await page.evaluate(() => { if (!document.querySelector('#mst-settings.mst-open, #mst-settings:not([hidden])')?.getClientRects().length) document.querySelector('.mst-entry-head')?.click(); }); await page.waitForTimeout(700); };
        await open();
        await page.evaluate(() => document.querySelector('#mst-settings .mst-tab[data-tab="look"]').click());
        await page.waitForTimeout(500);
        await shot('look');
        check('the themes stand in front', await page.evaluate(() => document.querySelectorAll('#mst-settings [data-design]').length === 2 && document.querySelector('#mst-settings [data-design="sky"]').getAttribute('aria-checked') === 'true'));
        await page.evaluate(() => document.querySelector('#mst-settings [data-page="put"]').click());
        await page.waitForTimeout(700);
        await shot('put');
        const order = () => page.evaluate(() => (SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].options.skyPut?.list ?? []).map((x) => x.key ?? x));
        await page.evaluate(() => document.querySelector('#mst-settings [data-down="0"]').click());
        check('a button moves one place back', (await order()).slice(0, 2).join() === 'cont,regen', JSON.stringify(await order()));
        await page.evaluate(() => document.querySelector('#mst-settings [data-out="0"]').click());
        check('a button goes out', !(await order()).includes('cont'));
        await page.fill('#mst-settings .mst-sk-find input', '서재');
        await page.waitForTimeout(200);
        check('the search finds one', await page.evaluate(() => document.querySelectorAll('#mst-settings .mst-sk-putadd').length === 1));
        await page.evaluate(() => document.querySelector('#mst-settings .mst-sk-putadd').click());
        check('and it goes in', (await order()).at(-1) === 'go:library' && !!await page.$('#leftSendForm [data-put="go:library"]'));
        await page.evaluate(() => document.querySelector('#mst-settings [data-reset]').click());
        check('back to the start', await page.evaluate(() => SillyTavern.getContext().extensionSettings.MyStTheme.modules['dream-theme'].options.skyPut === null));
        await page.evaluate(() => document.querySelector('#mst-settings .mst-sk-set-back').click());
        await page.waitForTimeout(300);
        await page.evaluate(() => document.querySelector('#mst-settings [data-page="ink"]').click());
        await page.waitForTimeout(600);
        await shot('ink');
        const low = await t.words('#mst-settings .mst-sk-pick');
        check('the colour page reads well', !low.length, JSON.stringify(low));
        await page.fill('#mst-settings .mst-sk-hexrow input', 'C2185B');
        await page.locator('#mst-settings .mst-sk-hexrow input').blur();
        await page.waitForTimeout(300);
        check('a colour number changes the dialogue in the chat', await page.evaluate(() => getComputedStyle(document.querySelector('#chat .last_mes q')).color) === 'rgb(194, 24, 91)');
        await shot('ink-own');
        await t.option('skyTime', 'night');
        await page.waitForTimeout(300);
        check('night keeps its own colour', await page.evaluate(() => getComputedStyle(document.querySelector('#chat .last_mes q')).color) !== 'rgb(194, 24, 91)');
        await t.option('skyTime', 'day');
        await page.evaluate(() => document.querySelector('#mst-settings [data-reset]').click());
        check('and back', await page.evaluate(() => getComputedStyle(document.querySelector('#chat .last_mes q')).color) !== 'rgb(194, 24, 91)');
        await t.option('skyInk', { day: { dlg: 'red;}', bot: 4 }, night: 'x' });
        check('a broken saved colour does no harm', await page.evaluate(() => getComputedStyle(document.querySelector('#chat .last_mes q')).color.startsWith('rgb')));
        await t.option('skyInk', null);
        await page.evaluate(() => document.querySelector('#mst-settings .mst-sk-set-back').click());
        await page.evaluate(() => document.querySelector('#mst-settings [data-design="classic"]').click());
        await page.waitForTimeout(3500);
        check('the old theme can be chosen from the front', await page.evaluate(() => document.documentElement.classList.contains('mst-dream') && !document.documentElement.classList.contains('mst-sky')));
        await shot('classic-look');
        const radios = await page.evaluate(() => [...document.querySelectorAll('#mst-settings .mst-picks input')].map((i) => [i.value, i.checked, i.getClientRects().length > 0]));
        check('and the list under the card shows it', JSON.stringify(radios) === JSON.stringify([['classic', true, true], ['sky', false, true]]), JSON.stringify(radios));
        await page.evaluate(() => document.querySelector('#mst-settings .mst-picks input[value="sky"]').click());
        await page.waitForTimeout(3500);
        check('and back to the new one', await page.evaluate(() => document.documentElement.classList.contains('mst-sky')));
        await page.evaluate(() => { document.querySelector('#mst-settings [data-tab="tools"]').click(); document.querySelector('[data-role="plugin-box"]').open = true; });
        await page.waitForTimeout(700);
        check('the tools tab says which server plugin is there', await page.evaluate(() => document.querySelector('[data-role="plugin-now"]').textContent.length > 10 && !/확인하는 중/.test(document.querySelector('[data-role="plugin-now"]').textContent)));
        await page.evaluate(() => document.querySelector('[data-role="plugin-box"]').scrollIntoView());
        await shot('plugin');
        await page.evaluate(() => document.querySelector('#mst-settings [data-action="close"]').click());
    }
    await t.finish();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
