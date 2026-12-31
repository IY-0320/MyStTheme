// A view over the selected sky, with neighbours above the horizon.
import { action, bar, esc, jump, overview } from './drawers-kit.js';

export function dressBack(ctx, content) {
    const list = () => [...content.querySelectorAll('.bg_example[bgfile]')];
    const name = el => el.getAttribute('bgfile');
    const title = el => name(el) === '__transparent.png' ? '투명 배경' : name(el).split('/').pop().replace(/\.[^.]+$/, '');
    const url = el => el.getAttribute('custom') === 'true' ? name(el) : ctx.st().getThumbnailUrl('bg', name(el));
    // The server's thumbnail for a transparent image can be an opaque black JPEG.
    const picture = (el, cls = '') => name(el) === '__transparent.png'
        ? `<span class="${cls} mst-sk-clear-bg" aria-hidden="true"></span>`
        : `<img class="${cls}" loading="lazy" decoding="async" alt="" src="${esc(url(el))}">`;
    overview(ctx, content, 'horizon', () => {
        const all = list();
        const current = all.find(el => el.classList.contains('selected-background')) || all[0];
        const i = all.indexOf(current);
        const count = Math.min(5, all.length);
        const moons = Array.from({ length: count }, (_, j) => {
            const offset = j - Math.floor(count / 2);
            const index = (i + offset + all.length) % all.length;
            const el = all[index];
            return `<button type="button" style="--offset:${offset}" data-bg="${index}" aria-pressed="${index === i}" aria-label="${esc(title(el))}">${picture(el)}</button>`;
        }).join('');
        return `${current ? picture(current, 'mst-sk-scenery') : ''}
          <div class="mst-sk-hill">${moons}</div>
          <b class="mst-sk-bigword">${current ? esc(title(current)) : '배경'}</b>
          <div class="mst-sk-centerline">${action('global', '모든 대화')}${action('chat', '이 대화만')}</div>
          <div class="mst-sk-turn">${action('gallery', all.length + '장 모두 보기')}</div>
          ${bar(['add_background_button_top', '올리기', 'plus'], ['bg_add_folder_button', '폴더', 'folder'], ['background_fitting', '화면 맞춤', 'img'])}`;
    }, {
        watch: ['#bg_tabs'],
        click(b, at, later) {
            const k = b.dataset.act;
            if (b.hasAttribute('data-bg')) list()[b.dataset.bg]?.click();
            else if (k === 'gallery') jump(at('bg_tabs'));
            else if (k === 'global' || k === 'chat') {
                content.querySelector('[href="#bg_' + k + '_tab"]')?.click();
                jump(at('bg_tabs'));
            } else return false;
            later();
            return true;
        },
    });
}
