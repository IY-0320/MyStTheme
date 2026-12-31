// The new sky corridor: the preset window.
//
// Two shapes (option skyPreset): title = the preset in use as a big title with its neighbours at both sides;
// stars = a small constellation, the one in use the biggest star. Under both the same: every preset in a list
// with search ("모두 보기"), the switches of what is sent along, and four of SillyTavern's own windows.
//
//   - ‹ › and the neighbours really switch. Quick taps are gathered: only the last one is loaded.
//   - The switches are read from the preset's data, because SillyTavern redraws its own list a second late.
//   - Nothing is redrawn under a finger, and only what changed is written.

import { flowers } from './flowers.js';
import { openDrawer } from '../tools.js';
import { esc, loadSheet, makeWindow } from './shell.js';
import { icon } from './icons.js';
import { star } from './draw.js';

const LINKS = [
    ['WI-SP-button', 'globe', '로어북'],
    ['advanced-formatting-button', 'type', '서식'],
    ['sys-settings-button', 'plug', '연결'],
    ['ai-config-button', 'list', '세부 값'],
];

const SOURCES = {
    openai: 'OpenAI', claude: 'Claude', makersuite: 'Gemini', vertexai: 'Vertex AI', openrouter: 'OpenRouter',
    custom: '사용자 지정', deepseek: 'DeepSeek', mistralai: 'Mistral', cohere: 'Cohere', xai: 'xAI', groq: 'Groq',
};

/** Model and temperature of a preset, as far as it has them. */
function noteOf(preset, api) {
    if (!preset || typeof preset !== 'object') return { model: '', heat: '' };
    const temp = api === 'openai' ? preset.temp_openai ?? preset.temperature : preset.temp;
    const heat = Number.isFinite(Number(temp)) && temp !== null && temp !== '' && temp !== undefined ? `온도 ${Number(temp).toFixed(2)}` : '';
    if (api !== 'openai') return { model: '', heat };
    const src = preset.chat_completion_source;
    return { model: String(preset[src === 'makersuite' ? 'google_model' : `${src}_model`] || SOURCES[src] || src || ''), heat };
}

// SillyTavern keeps one order for every character under this id
const ORDER_ID = '100001';
// markers that still get a switch in SillyTavern's own list
const SWITCHED = ['charDescription', 'charPersonality', 'scenario', 'personaDescription', 'worldInfoBefore', 'worldInfoAfter', 'main', 'chatHistory', 'dialogueExamples'];

/** The prompts that can be switched, in their order. */
function promptRows(settings) {
    const byId = new Map((Array.isArray(settings?.prompts) ? settings.prompts : []).filter(Boolean).map((p) => [p.identifier, p]));
    const order = (Array.isArray(settings?.prompt_order) ? settings.prompt_order : []).find((l) => String(l?.character_id) === ORDER_ID)?.order ?? [];
    const out = [];
    for (const entry of order) {
        const p = byId.get(entry?.identifier);
        if (!p || (p.marker && !SWITCHED.includes(p.identifier))) continue;
        out.push({ id: p.identifier, name: String(p.name || p.identifier).replace(/\s+/g, ' ').trim(), on: !!entry.enabled, entry });
    }
    return out;
}

/** SillyTavern's own switch for a prompt, when its list is drawn. */
function ownSwitch(id) {
    const sw = document.querySelector(`#completion_prompt_manager_list li[data-pm-identifier="${CSS.escape(id)}"] .prompt-manager-toggle-action`);
    return sw ? { sw, on: sw.classList.contains('fa-toggle-on') } : null;
}

const FULL = 'fill="currentColor"';
const LINE = 'fill="none" stroke="currentColor" stroke-width="1.1"';
const starAt = (r, attrs, cls = '') => `<svg class="${cls}" width="${r * 2 + 2}" height="${r * 2 + 2}" aria-hidden="true">${star(r + 1, r + 1, r, attrs)}</svg>`;
const THREE = `<svg class="mst-sk-pthree" width="70" height="24" aria-hidden="true">${star(35, 12, 10, FULL)}${star(13, 14, 5, LINE)}${star(57, 14, 5, LINE)}</svg>`;

// the constellation on a 390 x 206 sheet: the one in use, then its neighbours. up = the name stands over the star
const PLACES = [
    { x: 160, y: 112 },
    { x: 52, y: 60 },
    { x: 338, y: 146 },
    { x: 296, y: 48, up: true },
];

