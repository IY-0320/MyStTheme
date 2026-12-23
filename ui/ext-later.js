// The "확장 나중에 켜기" list in the tools tab: which extensions wait until the first screen is up
// (core/ext-later.js does it at the next start).

import { bootMarks } from '../core/boot-mark.js';
import { cannotWait, extensionName, laterRuns } from '../core/ext-later.js';
import { getSettings, saveSettings } from '../core/settings.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (name) => name.replace(/^third-party\//, '');
const WHY = { prompt: '보내는 글을 바꿔서 못 미뤄요', hook: '실리태번이 바로 불러서 못 미뤄요', needed: '다른 확장이 써서 못 미뤄요' };
// read and tried late (2026-12-23): same buttons, settings and commands as when on from the start, and a
// message sent before they are on still goes through them (core/ext-later.js holds it for them)
const GOOD = new Set(['sillytavern-sideleaf', 'ST-Batch-Manager', 'ST-QuickActions', 'llm-translator-custom',
    'SillyTavern-AlternateDescriptions', 'Gemini-Cost-Calculator']);
// change answers, translations, macros or the look of the page: better on from the start
const KEEP = new Set(['MyStStatus', 'SceneBook-add', 'ST-memoria', 'JS-Slash-Runner', 'ST-Interpres-Codeblocks',
    'SillyTavern-LALib', 'ST-Prompt-Template', 'st-persona-au-manager', 'ThemeCssPlus', 'SillyTavern-CustomThemeStyleInputs']);

/** Extensions switched on after MST (the ones that can be put off), with about how long each took. */
function rows() {
    const ctx = SillyTavern.getContext();
    const list = bootMarks.scripts.map((x, i, all) => ({ name: extensionName(x.src), ms: i + 1 < all.length ? all[i + 1].t - x.t : null }));
    for (const r of laterRuns) list.push({ name: r.name, ms: r.end ? r.end - r.start : null, later: true });
    const byName = new Map();
    for (const x of list) if (x.name && short(x.name) !== 'MyStTheme') byName.set(x.name, { ...x, manifest: ctx.getExtensionManifest?.(x.name) });
    const needed = new Set([...byName.values()].flatMap((x) => (Array.isArray(x.manifest?.dependencies) ? x.manifest.dependencies : [])));
    return [...byName.values()]
        .map((x) => ({ ...x, why: cannotWait(x.manifest) || (needed.has(x.name) ? 'needed' : '') }))
        .sort((a, b) => Number(!!a.why) - Number(!!b.why) || (b.ms ?? 0) - (a.ms ?? 0));
}

export function showLater(box) {
    const chosen = new Set(getSettings().later);
    const list = rows();
    if (!list.length) {
        box.innerHTML = '<div class="mst-hint">고를 확장이 없어요. 새로고침한 뒤 다시 열어 주세요.</div>';
        return;
    }
    box.innerHTML = list.map((x) => {
        const id = short(x.name);
        const note = x.why ? WHY[x.why] : GOOD.has(id) ? '미뤄도 괜찮아요' : KEEP.has(id) ? '그대로 두는 게 좋아요' : '';
        return `<label class="mst-stash-row mst-later-row"${x.why ? ' data-off' : ''}>
            <input type="checkbox" data-later="${esc(x.name)}"${chosen.has(x.name) && !x.why ? ' checked' : ''}${x.why ? ' disabled' : ''}>
            <span class="mst-stash-name">${esc(x.manifest?.display_name || id)}${note ? `<small class="mst-later-note"${GOOD.has(id) && !x.why ? ' data-good' : ''}>${note}</small>` : ''}</span>
            <small>${x.ms === null ? '' : `${(x.ms / 1000).toFixed(1)}초`}</small></label>`;
    }).join('') + '<div class="mst-hint">시간은 이번에 켤 때 걸린 대략의 시간이에요. MST보다 먼저 켜지는 확장은 안 나와요.</div>';
    box.onchange = (event) => {
        const name = event.target.dataset?.later;
        if (!name) return;
        const s = getSettings();
        s.later = s.later.filter((n) => n !== name);
        if (event.target.checked) s.later.push(name);
        saveSettings();
        globalThis.toastr?.info('새로고침하면 적용돼요.', '확장 나중에 켜기', { preventDuplicates: true });
    };
}

/** The "확장 업데이트 확인도 나중에" tick. */
export function showUpdateLater(input) {
    input.checked = getSettings().updateLater;
    input.onchange = () => {
        getSettings().updateLater = input.checked;
        saveSettings();
        globalThis.toastr?.info('새로고침하면 적용돼요.', '확장 나중에 켜기', { preventDuplicates: true });
    };
}
