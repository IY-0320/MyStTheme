// The new sky corridor: AI 응답 (SillyTavern's left panel).
//
// Between the preset box and SillyTavern's own long list of values stand the few that matter, as
//   stars  up to six values, each a star on an upright scale, joined into a constellation
//   ruler  five values on rulers, a star on a needle for the mark
// (option skyGauge). Only values SillyTavern shows for the chosen API are used. Every value lives in
// SillyTavern's slider: a drag fills that slider when the finger lifts.
//
//   - Only the star itself can be dragged. A touch anywhere else on a scale scrolls the page, so nothing
//     changes by accident. On a ruler the drag must go sideways.
//   - A tap on a number lets one type it.
//   - Token counts move over fixed steps (512, 1,024, 2,048 …); typing can give any number.

import { esc, fill, fullStar, hear, hearAll, icon, jump, keepDrawn, put, forget, row, offered } from './drawers-kit.js';

// name on the page, and SillyTavern's slider for it under each kind of API (first one offered wins)
const VALUES = {
    temp: ['온도', '#temp_openai, #temp_textgenerationwebui, #temp, #temp_novel'],
    len: ['답 길이', '#openai_max_tokens, #amount_gen'],
    ctx: ['문맥 길이', '#openai_max_context, #max_context'],
    topP: ['Top P', '#top_p_openai, #top_p_textgenerationwebui, #top_p, #top_p_novel'],
    minP: ['Min P', '#min_p_openai, #min_p_textgenerationwebui, #min_p, #min_p_novel'],
    pres: ['존재 페널티', '#pres_pen_openai, #presence_pen_textgenerationwebui, #rep_pen_presence_novel'],
    freq: ['빈도 페널티', '#freq_pen_openai, #freq_pen_textgenerationwebui, #rep_pen_freq_novel'],
    rep: ['반복 페널티', '#repetition_penalty_openai, #rep_pen_textgenerationwebui, #rep_pen, #rep_pen_novel'],
    topK: ['Top K', '#top_k_openai, #top_k_textgenerationwebui, #top_k, #top_k_novel'],
    topA: ['Top A', '#top_a_openai, #top_a_textgenerationwebui'],
    seed: ['시드', '#seed_openai, #seed_textgenerationwebui, #seed_kobold'],
};
const STARS = ['temp', 'len', 'topP', 'minP', 'pres', 'freq', 'rep', 'topK', 'topA'];
const RULERS = ['temp', 'len', 'ctx', 'topP', 'pres', 'freq', 'rep', 'topK'];
const STREAM = '#stream_toggle, #streaming_textgenerationwebui, #streaming_kobold, #streaming_novel';
const TOKENS = new Set(['len', 'ctx']);

const HIGH = 250; // px of an upright scale
const TOP = 42; // px over it, room for a number

const between = (v, a, b) => Math.min(b, Math.max(a, v));

/** One value: where it is, how far along its scale, and back. */
function read(content, key) {
    const [label, ids] = VALUES[key];
    const el = [...content.querySelectorAll(ids)].find((x) => offered(x, content));
    if (!el) return null;
    const min = Number(el.min) || 0;
    const max = Number(el.max) || 1;
    const step = Number(el.step) || (key === 'seed' ? 1 : 0.01);
    const value = Number(el.value);
    if (!TOKENS.has(key)) {
        const digits = step >= 1 ? 0 : step < 0.01 ? 3 : 2;
        const show = (v) => (digits ? v.toFixed(digits === 3 && Math.round(v * 1000) % 10 === 0 ? 2 : digits) : v.toLocaleString('en-US'));
        return {
            key, el, label, min, max, step, value, show,
            at: between((value - min) / (max - min || 1), 0, 1),
            from: (p) => between(Number((min + Math.round((p * (max - min)) / step) * step).toFixed(4)), min, max),
            nudge: (n) => between(Number((value + n * step * (digits > 1 ? 5 : 1)).toFixed(4)), min, max),
        };
    }
    // tokens: doubling steps up to what this model allows; a value in between keeps its place
    const roof = Math.max(key === 'len' ? Math.min(max, 65536) : max, value || 0, min);
    const steps = [];
    for (let v = key === 'len' ? 256 : 2048; v < roof; v *= 2) steps.push(v);
    steps.push(roof);
    if (steps.length < 2) steps.unshift(min);
    let i = steps.findIndex((s) => s >= value);
    if (i < 0) i = steps.length - 1;
    const part = i > 0 ? i - 1 + (value - steps[i - 1]) / (steps[i] - steps[i - 1]) : 0;
    return {
        key, el, label, min, max, step: 1, value,
        show: (v) => Math.round(v).toLocaleString('en-US'),
        at: between(part / (steps.length - 1), 0, 1),
        from: (p) => steps[Math.round(p * (steps.length - 1))],
        nudge: (n) => steps[between(n > 0 ? Math.floor(part) + 1 : Math.ceil(part) - 1, 0, steps.length - 1)],
    };
}

