// The new sky corridor: the pages of MST's settings that hold more than one choice (settings.js opens them).
//   put   which buttons stand in the input's icon row, and their order (option skyPut, inputrow.js)
//   menu  which pills stand in the menu beside "send", and their order (option skyMenu, menu.js)
//   date  how the day and the time under a message are written (options skyDate and skyClock, stamp.js)
//   ink   the colours of the chat's words and bubbles, for day and for night (option skyInk)
// Each page draws itself into `page` and saves at once; the chat under the window follows.

import { notifyOptionChange } from '../../../core/loader.js';
import { collectTools } from '../tools.js';
import { OURS, PLACES, PUT_V, foreignIcons, keyOf, orderedByOthers, readPut } from './inputrow.js';
import { OWN, SAME, readPills } from './menu.js';
import { PALETTES } from './palettes.js';
import { icon } from './icons.js';
import { esc } from './shell.js';
import { clockWords, dayWords } from './stamp.js';
import { TOOL_ICONS } from './tool-icons.js';

function save(ctx, key, value) {
    ctx.setOption(key, value);
    notifyOptionChange(ctx.id, key);
}

/* ---------- lists of buttons: the input's row, the menu ---------- */

const GROUPS = [['go', '화면'], ['reply', '이 답'], ['chat', '이 대화'], ['wand', '마법봉'], ['settings', '설정 창']];

const put = {
    option: 'skyPut',
    title: '입력칸 버튼',
    note: '입력칸 아랫줄에 꺼내 둘 버튼과 순서를 골라요. 바로 바뀌어요.',
    many: [6, '지금은 많아서 두 줄이 될 수 있어요.'],
    read: readPut,
    foreign: foreignIcons,
    // key -> [name, icon]; saved as a word
    plain: Object.fromEntries(Object.entries(OURS).map(([k, [name, , line]]) => [k, [name, line]])),
    places: PLACES,
    same: { 'st:option_continue': 'more' },
};
const pills = {
    option: 'skyMenu',
    title: '메뉴 버튼',
    note: '보내기 옆 동그란 버튼을 누르면 나오는 메뉴예요. 넣을 것과 순서를 골라요. 바로 바뀌어요.',
    many: [9, '지금은 많아서 메뉴를 위아래로 밀어야 다 보일 수 있어요.'],
    read: (options) => ({ ...readPills(options), off: [] }),
    foreign: () => [],
    plain: OWN,
    places: {},
    same: SAME,
};

