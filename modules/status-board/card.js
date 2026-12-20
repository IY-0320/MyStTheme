// Status board card: draws one status into a host element's shadow root.
//
// Two looks: the built-in "G1" card (card.css), or the user's own HTML + CSS template, where
// {{항목 이름}} is replaced by that item's value, {{날씨}} by the weather icon and {{날씨말}} by the
// weather word. Values are always escaped; the template goes through DOMPurify (no scripts, no
// event attributes), and it is drawn in the shadow root so its CSS stays inside the card.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// 16x16 pixel icons, drawn with currentColor
const PX = {
    sun: 'M7 1h2v2H7zM7 13h2v2H7zM1 7h2v2H1zM13 7h2v2h-2zM3 3h2v2H3zM11 3h2v2h-2zM3 11h2v2H3zM11 11h2v2h-2zM6 5h4v1h1v4h-1v1H6v-1H5V6h1z',
    cloud: 'M6 4h4v1h1v1h2v1h1v4h-1v1H3v-1H2V8h1V7h1V5h2z',
    rain: 'M6 2h4v1h1v1h2v1h1v3h-1v1H3V8H2V6h1V5h1V3h2zM4 11h1v2H4zM8 11h1v2H8zM12 11h1v2h-1zM6 13h1v2H6zM10 13h1v2h-1z',
    snow: 'M7 1h2v14H7zM1 7h14v2H1zM3 3h2v2H3zM11 3h2v2h-2zM3 11h2v2H3zM11 11h2v2h-2z',
    storm: 'M6 2h4v1h1v1h2v1h1v3h-1v1H3V8H2V6h1V5h1V3h2zM8 9h2l-1 2h2l-4 4 1-3H6z',
    fog: 'M2 4h12v2H2zM4 7h10v2H4zM2 10h12v2H2zM5 13h8v1H5z',
    night: 'M6 2h4v1H8v1H7v2H6v4h1v2h1v1h2v1H6v-1H4v-1H3V9H2V6h1V4h1V3h2z',
};
export const weatherIcon = (key) => (PX[key]
    ? `<span class="w" role="img" aria-label="${esc(key)}"><svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="${PX[key]}"/></svg></span>`
    : '');

let fontAdded = false;
/** The pixel font is declared on the page once (a font face inside a shadow root is not used). */
export function addFont(url) {
    if (fontAdded) return;
    fontAdded = true;
    const el = document.createElement('style');
    el.dataset.mstModule = 'status-board';
    el.textContent = `@font-face{font-family:"MST Galmuri";src:url("${url}") format("woff2");font-display:swap;}`;
    document.head.appendChild(el);
}

function g1(view) {
    const { state, status, items, weatherOn, folded, error } = view;
    const rows = items.filter((it) => it.kind !== 'thought');
    const thoughts = items.filter((it) => it.kind === 'thought');
    const values = status?.values || {};
    const wait = state === 'busy' && !status;
    const title = state === 'busy'
        ? '<span>C:\\꿈&gt; 상태 불러오는 중<span class="dots"></span></span>'
        : state === 'error'
            ? `<span class="err">C:\\꿈&gt; 연결 끊김 — ${esc(error || '다시 해 주세요')}</span>`
            : '<span>C:\\꿈&gt; <span class="ok">상태 확인 완료</span></span>';
    const rowHtml = rows.map((it, i) => {
        const v = wait ? '…' : esc(values[it.label] || '-');
        const icon = i === 0 && weatherOn && status?.weatherKey ? weatherIcon(status.weatherKey) : '';
        return `<span class="chk">✓</span><span class="lab">${esc(it.label)}</span><span class="val"><span>${v}</span>${icon}</span>`;
    }).join('');
    const mind = thoughts.map((it) => `<div class="mind"><div class="lab2">${esc(it.label)}</div><div class="txt">${wait ? '…' : esc(values[it.label] || '-')}<span class="cursor"></span></div></div>`).join('');
    const tools = state === 'busy' ? '' : `<div class="tools"><button type="button" data-sb="again" aria-label="다시 만들기">↻ 다시</button>${status ? '<button type="button" data-sb="edit" aria-label="고치기">✎ 고치기</button>' : ''}</div>`;
    return `<div class="bag${folded ? ' folded' : ''}${state === 'busy' ? ' busy' : ''}${wait ? ' wait' : ''}">
        <span class="seal-b"></span>
        <span class="tear" aria-hidden="true">뜯는 곳 - - - -</span>
        <div class="scr">
            <span class="sticker" aria-hidden="true"></span>
            <button type="button" class="title" data-sb="fold" aria-expanded="${folded ? 'false' : 'true'}">${title}</button>
            <div class="rows">${rowHtml}</div>
            ${mind ? `<div class="line"></div>${mind}` : ''}
            <div class="bar" aria-hidden="true"><span>꿈 연결</span><span class="track"><span class="fill" style="display:block"></span></span><span>${state === 'busy' ? '..%' : '100%'}</span></div>
        </div>
        ${tools}
    </div>`;
}

function custom(view) {
    const { template, status, items, state, error } = view;
    const values = status?.values || {};
    let html = String(template.html || '');
    html = html.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (all, key) => {
        if (key === '날씨') return weatherIcon(status?.weatherKey);
        if (key === '날씨말') return esc(status?.weather || '');
        if (items.some((it) => it.label === key)) return esc(state === 'busy' && !status ? '…' : values[key] || '');
        return '';
    });
    const purify = globalThis.DOMPurify;
    html = purify ? purify.sanitize(html, { FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'], FORBID_ATTR: ['srcdoc'] }) : esc(html);
    const tools = state === 'busy' ? '<div class="sb-tools">불러오는 중…</div>' : `<div class="sb-tools">${state === 'error' ? `<span>${esc(error || '실패')}</span>` : ''}<button type="button" data-sb="again">↻ 다시</button>${status ? '<button type="button" data-sb="edit">✎ 고치기</button>' : ''}</div>`;
    return `${html}${tools}`;
}

const CUSTOM_BASE = ':host{all:initial;display:block}.sb-tools{display:flex;gap:4px;justify-content:flex-end;margin-top:4px;font:11px/1.4 sans-serif;color:#777}.sb-tools button{font:inherit;padding:2px 8px;border-radius:10px;border:1px solid #aaa;background:#fff;cursor:pointer}';

/** Draw into host. view = { state: 'done'|'busy'|'error', status, items, weatherOn, folded, error, template, cssText, balloon } */
export function draw(host, view) {
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    const useCustom = view.template?.mode === 'custom' && String(view.template.html || '').trim();
    const css = useCustom ? `${CUSTOM_BASE}\n${view.template.css || ''}` : view.cssText;
    const body = useCustom ? custom(view) : g1(view);
    let style = root.querySelector('style');
    if (!style || style.textContent !== css) {
        root.innerHTML = '';
        style = document.createElement('style');
        style.textContent = css;
        root.appendChild(style);
    }
    let box = root.querySelector('.sb-root');
    if (!box) {
        box = document.createElement('div');
        box.className = 'sb-root';
        root.appendChild(box);
    }
    if (view.balloon) host.style.setProperty('--sb-balloon', `url("${view.balloon}")`);
    if (box.mstHtml !== body) {
        box.innerHTML = body;
        box.mstHtml = body;
    }
}