export function dressAi(ctx, content) {
    const presets = content.querySelector('#respective-presets-block');
    if (!presets) return;
    const face = document.createElement('div');
    face.className = 'mst-sk-face mst-sk-ai';
    face.innerHTML = '<div class="mst-sk-gauge"></div><div class="mst-sk-airows"></div>';
    const own = document.createElement('div');
    own.className = 'mst-sk-own';
    own.textContent = '모든 값';
    presets.after(face, own);
    const [gauge, rows] = face.children;
    ctx.cleanup(() => { face.remove(); own.remove(); });
    dressPresets(ctx, presets);

    let list = []; // the values drawn now
    let picked = 'temp'; // the big star
    let hold = null; // the star under a finger
    let typing = null;

    const { later } = keepDrawn(ctx, content, face, draw);

    /* ---------- drawing ---------- */

    const number = (v) => `<button type="button" class="mst-sk-num" data-type="${v.key}" aria-label="${esc(v.label)} 적기">${v.show(v.value)}</button>`;
    const knob = (v, r) => `<div class="mst-sk-knob" data-key="${v.key}" role="slider" tabindex="0" aria-label="${esc(v.label)}" aria-valuemin="${v.min}" aria-valuemax="${v.max}" aria-valuenow="${v.value}">${fullStar(r)}</div>`;

    const across = (i, n) => (n < 2 ? 50 : 8.3 + (i * 83.4) / (n - 1)); // % from the left
    const down = (at) => TOP + (1 - at) * HIGH;

    /** A number stands under its star in a valley of the line, else over it. */
    const under = (i) => i > 0 && list[i].at <= list[i - 1].at && (i === list.length - 1 || list[i].at <= list[i + 1].at);

    function drawStars() {
        const n = list.length;
        return `<div class="mst-sk-sky"><svg viewBox="0 0 100 ${TOP + HIGH + 8}" preserveAspectRatio="none" aria-hidden="true">
            <path class="t" d="${list.map((_, i) => `M${across(i, n)} ${TOP}V${TOP + HIGH}M${across(i, n) - 1.5} ${TOP}h3M${across(i, n) - 1.5} ${TOP + HIGH}h3`).join('')}"/><path class="l" d="${line()}"/></svg>
            ${list.map((v, i) => `<div class="mst-sk-col ${under(i) ? 'under' : ''} ${v.key === picked ? 'on' : ''}" style="left:${across(i, n)}%" data-i="${i}"><div style="top:${down(v.at).toFixed(1)}px">${knob(v, v.key === picked ? 17 : 12)}${number(v)}</div><span>${esc(v.label).replace(/ (?=페널티)/, '<br>')}</span></div>`).join('')}</div>`;
    }
    const line = () => `M${list.map((v, i) => `${across(i, list.length)} ${down(v.at).toFixed(1)}`).join('L')}`;

    const drawRulers = () => list.map((v, i) => `<div class="mst-sk-rule" data-i="${i}"><span>${esc(v.label)}</span>${number(v)}<div class="mst-sk-ticks"><div style="left:${(v.at * 100).toFixed(2)}%">${knob(v, 10)}</div></div></div>`).join('');

    function draw() {
        if (hold || typing) return;
        const ruler = ctx.options.skyGauge === 'ruler';
        list = (ruler ? RULERS : STARS).map((k) => read(content, k)).filter(Boolean).slice(0, ruler ? 5 : 6);
        if (!list.some((v) => v.key === picked)) picked = list[0]?.key;
        put(gauge, list.length ? (ruler ? drawRulers() : drawStars()) : '<div class="mst-sk-note">이 연결 방식에는 고를 값이 없어요.</div>');
        const has = new Set(list.map((v) => v.key));
        const rest = ['minP', 'freq', 'rep', 'topK', 'seed'].filter((k) => !has.has(k) && read(content, k)).map((k) => VALUES[k][0].replace(' 페널티', ''));
        const c = has.has('ctx') ? null : read(content, 'ctx');
        const stream = streamBox();
        const n = content.querySelector('#n_openai, #n_textgenerationwebui');
        const many = [...content.querySelectorAll('#n_openai, #n_textgenerationwebui')].find((x) => offered(x, content)) ?? null;
        put(rows, [
            c ? row('type:ctx', '문맥 길이', `${c.show(c.value)}토큰`) : '',
            stream ? row('stream', '답을 써지는 대로 보기', '', 'sw', stream.checked) : '',
            n && many ? row('type:n', '한 번에 받을 답', `${many.value || 1}개`) : '',
            row('more', '더 많은 값', rest.slice(0, 3).join(', ')),
            offered(content.querySelector('#completion_prompt_manager'), content) ? row('list', '프롬프트 목록', '고치기, 순서') : '',
        ].join(''));
    }
    const streamBox = () => [...content.querySelectorAll(STREAM)].find((x) => offered(x, content)) ?? null;

    /* ---------- dragging a star ---------- */

    function place(v, at, value) {
        const knobEl = gauge.querySelector(`.mst-sk-knob[data-key="${v.key}"]`);
        v.at = at;
        v.next = value;
        knobEl.setAttribute('aria-valuenow', value);
        knobEl.parentElement.parentElement.closest('[data-i]').querySelector('.mst-sk-num').textContent = v.show(value);
        if (knobEl.closest('.mst-sk-ticks')) knobEl.parentElement.style.left = `${(at * 100).toFixed(2)}%`;
        else {
            knobEl.parentElement.style.top = `${down(at).toFixed(1)}px`;
            gauge.querySelector('.l').setAttribute('d', line());
        }
    }

    ctx.listen(gauge, 'pointerdown', (e) => {
        const k = e.target.closest('.mst-sk-knob');
        if (!k || hold || e.button) return;
        const v = list.find((x) => x.key === k.dataset.key);
        const box = k.closest('.mst-sk-ticks');
        hold = { v, id: e.pointerId, flat: !!box, wide: box?.clientWidth ?? HIGH, x: e.clientX, y: e.clientY, at: v.at, was: v.at, moving: false };
        k.setPointerCapture(e.pointerId);
    });
    ctx.listen(gauge, 'pointermove', (e) => {
        if (!hold || e.pointerId !== hold.id) return;
        const go = hold.flat ? e.clientX - hold.x : hold.y - e.clientY;
        const side = hold.flat ? e.clientY - hold.y : e.clientX - hold.x;
        if (!hold.moving) {
            if (Math.abs(go) < 6 || Math.abs(go) < Math.abs(side)) return;
            hold.moving = true;
            hold.x = e.clientX; // the star starts from where it is, without a jump
            hold.y = e.clientY;
            face.classList.add('mst-sk-drag');
            return;
        }
        const at = between(hold.at + go / hold.wide, 0, 1);
        const value = hold.v.from(at);
        // token steps are few: the star snaps to them
        place(hold.v, TOKENS.has(hold.v.key) ? snap(hold.v, value) : at, value);
    });
    /** Where a value sits on its own scale. */
    function snap(v, value) {
        let best = 0;
        for (let i = 0; i <= 200; i++) if (v.from(i / 200) === value) { best = i / 200; break; }
        let last = best;
        for (let i = 200; i >= 0; i--) if (v.from(i / 200) === value) { last = i / 200; break; }
        return best === 0 ? 0 : last === 1 ? 1 : (best + last) / 2;
    }
    function drop(e, keep) {
        if (!hold || e.pointerId !== hold.id) return;
        const { v, moving, was } = hold;
        hold = null;
        face.classList.remove('mst-sk-drag');
        if (moving && keep && v.next !== undefined && v.next !== v.value) {
            picked = v.key;
            fill(v.el, v.next);
        } else if (moving) place(v, was, v.value);
        forget(gauge);
        later();
    }
    ctx.listen(gauge, 'pointerup', (e) => drop(e, true));
    ctx.listen(gauge, 'pointercancel', (e) => drop(e, false));
    ctx.listen(gauge, 'keydown', (e) => {
        const k = e.target.closest('.mst-sk-knob');
        const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
        if (!k || !way) return;
        e.preventDefault();
        const v = read(content, k.dataset.key);
        picked = v.key;
        fill(v.el, v.nudge(way));
        draw();
        gauge.querySelector(`.mst-sk-knob[data-key="${v.key}"]`)?.focus();
    });

    /* ---------- typing a number ---------- */

    function type(button, v, unit) {
        if (typing) return;
        const box = document.createElement('input');
        box.type = 'text';
        box.className = 'mst-sk-type';
        box.inputMode = v.min < 0 ? 'text' : v.step >= 1 ? 'numeric' : 'decimal';
        box.enterKeyHint = 'done';
        box.autocomplete = 'off';
        box.value = String(v.value);
        box.setAttribute('aria-label', v.label);
        button.replaceChildren(box);
        typing = box;
        box.focus();
        box.select();
        let over = false;
        const end = (keep) => {
            if (over) return;
            over = true;
            typing = null;
            const n = Number(box.value.replace(/[,\s]/g, ''));
            const good = keep && box.value.trim() !== '' && Number.isFinite(n);
            if (good && n !== v.value) {
                const top = v.max > v.min ? v.max : Infinity;
                if (STARS.includes(v.key)) picked = v.key;
                fill(v.el, between(v.step >= 1 ? Math.round(n) : n, v.min, top));
            }
            button.textContent = unit ? '' : v.show(v.value);
            forget(gauge);
            forget(rows);
            later();
        };
        box.addEventListener('blur', () => end(true));
        box.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') end(true);
            if (e.key === 'Escape') end(false);
        });
        for (const t of ['click', 'pointerdown']) box.addEventListener(t, (e) => e.stopPropagation());
    }

    ctx.listen(face, 'click', (e) => {
        const num = e.target.closest('.mst-sk-num');
        if (num) {
            const v = read(content, num.dataset.type);
            if (v) type(num, v);
            return;
        }
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (!act) return;
        if (act === 'stream') streamBox()?.click();
        else if (act === 'more') jump(own);
        else if (act === 'list') jump(content.querySelector('#completion_prompt_manager'));
        else if (act === 'type:ctx') type(e.target.closest('button').querySelector('em'), read(content, 'ctx'), true);
        else if (act === 'type:n') {
            const el = [...content.querySelectorAll('#n_openai, #n_textgenerationwebui')].find((x) => offered(x, content));
            if (el) type(e.target.closest('button').querySelector('em'), { key: 'n', el, label: '한 번에 받을 답', min: 1, max: Number(el.max) || 0, step: 1, value: Number(el.value) || 1, show: String }, true);
        }
        later();
    });

    hear(ctx, content, 'input change', 'input, select', later);
    hearAll(ctx, ['PRESET_CHANGED', 'OAI_PRESET_CHANGED_AFTER', 'MAIN_API_CHANGED', 'CHATCOMPLETION_SOURCE_CHANGED', 'CHATCOMPLETION_MODEL_CHANGED', 'CONNECTION_PROFILE_LOADED', 'SETTINGS_UPDATED'], () => setTimeout(later, 0));
    ctx.watchOption?.((key) => { if (key === 'skyGauge') { forget(gauge); later(); } });
    draw();
}

/** The preset box as a pill with save and ⋯; the seldom used buttons wait behind ⋯. */
function dressPresets(ctx, presets) {
    presets.classList.add('mst-sk-presets');
    const added = [];
    for (const select of presets.querySelectorAll('select[id^="settings_preset"]')) {
        const line = select.parentElement;
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'mst-sk-aimore';
        more.setAttribute('aria-label', '프리셋 더 보기');
        more.setAttribute('aria-expanded', 'false');
        more.innerHTML = icon('more', 22);
        line.append(more);
        added.push(more);
        ctx.listen(more, 'click', () => {
            const on = presets.classList.toggle('mst-sk-open');
            for (const b of added) b.setAttribute('aria-expanded', String(on));
        });
    }
    ctx.cleanup(() => {
        presets.classList.remove('mst-sk-presets', 'mst-sk-open');
        for (const b of added) b.remove();
    });
}
