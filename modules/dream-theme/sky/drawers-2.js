// Second half of the native drawers. Character and group forms move between ST and the MST shelf.
// Install their covers on the forms so they travel with them, with no duplicate fields.
import { action, art, bar, chosen, esc, hearAll, icon, jump, overview, put, row, star, toggle } from './drawers-kit.js';
import { twig } from './flowers.js';
import { startPast } from './past.js';

function extensions(ctx, content) {
    const block = content.querySelector('.extensions_block');
    if (!block) return;
    block.classList.add('mst-sk-extensions');
    const heads = new Set();
    function draw() {
        const rows = [...block.querySelectorAll('.inline-drawer-header')].filter(el =>
            !el.closest('.inline-drawer-content') && el.closest('#extensions_settings, #extensions_settings2'));
        rows.forEach((el, i) => {
            heads.add(el);
            el.classList.add('mst-sk-eclipse');
            el.style.setProperty('--phase', Math.round(100 - 100 * i / Math.max(1, rows.length - 1)) + '%');
        });
    }
    draw();
    for (const list of content.querySelectorAll('#extensions_settings,#extensions_settings2')) {
        ctx.observe(list, changes => {
            if (changes.some(r => [...r.addedNodes, ...r.removedNodes].some(n =>
                n.nodeType === 1 && (n.matches('.inline-drawer-header') || n.querySelector('.inline-drawer-header'))))) draw();
        }, { childList: true, subtree: true });
    }
    ctx.cleanup(() => {
        block.classList.remove('mst-sk-extensions');
        for (const el of heads) {
            el.classList.remove('mst-sk-eclipse');
            el.style.removeProperty('--phase');
        }
    });
}

function user(ctx, content) {
    // contour lines around the top right corner
    const rings = Array.from({ length: 9 }, (_, i) => {
        const p = [];
        for (let a = 86; a <= 184; a += 4) {
            const r = 70 + i * 11 + 8 * Math.sin((a * 4.2 + 30) * Math.PI / 180) * (1 + i * 0.09);
            p.push([390 + Math.cos(a * Math.PI / 180) * r, Math.sin(a * Math.PI / 180) * r].map(Math.round));
        }
        return p;
    });
    const spot = (ring, k, r) => `<circle cx="${rings[ring][k][0]}" cy="${rings[ring][k][1]}" r="${r}" fill="currentColor"/>`;
    const waves = art(390, 200, rings.map(p => {
        let d = `M${p[0]}`;
        for (let k = 1; k < p.length - 1; k++) d += `Q${p[k]} ${(p[k][0] + p[k + 1][0]) / 2} ${(p[k][1] + p[k + 1][1]) / 2}`;
        return `<path d="${d}"/>`;
    }).join('') + spot(3, 5, 4) + spot(3, 7, 2.2) + spot(7, 16, 5));
    overview(ctx, content, 'user', at => `${waves}<b class="mst-sk-bigword">사용자 설정</b>
        <small>${esc(chosen(at('ui_language_select')))} · ${esc(at('version_display')?.textContent.trim())}</small>
        <button type="button" class="mst-sk-find" data-act="settingsSearch">${icon('find', 19)} 설정 이름으로 찾기</button>
        ${row('themes', '화면 테마', chosen(at('themes')))}
        ${row('font_scale', '색과 글자 크기', '글자 ' + Math.round(Number(at('font_scale').value)*100) + '%')}
        ${row('chat_display','채팅 모양',chosen(at('chat_display')))}
        ${row('aux_field','캐릭터 목록',chosen(at('aux_field')))}
        ${row('send_on_enter','보내기와 넘기기', chosen(at('send_on_enter')))}
        ${row('auto_swipe','답 다루기','자동 넘기기')}
        ${row('stscript_autocomplete_state','글자 자동 완성', chosen(at('stscript_autocomplete_state')))}
        ${row('customCSS','내 CSS','고치기')}
        ${bar(['account_button', '계정', 'me'], ['reload_chat', '대화 다시 열기', 'again'])}`);
}

