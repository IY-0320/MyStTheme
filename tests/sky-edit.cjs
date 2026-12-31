// The new design: editing a message (the buttons above the keyboard).
const { boot, openChat } = require('./sky-kit.cjs');
(async () => {
    const { page, check, shot, finish, words } = await boot('sky-edit');
    await openChat(page);
    await page.waitForTimeout(800);
    const on = () => page.evaluate(() => document.documentElement.classList.contains('mst-sk-editing'));
    const text = () => page.evaluate(() => SillyTavern.getContext().chat.at(-1).mes);
    const edit = () => page.evaluate(() => document.querySelector('#chat .last_mes .mes_edit').click());
    await edit();
    // by finger: the keyboard does not come by itself (module mobile-input takes a cursor away that nobody asked for)
    const into = async () => { await page.waitForTimeout(400); await page.locator('#curEditTextarea').tap(); await page.waitForTimeout(300); };
    await into();
    check('the bar is there while editing', await on() && await page.locator('#mst-sk-editbar').isVisible());
    const box = await page.locator('#mst-sk-editbar').boundingBox();
    check('it sits at the bottom', Math.abs(box.y + box.height - page.viewportSize().height) < 2, JSON.stringify(box));
    check('the input makes room', !(await page.locator('#send_form').isVisible()));
    const inside = await page.evaluate(() => [...document.querySelectorAll('#mst-sk-editbar button')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.width >= 34; }));
    check('every button fits', inside);
    await shot('bar');
    const w = await words('#mst-sk-editbar'); check('contrast', !w.length, JSON.stringify(w));
    // the keyboard: kb.js lifts the place of the input
    await page.evaluate(() => document.getElementById('form_sheld').style.setProperty('--mst-kb', '300px'));
    const up = await page.locator('#mst-sk-editbar').boundingBox();
    check('the keyboard lifts it', Math.round(box.y - up.y) === 300, String(box.y - up.y));
    await page.evaluate(() => document.getElementById('form_sheld').style.setProperty('--mst-kb', '0px'));

    const before = await text();
    await page.fill('#curEditTextarea', '바꿔 본 글');
    await page.evaluate(() => document.getElementById('curEditTextarea').blur());
    await page.waitForTimeout(300);
    check('without the cursor the usual row is back', !(await on()) && await page.evaluate(() => getComputedStyle(document.querySelector('#chat .last_mes .mes_edit_buttons')).opacity) > '0.5');
    await shot('row');
    await into();
    await page.click('[data-edit="cancel"]');
    await page.waitForTimeout(400);
    check('취소 keeps the old words', await text() === before && !(await on()));
    await edit();
    await into();
    await page.fill('#curEditTextarea', '바꿔 본 글');
    await page.click('[data-edit="done"]');
    await page.waitForTimeout(500);
    check('저장 keeps the new words', await text() === '바꿔 본 글' && !(await on()));
    check('the input is back', await page.locator('#send_form').isVisible());
    // tapped away while the input is tucked
    await page.evaluate(() => document.documentElement.classList.add('mst-tuck'));
    await edit();
    await into();
    const t = await page.locator('#mst-sk-editbar').boundingBox();
    check('it shows even when the input was hidden', t && t.y + t.height <= page.viewportSize().height + 1, JSON.stringify(t));
    await finish();
})().catch((e) => { console.error('Error', e); process.exit(1); });
