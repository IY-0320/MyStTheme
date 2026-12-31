// The new sky corridor: the start screen, drawn from SillyTavern's own list of recent chats.
//
// Two shapes (option skyLobby): window = the newest chat's character behind an open arched window and the next three
// below, plates = name plates with small photos. SillyTavern's rows stay in the page, hidden by lobby.css, and every
// tap here presses the row or its pin / rename / delete button. So chats open, and the list is made again, exactly
// as SillyTavern (and the module recent-direct) does it.
//
// #chat gets a new .welcomePanel each time SillyTavern redraws the start screen: that is when ours is drawn too.

import { icon } from './icons.js';
import { dayWord } from './library-data.js';
import { windowSvg } from './lobby-window.js';
import { esc } from './shell.js';

/** Chats named by SillyTavern itself: "Name - 2026-12-27@05h12m33s". */
const STAMP = /(?:^|\s-\s|_|\s)(\d{4})-(\d{1,2})-(\d{1,2})\s?@/;

const plain = (text) => String(text ?? '')
    .replace(/```[\s\S]*?(```|$)/g, ' ').replace(/<(style|script|details)[\s\S]*?(<\/\1>|$)/gi, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s*(#+|>|[-*_]{3,})\s*/gm, '').replace(/[*_`~]{1,3}/g, '').replace(/\s+/g, ' ').trim();

export function startLobby(ctx, go) {
    const root = document.documentElement;
    const chat = document.getElementById('chat');
    if (!chat) return;
    let open = false; // "더 보기" was pressed
    let rows = []; // SillyTavern's rows, in its order
    let keepScroll = 0;
    const shape = () => (ctx.options.skyLobby === 'plates' ? 'plates' : 'window');

    /** SillyTavern writes the date in the language's short form: read it back with its own moment. */
    function when(row) {
        const word = row.querySelector('.chatDate')?.textContent.trim();
        const moment = SillyTavern.libs?.moment;
        const t = word && moment ? moment(word, 'l') : null;
        return t?.isValid() ? dayWord(t.valueOf()) : word ?? '';
    }

    function read(row) {
        const c = ctx.st();
        const avatar = row.dataset.avatar;
        const group = !!row.dataset.group;
        const file = row.dataset.file ?? '';
        const stamp = file.match(STAMP);
        const name = row.querySelector('.characterName')?.textContent.trim() || '이름 없음';
        const faces = group
            ? [...row.querySelectorAll('.avatar img')].map((i) => i.getAttribute('src')).filter(Boolean)
            : avatar && avatar !== 'none' ? [c.getThumbnailUrl('avatar', avatar)] : [];
        const last = row.querySelector('.empty_chat_preview') ? '' : plain(row.querySelector('.chatMessage')?.textContent);
        return {
            row, name, group, faces, day: when(row), count: Number(row.querySelector('.counterBlock')?.textContent) || 0, last,
            big: !group && avatar && avatar !== 'none' ? `/characters/${encodeURIComponent(avatar)}` : group && faces.length === 1 ? faces[0] : '',
            title: stamp ? `${Number(stamp[2])}월 ${Number(stamp[3])}일 대화` : file, // the date says more than the file's own name
            own: !stamp, file, pinned: !!row.querySelector('.pinChat.active'),
        };
    }

    const face = (e, src = '') => `<i class="mst-sk-lbface" data-n="${src ? 1 : e.faces.length}" aria-hidden="true"><b>${esc([...e.name][0] ?? '')}</b>${(src ? [src] : e.faces).map((f) => `<img src="${esc(f)}" alt="" decoding="async" draggable="false"${src ? '' : ' loading="lazy"'}>`).join('')}</i>`;
    const tools = (i, e) => `<span class="mst-sk-lbtools"><button type="button" data-press="pinChat" data-i="${i}" aria-pressed="${e.pinned}" aria-label="${e.pinned ? '고정 풀기' : '위에 고정하기'}">${icon('pin', 20)}</button><button type="button" data-press="renameChat" data-i="${i}" aria-label="대화 이름 바꾸기">${icon('pen', 20)}</button><button type="button" data-press="deleteChat" data-i="${i}" aria-label="대화 지우기">${icon('bin', 20)}</button></span>`;
    const plateHtml = (e, i) => `<article class="mst-sk-lbplate"><button type="button" data-row="${i}" title="${esc(e.file)}"><span class="mst-sk-lbphoto">${face(e)}</span><span class="mst-sk-lbwords"><span><b>${esc(e.name)}</b><small>${esc(e.title)}</small></span><em>${esc(e.last || '아직 나눈 말이 없어요')}</em><small>${[e.day, e.count ? `${e.count}개` : ''].filter(Boolean).map(esc).join(', ')}</small></span></button>${tools(i, e)}</article>`;
    const extra = '<p class="mst-sk-lbextra"><button type="button" data-do="temporary">임시 대화</button><button type="button" data-do="settings">보이는 개수</button></p>';

    function windowHtml(list) {
        const e = list[0];
        const rest = list.slice(1);
        const doors = rest.slice(0, 3).map((d, i) => `<button type="button" data-row="${i + 1}" title="${esc(d.file)}">${face(d)}<b>${esc(d.own ? d.title : d.name)}</b><small>${esc(d.day)}</small></button>`).join('');
        const below = open
            ? `<div class="mst-sk-lblist">${rest.map((d, i) => plateHtml(d, i + 1)).join('')}</div>${extra}<button type="button" class="mst-sk-lbmore" aria-label="접기">${icon('up', 20)}</button>`
            : `<div class="mst-sk-lbdoors">${doors}<button type="button" class="mst-sk-lbmore"><i class="mst-sk-lbface">${icon('down', 22)}</i><b>더 보기</b></button></div>`;
        return `<button type="button" class="mst-sk-lbwin" data-row="0" aria-label="${esc(e.name)}, 이어서 대화하기">${face(e, e.big)}${windowSvg()}</button>
            <div class="mst-sk-lbnow"><button type="button" data-row="0" title="${esc(e.file)}"><span><b>${esc(e.name)}</b><small>${[e.title, e.day].filter(Boolean).map(esc).join(', ')}</small></span><em>${esc(e.last || '아직 나눈 말이 없어요')}</em></button>${tools(0, e)}</div>${below}`;
    }

    function platesHtml(list) {
        above = aboveUs(chat.querySelector('.mst-sk-lb'));
        const room = Math.max(3, Math.min(6, Math.floor((chat.clientHeight - above - 130) / 122)));
        const shown = open ? list : list.slice(0, room);
        return `<h2>최근 꿈</h2><div class="mst-sk-lblist">${shown.map(plateHtml).join('')}</div>${open ? extra : ''}<button type="button" class="mst-sk-lbmore" aria-label="${open ? '접기' : '더 보기'}">${icon(open ? 'up' : 'down', 20)}</button>`;
    }

    const nobody = (win) => `${win ? `<div class="mst-sk-lbwin" aria-hidden="true"><i class="mst-sk-lbsky"></i>${windowSvg()}</div>` : '<h2>최근 꿈</h2>'}
        <div class="mst-sk-lbnone"><p>아직 이어 갈 대화가 없어요.<br>서재에서 만나고 싶은 이름을 골라 보세요.</p><button type="button" class="main" data-do="library">서재 열기</button><button type="button" data-do="temporary">임시 대화</button></div>`;

    /** What another extension put above the lobby (a clock) takes its share of the screen. */
    const aboveUs = (box) => (box ? Math.max(0, Math.round(box.getBoundingClientRect().top - chat.getBoundingClientRect().top + chat.scrollTop)) : 0);
    let above = 0;
    const size = new ResizeObserver(() => measure()); // the input grew, the screen turned, a clock came above
    /** The window gives way when the input is tall or the screen is short, so the three small ones stay in sight. */
    function measure() {
        const box = chat.querySelector('.mst-sk-lb');
        if (!box) return;
        const now = aboveUs(box);
        if (shape() === 'plates' && !open && Math.abs(now - above) > 30) { draw(); return; } // fewer plates fit, or more
        above = now;
        const h = `${Math.round(chat.clientHeight) - above}px`;
        if (box.style.getPropertyValue('--lb-h') !== h) box.style.setProperty('--lb-h', h);
        box.classList.toggle('mst-sk-lbunder', above > 30);
    }

    function draw() {
        const panel = chat.querySelector(':scope > .welcomePanel');
        root.classList.toggle('mst-sk-lbwindow', !!panel && shape() === 'window');
        if (!panel) return;
        rows = [...panel.querySelectorAll('.recentChat')];
        const list = rows.map(read);
        let box = panel.querySelector(':scope > .mst-sk-lb');
        if (!box) {
            box = document.createElement('section');
            box.className = 'mst-sk-lb';
            box.setAttribute('aria-label', '최근 대화');
            panel.prepend(box);
        }
        box.dataset.shape = shape();
        box.innerHTML = !list.length ? nobody(shape() === 'window') : shape() === 'window' ? windowHtml(list) : platesHtml(list);
        measure();
        size.observe(panel);
        if (keepScroll) { chat.scrollTop = keepScroll; keepScroll = 0; }
    }

    /** Which chat a new picture list is for does not matter: the panel is new, so it is drawn again. */
    const look = () => {
        const panel = chat.querySelector(':scope > .welcomePanel');
        if (!panel) root.classList.remove('mst-sk-lbwindow');
        else if (!panel.querySelector(':scope > .mst-sk-lb')) draw();
        else measure();
        if (panel) for (const el of chat.children) if (el !== panel && !el.classList.contains('mes')) size.observe(el);
    };
    look();
    ctx.observe(chat, look, { childList: true });
    ctx.on(ctx.st().eventTypes.CHAT_CHANGED, (id) => { if (id) { open = false; keepScroll = 0; } });
    ctx.cleanup(() => {
        root.classList.remove('mst-sk-lbwindow');
        chat.querySelector('.mst-sk-lb')?.remove();
    });

    ctx.listen(chat, 'click', (e) => {
        const box = e.target.closest?.('.mst-sk-lb');
        if (!box) return;
        const at = (sel) => e.target.closest(sel);
        const press = at('[data-press]');
        if (press) {
            keepScroll = chat.scrollTop;
            rows[press.dataset.i]?.querySelector(`.${press.dataset.press}`)?.click();
            return;
        }
        if (at('.mst-sk-lbmore')) {
            open = !open;
            const top = chat.scrollTop;
            draw();
            chat.scrollTop = open ? top : 0;
            return;
        }
        const what = at('[data-do]')?.dataset.do;
        if (what === 'library') { go.library(); return; }
        if (what) {
            chat.querySelector(`.welcomePanel ${what === 'settings' ? '.recentChatsSettings' : 'button.openTemporaryChat'}`)?.click();
            return;
        }
        const row = at('[data-row]');
        if (row) rows[row.dataset.row]?.click();
    });
    // a picture that cannot be loaded gives way to the first letter
    ctx.listen(chat, 'error', (e) => { if (e.target.tagName === 'IMG' && e.target.closest('.mst-sk-lbface')) e.target.remove(); }, true);

    size.observe(chat);
    ctx.cleanup(() => size.disconnect());
    // index.js calls startLobby before it hands out watchOption
    ctx.timeout(() => ctx.watchOption?.((key) => { if (key === 'skyLobby') { open = false; draw(); } }), 0);
}
