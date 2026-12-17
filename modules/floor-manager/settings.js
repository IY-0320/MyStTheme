// Settings tab: default connection, context turns, display, floating button,
// quick phrases (with a one-time import from BaiBai's floor manager), and the
// user's own extra instruction for rewrite requests.

import { esc } from './list.js';
import { searchText, searchHit } from '../../core/search.js';

export function defaults(d) {
    if (!d.place || typeof d.place !== 'object') d.place = {};
    if (!['all', 'char', 'user', 'hidden'].includes(d.filter)) d.filter = 'all';
    if (!['asc', 'desc'].includes(d.order)) d.order = 'desc';
    if (typeof d.profile !== 'string') d.profile = '';
    d.rounds = Number.isFinite(d.rounds) ? Math.min(Math.max(Math.round(d.rounds), 0), 20) : 1;
    if (typeof d.hideThinking !== 'boolean') d.hideThinking = true;
    if (typeof d.useTr !== 'boolean') d.useTr = true;
    if (!d.orb || typeof d.orb !== 'object') d.orb = {};
    if (typeof d.orb.on !== 'boolean') d.orb.on = false;
    d.orb.size = Number.isFinite(d.orb.size) ? Math.min(Math.max(d.orb.size, 32), 80) : 48;
    d.orb.opacity = Number.isFinite(d.orb.opacity) ? Math.min(Math.max(d.orb.opacity, 20), 100) : 85;
    if (!Array.isArray(d.phrases)) d.phrases = [];
    d.phrases = d.phrases.filter((p) => p && typeof p.name === 'string' && typeof p.text === 'string');
    if (typeof d.myPrompt !== 'string') d.myPrompt = '';
    if (!Array.isArray(d.rules)) d.rules = [];
    for (const k of ['ctxWi', 'ctxChar', 'ctxUser']) if (typeof d[k] !== 'boolean') d[k] = true;
    if (!d.imported || typeof d.imported !== 'object') d.imported = {};
    return d;
}

let nextId = Date.now();
export const newId = () => ++nextId;

/** Sorted phrases: pinned first, then as added. */
export const sortedPhrases = (d) => [...d.phrases].sort((a, b) => Number(!!b.pin) - Number(!!a.pin));

/** Copy quick phrases from BaiBai's floor manager settings (read only there). Returns how many were added. */
export function importBaibai(c, d) {
    const src = c.extensionSettings?.baibai_pen?.phrases;
    if (!Array.isArray(src)) return -1;
    const have = new Set(d.phrases.map((p) => `${p.name}\u0000${p.text}`));
    let n = 0;
    for (const p of src) {
        const name = typeof p?.name === 'string' ? p.name.trim() : '';
        const text = typeof p?.instruction === 'string' ? p.instruction.trim() : '';
        if (!name || !text || have.has(`${name}\u0000${text}`)) continue;
        d.phrases.push({ id: newId(), name, text, pin: p.favorite === true });
        have.add(`${name}\u0000${text}`);
        n++;
    }
    return n;
}

const tog = (field, on, label, hint = '') => `<label class="mst-fm-row mst-fm-tog"><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ''}</span><input type="checkbox" data-set="${field}" ${on ? 'checked' : ''}></label>`;

