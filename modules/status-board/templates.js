// The user's own HTML + CSS templates: a named list (data.templates) with one of them in use.
// The one in use is also in data.template (html, css, id), which is all the drawing code reads.
// The settings dialog works on a copy; nothing is kept unless the dialog is saved.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export const HTML = `<label class="mst-sb-l"><span>저장한 틀</span><select class="text_pole" data-tpl="pick"></select></label>
    <div class="mst-sb-chips mst-sb-tplbar">
        <button type="button" class="mst-sb-chip" data-tpl="new"><i class="fa-solid fa-plus"></i> 새 틀</button>
        <button type="button" class="mst-sb-chip" data-tpl="copy"><i class="fa-solid fa-copy"></i> 복사</button>
        <button type="button" class="mst-sb-chip" data-tpl="name"><i class="fa-solid fa-pen"></i> 이름 바꾸기</button>
        <button type="button" class="mst-sb-chip" data-tpl="del"><i class="fa-solid fa-trash-can"></i> 지우기</button>
    </div>`;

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
    const paint = () => { pick.innerHTML = list.map((t) => `<option value="${esc(t.id)}"${t === cur ? ' selected' : ''}>${esc(t.name)}</option>`).join(''); };
    const show = (t) => {
        cur = t;
        field('html').value = t.html;
        field('css').value = t.css;
        paint();
        changed();
    };
    const ask = async (title, value) => String(await c.Popup.show.input(title, null, value, { okButton: '확인', cancelButton: '취소' }) || '').trim().slice(0, 60);

    pick.addEventListener('change', () => { keep(); show(list.find((t) => t.id === pick.value) || cur); });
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
        } else if (what === 'del') {
            if (!await c.callGenericPopup(`'${esc(cur.name)}' 틀을 지울까요?`, c.POPUP_TYPE.CONFIRM, '', { okButton: '지우기', cancelButton: '취소' })) return;
            const i = list.indexOf(cur);
            list.splice(i, 1);
            if (!list.length) list.push({ id: newId(), name: '내 틀', html: '', css: '' });
            show(list[Math.min(i, list.length - 1)]);
        }
    });
    paint();
    return () => { keep(); return { templates: list.filter((t) => t === cur || t.html.trim() || t.css.trim()), id: cur.id }; };
}