export const LOOKS_2 = {
    'extensions-settings-button': async (ctx, el) => {
        extensions(ctx, el);
    },
    'user-settings-button': async (ctx, el) => {
        user(ctx, el);
    },
};

const at = id => document.getElementById(id);
// a doubled arch, a tall branch with berries leaning over its right edge and a small one on the left
const arch = art(350, 306, `<path d="M69.5 300.5V116A105.5 105.5 0 0 1 280.5 116V300.5ZM77.5 292.5V116A97.5 97.5 0 0 1 272.5 116V292.5ZM24 300.5H326"/>
    ${twig([320, 300.5], [326, 206], [262, 92], 9, 46, 8, true)}${twig([38, 300.5], [28, 262], [48, 214], 5, 26, 5)}`);
const vine = twig([5, 76], [6, 18], [92, 10], 10, 17, 4.5, false, true);
const wreath = art(350,196,['','translate(350 0) scale(-1 1)','translate(350 196) scale(-1 -1)','translate(0 196) scale(1 -1)']
    .map(t => `<g transform="${t}">${vine}</g>`).join(''));
const sparkle = art(110, 122, [[32, 32, 25], [63, 14, 9], [98, 21, 7], [14, 72, 10], [20.5, 104, 7]].map(([x, y, q]) => star(x, y, q, 'fill="currentColor" stroke="none"')).join(''));
const nav = (act, label, pic) => `<button type="button" data-act="${act}" aria-label="${label}">${icon(pic,22)}</button>`;

function character(ctx, greeting, index) {
    const c = ctx.st();
    const file = at('avatar_url_pole')?.value;
    const card = c.characters.find(x => x.avatar === file);
    const name = at('character_name_pole')?.value || card?.name || '새 캐릭터';
    const greetings = [at('firstmessage_textarea')?.value || '', ...(card?.data?.alternate_greetings ?? [])];
    const n = greetings.length;
    if (greeting) {
        const i = index % n;
        return `<div class="mst-sk-greeting">
            <article><i></i><i></i><i></i>${sparkle}<svg class="mst-sk-gs" width="16" height="16" aria-hidden="true">${star(8, 8, 7, 'fill="currentColor"')}</svg>
            <small>${n}개 가운데 ${i + 1}번째</small><p>${esc(greetings[i] || '첫 인사를 적어 주세요.')}</p></article>
            <div class="mst-sk-turn">${nav('prev', '이전 인사', 'l')}${action('alternates', n + '개 모두 보기')}${nav('next', '다음 인사', 'r')}</div></div>
            ${bar(['return', '캐릭터로', 'l'], [i ? 'alternates' : 'firstmessage_textarea', '고치기', 'pen'], ['alternates', '새로 쓰기', 'plus'], isOpen(c, file) && !c.groupId && ['begin', '이 인사로 시작'])}`;
    }
    const tags = [...document.querySelectorAll('#tagList .tag_name')].map(x => x.textContent.trim()).filter(Boolean).join(', ');
    const src = at('avatar_load_preview')?.getAttribute('src') || '';
    return `<div class="mst-sk-bough">${arch}<img loading="lazy" decoding="async" src="${esc(src)}" alt=""></div>
        <b class="mst-sk-bigword">${esc(name)}</b>${tags ? `<small>${esc(tags)}</small>` : ''}
        ${row('description_textarea', '설명', tokens())}
        ${row('greetings','첫 인사',n + '개')}${row('advanced_div','성격과 상황, 대화 예시','모두 보기')}
        ${row('creators_notes_div','만든 사람의 글','읽기')}
        ${row('world_button','연결한 로어북',card?.data?.extensions?.world || '')}
        ${file ? row('stats', '주고받은 기록', '보기') + `<div class="mst-sk-turn">${action('hideCharPanelAvatarButton', '아래 설정의 그림 칸 보이기 · 숨기기')}</div>` : ''}
        ${bar(['avatar-and-name-block', '고치기', 'pen'], ['add_avatar_button', '그림 바꾸기', 'img'], isOpen(c, file) && ['past', '지난 대화', 'bookopen'], ['char-management-dropdown', '더 보기', 'more'])}`;
}

