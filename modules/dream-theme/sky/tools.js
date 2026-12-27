// The new sky corridor: the toolbox. Everything SillyTavern and the extensions can do right now, in four groups.
//
// Two shapes (option skyTools): orbit = the groups are stars on an arc, index = a contents page.
// The list comes from ../tools.js; each item presses the original control. The window closes first and the
// item is pressed one frame later, so SillyTavern does not take the same tap as a tap outside its drawer.

import { flowers } from './flowers.js';
import { collectTools } from '../tools.js';
import { readMenu } from '../wand-menu.js';
import { searchHit, searchText } from '../../../core/search.js';
import { star } from './draw.js';
import { icon } from './icons.js';
import { esc, loadSheet, makeWindow } from './shell.js';

const GROUPS = [['reply', '이 답'], ['chat', '이 대화'], ['wand', '마법봉'], ['settings', '설정']];

/** Where each group's star sits on the arc (390 x 132) and how high its word may start. */
const ARC = { reply: [44, 89], chat: [146, 70], wand: [258, 68], settings: [340, 79] };

// Item key -> our line icon. Anything else keeps the picture its own extension gave it.
const ICONS = {
    'st:option_impersonate': 'pen', 'st:option_continue': 'play', 'st:option_delete_mes': 'bin', 'st:option_toggle_logprobs': 'chance',
    'st:option_start_new_chat': 'plus', 'st:option_select_chat': 'clock', 'st:option_new_bookmark': 'mark', 'st:option_back_to_main': 'back',
    'st:option_toggle_AN': 'note', 'st:option_toggle_CFG': 'list', 'st:option_convert_to_group': 'many', 'st:option_close_chat': 'out',
    'mst:album': 'album',
    'wand:manageAttachments': 'data', 'wand:attachFile': 'clip', 'wand:sd_gen': 'img', 'wand:send_picture': 'land',
    'wand:ttsExtensionNarrateAll': 'speak', 'wand:ttsExtensionMenuItem': 'speak', 'wand:tts_media_control': 'speak',
    'wand:token_counter': 'chance', 'wand:translate_chat': 'lang', 'wand:translate_input_message': 'lang',
    'drawer:sys-settings-button': 'plug', 'drawer:ai-config-button': 'list', 'drawer:advanced-formatting-button': 'type',
    'drawer:WI-SP-button': 'globe', 'drawer:persona-management-button': 'me', 'drawer:backgrounds-button': 'land',
    'drawer:extensions-settings-button': 'puz', 'drawer:user-settings-button': 'gear', 'drawer:rightNavHolder': 'many',
};

// shown under "자주 쓰는 것" until there are four of the person's own
const FIRST = ['st:option_continue', 'drawer:ai-config-button', 'wand:sd_gen', 'drawer:WI-SP-button', 'st:option_select_chat', 'drawer:persona-management-button'];

