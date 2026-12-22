// Status board card: draws one status into a host element's shadow root.
//
// Looks: the built-in "G1" card (card.css), others that are loaded when chosen (view.look = { css, html }:
// look-music.js), or the user's own HTML + CSS template, where
// {{항목 이름}} is replaced by that item's value, {{날씨}} by the weather icon and {{날씨말}} by the
// weather word. Values are always escaped; the template goes through DOMPurify (no scripts, no
// event attributes), and it is drawn in the shadow root so its CSS stays inside the card.

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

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
// 16x16 pixel icons for the button row (same pixel look as the weather icons)
const TOOL = {
    globe: 'M5 1h6v1H5zM3 2h2v1H3zM11 2h2v1h-2zM2 3h1v2H2zM13 3h1v2h-1zM1 5h1v6H1zM14 5h1v6h-1zM2 11h1v2H2zM13 11h1v2h-1zM3 13h2v1H3zM11 13h2v1h-2zM5 14h6v1H5zM7 2h2v12H7zM2 7h12v2H2zM3 4h10v1H3zM3 11h10v1H3z',
    again: 'M5 2h5v2H5zM3 4h2v2H3zM2 6h2v4H2zM3 10h2v2H3zM5 12h6v2H5zM11 10h2v2h-2zM12 8h2v2h-2zM10 1h2v1h1v1h1v1h1v1h-3v2h-2z',
    retr: 'M2 4h10v2H2zM9 2h2v2H9zM9 6h2v2H9zM12 4h2v2h-2zM4 11h10v2H4zM5 9h2v2H5zM5 13h2v2H5zM2 11h2v2H2z',
    edit: 'M11 1h2v1h1v1h1v2h-1v1h-1V5h-1V4h-1V3h-1V2h1zM9 4h2v1h1v2h-1v1h-1v1H9v1H8v1H7v1H6v1H5v-1H4v-2h1V9h1V8h1V7h1V6h1zM2 12h2v1h1v1H2zM1 14h2v1H1z',
};
const toolIcon = (key) => `<svg class="ti" viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="${TOOL[key]}"/></svg>`;

export const weatherIcon = (key) => (PX[key]
    ? `<span class="w" role="img" aria-label="${esc(key)}"><svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="${PX[key]}"/></svg></span>`
    : '');

let fontAdded = false;
/** The pixel font is declared on the page once (a font face inside a shadow root is not used). */
export function addFont(url, jaUrl) {
    if (fontAdded) return;
    fontAdded = true;
    const el = document.createElement('style');
    el.dataset.mstModule = 'status-board';
    // Japanese glyphs are a second file the browser fetches only when such characters are shown
    el.textContent = `@font-face{font-family:"MST Galmuri";src:url("${url}") format("woff2");font-display:swap;}`
        + (jaUrl ? `@font-face{font-family:"MST Galmuri";src:url("${jaUrl}") format("woff2");font-display:swap;unicode-range:U+3040-30FF,U+31F0-31FF,U+4E00-9FFF,U+FF00-FFEF;}` : '');
    document.head.appendChild(el);
}

/**
 * The status as shown: the chosen person's values, from the translation when that is the view.
 * Returns { ...status, values, person } or null.
 */
export function shown(view) {
    const st0 = view.status;
    if (!st0?.persons?.length) return null;
    const i = Math.max(0, Math.min(view.sel || 0, st0.persons.length - 1));
    const src = view.showTr && st0.tr?.persons?.[i] ? st0.tr.persons[i] : st0.persons[i];
    return { ...st0, values: src.values || {}, person: st0.persons[i].name || '' };
}

/** Name tabs when the status has several people. */
function tabs(view, cls) {
    const persons = view.status?.persons || [];
    if (persons.length < 2) return '';
    const i = Math.max(0, Math.min(view.sel || 0, persons.length - 1));
    return `<div class="${cls}" role="tablist">${persons.map((p, k) => `<button type="button" role="tab" data-sb="person" data-i="${k}" aria-selected="${k === i}"${k === i ? ' class="on"' : ''}>${esc(p.name || '?')}</button>`).join('')}</div>`;
}

/** Translate again: only while the translation is shown. */
export function retrButton(view) {
    return view.showTr && view.status?.tr ? `<button type="button" data-sb="retr" aria-label="번역 다시 하기">${toolIcon('retr')}<span>재번역</span></button>` : '';
}

/** Translate / original button: shown when a translation exists or can be made. */
export function trButton(view) {
    if (!view.status || !view.canTr) return '';
    return view.showTr && view.status.tr
        ? `<button type="button" data-sb="tr" aria-label="원문 보기">${toolIcon('globe')}<span>원문</span></button>`
        : `<button type="button" data-sb="tr" aria-label="번역 보기">${toolIcon('globe')}<span>번역</span></button>`;
}

export const againBtn = `<button type="button" data-sb="again" aria-label="다시 만들기">${toolIcon('again')}<span>다시</span></button>`;
export const editBtn = `<button type="button" data-sb="edit" aria-label="고치기">${toolIcon('edit')}<span>고치기</span></button>`;