/** Is this character's chat the one on the screen? */
const isOpen = (c, file) => !!file && c.characters[c.characterId]?.avatar === file;

/** SillyTavern counts the description's tokens itself, a little after the card opens. */
function tokens() {
    const n = Number(document.querySelector('[data-token-counter="description_textarea"]')?.textContent);
    return n ? n.toLocaleString() + '토큰' : (at('description_textarea')?.value.length ?? 0).toLocaleString() + '자';
}

function group(c) {
    const people = [...at('rm_group_members').querySelectorAll('.group_member')];
    const name = at('rm_group_chat_name').value || '새 그룹';
    return `<div class="mst-sk-wreath">${wreath}<button type="button" data-act="rm_group_chat_name">
        <b class="mst-sk-bigword">${esc(name)}</b><small>${people.length ? `${people.length}명이 함께 있어요` : '아직 아무도 없어요'}</small></button></div>
        ${people.map((m, i) => `<div class="mst-sk-member" data-off="${m.classList.contains('disabled')}"><button type="button" data-member="${i}"><img loading="lazy" decoding="async" alt="" src="${esc(m.querySelector('img')?.getAttribute('src'))}"><span><b>${esc(m.querySelector('.ch_name')?.textContent)}</b>${m.classList.contains('disabled') ? '<small>지금은 조용히 있어요</small>' : ''}</span></button>
            <button type="button" data-speak="${i}" aria-label="지금 말하게 하기">${icon('say', 20)}</button><button type="button" data-member="${i}" aria-label="더 보기">${icon('more', 21)}</button></div>`).join('')}
        ${row('rm_group_activation_strategy','대화하는 순서',chosen(at('rm_group_activation_strategy')))}
        ${row('rm_group_generation_mode','카드 합치기',chosen(at('rm_group_generation_mode')))}
        ${toggle('rm_group_allow_self_responses','스스로 이어서 말하기')}
        ${bar(['rm_group_add_members', '사람 넣기', 'plus'], ['rm_group_chat_name', '이름 고치기', 'pen'], c.groupId && ['past', '지난 대화', 'bookopen'], ['group-metadata-controls', '더 보기', 'more'])}`;
}

/** A new chat, asked by SillyTavern itself, that opens with the chosen greeting. The old chat stays. */
let wish = null;
function begin(ctx, index) {
    const c = ctx.st();
    const file = c.characters[c.characterId]?.avatar;
    const n = 1 + (c.characters[c.characterId]?.data?.alternate_greetings?.length ?? 0);
    wish = { file, chat: c.getCurrentChatId(), index: index % n, until: Date.now() + 30000 };
    at('right-nav-panel').querySelector('.mst-dx-b')?.click();
    $('#option_start_new_chat').trigger('click');
}
async function greet(ctx) {
    const c = ctx.st();
    if (!wish) return;
    if (Date.now() > wish.until || c.characters[c.characterId]?.avatar !== wish.file) { wish = null; return; }
    if (c.getCurrentChatId() === wish.chat) return;
    const { index } = wish;
    wish = null;
    const first = c.chat[0];
    if (c.chat.length !== 1 || first.is_user || !(first.swipes?.length > index) || (first.swipe_id ?? 0) === index) return;
    await c.swipe.to(null, index > (first.swipe_id ?? 0) ? 'right' : 'left', { message: first, forceMesId: 0, forceSwipeId: index, source: 'swipe_picker', forceDuration: 0 });
}