function drawPut(ctx, page, kind) {
    let words = '';
    const face = (key, fa) => {
        const line = kind.plain[key]?.[1] ?? kind.places[key]?.[1] ?? TOOL_ICONS[key];
        if (key === 'st') return '<i class="fa-solid fa-bars"></i>';
        if (key === 'wand') return '<i class="fa-solid fa-magic-wand-sparkles"></i>';
        return line ? icon(line, 20) : `<i class="${esc(fa || 'fa-solid fa-cube')}"></i>`;
    };
    const nameOf = (it) => kind.plain[keyOf(it)]?.[0] ?? kind.places[keyOf(it)]?.[0] ?? it.label ?? keyOf(it);

    /** Everything that can still be put out: [{ key, label, fa, group }] */
    function rest(list) {
        const used = new Set(list.map(keyOf));
        const all = [
            ...Object.keys(kind.plain).map((key) => ({ key, label: kind.plain[key][0], group: 'go', plain: true })),
            ...Object.keys(kind.places).map((key) => ({ key, label: kind.places[key][0], group: 'go' })),
            ...collectTools(ctx.st(), { all: true }).map((it) => ({ key: it.key, label: it.label, fa: it.icon, group: it.group })),
        ];
        return all.filter((it) => !used.has(it.key) && !Object.hasOwn(kind.same, it.key));
    }

    function more(list) {
        const q = words.trim().toLowerCase();
        const items = rest(list).filter((it) => !q || it.label.toLowerCase().includes(q));
        return GROUPS.map(([g, name]) => {
            const mine = items.filter((it) => it.group === g);
            return mine.length ? `<h4>${name}</h4>${mine.map((it) => `<button type="button" class="mst-sk-putadd" data-add="${esc(it.key)}">${face(it.key, it.fa)}<span>${esc(it.label)}</span>${icon('plus', 18)}</button>`).join('')}` : '';
        }).join('') || '<p>찾는 이름의 기능이 없어요.</p>';
    }

    function draw() {
        const { list, off } = kind.read(ctx.options);
        const others = kind.foreign();
        const count = list.length + others.filter((o) => !off.includes(o.key)).length;
        page.innerHTML = `<h3>${kind.title}</h3><p>${kind.note}${count > kind.many[0] ? ` <b>${kind.many[1]}</b>` : ''}${kind === put && orderedByOthers() ? ' <b>지금은 입력창을 배치하는 다른 확장이 순서를 정하고 있어서, 순서는 그 확장에서 바꿔 주세요.</b>' : ''}</p>
            <div class="mst-sk-putlist">${list.map((it, i) => `<div>${face(keyOf(it), it.fa)}<span>${esc(nameOf(it))}</span>
                <button type="button" data-up="${i}" aria-label="앞으로" ${i ? '' : 'disabled'}>${icon('up', 19)}</button><button type="button" data-down="${i}" aria-label="뒤로" ${i < list.length - 1 ? '' : 'disabled'}>${icon('down', 19)}</button><button type="button" data-out="${i}" aria-label="빼기">${icon('x', 18)}</button></div>`).join('') || '<p>꺼내 둔 버튼이 없어요.</p>'}</div>
            ${others.length ? `<h4>다른 확장이 넣은 버튼</h4>${others.map((o) => `<button type="button" class="mst-sk-row" role="switch" aria-checked="${!off.includes(o.key)}" data-ext="${esc(o.key)}"><span>${esc(o.label)}</span><i class="mst-sk-sw"></i></button>`).join('')}` : ''}
            <h3 class="mst-sk-small">더 넣기</h3>
            <label class="mst-sk-find">${icon('find', 19)}<input type="search" placeholder="기능 이름으로 찾기" aria-label="기능 이름으로 찾기" autocomplete="off" value="${esc(words)}"></label>
            <div class="mst-sk-putmore">${more(list)}</div>
            <button type="button" class="mst-sk-link" data-reset>처음대로 되돌리기</button>`;
    }
    draw();

    page.addEventListener('input', onInput);
    page.addEventListener('click', onClick);
    function onInput(e) {
        if (!e.target.matches('.mst-sk-find input')) return;
        words = e.target.value;
        page.querySelector('.mst-sk-putmore').innerHTML = more(kind.read(ctx.options).list);
    }
    function onClick(e) {
        const b = e.target.closest('button');
        if (!b) return;
        const { list, off } = kind.read(ctx.options);
        const { up, down, out, add, ext, reset } = b.dataset;
        // ≡ has a switch of its own: taking it out or putting it in here is the same as pressing that
        const st = kind === put && (add === 'st' || (out !== undefined && list[out] === 'st') || (reset !== undefined && list.includes('st')));
        if (reset !== undefined) save(ctx, kind.option, null);
        else {
            if (up !== undefined) list.splice(up - 1, 0, ...list.splice(up, 1));
            else if (down !== undefined) list.splice(Number(down) + 1, 0, ...list.splice(down, 1));
            else if (out !== undefined) list.splice(out, 1);
            else if (add !== undefined) {
                const it = rest(list).find((x) => x.key === add);
                if (!it) return;
                list.push(it.plain ? it.key : { key: it.key, label: it.label, ...(it.fa ? { fa: it.fa } : {}) });
            } else if (ext !== undefined) {
                if (off.includes(ext)) off.splice(off.indexOf(ext), 1); else off.push(ext);
            } else return;
            save(ctx, kind.option, kind === put ? { list, off, v: PUT_V } : { list });
        }
        if (st) save(ctx, 'skyStMenu', add === 'st');
        draw();
    }
    return () => { page.removeEventListener('input', onInput); page.removeEventListener('click', onClick); };
}

/* ---------- the chat's colours ---------- */

