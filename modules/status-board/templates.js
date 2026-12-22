// The user's own HTML + CSS templates: a named list (data.templates) with one of them in use.
// The one in use is also in data.template (html, css, id), which is all the drawing code reads.
// The settings dialog works on a copy; nothing is kept unless the dialog is saved.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const PICK = (attr) => `<button type="button" class="text_pole mst-sb-pick" ${attr} aria-haspopup="dialog"><span></span><i class="fa-solid fa-caret-down"></i></button>`;

export const HTML = `<div class="mst-sb-l"><span>저장한 틀</span>${PICK('data-tpl="pick"')}</div>
    <div class="mst-sb-chips mst-sb-tplbar">
        <button type="button" class="mst-sb-chip" data-tpl="new"><i class="fa-solid fa-plus"></i> 새 틀</button>
        <button type="button" class="mst-sb-chip" data-tpl="copy"><i class="fa-solid fa-copy"></i> 복사</button>
        <button type="button" class="mst-sb-chip" data-tpl="name"><i class="fa-solid fa-pen"></i> 이름 바꾸기</button>
    </div>`;

// ---- a choice shown in our own window instead of the browser's list (the look, the templates)


/** A button for the hidden <select data-f="key"> right after it. */
export const pickButton = (key) => PICK(`data-pick="${key}"`);

export function bindPick(box, key, title) {
    const c = SillyTavern.getContext();
    const button = box.querySelector(`[data-pick="${key}"]`);
    const select = box.querySelector(`[data-f="${key}"]`);
    const paint = () => { button.querySelector('span').textContent = select.selectedOptions[0]?.textContent || ''; };
    button.setAttribute('aria-label', title);
    select.addEventListener('change', paint);
    button.addEventListener('click', () => {
        const win = document.createElement('div');
        win.className = 'mst-sb-set mst-sb-tpls mst-sb-choice';
        win.innerHTML = `<div class="mst-sb-tplhead"><h3>${esc(title)}</h3></div><div class="mst-sb-list">${[...select.options].map((o) => `<div class="mst-sb-row mst-sb-tplrow${o.selected ? ' on' : ''}">
            <button type="button" data-v="${esc(o.value)}"${o.selected ? ' aria-current="true"' : ''}><i class="fa-solid${o.selected ? ' fa-check' : ''}"></i><span>${esc(o.textContent)}</span></button></div>`).join('')}</div>`;
        const popup = new c.Popup(win, c.POPUP_TYPE.TEXT, '', { okButton: '닫기', allowVerticalScrolling: true });
        win.addEventListener('click', (e) => {
            const b = e.target.closest('[data-v]');
            if (!b) return;
            select.value = b.dataset.v;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            popup.completeAffirmative();
        });
        popup.show();
    });
    paint();
}

/** Wire the list into the dialog. field(k): the html / css boxes. changed(): the boxes got other text.
 *  Returns result() → { templates, id } with what is typed now. */
