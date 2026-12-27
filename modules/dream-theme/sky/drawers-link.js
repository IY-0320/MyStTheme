// Connection profiles are switched by the connection manager's own select.
import { action, art, chosen, edgeStar, esc, fill, overview, row, shown, toggle } from './drawers-kit.js';

const halo = art(220, 220, `<circle cx="110" cy="110" r="97"/>
    <path d="M110 13a97 97 0 1 0 0 194A92 97 0 0 1 110 13" fill="currentColor"/>
    <path d="M117 6A104 104 0 0 0 50 25M53 197Q85 220 127 213M83 198Q134 214 174 176"/>
    ${edgeStar(124, 7, 7)}${edgeStar(98, 213, 7)}<circle cx="138" cy="9" r="2"/> `);

export function dressLink(ctx, content) {
    const active = s => [...content.querySelectorAll(s)].find(el => shown(el, content));
    overview(ctx, content, 'connect', at => {
        const profiles = at('connection_profiles');
        const label = profiles?.value ? chosen(profiles) : chosen(at('main_api'));
        const model = active('select[id^="model_"],input[id^="custom_model"],select[id^="api_type"]');
        const modelName = chosen(model) || model?.value || '';
        const online = active('.online_status_text')?.textContent.trim() || '';
        const status = /no connection|not connected|연결되지/.test(online.toLowerCase()) ? '연결 안 됨' : online;
        const list = Array.from(profiles?.options ?? []).filter(o => o.value).map(o => `<button type="button" class="mst-sk-row" data-profile="${esc(o.value)}" aria-pressed="${o.selected}"><span>${esc(o.text)}</span>${o.selected ? '✦' : '✧'}</button>`).join('');
        return `<div class="mst-sk-orb">${halo}<div><small>${esc(status)}</small><b class="mst-sk-bigword">${esc(label)}</b><small>${esc(modelName)}</small></div></div>
            <h6>연결 프로필</h6>${list || row('connection_profiles', '프로필 고르기', '선택 안 함')}
            <h6>지금 연결</h6>${row('main_api', '보내는 방식', chosen(at('main_api')))}
            ${model?.id ? row(model.id, '모델', modelName) : ''}
            ${toggle('auto-connect-checkbox', '켤 때 자동으로 연결')}
            <div class="mst-sk-centerline">${action('create_connection_profile', '새로 저장', 'plus')}${action('connect', '연결하기', 'fork')}</div>`;
    }, {
        watch: ['#connection_profiles', '.online_status'],
        click(b, at) {
            if (b.dataset.profile) {
                const sel = at('connection_profiles');
                if (Array.from(sel.options).some(o => o.value === b.dataset.profile)) fill(sel, b.dataset.profile);
            } else if (b.dataset.act === 'connect') active('.api_button')?.click();
            else return false;
            return true;
        },
    });
}
