// Use the application drawers, not isolated fixtures. Restore any field changed by a test.
const { boot } = require('./sky-kit.cjs');
(async () => {
    const { page: p, option, check, shot, finish, openChat, words } = await boot('drawer');
    await openChat();
    await p.evaluate(() => {
        $('#main_api').val('openai').trigger('change');
        $('#world_editor_select').val($('#world_editor_select option[value!=""]').first().val()).trigger('change');
        document.getElementById('rm_button_selected_ch').click();
    });
    const pause = (ms = 430) => p.waitForTimeout(ms);
    await pause(900);
    const looks = {
        'ai-config-button': 'ai', 'sys-settings-button': 'connect', 'advanced-formatting-button': 'format',
        'WI-SP-button': 'lore', 'persona-management-button': 'tarot', 'backgrounds-button': 'horizon',
        'extensions-settings-button': 'extensions', 'user-settings-button': 'user', rightNavHolder: 'character',
    };
    for (const [width, time, color] of [[360, 'day', 'dawn'], [430, 'night', 'mist']]) {
        await p.setViewportSize({ width, height: 790 });
        await option('skyColor', color);
        await option('skyTime', time);
        for (const [id, kind] of Object.entries(looks)) {
            if (process.env.PART && !process.env.PART.split(',').includes(kind)) continue;
            const drawer = '#' + id + ' > .drawer-content';
            const face = drawer + ' .mst-sk-' + kind;
            await p.evaluate(id => document.querySelector('#' + id + ' > .drawer-toggle').dispatchEvent(new MouseEvent('click', { bubbles: true })), id);
            await p.waitForSelector(drawer + '.openDrawer');
            await pause(650);
            await p.locator(drawer).evaluate(el => { el.scrollTop = 0; });
            await pause(150);
            if (kind === 'horizon') {
                const pictures = p.locator(face + ' .mst-sk-hill img');
                await pictures.evaluateAll(images => Promise.all(images.map(img => img.decode())));
                check('one selected background', await p.locator(face + ' [data-bg][aria-pressed=true]').count() === 1);
            }
            await shot(kind + width);
            const visible = await p.isVisible(face);
            check(kind + ' opens', visible);
            if (visible) {
                const fit = await p.locator(face).first().evaluate(el => {
                    const r = el.getBoundingClientRect();
                    return [r.x, r.right, r.y, innerWidth];
                });
                check(kind + ' fits', fit[0] >= -1 && fit[1] <= fit[3] + 1 && fit[2] < 240, JSON.stringify(fit));
                const low = await words(face);
                check(kind + ' readable', !low.length, JSON.stringify(low));
                if (kind === 'extensions') {
                    for (const id of ['sd_container', 'qr_container', 'translation_container', 'myst-status-settings']) {
                        const head = p.locator('#' + id + ' .mst-sk-eclipse').first();
                        if (!await head.count()) continue;
                        const section = p.locator('#' + id + ' .inline-drawer-content').first();
                        const was = await section.isVisible();
                        if (!was) await head.click();
                        await pause();
                        check('native settings ' + id, await section.isVisible());
                        await head.evaluate(el => el.scrollIntoView({ block: 'center' }));
                        await pause();
                        await shot(id + width);
                        if (id === 'myst-status-settings') {
                            const panel = p.locator('#' + id);
                            check('STATUS.exe fits', await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
                            const open = panel.locator('[data-a="open"]');
                            const bar = p.locator('.mst-sb-float.folded');
                            if (await bar.isVisible()) {
                                check('floating title fits', await bar.evaluate(el => {
                                    const text = el.querySelector('.mst-sb-name');
                                    const range = document.createRange();
                                    range.selectNodeContents(text.lastChild);
                                    return range.getClientRects().length === 1 && el.getBoundingClientRect().right <= innerWidth;
                                }));
                            }
                            if (await open.isVisible() && await open.isEnabled()) {
                                await open.click();
                                await p.waitForSelector('.mst-sb-set');
                                check('STATUS.exe settings open', await p.isVisible('dialog[open] .mst-sb-set'));
                                await shot('status' + width);
                                await p.click('dialog[open] .popup-button-cancel');
                                await pause();
                            }
                        }
                        if (!was) await head.click();
                        await pause();
                    }
                    await p.evaluate(() => { document.querySelector('#rm_extensions_block').scrollTop = 0; });
                }
                if (kind === 'character') {
                    await p.click('.mst-sk-character [data-act="greetings"]');
                    await p.waitForSelector('.mst-sk-greeting');
                    await p.locator('.mst-sk-greeting').evaluate(el => el.scrollIntoView({ block: 'start' }));
                    await pause();
                    await shot('hello' + width);
                    await p.click('.mst-sk-greeting [data-act="next"]');
                    await p.click('.mst-sk-character .mst-sk-bar [data-act="return"]');
                    await pause(100);
                    check('back to character', await p.isVisible('.mst-sk-bough'));
                    await p.evaluate(() => document.getElementById('rm_button_group_chats').click());
                    await pause();
                    check('group editor', await p.isVisible('.mst-sk-group .mst-sk-wreath'));
                    await shot('group' + width);
                    await p.evaluate(() => document.getElementById('rm_button_selected_ch').click());
                    await pause();
                }
                if (kind === 'ai') {
                    const temp = p.locator('#temp_openai');
                    const old = await temp.inputValue();
                    for (const value of ['0.75', old]) {
                        await p.click('.mst-sk-num[data-type="temp"]');
                        await p.fill('.mst-sk-type', value);
                        await p.press('.mst-sk-type', 'Enter');
                        await pause();
                        check('star writes through to ST', Number(await temp.inputValue()) === Number(value));
                    }
                    await option('skyGauge', 'ruler');
                    await pause();
                    await shot('ruler' + width);
                    check('ruler has a slider', await p.isVisible('.mst-sk-knob'));
                    await option('skyGauge', 'stars');
                }
                if (kind === 'format') {
                    const original = await p.isChecked('#reasoning_auto_parse');
                    await p.click('[data-act="reasoning_auto_parse"]');
                    check('toggle', await p.isChecked('#reasoning_auto_parse') !== original);
                    await p.click('[data-act="reasoning_auto_parse"]');
                }
                if (kind === 'lore' && await p.locator('[data-entry]').count()) {
                    await p.locator('.mst-sk-lore [data-entry]').first().click();
                    await pause();
                    check('entry opens', await p.isVisible('#world_popup_entries_list .world_entry .inline-drawer-content'));
                }
            }
            await p.click(drawer + ' > .mst-dx .mst-dx-b');
            await pause();
            check('closes', !await p.isVisible(drawer));
        }
        if (!process.env.PART || process.env.PART.includes('character')) {
            await p.evaluate(() => $('#option_select_chat').trigger('click'));
            await p.waitForSelector('#select_chat_div .select_chat_block');
            await pause();
            await shot('past' + width);
            await p.fill('#select_chat_search', 'MST sky');
            await pause();
            check('search in history', await p.isVisible('#select_chat_div .select_chat_block'));
            await p.fill('#select_chat_search', '');
            const past = await p.evaluate(() => {
                const pop = document.getElementById('select_chat_popup'), bar = pop.querySelector('.mst-sk-ptfoot').getBoundingClientRect(), rows = document.getElementById('select_chat_div').getBoundingClientRect();
                return { bar: Math.round(innerHeight - bar.bottom), wide: document.getElementById('select_chat_div').scrollWidth <= innerWidth, rows: rows.height > 300 };
            });
            check('history: buttons at the bottom, room for the rows', past.bar === 0 && past.wide && past.rows, JSON.stringify(past));
            await pause();
            const more = p.locator('.mst-sk-pm').first();
            if (await more.count()) {
                await more.click();
                check('⋯ shows the file buttons and does not open the chat', await p.isVisible('.mst-sk-opened .PastChat_cross') && await p.isVisible('#select_chat_popup'));
                await shot('pastmore' + width);
                await more.click();
            }
            const low = await words('#select_chat_popup');
            check('history readable', !low.length, JSON.stringify(low));
            await p.click('.mst-sk-pt [data-act="close"]');
            await pause();
        }
    }
    await finish();
})().catch(e => { console.error(e); process.exit(1); });
