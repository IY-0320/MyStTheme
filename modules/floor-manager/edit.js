// Edit tab HTML: mark mode (notes per paragraph + overall requests + find and
// replace with saved rules), "pick several" (one request written into the notes
// of several paragraphs), "edit by hand" (text boxes), and the result view (one
// card per edit: original / rewrite, put in or leave out).

import { esc } from './list.js';
import { sortedPhrases } from './settings.js';

const KIND = { marked: '표시한 문단', overall: '전체 요구', related: '같이 고친 문단' };

function phrasePicker(d, ed, where) {
    if (ed.picker !== where) return '';
    const q = String(ed.pickQuery || '').toLowerCase();
    const list = sortedPhrases(d).filter((p) => !q || `${p.name} ${p.text}`.toLowerCase().includes(q));
    return `<div class="mst-fm-picker" data-where="${where}">
        <div class="mst-fm-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-field="pickQuery" placeholder="빠른 문구 찾기" value="${esc(ed.pickQuery || '')}" autocomplete="off"></div>
        ${list.length ? list.map((p) => `<button type="button" class="mst-fm-pick" data-act="pickphrase" data-pid="${p.id}"><b>${p.pin ? '★ ' : ''}${esc(p.name)}</b><small>${esc(p.text)}</small></button>`).join('') : `<p class="mst-fm-hint">${d.phrases.length ? '찾는 문구가 없어요.' : '빠른 문구가 없어요. 설정 탭에서 추가해요.'}</p>`}
    </div>`;
}

function chipsOf(d, ids) {
    return ids.map((id) => d.phrases.find((p) => p.id === id)).filter(Boolean)
        .map((p) => `<span class="mst-fm-chipx" title="${esc(p.text)}">${esc(p.name)}<button type="button" data-act="unphrase" data-pid="${p.id}" title="빼기"><i class="fa-solid fa-xmark"></i></button></span>`).join('');
}

function replaceHtml(d, ed) {
    const on = d.rules.filter((r) => r.enabled).length;
    const re = ed.ruleEdit;
    const form = re ? `<div class="mst-fm-pform">
            <input type="text" class="text_pole" data-rf="name" placeholder="규칙 이름" value="${esc(re.name)}">
            <input type="text" class="text_pole mst-fm-mono" data-rf="pattern" placeholder="찾을 말" value="${esc(re.pattern)}">
            <input type="text" class="text_pole mst-fm-mono" data-rf="replacement" placeholder="바꿀 말 (비우면 지워요)" value="${esc(re.replacement)}">
            <label class="checkbox_label"><input type="checkbox" data-rf="isRegex" ${re.isRegex ? 'checked' : ''}><span>정규식</span></label>
            <div class="mst-fm-pbtns">
                ${d.rules.some((r) => r.id === re.id) ? '<button type="button" class="mst-fm-btn danger" data-act="rdel">지우기</button>' : ''}
                <span class="mst-fm-grow"></span>
                <button type="button" class="mst-fm-btn" data-act="rcancel">취소</button>
                <button type="button" class="mst-fm-btn main" data-act="rsave">저장</button>
            </div>
        </div>` : '';
    const rules = d.rules.map((r) => `<div class="mst-fm-rule${r.enabled ? '' : ' off'}" data-rid="${r.id}">
            <input type="checkbox" data-ruleon="${r.id}" ${r.enabled ? 'checked' : ''} title="${r.enabled ? '이 규칙 끄기' : '이 규칙 켜기'}">
            <button type="button" class="mst-fm-ptext" data-act="redit"><b>${esc(r.name)}${r.isRegex ? ' <span class="mst-fm-tag">정규식</span>' : ''}</b><small><code>${esc(r.pattern)}</code> → <code>${r.replacement ? esc(r.replacement) : '지우기'}</code></small></button>
        </div>`).join('');
    return `<section class="mst-fm-box${ed.replaceOpen ? ' open' : ''}">
        <button type="button" class="mst-fm-boxhead" data-act="replacefold"><b>찾아 바꾸기</b>${on ? `<span class="mst-fm-badge">${on}</span>` : ''}<span class="mst-fm-grow"></span><i class="fa-solid fa-chevron-down"></i></button>
        <div class="mst-fm-boxbody">
            <p class="mst-fm-hint">AI 없이 이 층 글을 바로 바꿔요. 정규식은 /패턴/gi 모양도 돼요.</p>
            <input type="text" class="text_pole mst-fm-mono" data-field="find" placeholder="찾을 말" value="${esc(ed.find)}" autocomplete="off">
            <input type="text" class="text_pole mst-fm-mono" data-field="repl" placeholder="바꿀 말 (비우면 지워요)" value="${esc(ed.repl)}" autocomplete="off">
            <div class="mst-fm-pbtns">
                <label class="checkbox_label"><input type="checkbox" data-field="regex" ${ed.regex ? 'checked' : ''}><span>정규식</span></label>
                <span class="mst-fm-grow"></span>
                <button type="button" class="mst-fm-btn" data-act="rquick" ${ed.find ? '' : 'disabled'}><i class="fa-solid fa-plus"></i>규칙으로 저장</button>
                <button type="button" class="mst-fm-btn main" data-act="replace" ${ed.find ? '' : 'disabled'}><i class="fa-solid fa-right-left"></i>바꾸기</button>
            </div>
            <div class="mst-fm-rulehead"><b>규칙</b><span class="mst-fm-grow"></span><button type="button" class="mst-fm-icon sm" data-act="radd" title="규칙 추가"><i class="fa-solid fa-plus"></i></button></div>
            ${re && !d.rules.some((r) => r.id === re.id) ? form : ''}
            ${rules ? `<div class="mst-fm-rules">${rules}</div>` : '<p class="mst-fm-hint">아직 규칙이 없어요. 자주 쓰는 바꾸기를 규칙으로 저장해 두면 체크해서 한 번에 돌릴 수 있어요.</p>'}
            ${re && d.rules.some((r) => r.id === re.id) ? form : ''}
            <button type="button" class="mst-fm-btn main mst-fm-wide" data-act="rrun" ${on ? '' : 'disabled'}><i class="fa-solid fa-play"></i>켜 둔 규칙 ${on}개 돌리기</button>
        </div>
    </section>`;
}