const INKS = [['ink', '본문'], ['dlg', '대사'], ['th', '생각'], ['quo', '인용']];
const BOXES = [['bot', '상대 말풍선'], ['me', '내 말풍선']];

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (hex) => {
    const [r, g, b] = channels(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, t) => `#${channels(a).map((v, i) => Math.round(v * (1 - t) + channels(b)[i] * t).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

function drawInk(ctx, page) {
    let at = 'dlg';
    const time = () => (ctx.options.skyTime === 'night' ? 'night' : 'day');
    const set = () => PALETTES[ctx.options.skyColor] ?? PALETTES.dawn;
    const own = () => ctx.options.skyInk?.[time()] ?? {};
    const plain = (key) => {
        const p = set();
        const c = p[time()];
        return key === 'bot' || key === 'me' ? (time() === 'night' ? c.lo : p.paper) : c[key];
    };
    const now = (key) => (/^#[0-9a-f]{6}$/i.test(own()[key] ?? '') ? own()[key] : plain(key)).toUpperCase();

    /** Colours that read well here: the other sets' own, and a few steps of them. */
    function offers(key) {
        const t = time();
        const list = [plain(key)];
        if (key === 'bot' || key === 'me') {
            for (const p of Object.values(PALETTES)) list.push(...(t === 'night' ? [p.night.lo, p.night.hi, mix(p.night.lo, '#000000', 0.35)] : [p.paper, p.day.lo, mix(p.paper, p.accents[1], 0.25)]));
            list.push(t === 'night' ? '#15171F' : '#FFFFFF');
        } else {
            for (const p of Object.values(PALETTES)) list.push(p[t].dlg, p[t].th, p[t].quo);
            list.push(t === 'night' ? '#FFFFFF' : '#1E2028', t === 'night' ? '#FFE9A8' : '#7A4A00');
        }
        return [...new Set(list.map((x) => x.toUpperCase()))].slice(0, 12);
    }

    const ratioOf = (key) => (key === 'bot' || key === 'me' ? Math.min(...INKS.map(([k]) => contrast(now(k), now(key)))) : contrast(now(key), now('bot')));
    const verdict = (r) => (r >= 7 ? '아주 잘 보여요' : r >= 4.5 ? '잘 보여요' : r >= 3 ? '조금 흐려요' : '잘 안 보여요');

    function draw() {
        const all = [...INKS, ...BOXES];
        const r = ratioOf(at);
        page.innerHTML = `<h3>글자와 말풍선 색</h3><p>${time() === 'night' ? '지금은 <b>밤</b> 색을 고쳐요. 낮 색은 낮으로 바꾼 다음 고칠 수 있어요.' : '지금은 <b>낮</b> 색을 고쳐요. 밤 색은 밤으로 바꾼 다음 고칠 수 있어요.'}</p>
            <div class="mst-sk-inkshow"><div style="background:${now('bot')};color:${now('ink')}"><span style="color:${now('dlg')}">"왔어? 문은 열어 두고 와도 돼."</span><br>창밖으로 구름이 천천히 흘러갔다.<br><span style="color:${now('th')}">전에도 이 복도를 걸은 적이 있는데.</span><br><span style="color:${now('quo')}">조용한 게 아니라, 다들 자고 있는 거야.</span></div>
            <div class="me" style="background:${now('me')};color:${now('ink')}">여기 원래 이렇게 조용했어?</div></div>
            <div class="mst-sk-inks" role="radiogroup" aria-label="무엇의 색을 바꿀지">${all.map(([k, name]) => `<button type="button" role="radio" data-ink="${k}" aria-checked="${k === at}"><i style="background:${now(k)}"></i><span>${name}</span></button>`).join('')}</div>
            <p class="mst-sk-inkword${r < 4.5 ? ' low' : ''}">${at === 'bot' || at === 'me' ? '이 바탕에서 글자가 ' : '말풍선 위에서 '}<b>${verdict(r)}</b> <small>또렷함 ${r.toFixed(1)} (4.5가 넘으면 읽기 편해요)</small></p>
            <div class="mst-sk-swatches">${offers(at).map((x) => `<button type="button" data-hex="${x}" aria-label="${x}" aria-pressed="${x === now(at)}" style="background:${x}"></button>`).join('')}
                <label class="mst-sk-anycolor" aria-label="다른 색 고르기">${icon('plus', 20)}<input type="color" value="${now(at).toLowerCase()}"></label></div>
            <label class="mst-sk-hexrow"><span>색 번호로 넣기</span><input type="text" value="${now(at)}" maxlength="7" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text"></label>
            <button type="button" class="mst-sk-link" data-back ${own()[at] ? '' : 'disabled'}>이 색만 원래대로</button>
            <button type="button" class="mst-sk-link" data-reset ${Object.keys(own()).length ? '' : 'disabled'}>${time() === 'night' ? '밤' : '낮'} 색 모두 원래대로</button>`;
    }
    draw();

    function write(change) {
        const next = structuredClone(ctx.options.skyInk ?? {});
        next[time()] = change({ ...own() });
        save(ctx, 'skyInk', next);
        draw();
    }
    const use = (hex) => {
        if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
        write((o) => { if (hex.toUpperCase() === plain(at).toUpperCase()) delete o[at]; else o[at] = hex.toUpperCase(); return o; });
    };
    function onClick(e) {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.ink) { at = b.dataset.ink; draw(); }
        else if (b.dataset.hex) use(b.dataset.hex);
        else if (b.dataset.back !== undefined) write((o) => { delete o[at]; return o; });
        else if (b.dataset.reset !== undefined) write(() => ({}));
    }
    function onChange(e) {
        if (!e.target.matches('.mst-sk-anycolor input, .mst-sk-hexrow input')) return;
        e.stopPropagation();
        const v = e.target.value.trim();
        const hex = v.startsWith('#') ? v : `#${v}`;
        if (/^#[0-9a-f]{6}$/i.test(hex)) use(hex);
        else { toastr.info('색 번호는 #7A3D54처럼 여섯 자리로 적어 주세요.'); draw(); }
    }
    page.addEventListener('click', onClick);
    page.addEventListener('change', onChange);
    return () => { page.removeEventListener('click', onClick); page.removeEventListener('change', onChange); };
}

