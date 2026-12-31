// One moon per entry on ST's current page. Do not fetch or re-save books.
import { art, bar, chosen, edgeStar, esc, icon, jump, overview } from './drawers-kit.js';

const clock = art(390, 186, `
    <path d="M-4 23Q195 300 394 23M-8 30Q195 320 398 30M35 0Q195 218 355 0M41 0Q195 209 349 0"/>
    ${[45, 106, 195, 284, 345].map((x, i) => {
        const y = [43, 95, 122, 95, 43][i];
        return `<path d="M${x} ${y}v${i === 2 ? 54 : 28}" stroke-dasharray="2 3"/>${edgeStar(x, y, 6)}<circle cx="${x}" cy="${y+17}" r="4" fill="currentColor"/>`;
    }).join('')}`);
const moon = type => `<i class="mst-sk-phase ${type}" aria-hidden="true"></i>`;
const names = [['constant', '항상'], ['normal', '낱말로'], ['vectorized', '뜻으로'], ['off', '꺼짐']];
const entries = () => [...document.querySelectorAll('#world_popup_entries_list .world_entry[uid]')];

export function dressLore(ctx, content) {
    overview(ctx, content, 'lore', at => {
        const list = entries();
        const book = at('world_editor_select');
        const lines = list.map((entry, i) => {
            const val = name => entry.querySelector('[name="' + name + '"]')?.value;
            const mode = entry.querySelector('.killSwitch.fa-toggle-off') ? 'off' : val('entryStateSelector');
            const type = names.find(([k]) => k === mode)?.[0] || 'normal';
            return `<button type="button" class="mst-sk-row" data-entry="${i}">${moon(type)}<span>${esc(val('comment') || '항목 ' + entry.getAttribute('uid'))}</span><em>${esc(val('order'))}</em></button>`;
        }).join('');
        return `<div class="mst-sk-clock">${clock}${moon('constant').repeat(3)}</div>
            <div class="mst-sk-centerline"><button type="button" data-act="world_editor_select"><b class="mst-sk-bigword">${esc(chosen(book) || '책 고르기')} ⌄</b></button>
            <button type="button" data-act="world_popup_new" data-press aria-label="항목 추가">${icon('plus', 22)}</button><button type="button" data-act="world_info_search" aria-label="항목 찾기">${icon('find', 21)}</button></div>
            <small>항목 ${list.length}개</small>
            <div class="mst-sk-legend">${names.map(([k, v]) => `<small>${moon(k)}${v}</small>`).join('')}</div>
            ${lines}${bar(['world_info', `켠 책 ${at('world_info')?.selectedOptions.length ?? 0}권`, 'bookopen'], ['rules', '불러오는 규칙', 'gear'], ['world_create_button', '새 책', 'plus'], ['world_import_button', '가져오기', 'get'])}`;
    }, {
        watch: ['#world_popup_entries_list', '#world_editor_select'],
        click(b, at) {
            if (b.hasAttribute('data-entry')) {
                const entry = entries()[b.dataset.entry];
                entry?.querySelector('.inline-drawer-toggle.down')?.click();
                jump(entry);
            } else if (b.dataset.act === 'world_info_search') jump(at('world_info_search'), { focus: true });
            else if (b.dataset.act === 'world_info') jump(at('WIMultiSelector'));
            else if (b.dataset.act === 'rules') jump(at('wiActivationSettings') ?? at('WIMultiSelector'));
            else return false;
            return true;
        },
    });
}