function overallHtml(d, ed) {
    const chips = ed.phraseIds.map((id) => d.phrases.find((p) => p.id === id)).filter(Boolean)
        .map((p) => `<span class="mst-fm-chipx" title="${esc(p.text)}">${esc(p.name)}<button type="button" data-act="unphrase" data-pid="${p.id}" title="빼기"><i class="fa-solid fa-xmark"></i></button></span>`).join('');
    const has = ed.overall.trim() || ed.phraseIds.length;
    return `<section class="mst-fm-box${ed.overallOpen ? ' open' : ''}">
        <button type="button" class="mst-fm-boxhead" data-act="overallfold"><b>전체 요구</b>${has ? '<span class="mst-fm-dot"></span>' : ''}<span class="mst-fm-grow"></span><i class="fa-solid fa-chevron-down"></i></button>
        <div class="mst-fm-boxbody">
            <p class="mst-fm-hint">이 층 글 전체에 바라는 점이에요. 문단 표시와 같이 AI에게 보내요.</p>
            <div class="mst-fm-chiprow">${chips}<button type="button" class="mst-fm-addreq" data-act="picker" data-where="overall"><i class="fa-solid fa-plus"></i>빠른 문구</button></div>
            ${phrasePicker(d, ed, 'overall')}
            <textarea class="text_pole" rows="3" data-field="overall" placeholder="예: 대사를 조금 더 짧게">${esc(ed.overall)}</textarea>
            <label class="mst-fm-row"><span><b>앞 대화 몇 턴 같이 보내기</b></span><input type="number" class="text_pole mst-fm-num" min="0" max="20" data-field="rounds" value="${ed.rounds}"></label>
            <label class="mst-fm-row mst-fm-tog"><span><b>월드인포 같이 보내기</b></span><input type="checkbox" data-field="wi" ${ed.wi ? 'checked' : ''}></label>
            <label class="mst-fm-row mst-fm-tog"><span><b>캐릭터 설명 같이 보내기</b></span><input type="checkbox" data-field="char" ${ed.char ? 'checked' : ''}></label>
            <label class="mst-fm-row mst-fm-tog"><span><b>유저 설명 같이 보내기</b></span><input type="checkbox" data-field="user" ${ed.user ? 'checked' : ''}></label>
        </div>
    </section>`;
}