export function mount({ box, data, field, changed }) {
    const c = SillyTavern.getContext();
    const list = (Array.isArray(data.templates) ? data.templates : []).filter((t) => t && t.id)
        .map((t) => ({ id: String(t.id), name: String(t.name || '내 틀'), html: String(t.html || ''), css: String(t.css || '') }));
    const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const freeName = (want) => {
        let name = want;
        for (let i = 2; list.some((t) => t.name === name); i++) name = `${want} ${i}`;
        return name;
    };
    let cur = list.find((t) => t.id === data.template.id);
    if (!cur) {
        // from before there was a list (or an empty start): what is in the boxes becomes the first one
        cur = { id: newId(), name: freeName('내 틀'), html: '', css: '' };
        list.push(cur);
    }
    const keep = () => { cur.html = field('html').value; cur.css = field('css').value; };
    const pick = box.querySelector('[data-tpl="pick"]');
    const paint = () => { pick.querySelector('span').textContent = cur.name; };
    const show = (t) => {
        cur = t;
        field('html').value = t.html;
        field('css').value = t.css;
        paint();
        changed();
    };
    const ask = async (title, value) => String(await c.Popup.show.input(title, null, value, { okButton: '확인', cancelButton: '취소' }) || '').trim().slice(0, 60);

    /** Take templates out of the list; when the one in use goes, its neighbour is used. */
    const remove = (ids) => {
        const at = list.indexOf(cur);
        const gone = ids.has(cur.id);
        for (let i = list.length - 1; i >= 0; i--) if (ids.has(list[i].id)) list.splice(i, 1);
        if (!list.length) list.push({ id: newId(), name: '내 틀', html: '', css: '' });
        if (gone) show(list[Math.min(at, list.length - 1)]);
    };
    const sure = (ids) => {
        const names = list.filter((t) => ids.has(t.id)).map((t) => esc(t.name));
        const what = names.length > 1 ? `틀 ${names.length}개를 지울까요?<br><small>${names.join(', ')}</small>` : `'${names[0]}' 틀을 지울까요?`;
        return c.callGenericPopup(what, c.POPUP_TYPE.CONFIRM, '', { okButton: '지우기', cancelButton: '취소' });
    };

    // the list window: tap a name to use it, a bin on every row, or tick several and delete them together
    const openList = () => {
        const win = document.createElement('div');
        win.className = 'mst-sb-set mst-sb-tpls';
        win.innerHTML = `<div class="mst-sb-tplhead"><h3>저장한 틀</h3><button type="button" class="mst-sb-chip" data-w="many">여러 개 고르기</button></div>
            <div class="mst-sb-list"></div>
            <div class="mst-sb-tplfoot" hidden><button type="button" class="mst-sb-chip" data-w="all">모두 고르기</button><button type="button" class="mst-sb-chip mst-sb-red" data-w="delmany"></button></div>`;
        const q = (sel) => win.querySelector(sel);
        const ticked = new Set();
        let many = false;
        const rows = () => {
            const box2 = q('.mst-sb-list');
            const top = box2.scrollTop;
            box2.innerHTML = list.map((t) => `<div class="mst-sb-row mst-sb-tplrow${t === cur ? ' on' : ''}" data-id="${esc(t.id)}">
                <button type="button" data-w="${many ? 'tick' : 'use'}"${many ? ` aria-pressed="${ticked.has(t.id)}"` : t === cur ? ' aria-current="true"' : ''}><i class="${many ? (ticked.has(t.id) ? 'fa-solid fa-square-check' : 'fa-regular fa-square') : (t === cur ? 'fa-solid fa-check' : 'fa-solid')}"></i><span>${esc(t.name)}</span></button>
                ${many ? '' : `<button type="button" class="mst-sb-ic mst-sb-red" data-w="del" title="지우기" aria-label="${esc(t.name)} 지우기"><i class="fa-solid fa-trash-can"></i></button>`}</div>`).join('');
            box2.scrollTop = top;
            q('[data-w="many"]').textContent = many ? '고르기 끝' : '여러 개 고르기';
            q('.mst-sb-tplfoot').hidden = !many;
            q('[data-w="all"]').textContent = ticked.size === list.length ? '모두 풀기' : '모두 고르기';
            q('[data-w="delmany"]').innerHTML = `<i class="fa-solid fa-trash-can"></i> ${ticked.size}개 지우기`;
            q('[data-w="delmany"]').disabled = !ticked.size;
        };
        const popup = new c.Popup(win, c.POPUP_TYPE.TEXT, '', { okButton: '닫기', allowVerticalScrolling: true });
        win.addEventListener('click', async (e) => {
            const b = e.target.closest('[data-w]');
            if (!b) return;
            const id = b.closest('[data-id]')?.dataset.id;
            const what = b.dataset.w;
            if (what === 'use') { show(list.find((t) => t.id === id) || cur); popup.completeAffirmative(); return; }
            if (what === 'many') { many = !many; ticked.clear(); }
            else if (what === 'tick') { if (!ticked.delete(id)) ticked.add(id); }
            else if (what === 'all') { const all = ticked.size === list.length; ticked.clear(); if (!all) list.forEach((t) => ticked.add(t.id)); }
            else if (what === 'del' || what === 'delmany') {
                const ids = what === 'del' ? new Set([id]) : new Set(ticked);
                if (!ids.size || !await sure(ids)) return;
                remove(ids);
                ticked.clear();
                many = false;
            }
            rows();
        });
        rows();
        popup.show();
        // the one in use in the middle (offsets, not scrollIntoView: the window is still growing into place)
        const on = q('.mst-sb-tplrow.on');
        const box3 = q('.mst-sb-list');
        if (on) box3.scrollTop = on.offsetTop - box3.offsetTop - (box3.clientHeight - on.offsetHeight) / 2;
    };
    pick.addEventListener('click', () => { keep(); openList(); });
    box.querySelector('.mst-sb-tplbar').addEventListener('click', async (e) => {
        const what = e.target.closest('[data-tpl]')?.dataset.tpl;
        if (!what) return;
        keep();
        if (what === 'new' || what === 'copy') {
            const name = await ask(what === 'new' ? '새 틀 이름' : '복사한 틀 이름', freeName(what === 'new' ? '내 틀' : cur.name));
            if (!name) return;
            const t = { id: newId(), name: freeName(name), html: what === 'copy' ? cur.html : '', css: what === 'copy' ? cur.css : '' };
            list.push(t);
            show(t);
        } else if (what === 'name') {
            const name = await ask('틀 이름', cur.name);
            if (!name || name === cur.name) return;
            cur.name = freeName(name);
            paint();
        }
    });
    paint();
    return () => { keep(); return { templates: list.filter((t) => t === cur || t.html.trim() || t.css.trim()), id: cur.id }; };
}
