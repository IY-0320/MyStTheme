// "음악 재생" look: a player card. The cover is the person, ⏪ ⏩ change the person, the inner thought is the
// lyrics and the other items are the list below. Loaded only when this look is chosen.
import { esc, shown, trButton, retrButton, againBtn, editBtn, weatherIcon } from './card.js';

const SKIP = 'M14 1v18L1 10zM27 1v18L14 10z';
const NEXT = 'M1 1v18l13-9zM14 1v18l13-9z';

/** The icon stays on the line of the last word. */
function withIcon(text, icon) {
    if (!icon) return esc(text);
    const cut = text.lastIndexOf(' ') + 1;
    return `${esc(text.slice(0, cut))}<span class="nb">${esc(text.slice(cut))} ${icon}</span>`;
}

export function music(view) {
    const { state, items, weatherOn, folded, error, cover, img } = view;
    const status = shown(view);
    const values = status?.values || {};
    const working = state === 'busy' || state === 'translating';
    const wait = state === 'busy' && !status;
    const val = (it) => (wait ? '…' : values[it.label] || '-');
    const rows = items.filter((it) => it.kind !== 'thought');
    const thoughts = items.filter((it) => it.kind === 'thought');
    // the first item sits under the name when it is short (a date), otherwise it stays in the list
    const lead = rows.length && val(rows[0]).length <= 34 ? rows.shift() : null;

    const n = view.status?.persons?.length || 0;
    const sel = Math.max(0, Math.min(view.sel || 0, n - 1));
    const skip = (d, path, label) => `<button type="button" data-sb="person" data-i="${n ? (sel + d + n) % n : 0}" aria-label="${label}"${n > 1 ? '' : ' disabled'}><svg viewBox="0 0 28 20" aria-hidden="true"><path d="${path}"/></svg></button>`;
    const word = state === 'busy' ? 'LOADING' : state === 'translating' ? 'TRANSLATING' : 'SYNC';
    const play = folded ? 'M2 0v20l13-10z' : 'M1 0h5v20H1zM10 0h5v20h-5z';
    const icon = weatherOn && status?.weatherKey ? weatherIcon(status.weatherKey) : '';

    return `<div class="c${cover ? '' : ' nocover'}${folded ? ' folded' : ''}${working ? ' busy' : ''}">
        <div class="top">
            ${cover ? `<img class="cov" src="${esc(cover)}" alt="">` : ''}<img class="lp" src="${esc(img('lp.webp'))}" alt="">
            <button type="button" class="meta" data-sb="fold" aria-expanded="${!folded}"><small>NOW PLAYING${n > 1 ? ` ${sel + 1}/${n}` : ''}</small><b>${esc(status?.person || '…')}</b>${lead || icon ? `<span>${withIcon(lead ? val(lead) : '', icon)}</span>` : ''}</button>
        </div>
        <div class="pr" aria-hidden="true"><i></i></div>
        ${state === 'error' ? `<div class="err">${esc(error || '다시 해 주세요')}</div>` : `<div class="tm"><span>${word}</span><span>${working ? '' : '100%'}</span></div>`}
        <div class="ct">${skip(-1, SKIP, '앞 사람')}<button type="button" data-sb="fold" data-win="1" aria-label="${folded ? '펴기' : '접기'}"><svg viewBox="0 0 16 20" aria-hidden="true"><path d="${play}"/></svg></button>${skip(1, NEXT, '다음 사람')}</div>
        ${thoughts.map((it) => `<div class="ly"><div class="h"><svg viewBox="0 0 12 14" aria-hidden="true"><path d="M0 0v14l12-7z"/></svg><img src="${esc(img('wave.webp'))}" alt=""><span>${esc(it.label)}</span></div><p>${esc(val(it))}</p></div>`).join('')}
        ${rows.length ? `<div class="ls">${rows.map((it) => `<div class="r"><b>${esc(it.label)}</b><span>${esc(val(it))}</span></div>`).join('')}</div>` : ''}
        <div class="foot"><img class="cat" src="${esc(img('cat.webp'))}" alt="">${working ? '' : `<div class="tools">${trButton(view)}${retrButton(view)}${againBtn}${status ? editBtn : ''}</div>`}</div>
    </div>`;
}
