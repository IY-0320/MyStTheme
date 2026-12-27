// Second half of the native drawers. Character and group forms move between ST and the MST shelf.
// Install their covers on the forms so they travel with them, with no duplicate fields.
import { action, art, chosen, edgeStar, esc, hearAll, icon, jump, overview, put, row, star, toggle } from './drawers-kit.js';
import { twig } from './flowers.js';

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
    const lines = Array.from({ length: 9 }, (_, i) =>
        `<path d="M${10 + i * 12} 0c25 48 34 36 52 78s38 66 97 60" transform="translate(0 ${-i*9})"/>`).join('');
    const waves = art(176, 156, lines + '<circle cx="69" cy="59" r="4" fill="currentColor"/><circle cx="148" cy="102" r="3" fill="currentColor"/>');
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
        <div class="mst-sk-centerline">${action('account_button','계정','me')}${action('reload_chat','대화 다시 열기','again')}</div>`);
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
const leaves = twig([22, 284], [11, 208], [54, 169], 8, 27, 5, false);
const arch = art(350, 310, `<path d="M6 296H344M62 296V127a113 113 0 1 1 226 0v169M69 296V127a106 106 0 1 1 212 0v169"/>
    ${leaves}<g transform="translate(350,-6) scale(-1 1)">${leaves}</g>${edgeStar(175,11,8)}`);
const vine = twig([8,78], [7,23], [92,12], 10, 17, 4, true);
const wreath = art(350,196,['','translate(350 0) scale(-1 1)','translate(350 196) scale(-1 -1)','translate(0 196) scale(1 -1)']
    .map(t => `<g transform="${t}">${vine}</g>`).join(''));
const sparkle = art(100,110,star(27,28,23,'fill="currentColor"')+star(56,10,7,'fill="currentColor"')+star(91,19,5,'fill="currentColor"')+star(14,66,11,'fill="currentColor"')+star(21,94,5,'fill="currentColor"'));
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
            <div class="mst-sk-centerline">${nav('return','캐릭터로','l')}<b class="mst-sk-bigword">첫 인사</b></div>
            <article>${sparkle}<small>${n}개 가운데 ${i+1}번째</small><p>${esc(greetings[i] || '첫 인사를 적어 주세요.')}</p>
            <div class="mst-sk-centerline">${nav('prev','이전 인사','l')}${action('alternates', n + '개 모두 보기')}${nav('next','다음 인사','r')}</div></article>
            <div class="mst-sk-centerline">${action(i ? 'alternates' : 'firstmessage_textarea','고치기','pen')}${action('alternates','추가와 정리','plus')}</div>
        </div>`;
    }
    const src = at('avatar_load_preview')?.getAttribute('src') || '';
    return `<div class="mst-sk-bough">${arch}<img loading="lazy" decoding="async" src="${esc(src)}" alt=""></div>
        <b class="mst-sk-bigword">${esc(name)}</b>
        ${row('description_textarea', '설명', (at('description_textarea')?.value.length ?? 0).toLocaleString() + '자')}
        ${row('greetings','첫 인사',n + '개')}${row('advanced_div','성격과 상황, 대화 예시','모두 보기')}
        ${row('creators_notes_div','만든 사람의 글','읽기')}
        ${row('world_button','연결한 로어북',card?.data?.extensions?.world || '')}
        <div class="mst-sk-centerline">${action('avatar-and-name-block','고치기','pen')}${action('add_avatar_button','그림 바꾸기','img')}${action('char-management-dropdown','더 보기','more')}</div>`;
}

function group() {
    const people = [...at('rm_group_members').querySelectorAll('.group_member')];
    const name = at('rm_group_chat_name').value || '새 그룹';
    return `<div class="mst-sk-wreath">${wreath}<button type="button" data-act="rm_group_chat_name">
        <b class="mst-sk-bigword">${esc(name)}</b><small>현재 목록에 ${people.length}명</small></button></div>
        ${people.map((m,i) => `<button type="button" class="mst-sk-row" data-member="${i}"><img loading="lazy" decoding="async" alt="" src="${esc(m.querySelector('img')?.getAttribute('src'))}"><span>${esc(m.querySelector('.ch_name')?.textContent)}</span><em>${m.classList.contains('disabled') ? '쉬는 중' : ''}</em>${icon('more',18)}</button>`).join('')}
        ${row('rm_group_activation_strategy','대화하는 순서',chosen(at('rm_group_activation_strategy')))}
        ${row('rm_group_generation_mode','카드 합치기',chosen(at('rm_group_generation_mode')))}
        ${toggle('rm_group_allow_self_responses','스스로 이어서 말하기')}
        <div class="mst-sk-centerline">${action('rm_group_add_members','사람 넣기','plus')}${action('rm_group_chat_name','이름 고치기','pen')}${action('group-metadata-controls','더 보기','more')}</div>`;
}

function editor(ctx, block, isGroup) {
    if (!block) return;
    const face = document.createElement('section');
    face.className = 'mst-sk-face mst-sk-' + (isGroup ? 'group' : 'character');
    block.prepend(face);
    let greeting = false, index = 0, frame = 0;
    function draw() {
        frame = 0;
        if (block.style.display === 'none') return;
        put(face, isGroup ? group() : character(ctx, greeting, index));
    }
    function later() {
        if (!frame) frame = requestAnimationFrame(draw);
    }
    const reset = () => { greeting = false; index = 0; later(); };
    const render = () => { if (block.style.display === 'none') reset(); else later(); };
    ctx.observe(block, render, { attributes: true, attributeFilter: ['style'] });
    if (isGroup) ctx.observe(at('rm_group_members'), later, { childList: true, subtree:true, attributes:true, attributeFilter:['class'] });
    else ctx.observe(at('avatar_load_preview'), reset, { attributes:true, attributeFilter:['src'] });
    ctx.listen(block,'change',later);
    hearAll(ctx,['CHAT_CHANGED','CHARACTER_EDITED','GROUP_UPDATED'],reset);
    ctx.listen(face,'click',e => {
        const b = e.target.closest('button');
        if (!b) return;
        const act = b.dataset.act;
        if (b.hasAttribute('data-member')) return jump(at('rm_group_members').querySelectorAll('.group_member')[b.dataset.member]);
        if (act === 'greetings') greeting = true;
        else if (act === 'return') greeting = false;
        else if (act === 'next') index++;
        else if (act === 'prev') {
            const n = ctx.st().characters.find(x => x.avatar === at('avatar_url_pole').value)?.data?.alternate_greetings?.length || 0;
            index += n;
        } else if (act === 'alternates') block.querySelector('.open_alternate_greetings')?.click();
        else if (['world_button','advanced_div','add_avatar_button','rm_group_allow_self_responses'].includes(act)) at(act)?.click();
        else {
            const el = at(act);
            if (!el) return;
            jump(el, { focus: el.matches('input,textarea,select') });
        }
        later();
    });
    ctx.cleanup(() => { cancelAnimationFrame(frame); face.remove(); });
    draw();
}

export function startEditors(ctx) {
    editor(ctx, at('rm_ch_create_block'), false);
    editor(ctx, at('rm_group_chats_block'), true);
}
