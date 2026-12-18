// Dreamcore theme stage 4: the quick reply panel.
//
// Opens under the input pill, where the keyboard would be ("⌨ 키보드로" goes
// back to typing). Tabs are the quick reply sets SillyTavern shows on its bar
// (global and this chat's), buttons are numbered in two columns.
//   - Tap: runs the quick reply, the same as SillyTavern's bar.
//   - Long press: SillyTavern's quick reply editor.
//   - Folders: a quick reply with a context menu (/qr-contextadd) is a 📁. Tap
//     opens it and lists the quick replies of the sets linked to it (folders
//     inside folders too). Items run the way SillyTavern's context menu runs
//     them (chained messages, %%parent%%). If the folder's own button has a
//     message, "▶ 이 버튼 실행" runs it. Long press: change what is in it.
//   - "＋ 폴더 만들기": a name, the set to put it in, the sets to put in it.
//     Does what /qr-contextadd set=… label=… <set> does, for each set.
// SillyTavern's own quick reply bar is hidden while the theme runs (style).
// Everything goes through SillyTavern's quickReplyApi.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const LONG_MS = 500;

const api = () => globalThis.quickReplyApi ?? null;
const hasFolder = (qr) => !!qr?.contextList?.some(cl => cl.set);

/** The sets SillyTavern shows on its bar now: global first, then this chat's. */
function barSets() {
    const a = api();
    if (!a?.settings) return [];
    const out = [];
    const seen = new Set();
    for (const link of [...(a.settings.config?.setList ?? []), ...(a.settings.chatConfig?.setList ?? [])]) {
        const set = link?.set;
        if (!set || !link.isVisible || seen.has(set.name)) continue;
        seen.add(set.name);
        out.push(set);
    }
    return out;
}

function allSetNames() {
    try {
        return api()?.listSets() ?? [];
    } catch {
        return [];
    }
}

/** The quick replies a linked set shows inside a folder (SillyTavern's rule for a set linked to its own button). */
function folderItems(qr, set) {
    const own = set.qrList.includes(qr);
    return set.qrList.filter(sub => (own ? sub.isHidden && !!sub.icon : !sub.isHidden));
}

function chainMessage(parentMessage, link, sub) {
    return (link.isChained && parentMessage && sub.message ? `${parentMessage} | ` : '') + (sub.message ?? '');
}

