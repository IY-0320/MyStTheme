// The new sky corridor: past chats. SillyTavern's own window and rows stay; this adds the title row, the buttons
// at the bottom and one ⋯ per row, which press SillyTavern's (or the chat files module's) own buttons.

import { bar, icon } from './drawers-kit.js';

const $id = (id) => document.getElementById(id);
const BACKUPS = '#select_chat_search ~ button.menu_button:has(.fa-box-open), #select_chat_popup button.menu_button:has(.fa-box-open)';

export function startPast(ctx) {
    const popup = $id('select_chat_popup');
    const list = $id('select_chat_div');
    if (!popup || !list) return;
    const head = document.createElement('div');
    head.className = 'mst-sk-pt';
    head.innerHTML = `<b>지난 대화</b><button type="button" data-act="close" aria-label="닫기">${icon('x', 22)}</button>`;
    popup.prepend(head);
    const search = $id('select_chat_search');
    const words = search?.placeholder;
    if (search) search.placeholder = '대화 내용으로 찾기';
    const foot = document.createElement('div');
    foot.className = 'mst-sk-face mst-sk-ptfoot';
    popup.append(foot);
    let asked = 0;

    function draw() {
        asked = 0;
        const html = bar(['new', '새 대화', 'plus'], ['get', '가져오기', 'get'], popup.querySelector(BACKUPS) && ['backups', '백업', 'clock'], popup.querySelector('[data-cf="select"]') && ['many', '여러 개 고르기', 'check']);
        if (foot.dataset.html !== html) { foot.dataset.html = html; foot.innerHTML = html; }
        if (popup.classList.contains('mst-cf-on')) return; // that module's rows have their own
        for (const block of list.querySelectorAll('.select_chat_block:not(:has(> .mst-sk-pm))')) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'mst-sk-pm';
            b.setAttribute('aria-label', '더 보기');
            b.setAttribute('aria-expanded', 'false');
            b.innerHTML = icon('more', 21);
            block.append(b);
        }
    }
    const later = () => { asked ||= requestAnimationFrame(draw); };
    ctx.observe(list, later, { childList: true });

    ctx.listen(popup, 'click', (e) => {
        const more = e.target.closest('.mst-sk-pm');
        if (more) {
            e.stopPropagation(); // the row itself opens the chat
            const on = more.closest('.select_chat_block_wrapper').classList.toggle('mst-sk-opened');
            more.setAttribute('aria-expanded', String(on));
            return;
        }
        const act = e.target.closest('.mst-sk-pt [data-act], .mst-sk-ptfoot [data-act]')?.dataset.act;
        if (!act) return;
        e.stopPropagation();
        if (act === 'close') $id('select_chat_cross')?.click();
        else if (act === 'new') $id('newChatFromManageScreenButton')?.click();
        else if (act === 'get') $id('chat_import_button')?.click();
        else if (act === 'backups') popup.querySelector(BACKUPS)?.click();
        else if (act === 'many') popup.querySelector('[data-cf="select"]')?.click();
        later();
    }, true);
    ctx.cleanup(() => {
        cancelAnimationFrame(asked);
        head.remove();
        if (search) search.placeholder = words;
        foot.remove();
        for (const el of list.querySelectorAll('.mst-sk-pm')) el.remove();
        for (const el of list.querySelectorAll('.mst-sk-opened')) el.classList.remove('mst-sk-opened');
    });
    draw();
}
