// The new sky corridor: MST's own settings screen (ui/panel.js) in this theme's shape.
//
// The panel keeps its elements and its handlers. This part adds the front of the 모양 tab, a page for
// choosing a shape with a picture of each, and a "one feature" page made by hiding the other rows.
// A choice is written into the panel's own select box, so it is saved the panel's way.

import { PALETTES } from './palettes.js';
import { sceneBreak } from './draw.js';
import { icon } from './icons.js';
import { esc, loadSheet } from './shell.js';

const ID = 'dream-theme';
// option -> [name in the list, one line on its page]
const SHAPES = [
    ['skyLobby', '로비', '실리태번을 켰을 때 처음 보는 화면이에요.'],
    ['skyPortrait', '그림 놓는 곳', '답에 붙는 그림을 어디에 둘지 골라요.'],
    ['skyReply', '상대 말풍선', '상대의 답을 담는 모양이에요. 색은 "글자와 말풍선 색"에서 바꿔요.'],
    ['skyThink', '추론칸', '답을 쓰기 전에 한 생각이 담기는 칸이에요. 색 입힌 달밤은 낮에는 밝은 하늘색으로 바뀌어요.'],
    ['skyBreak', '장면 나누는 선', '답 안의 *** 자리에 그려지는 선이에요.'],
    ['skyQuick', '퀵리플', '번개 버튼을 눌렀을 때 뜨는 창이에요.'],
    ['skyTools', '도구판', '모든 기능을 모아 둔 창이에요.'],
    ['skyPreset', '프리셋', '프리셋을 바꾸고 함께 보낼 것을 고르는 창이에요.'],
    ['skyShelf', '서재', '캐릭터를 고르는 창이에요. 서재 위쪽 버튼으로도 바꿔요.'],
    ['skyAsk', '확인창', '지우기 전처럼 한 번 물어볼 때 떠요.'],
    ['skyGauge', 'AI 응답', '온도와 길이를 맞추는 모양이에요.'],
];
// pages of their own (settings-pages.js): what, name, the words at the right end (or the option they come from)
const PAGES = [['put', '입력칸 버튼', '고르기'], ['menu', '메뉴 버튼', '고르기'], ['ink', '글자와 말풍선 색', '고르기'], ['date', '날짜와 시간', 'skyDate']];
const previewUrl = (key, value) => new URL(`./img/preview/${key}-${value}.webp`, import.meta.url).href;

export function startSettings(ctx) {
    const find = () => document.getElementById('mst-settings');
    if (find()) { dress(ctx, find()); return; }
    // the panel is made once SillyTavern is ready
    const stop = ctx.observe(document.body, () => {
        const root = find();
        if (!root) return;
        stop?.();
        dress(ctx, root);
    }, { childList: true });
}