/** @returns {() => void} stop: call it before the page is emptied */
/* ---------- the day and the time under a message ---------- */

const DATES = [['dots', '점으로'], ['short', '짧게'], ['words', '글로'], ['near', '올해는 연도 빼기']];
const CLOCKS = [['half', '오전, 오후'], ['full', '24시간'], ['none', '안 보이기']];

function drawDate(ctx, page, choose) {
    const { chat, timestampToMoment } = ctx.st();
    const last = chat?.findLast?.((x) => x?.send_date);
    const read = last && timestampToMoment(last.send_date);
    const m = read?.isValid?.() ? read : timestampToMoment(new Date().toISOString());
    const list = (key, names, words) => `<div class="mst-sk-breaks mst-sk-dates" role="radiogroup">${names.map(([v, name]) => `<button type="button" role="radio" data-date-key="${key}" data-v="${v}" aria-checked="${v === ctx.options[key]}"><span>${name}</span><b>${esc(words(m, v))}</b></button>`).join('')}</div>`;
    const draw = () => {
        const o = ctx.options;
        page.innerHTML = `<h3>날짜와 시간</h3><p>답과 내 말 아래에 적히는 날짜예요. 바로 바뀌어요.</p>
            <p class="mst-sk-date-now">${esc(`${dayWords(m, o.skyDate)} ${clockWords(m, o.skyClock)}`.trim())}</p>
            <h4>날짜</h4>${list('skyDate', DATES, dayWords)}<h4>시간</h4>${list('skyClock', CLOCKS, clockWords)}`;
    };
    const onClick = (e) => {
        const b = e.target.closest('[data-date-key]');
        if (!b) return;
        choose(b.dataset.dateKey, b.dataset.v);
        draw();
        page.querySelector(`[data-date-key="${b.dataset.dateKey}"][data-v="${b.dataset.v}"]`)?.focus({ preventScroll: true });
    };
    page.addEventListener('click', onClick);
    draw();
    return () => page.removeEventListener('click', onClick);
}

export function openPage(ctx, kind, page, choose) {
    if (kind === 'date') return drawDate(ctx, page, choose);
    return kind === 'ink' ? drawInk(ctx, page) : drawPut(ctx, page, kind === 'menu' ? pills : put);
}
