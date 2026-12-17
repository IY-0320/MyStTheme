// Dreamcore theme stage 4: the preset panel.
//
// Opens over the chat, next to the side panel. It shows:
//   - the presets of the API in use, the chosen one with ✓ and, under each
//     name, its model and temperature; tap one to switch to it
//   - "함께 보낼 것": every prompt of the current Chat Completion preset that
//     can be switched on and off, as switches (they press the prompt manager's
//     own switches, so saving works the same as in SillyTavern)
//   - 로어북, 서식, 연결, 세부 값: SillyTavern's own drawers
// ✕ or a tap outside closes it.

import { openDrawer } from './tools.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const DRAWER_BUTTONS = [
    ['WI-SP-button', '로어북'],
    ['advanced-formatting-button', '서식'],
    ['sys-settings-button', '연결'],
    ['ai-config-button', '세부 값'],
];

const SOURCE_NAMES = {
    openai: 'OpenAI', claude: 'Claude', makersuite: 'Gemini', vertexai: 'Vertex AI', openrouter: 'OpenRouter',
    custom: '사용자 지정', deepseek: 'DeepSeek', mistralai: 'Mistral', cohere: 'Cohere', xai: 'xAI', groq: 'Groq',
};

/** "model · temperature" under a preset's name. */
function noteOf(preset, api) {
    if (!preset || typeof preset !== 'object') return '';
    const parts = [];
    if (api === 'openai') {
        const src = preset.chat_completion_source;
        const key = src === 'makersuite' ? 'google_model' : `${src}_model`;
        const model = preset[key];
        parts.push(model || SOURCE_NAMES[src] || src || '');
        if (preset.temp_openai !== undefined) parts.push(String(preset.temp_openai));
    } else if (preset.temp !== undefined) {
        parts.push(`온도 ${preset.temp}`);
    }
    return parts.filter(Boolean).join(' · ');
}

/** The prompt manager's rows that have a switch. */
function promptRows() {
    const list = document.getElementById('completion_prompt_manager_list');
    if (!list) return [];
    const out = [];
    for (const li of list.querySelectorAll('li[data-pm-identifier]')) {
        const sw = li.querySelector('.prompt-manager-toggle-action');
        if (!sw) continue;
        const name = li.querySelector('.completion_prompt_manager_prompt_name')?.textContent.replace(/\s+/g, ' ').trim();
        out.push({ id: li.dataset.pmIdentifier, name: name || li.dataset.pmIdentifier, on: sw.classList.contains('fa-toggle-on'), sw });
    }
    return out;
}