export function startPreset(ctx, trail) {
    const st = () => ctx.st();
    const win = makeWindow(ctx, { id: 'mst-sk-preset', title: '프리셋', open: 'preset', onClose: closed });
    const { el, body, foot } = win;
    foot.hidden = false;
    foot.innerHTML = LINKS.map(([id, pic, label]) => `<button type="button" data-drawer="${id}">${icon(pic, 21)}<span>${label}</span></button>`).join('');
    body.innerHTML = `<div class="mst-sk-ptop"></div>
        <div class="mst-sk-psent"><h3>함께 보낼 것</h3><small></small></div>
        <div class="mst-sk-prows"></div>`;
    const topEl = body.querySelector('.mst-sk-ptop');
    const sentEl = body.querySelector('.mst-sk-psent');
    const rowsEl = body.querySelector('.mst-sk-prows');
    // the list of all presets lies over the page, so the page keeps its place under it
    const all = document.createElement('div');
    all.className = 'mst-sk-pall';
    all.hidden = true;
    all.innerHTML = `<div class="mst-sk-pfind"><button type="button" data-act="less" aria-label="뒤로">${icon('l', 24)}</button><label class="mst-sk-find">${icon('find', 19)}<input type="search" placeholder="프리셋 이름으로 찾기" aria-label="프리셋 이름으로 찾기" autocomplete="off" enterkeyhint="search"></label></div><div class="mst-sk-plist"></div>`;
    foot.before(all);
    const findEl = all.querySelector('input');
    const listEl = all.querySelector('.mst-sk-plist');

    /* ---------- not under a finger ---------- */

    let touching = false;
    let pending = false;
    function later() {
        if (!win.isOpen()) return;
        if (touching) pending = true;
        else render();
    }
    ctx.listen(el, 'pointerdown', () => { touching = true; }, true);
    for (const type of ['pointerup', 'pointercancel']) {
        ctx.listen(window, type, () => {
            if (!touching) return;
            touching = false;
            if (!pending) return;
            pending = false;
            setTimeout(later, 300);
        }, true);
    }
    const last = new WeakMap();
    /** Write only what changed, so a redraw that changes nothing leaves the page alone. */
    const put = (box, html) => {
        if (last.get(box) === html) return;
        last.set(box, html);
        box.innerHTML = html;
    };

    // SillyTavern draws its prompt list again after a switch or a preset change: follow it while open
    let watch = null;
    let redraw = 0;
    function follow(on) {
        watch?.disconnect();
        watch = null;
        const list = on && document.getElementById('completion_prompt_manager_list');
        if (!list) return;
        watch = new MutationObserver(() => {
            clearTimeout(redraw);
            redraw = setTimeout(later, 30);
        });
        watch.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    ctx.cleanup(() => {
        follow(false);
        clearTimeout(redraw);
        clearTimeout(aimTimer);
    });

    /* ---------- the presets ---------- */

    let names = [];
    let aim = null; // the name chosen by a tap that is not loaded yet
    let aimTimer = 0;
    let busy = false;

    function read() {
        const c = st();
        const pm = c.getPresetManager?.() ?? null;
        names = pm ? pm.getAllPresets().filter((n) => n && n !== 'gui') : [];
        const now = pm?.getSelectedPresetName?.() ?? '';
        return { pm, api: c.mainApi, at: names.indexOf(aim ?? now) };
    }
    const noteFor = (pm, api, name) => noteOf(pm.getCompletionPresetByName?.(name), api);
    /** The preset n steps away; the ends meet. */
    const near = (at, n) => (at < 0 ? -1 : (at + n + names.length) % names.length);

    /** Two lines for a long name, and smaller letters: 34, 26, 20 px. */
    const sizeOf = (name) => { const n = [...name].length; return n > 16 ? 'tiny' : n > 7 ? 'mid' : ''; };

    function drawTitle({ pm, api, at }) {
        const name = names[at] ?? '';
        const side = (i, cls) => (i >= 0 && i !== at ? `<button type="button" class="mst-sk-pside ${cls}" data-pick="${i}"><span>${esc(names[i])}</span></button>` : `<span class="mst-sk-pside ${cls}"></span>`);
        const n = names.length;
        const note = name ? noteFor(pm, api, name) : null;
        return `<div class="mst-sk-ptitle">${side(n > 2 ? near(at, -1) : -1, 'l')}<div class="mst-sk-pnow">${THREE}<b class="${sizeOf(name)}">${name ? esc(name) : '고른 프리셋이 없어요'}</b><small>${note ? esc([note.model, note.heat].filter(Boolean).join(' · ')) : ''}</small></div>${side(n > 1 ? near(at, 1) : -1, 'r')}</div>
            <div class="mst-sk-pnav"><button type="button" data-step="-1" aria-label="앞 프리셋" ${n < 2 ? 'disabled' : ''}>${icon('l', 20)}</button><button type="button" class="mst-sk-pmore" data-act="more"><span>${n}개 모두 보기</span></button><button type="button" data-step="1" aria-label="다음 프리셋" ${n < 2 ? 'disabled' : ''}>${icon('r', 20)}</button></div>`;
    }

    function drawStars({ pm, api, at }) {
        const first = Math.max(0, at);
        const wanted = [first, near(first, 1), near(first, -1), near(first, 2)].filter((v, i, a) => a.indexOf(v) === i);
        const spots = wanted.map((i, k) => ({ i, p: PLACES[k], on: k === 0 && at >= 0 }));
        const [a, b, c, d] = spots.map((s) => s.p);
        const seg = (p, q) => `M${p.x} ${p.y}L${q.x} ${q.y}`;
        let path = '';
        if (b) path += `${seg(a, b)}L-10 20`;
        if (d) path += `${seg(a, d)}L${c.x} ${c.y}`;
        if (c) path += `${seg(a, c)}L400 132`;
        const pct = (x) => `${((x / 390) * 100).toFixed(2)}%`;
        return `<div class="mst-sk-pstars"><svg class="mst-sk-ppath" viewBox="0 0 390 206" preserveAspectRatio="none" fill="none" stroke="currentColor" aria-hidden="true"><path d="${path}" vector-effect="non-scaling-stroke"/></svg>${spots.map(({ i, p, on }) => {
            const note = noteFor(pm, api, names[i]);
            return `<i class="mst-sk-pstar" style="left:${pct(p.x)};top:${p.y}px">${starAt(on ? 17 : 8, on ? FULL : LINE)}${on ? starAt(6, FULL, 'by') : ''}</i>
                <button type="button" class="${on ? `on ${sizeOf(names[i])}` : ''} ${p.up ? 'up' : ''} s${PLACES.indexOf(p)}" style="left:${pct(p.x)}" ${on ? 'data-act="more"' : `data-pick="${i}"`}><b>${esc(names[i])}</b><small>${esc((on ? [note.model, note.heat] : [note.heat || note.model]).filter(Boolean).join(' · '))}</small></button>`;
        }).join('')}</div>
            <button type="button" class="mst-sk-pro" data-act="more"><span>${names.length}개 모두 보기</span>${icon('r', 18)}</button>`;
    }

    function drawRows(api) {
        if (api !== 'openai') {
            put(sentEl.querySelector('small'), '');
            put(rowsEl, '<div class="mst-sk-note">채팅 완성으로 연결했을 때 하나씩 켜고 끌 수 있어요.</div>');
            return;
        }
        const rows = promptRows(st().chatCompletionSettings);
        count(rows);
        put(rowsEl, rows.map((r) => `<button type="button" class="mst-sk-row" role="switch" aria-checked="${r.on}" data-pm="${esc(r.id)}"><span>${esc(r.name)}</span><i class="mst-sk-sw"></i></button>`).join('') || '<div class="mst-sk-note">켜고 끌 것이 없어요.</div>');
    }
    const count = (rows) => put(sentEl.querySelector('small'), rows.length ? `${rows.length}개 중 ${rows.filter((r) => r.on).length}개` : '');

    function drawAll() {
        const d = read();
        const q = findEl.value.trim().toLowerCase();
        put(listEl, names.map((name, i) => {
            if (q && !name.toLowerCase().includes(q)) return '';
            const note = noteFor(d.pm, d.api, name);
            const on = i === d.at;
            return `<button type="button" class="mst-sk-pitem ${on ? 'on' : ''}" data-pick="${i}" ${on ? 'aria-current="true"' : ''}><i>${on ? starAt(9, FULL) : ''}</i><span><b>${esc(name)}</b><small>${esc([note.model, note.heat].filter(Boolean).join(' · '))}</small></span></button>`;
        }).join('') || flowers() + '<div class="mst-sk-note">그런 이름의 프리셋이 없어요.</div>');
    }

    function render() {
        const d = read();
        if (!d.pm) put(topEl, '<div class="mst-sk-note mst-sk-pnone">이 연결 방식에는 프리셋이 없어요.</div>');
        else if (!names.length) put(topEl, '<div class="mst-sk-note mst-sk-pnone">저장된 프리셋이 없어요.</div>');
        else put(topEl, (ctx.options.skyPreset === 'stars' ? drawStars : drawTitle)(d));
        el.classList.toggle('mst-sk-pbusy', busy);
        drawRows(d.api);
        if (!all.hidden) drawAll();
    }

    function more(on) {
        if (on === !all.hidden) return;
        all.hidden = !on;
        body.hidden = on;
        el.querySelector('.mst-sk-head b').textContent = on ? '프리셋 고르기' : '프리셋';
        if (!on) { findEl.value = ''; return; }
        drawAll();
        listEl.scrollTop = 0;
        const now = listEl.querySelector('.on');
        if (now && names.length > 8) now.scrollIntoView({ block: 'center' });
    }

    /** Show the choice at once, load it when the taps stop: a big preset takes a second. */
    function choose(name, wait) {
        if (!name) return;
        aim = name;
        clearTimeout(aimTimer);
        aimTimer = setTimeout(load, wait);
        render();
    }
    async function load() {
        if (busy) { aimTimer = setTimeout(load, 200); return; }
        const pm = st().getPresetManager?.();
        const name = aim;
        const value = pm?.findPreset(name);
        if (value === undefined || value === null || name === pm.getSelectedPresetName()) {
            aim = null;
            later();
            return;
        }
        busy = true;
        el.classList.add('mst-sk-pbusy');
        try {
            await pm.selectPreset(value);
        } catch (err) {
            ctx.log.error('Switching preset failed', err);
            toastr.warning(String(err?.message ?? err), '프리셋을 바꾸지 못했어요');
        }
        busy = false;
        if (aim === name) aim = null;
        el.classList.remove('mst-sk-pbusy');
        later();
    }

    function flip(id) {
        const row = promptRows(st().chatCompletionSettings).find((r) => r.id === id);
        if (!row) return;
        // press SillyTavern's own switch when it is drawn and up to date: it saves and counts again
        const own = ownSwitch(id);
        if (own && own.on === row.on) {
            own.sw.click();
            return;
        }
        // else change the data the way it does; its list catches up when it is drawn
        row.entry.enabled = !row.entry.enabled;
        st().saveSettingsDebounced?.();
    }

    /* ---------- open and close ---------- */

    let opening = null;
    async function open() {
        if (win.isOpen() || opening) return;
        opening = loadSheet(ctx, 'preset');
        await opening;
        opening = null;
        if (!el.isConnected) return;
        win.open();
        render();
        body.scrollTop = 0;
        follow(true);
    }
    function closed() {
        follow(false);
        more(false);
        touching = pending = false;
    }
    const toggle = () => (win.isOpen() ? win.close() : open());

    ctx.listen(el, 'click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const { pick, step, act, pm, drawer } = b.dataset;
        if (pick !== undefined) {
            const name = names[Number(pick)];
            more(false);
            body.scrollTop = 0;
            choose(name, 0);
        } else if (step !== undefined) {
            const { at } = read();
            choose(names[at < 0 ? 0 : near(at, Number(step))], 350);
        } else if (act === 'more') more(true);
        else if (act === 'less') more(false);
        else if (pm !== undefined) {
            b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true'));
            last.delete(rowsEl); // the page no longer matches what was written
            flip(pm);
            if (st().mainApi === 'openai') count(promptRows(st().chatCompletionSettings));
        } else if (drawer) {
            win.close();
            trail.leave(open);
            requestAnimationFrame(() => openDrawer(drawer));
        }
    });
    let typing = 0;
    ctx.listen(findEl, 'input', () => {
        clearTimeout(typing);
        typing = setTimeout(() => { if (!all.hidden) drawAll(); }, 120);
    });
    ctx.cleanup(() => clearTimeout(typing));

    const ev = st().eventTypes;
    for (const name of ['PRESET_CHANGED', 'OAI_PRESET_CHANGED_AFTER', 'MAIN_API_CHANGED', 'SETTINGS_UPDATED']) {
        if (!ev[name]) continue;
        ctx.on(ev[name], () => {
            if (!win.isOpen()) return;
            later();
            follow(true);
        });
    }
    ctx.watchOption?.((key) => { if (key === 'skyPreset') later(); });

    return { open, close: win.close, toggle, isOpen: win.isOpen };
}