const THINK = /<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi;
const shown = (d, t) => (d.hideThinking ? String(t).replace(THINK, '').trim() : String(t));

function paraHtml(d, ed, piece, tr) {
    if (!piece.n) return `<div class="mst-fm-para fixed"><div class="mst-fm-ptxt">${esc(piece.text)}</div><small class="mst-fm-hint">코드·태그 블록은 고치지 않아요</small></div>`;
    const note = ed.notes[piece.n] ?? '';
    const marked = !!note.trim();
    const open = ed.openPara === piece.n;
    return `<div class="mst-fm-para${marked ? ' marked' : ''}${open ? ' open' : ''}" data-para="${piece.n}">
        <div class="mst-fm-pline" data-act="para" role="button" tabindex="0">
            <span class="mst-fm-pn">P${piece.n}</span>
            <div class="mst-fm-ptxt">${esc(shown(d, piece.text))}${tr ? `<div class="mst-fm-tr">${esc(shown(d, tr.text))}</div>` : ''}</div>
        </div>
        ${marked && !open ? `<div class="mst-fm-noteview"><i class="fa-solid fa-pen-nib"></i>${esc(note)}</div>` : ''}
        ${open ? `<div class="mst-fm-noteedit">
            <textarea class="text_pole" rows="2" data-note="${piece.n}" placeholder="이 문단을 어떻게 바꿀까요?">${esc(note)}</textarea>
            <div class="mst-fm-pbtns">
                <button type="button" class="mst-fm-addreq" data-act="picker" data-where="p${piece.n}"><i class="fa-solid fa-plus"></i>빠른 문구</button>
                <span class="mst-fm-grow"></span>
                ${marked ? '<button type="button" class="mst-fm-btn" data-act="unmark">표시 지우기</button>' : ''}
                <button type="button" class="mst-fm-btn main" data-act="paradone">확인</button>
            </div>
            ${phrasePicker(d, ed, `p${piece.n}`)}
        </div>` : ''}
    </div>`;
}

function modes(ed) {
    const m = [['mark', '표시'], ['multi', '여러 개 고르기'], ['manual', '직접 고치기']];
    return `<div class="mst-fm-modes">${m.map(([k, l]) => `<button type="button" class="${ed.mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>`;
}

export function headHtml(m, ed, undo) {
    const count = Object.values(ed.notes).filter((v) => String(v).trim()).length;
    const right = ed.view === 'result' && ed.result
        ? `<span class="mst-fm-meta">AI 제안 <b>${ed.result.patches.length}</b>개 · 고른 것 <b>${ed.result.patches.filter((p) => p.take).length}</b>개</span><button type="button" class="mst-fm-link" data-act="backmark"><i class="fa-solid fa-arrow-rotate-left"></i>표시로 돌아가기</button>`
        : `<span class="mst-fm-meta">표시 <b>${count}</b>개</span>`;
    return `<div class="mst-fm-floorhead"><span class="mst-fm-num">#${ed.n}</span><b class="mst-fm-who">${esc(m.name || '')}</b>${m.is_system ? '<i class="fa-solid fa-ghost mst-fm-ghost" title="숨긴 층"></i>' : ''}<span class="mst-fm-grow"></span>${right}</div>
        ${undo ? `<div class="mst-fm-undo"><i class="fa-solid fa-circle-check"></i><span>이 층을 고쳐 넣었어요.</span><button type="button" class="mst-fm-btn" data-act="undo"><i class="fa-solid fa-rotate-left"></i>되돌리기</button></div>` : ''}
        ${ed.view === 'result' ? '' : modes(ed)}`;
}

