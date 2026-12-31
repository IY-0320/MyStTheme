// The new sky corridor beside extensions that arrange the page: many icons in the input, an own order for the
// message buttons and the wand menu, a clock above the lobby; and the moon list while it is flicked.
// PART=input|orders|lobby|moon runs one part.
const { boot } = require('./sky-kit.cjs');
const { fill } = require('./sky-quick.cjs');
const part = (n) => !process.env.PART || process.env.PART === n;

(async () => {
    const t = await boot('layout', { skyQuick: 'moon', skyTime: 'night' });
    const { page, check, shot } = t;
    const settle = () => page.waitForTimeout(450);

    if (part('lobby')) {
        await page.waitForSelector('.mst-sk-lb');
        const lobby = () => page.evaluate(() => {
            const c = document.getElementById('chat').getBoundingClientRect(), b = document.querySelector('.mst-sk-lb').getBoundingClientRect(), w = document.querySelector('.mst-sk-lbwin').getBoundingClientRect();
            return { over: Math.round(b.bottom - c.bottom), win: Math.round(w.width), top: Math.round(b.top - c.top) };
        });
        const plain = await lobby();
        check('the lobby fills the screen', Math.abs(plain.over) <= 2 && plain.top === 0, JSON.stringify(plain));
        await page.evaluate(() => {
            const d = document.createElement('div');
            d.id = 'a_clock'; d.style.cssText = 'order:-100;height:128px;text-align:center';
            d.style.setProperty('display', 'block', 'important');
            d.textContent = '21:07';
            document.querySelector('.welcomePanel').append(d);
        });
        await settle();
        const under = await lobby();
        check('a clock above makes the window smaller, nothing falls off', under.over <= 2 && under.top >= 120 && under.win < plain.win && under.win >= 200, JSON.stringify(under));
        await shot('clock');
        // beside the panel instead of in it, and growing afterwards
        await page.evaluate(() => { const c = document.getElementById('a_clock'); c.innerHTML = '21:07<hr>'; document.querySelector('.welcomePanel').before(c); });
        await settle();
        await page.evaluate(() => { document.getElementById('a_clock').style.cssText = 'min-height:150px;flex:none'; });
        await settle();
        const grown = await lobby();
        check('also when it stands outside the panel and grows', grown.over <= 2 && grown.top >= 145 && await page.evaluate(() => !document.querySelector('#a_clock hr').getClientRects().length), JSON.stringify(grown));
        await t.option('skyLobby', 'plates');
        await settle();
        const more = () => page.evaluate(() => Math.round(document.querySelector('.mst-sk-lbmore').getBoundingClientRect().bottom - document.getElementById('chat').getBoundingClientRect().bottom));
        const plates = () => page.locator('.mst-sk-lbplate').count();
        const few = await plates();
        check('the name plates leave room too', await more() <= 2, String(await more()));
        await page.evaluate(() => document.getElementById('a_clock').remove());
        await settle();
        check('more plates again without it', await plates() > few || few >= 6, `${few} ${await plates()}`);
        await t.option('skyLobby', 'window');
        await settle();
        check('and it grows back', (await lobby()).win === plain.win);
    }

    await t.openChat();
    await page.waitForTimeout(700);

    if (part('input')) {
        const row = () => page.evaluate(() => [...document.querySelectorAll('#leftSendForm > *, #rightSendForm > *')].filter((e) => e.id !== 'mst-dc-row' && e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { n: e.id || e.dataset.act || e.className.split(' ').pop(), x: Math.round(r.x), mid: Math.round(r.y + r.height / 2), w: Math.round(r.width) }; }));
        const line = (r, width) => new Set(r.map((x) => Math.round(x.mid / 6))).size === 1 && r.every((x) => x.x >= 0 && x.x + x.w <= width);
        const alone = await row();
        check('alone the icons keep their size', alone.filter((x) => x.w === 38).length >= 4, JSON.stringify(alone));
        await page.evaluate(() => {
            [['leftSendForm', 'fa-ellipsis'], ['rightSendForm', 'fa-sliders'], ['rightSendForm', 'fa-plug'], ['rightSendForm', 'fa-language']].forEach(([to, fa], i) => {
                const d = document.createElement('div'); d.id = `other_icon_${i}`; d.className = `fa-solid ${fa} interactable`; d.title = `아이콘 ${i}`; document.getElementById(to).append(d);
            });
        });
        for (const flat of [false, true]) {
            // flat: one row for everything, as layout extensions make it
            await page.evaluate((flat) => {
                const h = document.getElementById('nonQRFormItems');
                if (!flat) return;
                h.setAttribute('data-x-input-layout', 'double-top');
                h.style.setProperty('flex-wrap', 'wrap', 'important');
                h.style.setProperty('column-gap', '0px', 'important');
                for (const f of ['leftSendForm', 'rightSendForm']) document.getElementById(f).style.setProperty('display', 'contents', 'important');
                for (const b of document.querySelectorAll('#leftSendForm > *, #rightSendForm > *')) if (b.id !== 'mst-dc-row') { b.style.setProperty('margin', '0 2px', 'important'); b.style.setProperty('flex-shrink', '0', 'important'); }
            }, flat);
            for (const width of [360, 384, 430]) {
                await page.setViewportSize({ width, height: 790 });
                await settle();
                const r = await row();
                check(`nine icons and the menu on one line (${flat ? 'one row' : 'two groups'}, ${width})`, r.length === 10 && line(r, width) && r.every((x) => x.w >= 24), JSON.stringify(r));
                await shot(`row-${flat ? 'flat' : 'groups'}-${width}`, '#form_sheld');
                await page.evaluate(() => { document.body.dataset.generating = 'true'; document.querySelector('.mes_stop').style.display = 'flex'; });
                await settle();
                const busy = await row();
                check(`and while a reply comes (${width})`, line(busy, width) && busy.some((x) => x.n === 'mst-sk-menu'), JSON.stringify(busy));
                if (width === 384) await shot(`row-busy-${flat ? 'flat' : 'groups'}`, '#form_sheld');
                await page.evaluate(() => { delete document.body.dataset.generating; document.querySelector('.mes_stop').style.display = 'none'; });
                await settle();
                check('afterwards all are back', (await row()).length === 10);
            }
        }
        // each of our buttons is one direct child with an id and a name, so such an extension can list, order and hide it
        const own = await page.evaluate(() => ['mst-in-regen', 'mst-in-more', 'mst-in-cont', 'mst-in-quick'].map((id) => { const b = document.getElementById(id); return [b?.parentElement.id, b?.title]; }));
        check('our buttons stand by themselves, with names', JSON.stringify(own) === JSON.stringify([['leftSendForm', '다시 생성'], ['leftSendForm', '이어 쓰기'], ['leftSendForm', '전송'], ['leftSendForm', '퀵리플']]), JSON.stringify(own));
        // An extension that arranges the input keeps the two groups apart (order numbers from 10 and from 20000, then the
        // place in its list). A button of ours put past the border changes the group, so the row is that list.
        const listed = async (list) => {
            const give = () => page.evaluate((list) => { for (const f of ['leftSendForm', 'rightSendForm']) for (const el of document.getElementById(f).children) { const i = list.indexOf(el.id); if (i >= 0) el.style.setProperty('order', String((f === 'leftSendForm' ? 10 : 20000) + i), 'important'); } }, list);
            await give(); await settle(); await give(); await settle(); // it answers a changed group by numbering again
            const seen = (await row()).sort((a, b) => Math.round(a.mid / 20) - Math.round(b.mid / 20) || a.x - b.x).map((x) => x.n);
            return [seen.join() === list.filter((n) => seen.includes(n)).join(), seen.join()];
        };
        const [more, wand, dots, quick, regen, cont, menu, pf, cl, tr] = ['mst-in-more', 'extensionsMenuButton', 'other_icon_0', 'mst-in-quick', 'mst-in-regen', 'mst-in-cont', 'mst-sk-menu', 'other_icon_1', 'other_icon_2', 'other_icon_3'];
        for (const [name, list] of [['the arrow last', [more, wand, dots, quick, regen, menu, pf, cl, tr, cont]], ['the menu first', [menu, more, wand, dots, quick, regen, cont, pf, cl, tr]], ['mixed', [more, wand, dots, menu, cont, pf, regen, cl, tr, quick]], ['as it was made', [regen, more, cont, quick, wand, dots, pf, cl, tr, menu]]]) {
            const [ok, seen] = await listed(list);
            check(`past the border: ${name}`, ok, seen);
        }
        check('back in their first groups', await page.evaluate(() => document.getElementById('mst-in-cont').parentElement.id === 'leftSendForm' && document.getElementById('mst-sk-menu').parentElement.id === 'rightSendForm'));
        await listed([more, wand, dots, quick, regen, menu, pf, cl, tr, cont]);
        await page.evaluate(() => { document.querySelectorAll('#leftSendForm > *, #rightSendForm > *').forEach((e) => e.style.removeProperty('order')); document.getElementById('nonQRFormItems').removeAttribute('data-x-input-layout'); });
        await settle();
        check('without that extension they go home by themselves', await page.evaluate(() => document.getElementById('mst-in-cont').parentElement.id === 'leftSendForm' && document.getElementById('mst-sk-menu').parentElement.id === 'rightSendForm'));
        await page.evaluate(() => document.getElementById('nonQRFormItems').setAttribute('data-x-input-layout', 'double-top')); await settle();
        await page.evaluate(() => ['extensionsMenuButton', 'mst-in-quick', 'mst-in-more', 'mst-in-regen', 'mst-in-cont'].forEach((id, i) => document.getElementById(id).style.setProperty('order', String(i - 200), 'important')));
        await settle();
        const inRow = async () => (await row()).sort((a, b) => Math.round(a.mid / 20) - Math.round(b.mid / 20) || a.x - b.x);
        const placed = (await inRow()).slice(0, 5).map((x) => x.n).join();
        check('an order made by another extension counts for ours too', placed === 'extensionsMenuButton,mst-in-quick,mst-in-more,mst-in-regen,mst-in-cont', JSON.stringify(await inRow()));
        await t.option('skyPut', { list: ['quick', 'regen', { key: 'go:library', label: '서재' }], off: [] });
        await settle();
        check('and is kept when the person puts another button out', await page.evaluate(() => document.getElementById('mst-in-regen').style.order === '-197' && !!document.getElementById('mst-in-go-library')));
        await page.evaluate(() => { for (const id of ['extensionsMenuButton', 'mst-in-quick', 'mst-in-more', 'mst-in-regen', 'mst-in-cont']) document.getElementById(id).style.removeProperty('order'); document.getElementById('nonQRFormItems').removeAttribute('data-x-input-layout'); });
        await settle();
        const back = (await inRow()).slice(0, 3).map((x) => x.n).join();
        check('without that extension our own order is back', back === 'mst-in-quick,mst-in-regen,mst-in-go-library', back);
        await t.option('skyPut', null);
        await page.evaluate(() => document.getElementById('nonQRFormItems').setAttribute('data-x-input-layout', 'double-top'));
        await settle();
        await page.setViewportSize({ width: 384, height: 790 });
        await settle();
        // connected, so the send button is there too, and put last: two lines, and it stands at the right edge of the lower one
        const sent = async (extra) => { await page.evaluate((n) => {
            const r = document.getElementById('rightSendForm'); const b = document.getElementById('send_but');
            r.querySelectorAll('.t-more').forEach((e) => e.remove());
            for (let i = 0; i < n; i++) { const d = document.createElement('div'); d.id = `more_icon_${i}`; d.className = 'fa-solid fa-book interactable t-more'; d.style.setProperty('margin', '0 2px', 'important'); d.style.setProperty('order', '50', 'important'); r.append(d); }
            b.classList.toggle('displayNone', !n); b.style.setProperty('order', '500', 'important'); b.style.setProperty('margin', '0 2px', 'important'); b.style.setProperty('display', n ? 'flex' : 'none', 'important');
        }, extra); await settle(); await settle();
            return page.evaluate(() => { const at = (e) => e.getBoundingClientRect(); const f = at(document.getElementById('nonQRFormItems')); const b = at(document.getElementById('send_but')); return { gap: Math.round(f.right - b.right), low: [...document.querySelectorAll('#leftSendForm > *, #rightSendForm > *')].every((e) => at(e).bottom <= b.bottom + 14), two: document.getElementById('send_form').classList.contains('mst-sk-two'), lower: [...document.querySelectorAll('#leftSendForm > *, #rightSendForm > *')].filter((e) => at(e).width && Math.abs(at(e).y + at(e).height / 2 - b.y - b.height / 2) < 14).length }; }); };
        for (const n of [2, 3, 4, 5]) { const q = await sent(n); check(`the send button put last stands at the right edge of the lower line (${n} more icons)`, q.gap >= 0 && q.gap < 12 && q.low, JSON.stringify(q)); }
        // every width a phone can have, so that also the send button alone on the lower line is among them
        const off = [];
        for (let w = 340; w <= 470; w += 10) { await page.setViewportSize({ width: w, height: 790 }); const q = await sent(1); if (q.gap < 0 || q.gap >= 12 || !q.low) off.push([w, q]); }
        check('and at every width from 340 to 470', !off.length, JSON.stringify(off));
        await page.setViewportSize({ width: 384, height: 790 });
        const wide = []; // a wider button, so that it also wraps alone
        for (const n of [1, 2, 3, 4]) for (const w of [120, 140, 160]) { await page.evaluate((w) => document.getElementById('send_but').style.setProperty('width', `${w}px`, 'important'), w); wide.push({ n, w, ...await sent(n) }); }
        check('also when it is alone there', wide.some((q) => q.lower === 1) && wide.every((q) => q.gap >= 0 && q.gap < 12), JSON.stringify(wide));
        await page.evaluate(() => document.getElementById('send_but').style.removeProperty('width'));
        await shot('row-send-last', '#form_sheld');
        check('and one line has no space in it', !(await sent(0)).two && !(await page.isVisible('.mst-sk-gap')));
        await page.evaluate(() => { const b = document.getElementById('send_but'); for (const k of ['order', 'margin', 'display']) b.style.removeProperty(k); });
        await settle();
        // the frame a reply starts in: never two lines, the bolt stays round, a box of buttons keeps its width
        const seen = await page.evaluate(async () => {
            const f = document.getElementById('send_form'); const out = [];
            document.body.dataset.generating = 'true'; document.querySelector('.mes_stop').style.display = 'flex';
            for (let i = 0; i < 5; i++) { await new Promise((r) => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); })); out.push(f.offsetHeight); }
            delete document.body.dataset.generating; document.querySelector('.mes_stop').style.display = 'none';
            return out;
        });
        check('the input does not jump when a reply starts', new Set(seen).size === 1, JSON.stringify(seen));
        await settle();
        await page.click('.mst-sk-quick');
        await settle();
        const bolt = await page.evaluate(() => { const b = document.querySelector('.mst-sk-quick'); const cs = getComputedStyle(b); return [cs.borderRadius, b.offsetWidth, b.offsetHeight]; });
        check('the open bolt is round', bolt[0] === '50%' && Math.abs(bolt[1] - bolt[2]) <= 1, JSON.stringify(bolt));
        await shot('bolt', '#form_sheld');
        await page.keyboard.press('Escape');
        await settle();
        const box = await page.evaluate(async () => {
            const d = document.createElement('div'); d.id = 'other_icon_9'; d.style.cssText = 'display:flex;flex:none'; d.innerHTML = '<i style="width:34px;height:30px"></i>'.repeat(3); document.getElementById('leftSendForm').append(d);
            await new Promise((r) => setTimeout(r, 400));
            return [d.offsetWidth, d.scrollWidth];
        });
        check('a box of several buttons is not squeezed', box[0] >= box[1], JSON.stringify(box));
        await page.evaluate(() => document.querySelectorAll('[id^="other_icon_"]').forEach((e) => e.remove()));
        await settle();
        check('without them the full size again', (await row()).filter((x) => x.w === 38).length >= 4);
        await page.setViewportSize({ width: 384, height: 790 });
    }

    if (part('orders')) {
        const menu = async () => {
            await page.locator('#chat .last_mes .mst-dc-more').click();
            await settle();
            const words = await page.evaluate(() => [...document.querySelectorAll('.mst-sk-mlist .mst-dc-item')].map((e) => e.textContent.trim()));
            await page.keyboard.press('Escape');
            await settle();
            return words;
        };
        const before = await menu();
        await page.evaluate(() => [...document.querySelectorAll('#chat .last_mes .extraMesButtons > *')].reverse().forEach((b, i) => { b.style.order = String(i + 1); }));
        const after = await menu();
        const body = (l) => l.filter((x) => x !== '지우기');
        check("an order made for the message buttons is the menu's order", after.length === before.length && after.at(-1) === '지우기' && after.indexOf('가지치기') < after.indexOf('읽어 주기') && before.indexOf('읽어 주기') < before.indexOf('가지치기') && [...body(before)].sort().join() === [...body(after)].sort().join(), JSON.stringify([before, after]));
        const wand = () => page.evaluate(async () => (await import('/scripts/extensions/third-party/MyStTheme/modules/dream-theme/wand-menu.js')).readMenu().map((r) => r.key));
        const plain = await wand();
        const lastRow = plain.at(-1);
        await page.evaluate((key) => { const e = document.getElementById(key) ?? [...document.querySelectorAll('#extensionsMenu *')].find((x) => [...x.attributes].some((a) => a.value === key)); for (let n = e; n.id !== 'extensionsMenu'; n = n.parentElement) n.style.order = '-5'; }, lastRow);
        const put = await wand();
        check('the wand list follows the order of the menu', plain.length > 1 && put[0] === lastRow && put.length === plain.length, JSON.stringify([plain, put]));
    }

    if (part('orders')) {
        // the names of the extensions stay clear of the moons, whoever sets the padding
        await page.evaluate(() => document.querySelector('#extensions-settings-button > .drawer-toggle').click());
        await page.waitForTimeout(1200);
        const clear = () => page.evaluate(() => [...document.querySelectorAll('.mst-sk-eclipse')].filter((h) => h.getClientRects().length).map((h) => (h.querySelector('b, strong') ?? h.firstElementChild).getBoundingClientRect().x - h.getBoundingClientRect().x));
        const a = await clear();
        await page.evaluate(() => document.querySelectorAll('.mst-sk-eclipse').forEach((h) => h.style.setProperty('padding-inline-start', '10px', 'important')));
        const b = await clear();
        check('extension names stay clear of the moons', a.length > 3 && Math.min(...a, ...b) >= 55, JSON.stringify([a, b]));
        await shot('extensions');
        await page.evaluate(() => document.querySelector('#extensions-settings-button > .drawer-toggle').click());
    }

    if (part('moon')) {
        await fill(page, { folders: 8, many: true });
        await page.click('.mst-sk-quick');
        await page.waitForSelector('.mst-sk-qnames');
        await settle();
        const tab = page.locator('#mst-sk-qr .mst-sk-qtabs button', { hasText: '산책' });
        if (await tab.count()) await tab.first().click();
        await settle();
        const off = () => page.evaluate(() => {
            const box = document.querySelector('.mst-sk-qnames'), b = box.getBoundingClientRect();
            const ring = document.querySelector('.mst-sk-qorb circle').getBoundingClientRect();
            const cx = ring.x + ring.width / 2, cy = ring.y + ring.height / 2, r = ring.width / 2;
            let near = 1e9, n = 0, far = 0;
            for (const q of box.firstElementChild.children) {
                const e = q.getBoundingClientRect(); const y = e.y + e.height / 2;
                if (y < b.top || y > b.bottom || e.x < 30) continue;
                const d = Math.hypot(e.x - cx, y - cy) - r; near = Math.min(near, d); far = Math.max(far, d); n++;
            }
            return { near: Math.round(near), far: Math.round(far), n, max: box.scrollHeight - box.clientHeight };
        });
        const { max } = await off();
        check('the list is long enough to scroll', max > 200, String(max));
        for (const at of [0, 0.13, 0.5, 0.77, 1]) {
            await page.evaluate((y) => { document.querySelector('.mst-sk-qnames').scrollTop = y; }, max * at);
            await page.waitForTimeout(80);
            const o = await off();
            check(`every name keeps its distance from the moon (${at})`, o.n >= 6 && o.near >= 18 && o.far <= 26, JSON.stringify(o));
        }
        check('the names are tied to the scroll itself', await page.evaluate(() => document.querySelector('.mst-sk-qm').getAnimations().some((a) => a.timeline instanceof ViewTimeline)));
        await shot('moon');
    }
    await t.finish();
})().catch((e) => { console.error(e); process.exit(1); });