export function startTools(ctx) {
    const win = makeWindow(ctx, { id: 'mst-sk-tools', title: '도구판', open: 'dial', onClose: () => { find.value = ''; find.blur(); } });
    win.body.innerHTML = `<label class="mst-sk-find">${icon('find', 19)}<input type="search" placeholder="기능 이름으로 찾기" aria-label="기능 이름으로 찾기" autocomplete="off" enterkeyhint="search"></label>
        <div class="mst-sk-toolarea"></div>
        <section class="mst-sk-often"><h3>자주 쓰는 것</h3><div></div></section>`;
    const find = win.body.querySelector('input');
    const area = win.body.querySelector('.mst-sk-toolarea');
    const often = win.body.querySelector('.mst-sk-often');

    let items = [];
    let pics = new Map(); // wand rows that show a drawing instead of a Font Awesome icon
    let group = 'chat';

    /** The dream album answers this event when it can be opened from here (album.js). */
    function albumItem() {
        const detail = { ask: true, handled: false };
        window.dispatchEvent(new CustomEvent('mst:album-open', { detail }));
        if (!detail.handled) return null;
        return { key: 'mst:album', group: 'chat', label: '꿈 앨범', icon: '', run: () => window.dispatchEvent(new CustomEvent('mst:album-open', { detail: { ask: false, handled: false } })) };
    }

    function collect() {
        items = collectTools(ctx.st());
        const c = ctx.st();
        const inChat = !!c.groupId || (c.characterId !== undefined && c.characterId !== null && c.characterId !== '');
        const album = inChat && albumItem();
        // after the last of SillyTavern's own chat items, before what extensions added there
        const last = items.findLastIndex((it) => it.group === 'chat' && ICONS[it.key]) + 1;
        const add = album ? [album] : [];
        // SillyTavern has two elements with this id and the first is hidden, so the list misses it
        if (inChat && !items.some((it) => it.key === 'st:option_close_chat')) add.push({ key: 'st:option_close_chat', group: 'chat', label: '대화 닫기', icon: '', run: () => $('#option_close_chat').trigger('click') });
        items.splice(last || items.length, 0, ...add);
        pics = new Map(readMenu().filter((r) => r.icon.node).map((r) => [`wand:${r.key}`, r.icon.node]));
    }

    const face = (it) => {
        if (ICONS[it.key]) return icon(ICONS[it.key], 24);
        if (pics.has(it.key)) return `<span class="mst-sk-fa" data-pic="${esc(it.key)}"></span>`;
        return `<i class="mst-sk-fa ${esc(it.icon)}" aria-hidden="true"></i>`;
    };
    const cell = (it, small = '') => `<button type="button" data-tool="${esc(it.key)}"${it.label.length > 8 ? ' class="long"' : ''}>${face(it)}<span>${esc(it.label)}${small}</span></button>`;

    /** Copies of drawn icons go in as nodes, never as text from another extension. */
    function putPictures(box) {
        for (const spot of box.querySelectorAll('[data-pic]')) {
            const copy = pics.get(spot.dataset.pic)?.cloneNode(true);
            if (!copy) continue;
            copy.removeAttribute('id');
            spot.replaceChildren(copy);
        }
    }

    function arc() {
        const small = Object.entries(ARC).filter(([k]) => k !== group).map(([, [x, y]]) => star(x, y, 6, 'class="off"')).join('');
        const [x, y] = ARC[group];
        return `<div class="mst-sk-arc"><svg viewBox="0 0 390 132" aria-hidden="true"><path d="M-10 118C70 60 250 44 400 92"/>${small}${star(x, y, 12, 'class="on"')}${star(x + 22, y - 11, 5, 'class="on"')}</svg>
            ${GROUPS.map(([k, name]) => `<button type="button" role="tab" data-group="${k}" aria-selected="${k === group}" style="--x:${(ARC[k][0] / 3.9).toFixed(2)}%;--y:${(ARC[k][1] / 1.32).toFixed(2)}%"><span>${name}</span></button>`).join('')}</div>`;
    }

    const list = () => items.filter((it) => it.group === group).map((it) => cell(it)).join('') || '<p class="mst-sk-note">지금 쓸 수 있는 기능이 없어요.</p>';

    function drawArea() {
        const q = searchText(find.value);
        win.el.classList.toggle('mst-sk-finding', !!q);
        const orbit = ctx.options.skyTools !== 'index';
        if (q) {
            const names = Object.fromEntries(GROUPS);
            const hits = items.filter((it) => searchHit(searchText(it.label), q));
            area.innerHTML = `<div class="mst-sk-toollist" data-shape="${orbit ? 'grid' : 'lines'}">${hits.map((it) => cell(it, `<small>${names[it.group]}</small>`)).join('')}</div>${hits.length ? '' : flowers() + '<p class="mst-sk-note">찾는 이름의 기능이 없어요. 짧게 적어 보세요.</p>'}`;
        } else if (orbit) {
            area.innerHTML = `${arc()}<div class="mst-sk-toollist" data-shape="grid">${list()}</div>`;
        } else {
            area.innerHTML = `<div class="mst-sk-contents"><div role="tablist">${GROUPS.map(([k, name]) => `<button type="button" role="tab" data-group="${k}" aria-selected="${k === group}">${name}</button>`).join('')}</div><div class="mst-sk-toollist" data-shape="lines">${list()}</div></div>`;
        }
        putPictures(area);
    }

    function drawOften() {
        const use = ctx.data().toolUse ?? {};
        const here = new Map(items.map((it) => [it.key, it]));
        const keys = Object.keys(use).filter((k) => here.has(k)).sort((a, b) => use[b] - use[a]).slice(0, 4);
        for (const k of FIRST) if (keys.length < 4 && here.has(k) && !keys.includes(k)) keys.push(k);
        often.hidden = !keys.length;
        often.lastElementChild.innerHTML = keys.map((k) => cell(here.get(k))).join('');
        putPictures(often);
    }

    function draw() {
        collect();
        if (!items.some((it) => it.group === group)) group = GROUPS.find(([k]) => items.some((it) => it.group === k))?.[0] ?? 'chat';
        drawArea();
        drawOften();
    }

    function press(key) {
        const it = items.find((x) => x.key === key);
        if (!it) return;
        const data = ctx.data();
        if (!data.toolUse || typeof data.toolUse !== 'object') data.toolUse = {};
        data.toolUse[key] = (Number(data.toolUse[key]) || 0) + 1;
        ctx.saveData();
        win.close();
        requestAnimationFrame(async () => {
            try { await it.run(); } catch (err) { ctx.log.error('A toolbox item failed', err); }
        });
    }

    ctx.listen(find, 'input', drawArea);
    ctx.listen(win.body, 'click', (e) => {
        const tab = e.target.closest('[data-group]');
        if (tab) {
            if (tab.dataset.group === group) return;
            group = tab.dataset.group;
            drawArea();
            area.querySelector(`[data-group="${group}"]`)?.focus({ preventScroll: true });
            return;
        }
        const tool = e.target.closest('[data-tool]');
        if (tool) press(tool.dataset.tool);
    });
    ctx.watchOption((key) => { if (key === 'skyTools' && win.isOpen()) drawArea(); });

    let want = false; // a second tap while the sheet is still loading cancels the opening
    async function open() {
        want = true;
        await loadSheet(ctx, 'tools');
        if (!want) return;
        find.value = '';
        draw();
        win.open();
    }
    const close = () => { want = false; win.close(); };
    return { open, close, isOpen: win.isOpen, toggle: () => (win.isOpen() ? close() : open()) };
}
