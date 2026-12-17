// Floor list: rows from the chat, filters, search, and the list tab HTML.

import { searchText, searchHit } from '../../core/search.js';

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const THINK = /<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi;

/** Text a reader sees in the list: translation if wanted, thinking blocks out, markup out. */
export function plain(m, { useTr = true, hideThinking = true } = {}) {
    let t = String((useTr && typeof m?.extra?.display_text === 'string' && m.extra.display_text) || m?.mes || '');
    if (hideThinking) t = t.replace(THINK, ' ');
    t = t.replace(/```[\s\S]*?(```|$)/g, ' [코드] ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/[*_~`#>]+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    return t;
}

const PAGE = 50;

/** Rows for the list, after filter, search and order. */
export function rows(chat, view, opts, cache) {
    const out = [];
    const q = String(view.query || '').trim();
    const digits = /^#?\d+$/.test(q) ? Number(q.replace('#', '')) : null;
    const sq = q && digits === null ? searchText(q) : '';
    for (let n = 0; n < chat.length; n++) {
        const m = chat[n];
        if (!m) continue;
        const hidden = m.is_system === true;
        if (view.filter === 'char' && (m.is_user || hidden)) continue;
        if (view.filter === 'user' && (!m.is_user || hidden)) continue;
        if (view.filter === 'hidden' && !hidden) continue;
        if (digits !== null && n !== digits) continue;
        if (sq) {
            let c = cache.get(n);
            const key = `${m.mes?.length ?? 0}:${m.extra?.display_text?.length ?? 0}:${m.name}`;
            if (!c || c.key !== key) {
                c = { key, text: searchText(`${m.name ?? ''} ${m.mes ?? ''} ${m.extra?.display_text ?? ''}`) };
                cache.set(n, c);
            }
            if (!searchHit(c.text, sq)) continue;
        }
        out.push(n);
    }
    if (view.order !== 'asc') out.reverse();
    return out;
}

function card(chat, n, opts, shooting) {
    const m = chat[n];
    const hidden = m.is_system === true;
    const who = m.is_user ? '유저' : '캐릭터';
    const pre = plain(m, opts).slice(0, 220) || '(빈 메시지)';
    return `<div class="mst-fm-card${m.is_user ? ' is-user' : ''}${hidden ? ' is-hidden' : ''}" data-floor="${n}" role="button" tabindex="0">
        <div class="mst-fm-tags">
            <span class="mst-fm-num">#${n}</span>
            <span class="mst-fm-who" title="${who}">${esc(m.name || who)}</span>
            ${hidden ? '<i class="fa-solid fa-ghost mst-fm-ghost" title="숨긴 층 (AI에게 안 보내요)"></i>' : ''}
            <span class="mst-fm-acts">
                <button type="button" class="mst-fm-act" data-act="shot" title="스크린샷" ${shooting !== null ? 'disabled' : ''}><i class="fa-solid ${shooting === n ? 'fa-spinner fa-spin' : 'fa-camera'}"></i></button>
                <button type="button" class="mst-fm-act" data-act="hide" title="${hidden ? '다시 보이기' : '숨기기 (AI에게 안 보내요)'}"><i class="fa-solid ${hidden ? 'fa-eye-slash' : 'fa-eye'}"></i></button>
                <button type="button" class="mst-fm-act" data-act="cut" title="이 층부터 끝까지 지우기"><i class="fa-solid fa-trash-can"></i></button>
            </span>
        </div>
        <div class="mst-fm-pre">${esc(pre)}</div>
    </div>`;
}

const FILTERS = [['all', '전부'], ['char', '캐릭터'], ['user', '유저'], ['hidden', '숨김']];

export function listHtml({ chat, view, opts, list, shown, shooting, hasChat }) {
    const head = `<div class="mst-fm-tools">
        <div class="mst-fm-chips">${FILTERS.map(([k, l]) => `<button type="button" class="mst-fm-chip${view.filter === k ? ' on' : ''}" data-filter="${k}">${l}</button>`).join('')}</div>
        <button type="button" class="mst-fm-order" data-act="order" title="차례 바꾸기"><i class="fa-solid ${view.order === 'asc' ? 'fa-arrow-up-1-9' : 'fa-arrow-down-9-1'}"></i><span>${view.order === 'asc' ? '처음부터' : '최근부터'}</span></button>
    </div>
    <div class="mst-fm-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-field="query" placeholder="층 번호나 낱말로 찾기 (초성도 돼요)" value="${esc(view.query)}" autocomplete="off"></div>`;
    if (!hasChat) return `${head}<p class="mst-fm-hint">먼저 채팅을 열어 주세요.</p>`;
    let body;
    if (!chat.length) body = '<p class="mst-fm-hint">이 채팅에는 아직 메시지가 없어요.</p>';
    else if (!list.length) body = `<p class="mst-fm-hint">${view.query ? '찾는 층이 없어요.' : '이 거르기에 맞는 층이 없어요.'}</p>`;
    else {
        body = list.slice(0, shown).map((n) => card(chat, n, opts, shooting)).join('');
        if (list.length > shown) body += `<button type="button" class="mst-fm-more" data-act="more">더 보기 (${list.length - shown}개 남음)</button>`;
    }
    return `${head}<div class="mst-fm-count">${list.length}개 층</div><div class="mst-fm-cards">${body}</div>`;
}

export { PAGE };
