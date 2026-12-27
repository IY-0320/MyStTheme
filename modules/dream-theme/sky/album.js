// The dream album reads this chat's current swipe records. It never deletes image files.
import { button, media } from './media.js';

function dayLabel(at) {
    const date = new Date(at);
    if (!at || !Number.isFinite(+date)) return '날짜 없음';
    const today = new Date();
    if (date.toDateString() === today.toDateString()) return '오늘';
    today.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return '어제';
    return date.toLocaleDateString('ko-KR');
}

export function startAlbum(ctx, { portraits, openPicker, runShortcut, shortLabel, side }, fold, apiRefresh) {
    const win = document.createElement('dialog');
    win.id = 'mst-sk-album';
    document.body.append(win);
    const close = () => {
        win.close();
        win.replaceChildren();
    };
    ctx.listen(win, 'close', () => { if (!win.open) win.replaceChildren(); });
    ctx.cleanup(() => { close(); win.remove(); });
    const show = (label) => {
        win.setAttribute('aria-label', label);
        if (!win.open) win.showModal();
        win.scrollTop = 0;
    };
    const done = fn => () => { close(); fn(); };
    function entries(limit = Infinity) {
        const out = [];
        const c = ctx.st();
        const { chat } = c;
        for (let id = chat.length - 1; id >= 0 && out.length < limit; id--) {
            const rec = chat[id]?.extra?.mst_portrait;
            if (!rec?.url) continue;
            const who = portraits.at(id, c);
            if (who) out.push({ ...who, url: rec.url, at: rec.at });
        }
        return out;
    }
    function open() {
        const list = entries().sort((a, b) => (b.at || 0) - (a.at || 0));
        win.innerHTML = '<header><b>꿈 앨범</b></header><p></p>';
        const header = win.firstChild;
        const info = win.querySelector('p');
        info.textContent = list.length ? `이 대화의 그림 ${list.length}장` : '아직 이 대화에 그린 그림이 없어요.';
        const selected = new Set();
        let choosing = false;
        const select = button('고르기', () => {
            choosing = !choosing;
            select.textContent = choosing ? '취소' : '고르기';
            selected.clear();
            win.querySelectorAll('[aria-pressed]').forEach(b => b.removeAttribute('aria-pressed'));
            remove.hidden = true;
        });
        const remove = button('빼기', async () => {
            if (!selected.size || !confirm(`고른 그림 ${selected.size}장을 답에서 뺄까요? 그림 파일은 갤러리에 남아요.`)) return;
            for (const item of selected) {
                if (ctx.st().chat[item.id] === item.msg && item.msg.extra?.mst_portrait?.url === item.url) {
                    await portraits.dropNai(item.msg, false);
                }
            }
            await ctx.st().saveChat();
            if (win.open) open();
            apiRefresh();
        });
        remove.hidden = true;
        if (list.length) header.append(remove, select);
        const x = button('×', close);
        x.setAttribute('aria-label', '닫기');
        header.append(x);
        let day, grid;
        for (const item of list) {
            const next = dayLabel(item.at);
            if (next !== day) {
                day = next;
                const h = document.createElement('h3');
                h.textContent = next;
                grid = document.createElement('div');
                grid.className = 'mst-sk-grid';
                win.append(h, grid);
            }
            const tile = button('', () => {
                if (!choosing) return view(item, item.url);
                if (selected.has(item)) selected.delete(item);
                else selected.add(item);
                tile.setAttribute('aria-pressed', String(selected.has(item)));
                remove.hidden = !selected.size;
                remove.textContent = `${selected.size}장 빼기`;
            });
            tile.append(media(item.url, item.ch.name));
            grid.append(tile);
        }
        show('꿈 앨범');
    }

    function view(who, url) {
        const { msg, ch, id } = who;
        const current = () => ctx.st().chat[id] === msg;
        const jump = async () => {
            if (!current()) return;
            const el = document.querySelector(`#chat > .mes[mesid="${id}"]`);
            if (el) el.scrollIntoView({ block: 'center' });
            else await ctx.st().executeSlashCommandsWithOptions(`/chat-jump ${id}`);
        };
        win.innerHTML = '<header><b></b></header><div class="mst-sk-zoom"></div><div class="mst-sk-actions"></div>';
        win.querySelector('b').textContent = ch.name;
        win.firstChild.append(button('꿈 앨범', open), button('닫기', close));
        win.querySelector('.mst-sk-zoom').append(media(url, ch.name, true));
        const actions = win.querySelector('.mst-sk-actions');
        actions.append(
            button('다시 그리기', done(() => { if (current()) portraits.draw(id, true); })),
            button('바꾸기', done(() => { if (current()) openPicker(who, url); })),
            button('접기', done(() => fold(msg))),
            button('이 답으로', done(jump)),
        );
        const tools = document.createElement('div');
        tools.className = 'mst-sk-shortcuts';
        for (const key of [...side.shorts, 'more']) {
            tools.append(button(key === 'more' ? '＋ 꺼내기' : shortLabel(key), done(() => runShortcut(key))));
        }
        win.append(tools);
        show(ch.name + ' 그림');
    }
    ctx.listen(window, "mst:album-open", ({ detail }) => {
        if (!detail) return;
        detail.handled = true;
        if (!detail.ask) open();
    });
    return { open, close, view, entries };
}