function editor(ctx, block, isGroup) {
    if (!block) return;
    const face = document.createElement('section');
    face.className = 'mst-sk-face mst-sk-paged mst-sk-' + (isGroup ? 'group' : 'character');
    block.prepend(face);
    const panel = at('right-nav-panel');
    const head = document.createElement('span');
    head.className = 'mst-sk-dxx';
    head.innerHTML = `<button type="button" data-do="list" aria-label="목록으로">${icon('list', 22)}</button><button type="button" data-do="fav" aria-label="즐겨찾기">${icon('star', 21)}</button>`;
    panel.querySelector(':scope > .mst-dx')?.append(head);
    ctx.listen(head, 'click', e => {
        const what = e.target.closest('button')?.dataset.do;
        if (what === 'list') at('rm_button_characters')?.click();
        else if (what === 'fav') { at(isGroup ? 'group_favorite_button' : 'favorite_button')?.click(); later(); }
    });
    let greeting = false, index = 0, frame = 0;
    function draw() {
        frame = 0;
        if (block.style.display === 'none') return;
        panel.classList.toggle('mst-sk-greet', greeting && !isGroup);
        head.dataset.fav = !!document.querySelector(isGroup ? '#group_favorite_button.fav_on' : '#favorite_button.fav_on');
        put(face, isGroup ? group(ctx.st()) : character(ctx, greeting, index));
    }
    function later() {
        if (!frame) frame = requestAnimationFrame(draw);
    }
    const reset = () => { greeting = false; index = 0; later(); };
    const toTop = () => { const page = block.closest('.scrollableInner'); if (page) page.scrollTop = 0; };
    // SillyTavern's own rows above (list, favourites, counts) are in the title row, the shelf and the page below
    const render = () => {
        const shown = block.style.display !== 'none';
        panel.classList.toggle(isGroup ? 'mst-sk-in-group' : 'mst-sk-in-card', shown);
        if (!shown) panel.classList.remove('mst-sk-greet');
        if (shown && head.hidden) toTop();
        head.hidden = !shown;
        if (shown) later(); else reset();
    };
    ctx.observe(block, render, { attributes: true, attributeFilter: ['style'] });
    if (isGroup) ctx.observe(at('rm_group_members'), later, { childList: true, subtree:true, attributes:true, attributeFilter:['class'] });
    else ctx.observe(at('avatar_load_preview'), reset, { attributes:true, attributeFilter:['src'] });
    const count = document.querySelector('[data-token-counter="description_textarea"]');
    if (!isGroup && count) ctx.observe(count, later, { childList: true });
    ctx.listen(block,'change',later);
    hearAll(ctx,['CHAT_CHANGED','CHARACTER_EDITED','GROUP_UPDATED'],reset);
    ctx.listen(face,'click',e => {
        const b = e.target.closest('button');
        if (!b) return;
        const act = b.dataset.act;
        if (b.hasAttribute('data-member')) return jump(at('rm_group_members').querySelectorAll('.group_member')[b.dataset.member]);
        if (b.hasAttribute('data-speak')) return at('rm_group_members').querySelectorAll('.group_member')[b.dataset.speak]?.querySelector('[data-action="speak"]')?.click();
        if (act === 'past') { panel.querySelector('.mst-dx-b')?.click(); return $('#option_select_chat').trigger('click'); }
        if (act === 'begin') return begin(ctx, index);
        if (act === 'stats') return document.querySelector('.rm_stats_button')?.click();
        if (act === 'greetings') { greeting = true; toTop(); }
        else if (act === 'return') { greeting = false; toTop(); }
        else if (act === 'next') { index++; toTop(); }
        else if (act === 'prev') {
            toTop();
            const n = ctx.st().characters.find(x => x.avatar === at('avatar_url_pole').value)?.data?.alternate_greetings?.length || 0;
            index += n;
        } else if (act === 'alternates') block.querySelector('.open_alternate_greetings')?.click();
        else if (['hideCharPanelAvatarButton','world_button','advanced_div','add_avatar_button','rm_group_allow_self_responses'].includes(act)) at(act)?.click();
        else {
            const el = at(act);
            if (!el) return;
            jump(el, { focus: el.matches('input,textarea,select') });
        }
        later();
    });
    ctx.cleanup(() => { cancelAnimationFrame(frame); face.remove(); head.remove(); panel.classList.remove('mst-sk-greet', 'mst-sk-in-card', 'mst-sk-in-group'); });
    render();
    draw();
}

export function startEditors(ctx) {
    editor(ctx, at('rm_ch_create_block'), false);
    editor(ctx, at('rm_group_chats_block'), true);
    startPast(ctx);
    hearAll(ctx, ['CHAT_CHANGED'], () => ctx.timeout(() => greet(ctx), 400));
}