export function startPreset(ctx) {
    const st = () => ctx.st();
    const root = document.documentElement;
    const sheld = document.getElementById('sheld');
    if (!sheld) return null;

    const panel = document.createElement('div');
    panel.id = 'mst-preset';
    panel.hidden = true;
    panel.innerHTML = `
        <div class="mst-pr-head"><b>프리셋</b><button type="button" class="mst-pr-x" data-act="close" aria-label="닫기">✕</button></div>
        <div class="mst-pr-scroll">
            <div class="mst-pr-list"></div>
            <div class="mst-pr-sub">함께 보낼 것</div>
            <div class="mst-pr-prompts"></div>
        </div>
        <div class="mst-pr-btns">${DRAWER_BUTTONS.map(([id, label]) => `<button type="button" data-drawer="${id}">${label}</button>`).join('')}</div>`;
    sheld.append(panel);
    ctx.cleanup(() => panel.remove());

    const listEl = panel.querySelector('.mst-pr-list');
    const promptsEl = panel.querySelector('.mst-pr-prompts');
    let names = [];

    const isOpen = () => !panel.hidden;

    // Never swap the buttons under a finger: a phone stops scrolling when the touched element goes away.
    let touching = false;
    let pending = false;
    function later() {
        if (!isOpen()) return;
        if (touching) pending = true;
        else render();
    }
    ctx.listen(panel, 'pointerdown', () => { touching = true; }, true);
    for (const type of ['pointerup', 'pointercancel']) {
        ctx.listen(window, type, () => {
            if (!touching) return;
            touching = false;
            if (pending) {
                pending = false;
                setTimeout(later, 300);
            }
        }, true);
    }
    /** Write only when something changed, so a redraw that changes nothing leaves the list alone. */
    const put = (el, html) => {
        if (el.dataset.h === html) return;
        el.dataset.h = html;
        el.innerHTML = html;
    };

    // SillyTavern draws its prompt list again after a switch or a preset change: follow it while open
    let watch = null;
    let redraw = 0;
    function follow(on) {
        watch?.disconnect();
        watch = null;
        const list = document.getElementById('completion_prompt_manager_list');
        if (!on || !list) return;
        watch = new MutationObserver(() => {
            clearTimeout(redraw);
            redraw = setTimeout(later, 30);
        });
        watch.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    ctx.cleanup(() => {
        follow(false);
        clearTimeout(redraw);
    });

    function open() {
        panel.hidden = false;
        root.classList.add('mst-preset-open');
        render();
        follow(true);
    }
    function close() {
        if (!isOpen()) return;
        panel.hidden = true;
        root.classList.remove('mst-preset-open');
        follow(false);
    }
    ctx.cleanup(() => root.classList.remove('mst-preset-open'));
    const toggle = () => (isOpen() ? close() : open());

    function render() {
        const c = st();
        const api = c.mainApi;
        const pm = c.getPresetManager?.();
        if (!pm) {
            put(listEl, '<div class="mst-pr-note">이 연결 방식에는 프리셋이 없어요.</div>');
            names = [];
        } else {
            const current = pm.getSelectedPresetName();
            names = pm.getAllPresets().filter(n => n && n !== 'gui');
            put(listEl, names.map((name, i) => {
                const on = name === current;
                const note = noteOf(pm.getCompletionPresetByName?.(name), api);
                return `<button type="button" class="mst-pr-item${on ? ' on' : ''}" data-i="${i}"><b>${on ? '✓ ' : ''}${esc(name)}</b>${note ? `<small>${esc(note)}</small>` : ''}</button>`;
            }).join('') || '<div class="mst-pr-note">저장된 프리셋이 없어요.</div>');
        }
        if (api !== 'openai') {
            put(promptsEl, '<div class="mst-pr-note">채팅 완성(Chat Completion) 연결일 때 프롬프트를 켜고 끌 수 있어요.</div>');
            return;
        }
        const rows = promptRows();
        put(promptsEl, rows.map(r => `<button type="button" class="mst-pr-row${r.on ? ' on' : ''}" data-pm="${esc(r.id)}" role="switch" aria-checked="${r.on}"><span>${esc(r.name)}</span><i class="mst-pr-sw"></i></button>`).join('')
            || '<div class="mst-pr-note">켜고 끌 프롬프트가 없어요.</div>');
    }

    async function pick(name) {
        const pm = st().getPresetManager?.();
        if (!pm) return;
        const value = pm.findPreset(name);
        if (value === undefined) return;
        listEl.querySelectorAll('.mst-pr-item').forEach(b => b.disabled = true);
        try {
            await pm.selectPreset(value);
        } catch (err) {
            ctx.log.error('Switching preset failed', err);
            toastr.warning(String(err?.message ?? err), '프리셋을 못 바꿨어요');
        }
        if (isOpen()) render();
    }

    function flip(id) {
        const row = promptRows().find(r => r.id === id);
        if (!row) return;
        row.sw.click();
    }

    ctx.listen(panel, 'click', (e) => {
        const item = e.target.closest('.mst-pr-item');
        if (item) {
            pick(names[Number(item.dataset.i)]);
            return;
        }
        const row = e.target.closest('.mst-pr-row');
        if (row) {
            row.classList.toggle('on');
            delete promptsEl.dataset.h;
            flip(row.dataset.pm);
            return;
        }
        const d = e.target.closest('[data-drawer]');
        if (d) {
            close();
            requestAnimationFrame(() => openDrawer(d.dataset.drawer));
            return;
        }
        if (e.target.closest('[data-act="close"]')) close();
    });

    // a tap outside closes it (but not the button that opened it, which toggles)
    ctx.listen(document, 'pointerdown', (e) => {
        if (!isOpen() || panel.contains(e.target)) return;
        if (e.target.closest?.('[data-short="preset"], .mst-dial-b[data-act="preset"], .popup, #dialogue_popup')) return;
        close();
    }, true);

    const ev = st().eventTypes;
    for (const name of ['PRESET_CHANGED', 'OAI_PRESET_CHANGED_AFTER', 'MAIN_API_CHANGED', 'SETTINGS_UPDATED']) {
        if (ev[name]) {
            ctx.on(ev[name], () => {
                if (!isOpen()) return;
                render();
                follow(true);
            });
        }
    }

    return { open, close, toggle, isOpen, render };
}