export function settingsHtml({ d, profiles, ui, hasBaibai }) {
    const prof = `<select data-set="profile" class="text_pole"><option value="">지금 연결</option>${profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === d.profile ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
    const q = searchText(ui.phraseQuery || '');
    const list = sortedPhrases(d).filter((p) => !q || searchHit(searchText(`${p.name} ${p.text}`), q));
    const edit = ui.phraseEdit;
    const form = edit ? `<div class="mst-fm-pform">
            <input type="text" class="text_pole" data-pf="name" placeholder="이름 (목록에 보이는 짧은 이름)" value="${esc(edit.name)}">
            <textarea class="text_pole" data-pf="text" rows="3" placeholder="AI에게 보낼 요구 (예: 같은 말버릇을 되풀이하지 마)">${esc(edit.text)}</textarea>
            <div class="mst-fm-pbtns">
                ${edit.id ? '<button type="button" class="mst-fm-btn danger" data-act="pdel">지우기</button>' : ''}
                <span class="mst-fm-grow"></span>
                <button type="button" class="mst-fm-btn" data-act="pcancel">취소</button>
                <button type="button" class="mst-fm-btn main" data-act="psave">저장</button>
            </div>
        </div>` : '';
    const rows = list.map((p) => `<div class="mst-fm-phrase" data-pid="${p.id}">
            <button type="button" class="mst-fm-pin${p.pin ? ' on' : ''}" data-act="ppin" title="${p.pin ? '고정 풀기' : '맨 위에 고정'}"><i class="fa-${p.pin ? 'solid' : 'regular'} fa-star"></i></button>
            <button type="button" class="mst-fm-ptext" data-act="pedit"><b>${esc(p.name)}</b><small>${esc(p.text)}</small></button>
        </div>${edit?.id === p.id ? form : ''}`).join('');
    return `
    <section class="mst-fm-sec"><h4>기본</h4>
        <label class="mst-fm-row"><span><b>기본 연결</b><small>고쳐쓰기를 보낼 곳. 다른 연결은 실리태번 연결 프로필로 만들어 두고 골라요.</small></span>${prof}</label>
        <label class="mst-fm-row"><span><b>기본 문맥 턴 수</b><small>고쳐쓸 층 앞의 대화를 몇 턴 같이 보낼지</small></span><input type="number" class="text_pole mst-fm-num" min="0" max="20" data-set="rounds" value="${d.rounds}"></label>
        ${tog('hideThinking', d.hideThinking, '생각 블록 숨기기', '목록과 고치기 화면에서 &lt;think&gt; 같은 블록을 안 보여 줘요 (보이는 것만)')}
        ${tog('useTr', d.useTr, '번역이 있으면 번역으로 미리 보기', '번역 확장이 붙인 번역문으로 목록을 보여 줘요')}
    </section>
    <section class="mst-fm-sec"><h4>떠 있는 버튼</h4>
        ${tog('orb.on', d.orb.on, '화면에 떠 있는 버튼', '누르면 층 관리기가 열려요. 끌어서 옮길 수 있어요.')}
        <label class="mst-fm-row"><span><b>크기</b><small>${d.orb.size}px</small></span><input type="range" min="32" max="80" step="2" data-set="orb.size" value="${d.orb.size}"></label>
        <label class="mst-fm-row"><span><b>불투명</b><small>${d.orb.opacity}%</small></span><input type="range" min="20" max="100" step="5" data-set="orb.opacity" value="${d.orb.opacity}"></label>
    </section>
    <section class="mst-fm-sec"><h4>빠른 문구 <small>${d.phrases.length}개</small></h4>
        <p class="mst-fm-hint">고칠 때 자주 쓰는 요구를 저장해 두고, 고르기만 하면 돼요. ☆을 누르면 맨 위에 고정돼요.</p>
        <div class="mst-fm-prow">
            <div class="mst-fm-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-field="phraseQuery" placeholder="빠른 문구 찾기" value="${esc(ui.phraseQuery || '')}" autocomplete="off"></div>
            <button type="button" class="mst-fm-btn main" data-act="padd"><i class="fa-solid fa-plus"></i>추가</button>
        </div>
        ${edit && !edit.id ? form : ''}
        <div class="mst-fm-phrases">${rows || (d.phrases.length ? '<p class="mst-fm-hint">찾는 문구가 없어요.</p>' : '<p class="mst-fm-hint">아직 빠른 문구가 없어요.</p>')}</div>
        ${hasBaibai ? '<button type="button" class="mst-fm-btn" data-act="pimport"><i class="fa-solid fa-file-import"></i>바이바이 보물상자 빠른 문구·바꾸기 규칙 가져오기</button>' : ''}
    </section>
    <section class="mst-fm-sec"><h4>내 추가 지시</h4>
        <p class="mst-fm-hint">고쳐쓰기를 보낼 때 맨 앞에 같이 넣는 글이에요. 비워 두면 안 넣어요.</p>
        <textarea class="text_pole" rows="4" data-set="myPrompt" placeholder="예: 원문의 문체와 시점을 그대로 지켜 줘.">${esc(d.myPrompt)}</textarea>
    </section>`;
}