function dress(ctx, root) {
    const $ = (sel) => root.querySelector(sel);
    const meta = Object.fromEntries([...root.querySelectorAll(`select[data-module="${ID}"]`)].map((s) => [s.dataset.key, s]));
    const undo = [];
    const add = (el, where, how = 'append') => { where[how](el); undo.push(() => el.remove()); return el; };
    const make = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

    root.classList.add('mst-sk-set');
    undo.push(() => root.classList.remove('mst-sk-set', 'mst-sk-one-open', 'mst-sk-pick-open', 'mst-sk-finding'));

    const lookTab = $('.mst-tab[data-tab="look"] span');
    const lookName = lookTab.textContent;
    lookTab.textContent = '모양';
    undo.push(() => { lookTab.textContent = lookName; });

    const title = $('.mst-win-head b');
    const titleText = title.textContent;
    const back = add(make(`<button type="button" class="mst-sk-set-back" aria-label="뒤로">${icon('l', 22)}</button>`), $('.mst-win-head'), 'prepend');
    const finder = add(make(`<button type="button" class="mst-sk-set-find" aria-label="기능 찾기">${icon('find', 21)}</button>`), $('.mst-win-tabs'));
    const body = $('.mst-win-body');
    const sum = make('<p class="mst-sk-set-sum"></p>');
    const front = make('<div class="mst-sk-look"></div>');
    const page = make('<div class="mst-sk-pick"></div>');
    for (const el of [sum, front, page]) { $('.mst-modules').before(el); undo.push(() => el.remove()); }

    const value = (key) => ctx.options[key];
    const label = (key) => meta[key]?.selectedOptions[0]?.textContent ?? '';

    /** Write a choice through the panel's own box: it saves and tells the theme. */
    function choose(key, v) {
        const box = meta[key];
        if (!box || value(key) === v) return;
        box.value = v;
        box.dispatchEvent(new Event('change', { bubbles: true }));
    }

    /* ---------- the list ---------- */

    function drawSum() {
        const tab = root.dataset.tab;
        const rows = [...root.querySelectorAll(`.mst-category[data-tab-of="${tab}"] [data-role="enabled"]`)];
        sum.hidden = tab === 'look' || tab === 'tools';
        sum.textContent = `${rows.length}개 가운데 ${rows.filter((r) => r.checked).length}개를 켜 뒀어요. 꺼 둔 것은 불러오지 않아요.`;
    }

    const toggle = (key, name, on) => `<button type="button" class="mst-sk-row" role="switch" aria-checked="${on}" data-toggle="${key}"><span>${name}</span><i class="mst-sk-sw"></i></button>`;

    function drawFront() {
        const color = value('skyColor');
        const night = value('skyTime') === 'night';
        const designs = [...root.querySelectorAll('input[data-key="design"]')];
        // the panel may have been made while the other design was still the saved one
        designs.forEach((d) => { d.checked = d.value === ctx.options.design; });
        front.innerHTML = `${toggle('on', '테마 켜기', true)}
            <div class="mst-sk-themes" role="radiogroup" aria-label="테마">${designs.map((d) => `<button type="button" role="radio" data-design="${esc(d.value)}" aria-checked="${d.checked}"><i></i><span>${esc(d.parentElement.textContent.trim())}</span></button>`).join('')}</div>
            <div class="mst-sk-look-top">
                <i class="mst-sk-pv" style="--pv:url('${previewUrl('skyLobby', value('skyLobby'))}')"></i>
                <div><small>지금 색</small><b>${esc(label('skyColor'))}</b>
                    <div class="mst-sk-colors" role="radiogroup" aria-label="색">${Object.entries(PALETTES).map(([k, p]) => `<button type="button" role="radio" data-color="${k}" aria-checked="${k === color}" aria-label="${esc([...meta.skyColor.options].find((o) => o.value === k)?.textContent)}"><i style="background:linear-gradient(115deg,${p.accents[0]} 50%,${p.accents[1]} 50%)"></i></button>`).join('')}</div>
                    <div class="mst-sk-time" role="radiogroup" aria-label="낮과 밤"><button type="button" role="radio" data-time="day" aria-checked="${!night}">낮</button><button type="button" role="radio" data-time="night" aria-checked="${night}">밤</button></div>
                </div></div>
            ${PAGES.map(([k, name, word]) => `<button type="button" class="mst-sk-row" data-page="${k}"><span>${name}</span><em>${esc(meta[word] ? label(word).replace(/ \(.*\)$/, '') : word)}</em>${icon('r', 17)}</button>`).join('')}
            ${toggle('st', '입력창의 ≡ 버튼 보이기', value('skyStMenu') === true)}
            ${SHAPES.filter(([k]) => meta[k]).map(([k, name]) => `<button type="button" class="mst-sk-row" data-shape="${k}"><span>${name}</span><em>${esc(label(k).replace(/ \(.*\)$/, ''))}</em>${icon('r', 17)}</button>`).join('')}
            <button type="button" class="mst-sk-row" data-shape="more"><span>그 밖의 설정</span><em>자판, 입력창, 로딩</em>${icon('r', 17)}</button>`;
    }

    /* ---------- one shape's page ---------- */

    let picking = '';
    let settle = 0;
    ctx.cleanup(() => clearTimeout(settle));

    function openPick(key) {
        const [, name, note] = SHAPES.find(([k]) => k === key);
        picking = key;
        page.goTo = null; // the divider page has no pictures to slide
        const choices = [...meta[key].options].map((o) => [o.value, o.textContent]);
        const now = value(key);
        page.innerHTML = key === 'skyBreak'
            ? `<h3>${name}</h3><p>${note}</p><div class="mst-sk-breaks" role="radiogroup">${choices.map(([v, t]) => `<button type="button" role="radio" data-pick="${v}" aria-checked="${v === now}"><span>${esc(t)}</span><i style='--line:${sceneBreak(v)}'></i></button>`).join('')}</div>`
            : `<h3>${name}</h3><p>${note}</p>
                <div class="mst-sk-shots">${choices.map(([v]) => `<button type="button" data-pick="${v}" tabindex="-1" aria-hidden="true"><i class="mst-sk-pv" style="--pv:url('${previewUrl(key, v)}')"></i></button>`).join('')}</div>
                <div class="mst-sk-names" role="radiogroup">${choices.map(([v, t]) => `<button type="button" role="radio" data-pick="${v}" aria-checked="${v === now}">${esc(t.replace(/ \(.*\)$/, ''))}</button>`).join('')}</div>
                <p class="mst-sk-hint">옆으로 밀거나 이름을 누르면 바로 바뀌어요.</p>`;
        root.classList.add('mst-sk-pick-open');
        title.textContent = '모양';
        body.scrollTop = 0;
        const shots = page.querySelector('.mst-sk-shots');
        if (!shots) return;
        const at = choices.findIndex(([v]) => v === now);
        const go = (i, smooth) => shots.scrollTo({ left: shots.children[i].offsetLeft - (shots.clientWidth - shots.children[i].offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
        go(Math.max(0, at), false);
        page.goTo = (v) => go(choices.findIndex(([x]) => x === v), true);
        let first = shots.scrollLeft > 0; // the scroll made just above; at the first picture there was none
        shots.addEventListener('scroll', () => {
            clearTimeout(settle);
            settle = setTimeout(() => {
                if (first) { first = false; return; }
                const mid = shots.scrollLeft + shots.clientWidth / 2;
                const i = [...shots.children].findIndex((c) => c.offsetLeft <= mid && c.offsetLeft + c.offsetWidth >= mid);
                if (i >= 0) pick(choices[i][0], false);
            }, 140);
        }, { passive: true });
    }
    /** A page drawn by settings-pages.js; it comes when it is first asked for. */
    let leavePage = null;
    async function openOwn(kind) {
        picking = kind;
        root.classList.add('mst-sk-pick-open');
        title.textContent = '모양';
        page.innerHTML = '';
        body.scrollTop = 0;
        const [m] = await Promise.all([import('./settings-pages.js'), loadSheet(ctx, 'settings-pages')]).catch((err) => { ctx.log.error('A settings page did not load', err); return []; });
        if (picking !== kind) return; // left in the meantime
        if (!m) { toastr.warning('화면을 불러오지 못했어요. 다시 눌러 주세요.'); goBack(); return; }
        leavePage?.();
        leavePage = m.openPage(ctx, kind, page, choose);
    }
    function pick(v, move) {
        if (move) page.goTo?.(v);
        choose(picking, v);
        page.querySelectorAll('[aria-checked]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.pick === v)));
    }

    // asked for from elsewhere in the theme (menu.js): the window, or one of its pages at once
    ctx.listen(window, 'mst:settings-page', ({ detail }) => {
        if (!root.isConnected) return;
        if (root.hidden) document.querySelector('.mst-entry-head')?.click();
        if (one || picking) goBack();
        if (!detail) return;
        $('.mst-tab[data-tab="look"]').click();
        openOwn(detail);
    });

    /* ---------- one feature's page ---------- */

    let one = null;
    let from = 0;
    function openOne(id) {
        const row = $(`[data-module-row="${id}"]`);
        const inner = row?.querySelector('.mst-module-body');
        if (!inner) return;
        one = row;
        from = body.scrollTop;
        inner.hidden = false;
        row.classList.add('mst-open', 'mst-sk-one');
        root.classList.add('mst-sk-one-open');
        title.textContent = $('.mst-tab[aria-selected="true"] span')?.textContent ?? titleText;
        body.scrollTop = 0;
    }
    function goBack() {
        clearTimeout(settle);
        title.textContent = titleText;
        if (one) {
            one.classList.remove('mst-open', 'mst-sk-one');
            one.querySelector('.mst-module-body').hidden = true;
            one = null;
            root.classList.remove('mst-sk-one-open');
            body.scrollTop = from;
        }
        if (picking) {
            picking = '';
            leavePage?.();
            leavePage = null;
            page.replaceChildren();
            root.classList.remove('mst-sk-pick-open');
        }
        drawFront();
        drawSum();
    }

    function finding(on) {
        root.classList.toggle('mst-sk-finding', on);
        const box = $('[data-role="search"]');
        if (on) box.focus();
        else if (box.value) { box.value = ''; box.dispatchEvent(new Event('input')); }
    }

    const listen = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); undo.push(() => el.removeEventListener(type, fn, opt)); };
    listen(back, 'click', goBack);
    listen(finder, 'click', () => finding(!root.classList.contains('mst-sk-finding')));
    listen(root, 'click', (e) => {
        const t = /** @type {HTMLElement} */ (e.target);
        if (t.closest('.mst-tab')) { if (one || picking) goBack(); requestAnimationFrame(drawSum); return; }
        if (t.closest('[data-action="close"]')) { goBack(); finding(false); return; }
        const design = t.closest('[data-design]');
        if (design) { root.querySelector(`input[data-key="design"][value="${design.dataset.design}"]:not(:checked)`)?.click(); return; }
        const flip = t.closest('[data-toggle]')?.dataset.toggle;
        // both press the panel's own box: it saves, and says so to the rest
        if (flip === 'on') { root.querySelector(`[data-role="enabled"][data-module="${ID}"]`)?.click(); return; }
        if (flip === 'st') { root.querySelector('input[data-key="skyStMenu"]')?.click(); return; }
        const own = t.closest('[data-page]');
        if (own) { openOwn(own.dataset.page); return; }
        const color = t.closest('[data-color]');
        if (color) { choose('skyColor', color.dataset.color); return; }
        const time = t.closest('[data-time]');
        if (time) { choose('skyTime', time.dataset.time); return; }
        const shape = t.closest('[data-shape]');
        if (shape) { if (shape.dataset.shape === 'more') openOne(ID); else openPick(shape.dataset.shape); return; }
        const p = t.closest('[data-pick]');
        if (p) { pick(p.dataset.pick, true); return; }
        const same = t.closest('.mst-replaces > b');
        if (same) { same.parentElement.classList.toggle('mst-sk-shown'); return; }
        // the name opens the feature's page; only the switch itself switches
        if (one || t.closest('.mst-safe')) return;
        const row = t.closest('.mst-module');
        if (row && !(t instanceof HTMLInputElement)) {
            e.preventDefault();
            openOne(row.dataset.moduleRow);
        }
    });
    listen(root, 'change', () => requestAnimationFrame(drawSum));
    // Escape goes one step back first (the panel's own listener closes the window)
    listen(window, 'keydown', (e) => {
        if (e.key !== 'Escape' || root.hidden || !(one || picking)) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        goBack();
    }, true);
    ctx.watchOption(() => { if (root.isConnected && root.classList.contains('mst-sk-set')) drawFront(); });

    drawFront();
    drawSum();
    ctx.cleanup(() => { if (one || picking) goBack(); while (undo.length) undo.pop()(); });
}