export function startQuick(ctx) {
    const st = () => ctx.st();
    const root = document.documentElement;
    const form = document.getElementById('form_sheld');
    if (!form) return null;

    const data = ctx.data();
    if (!data.qr || typeof data.qr !== 'object') data.qr = {};
    const mem = data.qr;

    const panel = document.createElement('div');
    panel.id = 'mst-qr';
    panel.hidden = true;
    panel.innerHTML = `
        <div class="mst-qr-head"><span class="mst-qr-title"><i class="fa-solid fa-wand-magic-sparkles"></i> 퀵리플</span><button type="button" class="mst-qr-kb" data-act="kb">⌨ 키보드로</button></div>
        <div class="mst-qr-tabs"></div>
        <div class="mst-qr-body"></div>
        <div class="mst-qr-foot">버튼을 누르면 바로 보내요 · 꾹 누르면 고치기</div>`;
    form.append(panel);
    ctx.cleanup(() => panel.remove());

    const tabsEl = panel.querySelector('.mst-qr-tabs');
    const body = panel.querySelector('.mst-qr-body');
    const foot = panel.querySelector('.mst-qr-foot');

    /** What the body shows: the grid, a folder (path), or a form. */
    let path = [];
    let mode = 'grid';
    let editing = null;
    let acts = [];

    const isOpen = () => !panel.hidden;

    function open() {
        if (!api()) {
            toastr.info('퀵리플 확장이 꺼져 있어요. 확장 관리에서 Quick Reply를 켜 주세요.');
            return;
        }
        // the keyboard and the panel take the same place
        if (document.activeElement?.id === 'send_textarea') document.activeElement.blur();
        path = [];
        mode = 'grid';
        panel.hidden = false;
        root.classList.add('mst-qr-open');
        render();
    }

    function close() {
        if (!isOpen()) return;
        panel.hidden = true;
        root.classList.remove('mst-qr-open');
    }
    ctx.cleanup(() => root.classList.remove('mst-qr-open'));

    const toggle = () => (isOpen() ? close() : open());

    // Buttons by the input that show SillyTavern's quick reply bar: the ST Tailor script (#stt-qr-toggle), the
    // ST-QuickActions extension (#stqa_qr_arrow, next to the wand) and the SimpleQRBarToggle extension
    // (#qr_toggle_button, a chevron after the wand). This theme hides that bar and uses this panel instead,
    // so those buttons open this panel.
    ctx.listen(document, 'click', (e) => {
        const t = e.target instanceof Element ? e.target.closest('#stt-qr-toggle, #stqa_qr_arrow, #qr_toggle_button') : null;
        if (!t) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        toggle();
    }, true);

    ctx.listen(document, 'focusin', (e) => {
        if (e.target?.id === 'send_textarea') close();
    });
    ctx.on(st().eventTypes.CHAT_CHANGED, () => {
        if (isOpen()) {
            path = [];
            mode = 'grid';
            render();
        }
    });

    /* ---------- drawing ---------- */

    function currentSet(sets) {
        return sets.find(s => s.name === mem.set) ?? sets[0] ?? null;
    }

    function chip(it, n) {
        acts.push(it);
        const i = acts.length - 1;
        const icon = it.qr.icon ? `<i class="fa-solid ${esc(it.qr.icon)}"></i>` : '';
        const label = it.qr.icon && !it.qr.showLabel ? '' : esc(it.qr.label);
        const text = icon || label ? `${icon}${label}` : '(이름 없음)';
        return `<button type="button" class="mst-qr-b${it.folder ? ' mst-qr-folder' : ''}" data-i="${i}" title="${esc(it.qr.title || it.qr.label || '')}">
            <small>${it.folder ? '<i class="fa-solid fa-folder"></i>' : n}</small><span>${text}</span></button>`;
    }

    function render() {
        acts = [];
        const sets = barSets();
        const cur = currentSet(sets);
        tabsEl.hidden = mode !== 'grid' || path.length > 0;
        foot.hidden = mode !== 'grid';
        tabsEl.innerHTML = sets.map(s => `<button type="button" class="mst-qr-tab${s === cur ? ' on' : ''}" data-set="${esc(s.name)}">${esc(s.name)}</button>`).join('');
        if (mode === 'make') return renderMake(cur);
        if (mode === 'edit') return renderEdit();
        if (path.length) return renderFolder();
        if (!cur) {
            body.innerHTML = `<div class="mst-qr-note">보이는 퀵리플 세트가 없어요. 확장 → 퀵리플에서 세트를 켜 주세요.</div>
                <div class="mst-qr-grid"><button type="button" class="mst-qr-b mst-qr-make" data-act="make"><span>＋ 폴더 만들기</span></button></div>`;
            return;
        }
        const list = cur.qrList.filter(q => !q.isHidden);
        const cells = list.map((q, n) => chip({ qr: q, set: cur, folder: hasFolder(q), run: () => q.execute() }, n + 1));
        body.innerHTML = `<div class="mst-qr-grid">${cells.join('')}<button type="button" class="mst-qr-b mst-qr-make" data-act="make"><span>＋ 폴더 만들기</span></button></div>`;
    }

    function renderFolder() {
        const top = path[path.length - 1];
        const parts = [];
        let n = 0;
        const links = top.qr.contextList.filter(cl => cl.set);
        for (const link of links) {
            if (top.hierarchy.includes(link.set)) continue;
            if (links.length > 1) parts.push(`<div class="mst-qr-sub">${esc(link.set.name)}</div>`);
            const cells = folderItems(top.qr, link.set).map((sub) => {
                const message = chainMessage(top.message, link, sub);
                const labels = [...top.labels, top.qr.label];
                const hierarchy = [...top.hierarchy, link.set];
                const run = () => runChild(link.set, sub, message, labels);
                return chip({ qr: sub, set: link.set, folder: hasFolder(sub), run, message, labels, hierarchy }, ++n);
            });
            parts.push(cells.length ? `<div class="mst-qr-grid">${cells.join('')}</div>` : '<div class="mst-qr-note">이 세트에 보이는 퀵리플이 없어요.</div>');
        }
        const self = top.message ? `<button type="button" class="mst-qr-run" data-act="self">▶ 이 버튼 실행</button>` : '';
        body.innerHTML = `<div class="mst-qr-path"><button type="button" class="mst-qr-back" data-act="back">‹ 뒤로</button><b><i class="fa-solid fa-folder-open"></i> ${esc(top.qr.label)}</b></div>${self}${parts.join('') || '<div class="mst-qr-note">이 폴더는 비어 있어요. 꾹 눌러서 세트를 담아 주세요.</div>'}`;
    }

    function setChecks(name, checked, skip) {
        return allSetNames().filter(n => n !== skip).map(n => `<label class="mst-qr-check"><input type="checkbox" name="${name}" value="${esc(n)}" ${checked.has(n) ? 'checked' : ''}> ${esc(n)}</label>`).join('')
            || '<div class="mst-qr-note">담을 세트가 없어요. 확장 → 퀵리플에서 세트를 먼저 만들어 주세요.</div>';
    }

    function renderMake(cur) {
        const names = allSetNames();
        const target = cur?.name ?? names[0] ?? '';
        body.innerHTML = `<div class="mst-qr-form">
            <div class="mst-qr-path"><button type="button" class="mst-qr-back" data-act="back">‹ 뒤로</button><b>＋ 폴더 만들기</b></div>
            <label class="mst-qr-field">폴더 이름<input type="text" class="text_pole mst-qr-name" placeholder="예: 헬퍼" autocomplete="off"></label>
            <label class="mst-qr-field">어느 세트에 둘까요<select class="text_pole mst-qr-target">${names.map(n => `<option value="${esc(n)}" ${n === target ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
            <div class="mst-qr-field">안에 담을 세트</div>
            <div class="mst-qr-checks">${setChecks('in', new Set(), target)}</div>
            <div class="mst-qr-btns"><button type="button" class="mst-qr-ok" data-act="make-ok">만들기</button></div>
        </div>`;
        body.querySelector('.mst-qr-target').addEventListener('change', (e) => {
            const keep = new Set([...body.querySelectorAll('input[name="in"]:checked')].map(x => x.value));
            body.querySelector('.mst-qr-checks').innerHTML = setChecks('in', keep, e.target.value);
        });
    }

    function renderEdit() {
        const { qr, set } = editing;
        const linked = new Set(qr.contextList.filter(cl => cl.set).map(cl => cl.set.name));
        body.innerHTML = `<div class="mst-qr-form">
            <div class="mst-qr-path"><button type="button" class="mst-qr-back" data-act="back">‹ 뒤로</button><b><i class="fa-solid fa-folder"></i> ${esc(qr.label)} 고치기</b></div>
            <div class="mst-qr-field">안에 담을 세트 <small>(${esc(set.name)} 세트에 있어요)</small></div>
            <div class="mst-qr-checks">${setChecks('in', linked, set.name)}</div>
            <div class="mst-qr-btns">
                <button type="button" class="mst-qr-ok" data-act="edit-ok">저장</button>
                <button type="button" data-act="edit-st">실리태번 편집기로</button>
                <button type="button" class="mst-qr-danger" data-act="edit-drop">폴더 풀기</button>
            </div>
        </div>`;
    }

    /* ---------- running ---------- */

    function runChild(set, sub, message, labels) {
        const finalQr = Object.assign(Object.create(Object.getPrototypeOf(sub)), sub);
        finalQr.message = message.replace(/%%parent(-\d+)?%%/g, (_, index) => labels.slice(parseInt(index ?? '-1'))[0]);
        return set.execute(finalQr);
    }

    function runSafe(fn) {
        try {
            const out = fn();
            if (out?.catch) out.catch(err => ctx.log.error('Quick reply failed', err));
        } catch (err) {
            ctx.log.error('Quick reply failed', err);
            toastr.warning(String(err?.message ?? err), '퀵리플');
        }
    }

    /* ---------- folders ---------- */

    function makeFolder() {
        const a = api();
        const label = body.querySelector('.mst-qr-name').value.trim();
        const target = body.querySelector('.mst-qr-target').value;
        const sets = [...body.querySelectorAll('input[name="in"]:checked')].map(x => x.value);
        if (!label) return toastr.info('폴더 이름을 적어 주세요.');
        if (!target) return toastr.info('폴더를 둘 세트를 골라 주세요.');
        if (!sets.length) return toastr.info('안에 담을 세트를 하나 이상 골라 주세요.');
        try {
            let qr = a.getQrByLabel(target, label);
            if (qr) toastr.info(`"${label}" 버튼이 이미 있어서, 거기에 담았어요.`);
            else qr = a.createQuickReply(target, label, { message: '' });
            const have = new Set(qr.contextList.filter(cl => cl.set).map(cl => cl.set.name));
            for (const name of sets) if (!have.has(name)) a.createContextItem(target, qr.id, name, false);
            mem.set = target;
            ctx.saveData();
        } catch (err) {
            ctx.log.error('Making a folder failed', err);
            toastr.warning(String(err?.message ?? err), '폴더를 못 만들었어요');
            return;
        }
        mode = 'grid';
        path = [];
        render();
    }

    function saveFolder() {
        const a = api();
        const { qr, set } = editing;
        const want = new Set([...body.querySelectorAll('input[name="in"]:checked')].map(x => x.value));
        const have = new Set(qr.contextList.filter(cl => cl.set).map(cl => cl.set.name));
        try {
            for (const name of have) if (!want.has(name)) a.deleteContextItem(set.name, qr.id, name);
            for (const name of want) if (!have.has(name)) a.createContextItem(set.name, qr.id, name, false);
        } catch (err) {
            ctx.log.error('Changing a folder failed', err);
            toastr.warning(String(err?.message ?? err), '폴더를 못 고쳤어요');
        }
        leaveForm();
    }

    async function dropFolder() {
        const a = api();
        const { qr, set } = editing;
        const empty = !String(qr.message ?? '').trim();
        const what = empty ? `"${qr.label}" 폴더를 지울까요? (안에 담긴 세트와 퀵리플은 그대로 있어요)` : `"${qr.label}" 버튼에서 폴더만 풀까요? (버튼과 안에 담긴 세트는 그대로 있어요)`;
        const c = st();
        const yes = c.callGenericPopup ? await c.callGenericPopup(what, c.POPUP_TYPE.CONFIRM) : window.confirm(what);
        if (!yes) return;
        try {
            if (empty) a.deleteQuickReply(set.name, qr.id);
            else a.clearContextMenu(set.name, qr.id);
        } catch (err) {
            ctx.log.error('Removing a folder failed', err);
            toastr.warning(String(err?.message ?? err), '폴더를 못 풀었어요');
        }
        editing = null;
        mode = 'grid';
        path = [];
        render();
    }

    function leaveForm() {
        editing = null;
        mode = 'grid';
        render();
    }

    /* ---------- input ---------- */

    let press = null;
    let skipClick = false;
    // a new touch: whatever the last long press left behind no longer applies
    ctx.listen(panel, 'pointerdown', () => {
        skipClick = false;
    }, true);
    ctx.listen(body, 'pointerdown', (e) => {
        const b = e.target.closest('.mst-qr-b[data-i]');
        if (!b) return;
        clearTimeout(press?.timer);
        press = {
            x: e.clientX,
            y: e.clientY,
            timer: setTimeout(() => {
                press = null;
                skipClick = true;
                longPress(acts[Number(b.dataset.i)]);
            }, LONG_MS),
        };
    });
    const cancelPress = (e) => {
        if (!press) return;
        if (e.type === 'pointermove' && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10) return;
        clearTimeout(press.timer);
        press = null;
    };
    for (const t of ['pointermove', 'pointerup', 'pointercancel', 'pointerleave']) ctx.listen(body, t, cancelPress);
    ctx.listen(body, 'contextmenu', (e) => {
        if (e.target.closest('.mst-qr-b')) e.preventDefault();
    });
    ctx.cleanup(() => clearTimeout(press?.timer));

    function longPress(it) {
        if (!it) return;
        if (it.folder) {
            editing = { qr: it.qr, set: it.set };
            mode = 'edit';
            render();
        } else {
            runSafe(() => it.qr.showEditor());
        }
    }

    ctx.listen(panel, 'click', (e) => {
        if (skipClick) {
            skipClick = false;
            e.preventDefault();
            return;
        }
        const tabBtn = e.target.closest('.mst-qr-tab');
        if (tabBtn) {
            mem.set = tabBtn.dataset.set;
            ctx.saveData();
            render();
            return;
        }
        const b = e.target.closest('.mst-qr-b[data-i]');
        if (b) {
            const it = acts[Number(b.dataset.i)];
            if (!it) return;
            if (it.folder) {
                const parent = path[path.length - 1];
                path.push({
                    qr: it.qr,
                    message: parent ? it.message : (it.qr.message ?? ''),
                    labels: parent ? it.labels : [],
                    hierarchy: parent ? it.hierarchy : [],
                    run: it.run,
                });
                render();
            } else {
                runSafe(it.run);
            }
            return;
        }
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (!act) return;
        if (act === 'kb') {
            close();
            document.getElementById('send_textarea')?.focus();
        } else if (act === 'back') {
            if (mode !== 'grid') leaveForm();
            else {
                path.pop();
                render();
            }
        } else if (act === 'self') {
            runSafe(path[path.length - 1].run);
        } else if (act === 'make') {
            mode = 'make';
            render();
        } else if (act === 'make-ok') makeFolder();
        else if (act === 'edit-ok') saveFolder();
        else if (act === 'edit-st') {
            const qr = editing?.qr;
            leaveForm();
            if (qr) runSafe(() => qr.showEditor());
        } else if (act === 'edit-drop') dropFolder().catch(err => ctx.log.error('Removing a folder failed', err));
    });

    return { open, close, toggle, isOpen, render };
}
