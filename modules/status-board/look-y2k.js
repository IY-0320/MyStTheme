// "Y2K 창" look: old desktop windows. The browser tabs are the people, status.txt holds the items and the
// inner thought is a pop-up with the picture of the person's mood (moods.js). Loaded only when chosen.
import { esc, shown, trButton, retrButton, againBtn, editBtn, weatherIcon } from './card.js';
import { CELLS, moodOf } from './moods.js';

const deco = (list) => `<span class="bs" aria-hidden="true">${list.map((x) => `<i class="b">${x}</i>`).join('')}</span>`;

export function y2k(view) {
    const { state, items, weatherOn, folded, error, img } = view;
    const status = shown(view);
    const values = status?.values || {};
    const working = state === 'busy' || state === 'translating';
    const wait = state === 'busy' && !status;
    const val = (it) => esc(wait ? '…' : values[it.label] || '-');
    const rows = items.filter((it) => it.kind !== 'thought');
    const thoughts = items.filter((it) => it.kind === 'thought');

    const persons = view.status?.persons || [];
    const n = persons.length;
    const sel = Math.max(0, Math.min(view.sel || 0, n - 1));
    const go = (d, sign, label) => `<button type="button" class="b" data-sb="person" data-i="${n ? (sel + d + n) % n : 0}" aria-label="${label}"${n > 1 ? '' : ' disabled'}><svg viewBox="0 0 5 9" aria-hidden="true" shape-rendering="crispEdges"><path d="${sign}"/></svg></button>`;
    const tabs = n
        ? persons.map((p, k) => `<button type="button" role="tab" class="tab${k === sel ? ' on' : ''}" data-sb="person" data-i="${k}" aria-selected="${k === sel}">${esc(p.name || '?')}</button>`).join('')
        : '<span class="tab on">…</span>';
    const url = state === 'busy' ? 'loading' : state === 'translating' ? 'translating' : `https://${status?.person || ''}.status`;

    const cell = (name, size, cls) => {
        const k = CELLS.indexOf(name);
        return k < 0 ? '' : `<i class="px ${cls}" style="background-image:url('${esc(img('mood.webp'))}');background-size:auto ${size}px;background-position:${-k * size}px 0"></i>`;
    };
    // a status made with another look has no mood: a calm face without the word
    const word = persons[sel]?.mood || '';
    const mood = moodOf(word) || moodOf('무덤덤');
    const bigs = mood.big.split(' ');
    const big = bigs[(Number(status?.at) || 0) % bigs.length];
    const mind = thoughts.map((it, k) => `<div class="err">
            <div class="win g2"><div class="bar"></div></div><div class="win g1"><div class="bar"></div></div>
            <div class="win"><div class="bar"><b>${esc(it.label)}</b>${deco(['x'])}</div>
                <div class="in mb${k ? ' plain' : ''}">${k ? '' : cell(big, 88, 'big')}<div>${!k && word && !wait ? `<span class="l">${esc(word)}</span>` : ''}<p>${val(it)}</p></div></div>
            </div>${k || !word || wait ? '' : cell(mood.small, 40, 'sm')}
        </div>`).join('');

    return `<div class="c${folded ? ' folded' : ''}${working ? ' busy' : ''}"><div class="d">
        <div class="lace" aria-hidden="true"><img src="${esc(img('y2k-lace.webp'))}" alt=""></div>
        <div class="win web"><div class="bar tabs"><div class="tl" role="tablist">${tabs}</div><button type="button" class="b fold" data-sb="fold" data-win="1" aria-label="${folded ? '펴기' : '접기'}">${folded ? '□' : '_'}</button></div>
            <div class="url">${go(-1, 'M4 0h1v9H4zM3 1h1v7H3zM2 2h1v5H2zM1 3h1v3H1zM0 4h1v1H0z', '앞 사람')}${go(1, 'M0 0h1v9H0zM1 1h1v7H1zM2 2h1v5H2zM3 3h1v3H3zM4 4h1v1H4z', '다음 사람')}<span>${esc(url)}${working ? '<i class="dots"></i>' : ''}</span></div>
            <div class="pic"><img src="${esc(img('y2k-city.webp'))}" alt="">${weatherOn && status?.weatherKey ? weatherIcon(status.weatherKey) : ''}</div>
        </div>
        ${state === 'error' ? `<div class="win fail"><div class="bar"><b>Error</b>${deco(['x'])}</div><div class="in one">${esc(error || '다시 해 주세요')}</div></div>` : ''}
        ${rows.length ? `<div class="win txt"><div class="bar"><b>status.txt</b>${deco(['_', '□', 'x'])}</div><div class="in">${rows.map((it) => `<span class="l">${esc(it.label)}</span><span class="v">${val(it)}</span>`).join('')}</div><img class="s fly" src="${esc(img('y2k-fly.webp'))}" alt=""></div>` : ''}
        ${mind}
        <div class="task"><img src="${esc(img('y2k-heart.webp'))}" alt="">${working ? '<span class="ld"><i></i></span>' : `${trButton(view)}${retrButton(view)}${againBtn}${status ? editBtn : ''}`}</div>
        </div>
        <img class="s bow" src="${esc(img('y2k-bow.webp'))}" alt=""><img class="s spark" src="${esc(img('y2k-spark.webp'))}" alt="">
    </div>`;
}