function g1(view) {
    const { state, items, weatherOn, folded, error } = view;
    const status = shown(view);
    const rows = items.filter((it) => it.kind !== 'thought');
    const thoughts = items.filter((it) => it.kind === 'thought');
    const values = status?.values || {};
    const wait = state === 'busy' && !status;
    const title = state === 'busy'
        ? '<span>C:\\STATUS&gt; LOADING<span class="dots"></span></span>'
        : state === 'translating'
            ? '<span>C:\\STATUS&gt; TRANSLATING<span class="dots"></span></span>'
            : state === 'error'
                ? `<span class="err">C:\\STATUS&gt; ERROR — ${esc(error || '다시 해 주세요')}</span>`
                : '<span>C:\\STATUS&gt; <span class="ok">LOAD OK</span></span>';
    const rowHtml = rows.map((it, i) => {
        const v = wait ? '…' : esc(values[it.label] || '-');
        const icon = i === 0 && weatherOn && status?.weatherKey ? weatherIcon(status.weatherKey) : '';
        return `<span class="chk">✓</span><span class="lab">${esc(it.label)}</span><span class="val"><span>${v}</span>${icon}</span>`;
    }).join('');
    const mind = thoughts.map((it) => `<div class="mind"><div class="lab2">${esc(it.label)}</div><div class="txt">${wait ? '…' : esc(values[it.label] || '-')}<span class="cursor"></span></div></div>`).join('');
    const tools = state === 'busy' || state === 'translating' ? '' : `<div class="tools">${trButton(view)}${retrButton(view)}${againBtn}${status ? editBtn : ''}</div>`;
    return `<div class="bag${folded ? ' folded' : ''}${state === 'busy' || state === 'translating' ? ' busy' : ''}${wait ? ' wait' : ''}">
        <span class="seal-b"></span>
        <span class="tear" aria-hidden="true">뜯는 곳 - - - -</span>
        <div class="scr">
            <button type="button" class="title" data-sb="fold" aria-expanded="${folded ? 'false' : 'true'}">${title}</button>
            ${tabs(view, 'tabs')}
            <div class="rows">${rowHtml}</div>
            ${mind ? `<div class="line"></div>${mind}` : ''}
            <div class="bar" aria-hidden="true"><span>SYNC</span><span class="track"><span class="fill" style="display:block"></span></span><span>${state === 'busy' || state === 'translating' ? '..%' : '100%'}</span></div>
        </div>
        ${tools}
    </div>`;
}

function custom(view) {
    const { template, items, state, error } = view;
    const status = shown(view);
    const values = status?.values || {};
    let html = String(template.html || '');
    html = html.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (all, key) => {
        if (key === '날씨') return weatherIcon(status?.weatherKey);
        if (key === '날씨말') return esc(status?.weather || '');
        if (key === '이름') return esc(status?.person || '');
        if (items.some((it) => it.label === key)) return esc(state === 'busy' && !status ? '…' : values[key] || '');
        return '';
    });
    const purify = globalThis.DOMPurify;
    html = purify ? purify.sanitize(html, { FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'], FORBID_ATTR: ['srcdoc'] }) : esc(html);
    const tools = state === 'busy' || state === 'translating' ? `<div class="sb-tools">${state === 'busy' ? '불러오는 중…' : '번역하는 중…'}</div>` : `<div class="sb-tools">${state === 'error' ? `<span>${esc(error || '실패')}</span>` : ''}${trButton(view)}${retrButton(view)}${againBtn}${status ? editBtn : ''}</div>`;
    return `${tabs(view, 'sb-tabs')}${html}${tools}`;
}

const CUSTOM_BASE = ':host{all:initial;display:block}.sb-tabs{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:4px;font:12px/1.4 sans-serif}.sb-tabs button{font:inherit;padding:2px 10px;border-radius:10px;border:1px solid #aaa;background:#fff;cursor:pointer}.sb-tabs button.on{background:#333;color:#fff}.sb-tools{display:flex;gap:4px;justify-content:flex-end;margin-top:4px;font:11px/1.4 sans-serif;color:#777}.sb-tools button{font:inherit;padding:2px 8px;border-radius:10px;border:1px solid #aaa;background:#fff;cursor:pointer;display:inline-flex;align-items:center;gap:4px}.sb-tools .ti{width:12px;height:12px}';

/** A small working template to start from, with every item the user has. */
export function exampleTemplate(items) {
    const rows = items.filter((it) => it.kind !== 'thought').map((it) => `  <p><b>${esc(it.label)}</b><span>{{${it.label}}}</span></p>`);
    const minds = items.filter((it) => it.kind === 'thought').map((it) => `  <blockquote>{{${it.label}}}</blockquote>`);
    return {
        html: ['<div class="card">', '  <h4>{{이름}} {{날씨}}</h4>', ...rows, ...minds, '</div>'].join('\n'),
        css: `.card {
  padding: 14px 16px;
  border-radius: 14px;
  background: #fffaf3;
  color: #4a4350;
  font: 13px/1.6 sans-serif;
}
h4 { margin: 0 0 8px; font-size: 15px; }
h4 svg { width: 16px; height: 16px; vertical-align: -2px; color: #e9a23b; }
p { display: flex; gap: 10px; margin: 4px 0; }
p b { flex: 0 0 58px; color: #b08a9c; }
blockquote {
  margin: 10px 0 0;
  padding: 8px 12px;
  border-left: 3px solid #f0b7c8;
  background: #fdeef3;
}`,
    };
}

/** Draw into host. view = { state: 'done'|'busy'|'translating'|'error', status, showTr, canTr, items, weatherOn, folded, error, template, cssText } */
export function draw(host, view) {
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    const useCustom = view.template?.mode === 'custom' && String(view.template.html || '').trim();
    const css = useCustom ? `${CUSTOM_BASE}\n${view.template.css || ''}` : view.look?.css || view.cssText;
    const body = useCustom ? custom(view) : view.look ? view.look.html(view) : g1(view);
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
    if (box.mstHtml !== body) {
        box.innerHTML = body;
        box.mstHtml = body;
    }
}