function multiHtml(d, ed, tr) {
    let i = 0;
    const paras = ed.pieces.map((p) => {
        const t = p.n && tr ? tr[i++] : null;
        if (!p.n) return `<div class="mst-fm-para fixed"><div class="mst-fm-ptxt">${esc(shown(d, p.text))}</div></div>`;
        const on = ed.multi.includes(p.n);
        const note = String(ed.notes[p.n] ?? '').trim();
        return `<div class="mst-fm-para${on ? ' picked' : ''}${note ? ' marked' : ''}" data-para="${p.n}">
            <div class="mst-fm-pline" data-act="multipick" role="button" tabindex="0">
                <i class="fa-${on ? 'solid fa-square-check' : 'regular fa-square'} mst-fm-check"></i>
                <span class="mst-fm-pn">P${p.n}</span>
                <div class="mst-fm-ptxt">${esc(shown(d, p.text))}${t ? `<div class="mst-fm-tr">${esc(shown(d, t.text))}</div>` : ''}</div>
            </div>
            ${note ? `<div class="mst-fm-noteview"><i class="fa-solid fa-pen-nib"></i>${esc(note)}</div>` : ''}
        </div>`;
    }).join('');
    return `<section class="mst-fm-box open">
        <div class="mst-fm-boxbody">
            <p class="mst-fm-hint">아래에서 문단을 여러 개 고르고, 그 문단들에 같이 줄 요구를 적어요. 넣으면 각 문단의 표시에 더해지고 표시 모드로 돌아가요.</p>
            <div class="mst-fm-chiprow">${chipsOf(d, ed.bulkPhraseIds)}<button type="button" class="mst-fm-addreq" data-act="picker" data-where="bulk"><i class="fa-solid fa-plus"></i>빠른 문구</button></div>
            ${phrasePicker(d, ed, 'bulk')}
            <textarea class="text_pole" rows="2" data-field="bulk" placeholder="고른 문단들에 줄 요구">${esc(ed.bulk)}</textarea>
        </div>
    </section>
    <div class="mst-fm-paras">${paras}</div>`;
}

function manualHtml(d, ed) {
    const boxes = ed.pieces.map((p, i) => `<div class="mst-fm-para${ed.drafts[i] !== p.text ? ' marked' : ''}">
            <div class="mst-fm-pline">
                <span class="mst-fm-pn">${p.n ? `P${p.n}` : '블록'}</span>
                <textarea class="text_pole mst-fm-draft" rows="${Math.min(12, Math.max(2, Math.ceil(ed.drafts[i].length / 40) + (ed.drafts[i].match(/\n/g) || []).length))}" data-draft="${i}">${esc(ed.drafts[i])}</textarea>
            </div>
        </div>`).join('');
    return `<p class="mst-fm-hint">AI 없이 문단을 직접 고쳐요. 저장하면 이 층 글이 바뀌어요 (한 번 되돌리기 돼요). 문단을 비우면 그 문단이 빠져요.</p>
        <div class="mst-fm-paras">${boxes}</div>`;
}

export function markHtml(d, m, ed, tr) {
    if (ed.mode === 'multi') return multiHtml(d, ed, tr);
    if (ed.mode === 'manual') return manualHtml(d, ed);
    let i = 0;
    const paras = ed.pieces.map((p) => paraHtml(d, ed, p, p.n && tr ? tr[(i++)] : null)).join('');
    return `${overallHtml(d, ed)}
        ${replaceHtml(d, ed)}
        <p class="mst-fm-hint">문단을 누르고 바꿀 점을 적어요. 표시한 문단과 전체 요구를 같이 AI에게 보내요.</p>
        <div class="mst-fm-paras">${paras}</div>
        ${ed.error ? `<div class="mst-fm-err"><i class="fa-solid fa-triangle-exclamation"></i>${esc(ed.error)}</div>` : ''}`;
}

