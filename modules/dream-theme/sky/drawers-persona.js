// A single tarot card, with the real portrait list underneath for switching.
import { art, bar, edgeStar, esc, icon, jump, overview } from './drawers-kit.js';

const leaf = `<path d="M8 105Q6 14 81 10Q48 11 49 32Q70 61 76 25Q54 15 59 32M9 80Q31 69 32 46Q22 31 14 58Q24 63 26 50"/>
<path d="M11 12Q30 9 27 25Q10 32 11 12M8 120V212M15 107V201M90 10H140"/>${edgeStar(12, 220, 6)}${edgeStar(85, 10, 4)}`;
const frame = art(300, 480, `<rect x="2" y="2" width="296" height="476" rx="3"/>
    <rect x="7" y="7" width="286" height="466" opacity=".65"/>
    ${['', 'translate(300 0) scale(-1 1)', 'translate(0 480) scale(1 -1)', 'translate(300 480) scale(-1 -1)'].map(t => `<g transform="${t}">${leaf}</g>`).join('')}
    ${[25,455].map(y => `<g transform="translate(150 ${y})">${Array.from({length:12}, (_, i) => `<ellipse rx="4" ry="12" cy="-7" transform="rotate(${30*i})"/>`).join('')}${edgeStar(0, 0, 10)}</g>`).join('')}`);
const turn = (all) => `<div class="mst-sk-turn"><button type="button" data-act="prev" aria-label="이전">${icon('l', 20)}</button><button type="button" class="mst-sk-link" data-act="list"><span>${esc(all)}</span></button><button type="button" data-act="next" aria-label="다음">${icon('r', 20)}</button></div>`;

export function dressPersona(ctx, content) {
    const list = () => [...content.querySelectorAll('#user_avatar_block .avatar-container')];
    overview(ctx, content, 'tarot', at => {
        const people = list();
        const now = people.find(x => x.classList.contains('selected'));
        const src = now?.querySelector('img')?.getAttribute('src') || ctx.st().getThumbnailUrl('persona', ctx.st().userAvatar);
        return `<div class="mst-sk-cardframe">${frame}
            <button type="button" data-act="persona_set_image_button" data-press aria-label="그림 바꾸기"><img alt="" loading="lazy" decoding="async" src="${esc(src)}"></button>
            <b class="mst-sk-bigword">${esc(at('your_name')?.value || ctx.st().name1)}</b>
            <button type="button" class="mst-sk-bio" data-act="persona_description">${esc(at('persona_description')?.value || '소개 적기')}</button>
            <div class="mst-sk-centerline">${[['lock_persona_default','기본'],['lock_persona_to_char','이 캐릭터'],['lock_user_name','이 대화']].map(([id, name]) => `<button type="button" aria-pressed="${at(id)?.classList.contains('locked')}" data-act="${id}" data-press>${name}</button>`).join('')}</div>
        </div>${turn(people.length + '장 모두 보기')}
        ${bar(['persona_rename_button', '이름 고치기', 'pen'], ['persona_set_image_button', '그림 바꾸기', 'img'], ['create_dummy_persona', '새로 만들기', 'plus'], ['persona_lore_button', '로어북', 'bookopen'])}`;
    }, {
        watch: ['#user_avatar_block', '#persona_connections_buttons'],
        click(b, at) {
            const key = b.dataset.act;
            if (key === 'list') jump(at('persona_search_bar'));
            else if (key === 'prev' || key === 'next') {
                const people = list();
                const i = people.findIndex(x => x.classList.contains('selected'));
                if (people.length > 1) people[(i + (key === 'prev' ? -1 : 1) + people.length) % people.length].querySelector('.avatar')?.click();
                else jump(at('persona_search_bar'));
            } else return false;
            return true;
        },
    });
}