export function resultHtml(ed) {
    const r = ed.result;
    if (!r.patches.length) {
        return `<div class="mst-fm-err"><i class="fa-solid fa-circle-info"></i>AI가 바꾼 문단이 없어요. 요구를 바꾸거나 다시 생성해 보세요.</div>${r.raw ? `<details class="mst-fm-raw"><summary>AI 답 그대로 보기</summary><pre>${esc(r.raw)}</pre></details>` : ''}`;
    }
    return r.patches.map((p, i) => `<div class="mst-fm-patch${p.take ? ' take' : ''}" data-patch="${i}">
        <div class="mst-fm-patchhead">
            <span class="mst-fm-pn">P${p.n}</span>
            <span class="mst-fm-kind k-${p.kind}">${p.del ? '지우기 제안' : KIND[p.kind]}</span>
            ${p.reason ? `<small class="mst-fm-reason">${esc(p.reason)}</small>` : ''}
            <span class="mst-fm-grow"></span>
            ${p.del ? '' : `<button type="button" class="mst-fm-icon sm" data-act="patchedit" title="고친 글 손보기"><i class="fa-solid ${p.editing ? 'fa-check' : 'fa-pencil'}"></i></button>`}
        </div>
        <div class="mst-fm-cmp"><small>원래 글</small><div class="${p.del ? 'gone' : ''}">${esc(p.orig)}</div></div>
        ${p.del ? '' : `<div class="mst-fm-cmp new"><small>고친 글</small>${p.editing ? `<textarea class="text_pole" rows="4" data-patchtext="${i}">${esc(p.text)}</textarea>` : `<div>${esc(p.text)}</div>`}</div>`}
        <div class="mst-fm-seg">
            <button type="button" class="${p.take ? '' : 'on'}" data-act="patchoff">버리기</button>
            <button type="button" class="${p.take ? 'on' : ''}" data-act="patchon">${p.del ? '지우기' : '넣기'}</button>
        </div>
    </div>`).join('');
}

export function footHtml(ed, profiles, profile) {
    const sel = `<select class="text_pole mst-fm-conn" data-field="profile" title="보낼 연결"><option value="">지금 연결</option>${profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === profile ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
    if (ed.busy) return `${sel}<span class="mst-fm-grow"></span><button type="button" class="mst-fm-btn" data-act="stop">취소</button><button type="button" class="mst-fm-btn main" disabled><i class="fa-solid fa-spinner fa-spin"></i>생성 중…</button>`;
    if (ed.view === 'result' && ed.result) {
        const k = ed.result.patches.filter((p) => p.take).length;
        return `${sel}<span class="mst-fm-grow"></span><button type="button" class="mst-fm-btn" data-act="gen"><i class="fa-solid fa-rotate"></i>다시 생성</button><button type="button" class="mst-fm-btn main" data-act="put" ${k ? '' : 'disabled'}><i class="fa-solid fa-check"></i>${k}개 넣기</button>`;
    }
    if (ed.mode === 'multi') {
        const ok = ed.multi.length && (ed.bulk.trim() || ed.bulkPhraseIds.length);
        return `<span class="mst-fm-meta">고른 문단 <b>${ed.multi.length}</b>개</span><span class="mst-fm-grow"></span><button type="button" class="mst-fm-btn" data-act="multicancel">취소</button><button type="button" class="mst-fm-btn main" data-act="multiapply" ${ok ? '' : 'disabled'}><i class="fa-solid fa-check"></i>${ed.multi.length}문단에 넣기</button>`;
    }
    if (ed.mode === 'manual') {
        const dirty = ed.drafts.some((t, i) => t !== ed.pieces[i].text);
        return `<span class="mst-fm-grow"></span><button type="button" class="mst-fm-btn" data-act="manualdrop" ${dirty ? '' : 'disabled'}><i class="fa-solid fa-rotate-left"></i>버리기</button><button type="button" class="mst-fm-btn main" data-act="manualsave" ${dirty ? '' : 'disabled'}><i class="fa-solid fa-check"></i>층에 저장</button>`;
    }
    const ready = Object.values(ed.notes).some((v) => String(v).trim()) || ed.overall.trim() || ed.phraseIds.length;
    return `${sel}<span class="mst-fm-grow"></span>${ed.result ? '<button type="button" class="mst-fm-btn" data-act="showresult">결과 보기</button>' : ''}<button type="button" class="mst-fm-btn main" data-act="gen" ${ready ? '' : 'disabled'}><i class="fa-solid fa-wand-magic-sparkles"></i>생성</button>`;
}
