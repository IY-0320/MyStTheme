// 프리셋·테마 보관함 (user 2026-12-20): SillyTavern sends every chat completion preset and UI theme at
// each start (theirs: 7.46MB of presets, 1.18MB of themes). The MST server plugin moves chosen files
// into a stash folder SillyTavern does not read, and back. Nothing is deleted. The one in use cannot be
// stashed. SillyTavern's own lists catch up after a refresh.

const BASE = '/api/plugins/mst';
const KINDS = [
    ['presets', '채팅 완성 프리셋'],
    ['themes', 'UI 테마'],
];

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const size = (n) => (!n ? "0KB" : n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
const sum = (list) => list.reduce((a, x) => a + x.size, 0);

/** What is in use now, so it is never stashed. */
function inUse() {
    const c = SillyTavern.getContext();
    let preset = '';
    try { preset = c.getPresetManager?.('openai')?.getSelectedPresetName?.() || ''; } catch { /* no preset manager */ }
    return { presets: preset, themes: c.powerUserSettings?.theme || '' };
}

async function call(method, body) {
    const c = SillyTavern.getContext();
    const res = await fetch(`${BASE}/stash`, {
        method,
        cache: 'no-store',
        headers: method === 'POST' ? c.getRequestHeaders() : undefined,
        body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 404) throw new Error('old');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || String(res.status));
    return data;
}

function draw(box, data) {
    const using = inUse();
    let html = '';
    for (const [kind, title] of KINDS) {
        const k = data[kind];
        if (!k) continue;
        const row = (x, stashed) => {
            const busy = !stashed && x.name === using[kind];
            return `<div class="mst-stash-row"><span class="mst-stash-name">${esc(x.name)}</span><small>${size(x.size)}</small>`
                + (busy ? '<small class="mst-stash-use">지금 쓰는 중</small>'
                    : `<button type="button" class="menu_button" data-stash-kind="${kind}" data-stash-to="${stashed ? 'active' : 'stash'}" data-stash-name="${esc(x.name)}">${stashed ? '꺼내기' : '보관'}</button>`)
                + '</div>';
        };
        html += `<div class="mst-stash-kind"><b>${title}</b>
            <div class="mst-hint">실리태번이 켤 때 읽는 것: ${k.active.length}개 ${size(sum(k.active))} · 보관함: ${k.stashed.length}개 ${size(sum(k.stashed))}</div>
            ${k.active.map((x) => row(x, false)).join('')}
            ${k.stashed.length ? `<div class="mst-stash-sub">보관함</div>${k.stashed.map((x) => row(x, true)).join('')}` : ''}
        </div>`;
    }
    box.innerHTML = html || '<div class="mst-hint">목록이 비어 있어요.</div>';
}

const PLUGIN_HINT = 'MST 서버 플러그인이 필요해요. 터묵스에서 설치 명령을 한 번 더 실행하고 실리태번을 껐다 켜 주세요.\ncurl -fsSL https://raw.githubusercontent.com/iy-0320/MyStTheme/main/server-plugin/install.sh | bash';

/** Fill the box with the lists. */
export async function showStash(box) {
    box.textContent = '불러오는 중…';
    try {
        draw(box, await call('GET'));
    } catch (err) {
        box.textContent = err.message === 'old' || err instanceof TypeError ? PLUGIN_HINT : `못 불러왔어요: ${err.message}`;
        box.style.whiteSpace = 'pre-wrap';
    }
}

/** A 보관 / 꺼내기 button was pressed. */
export async function stashClick(box, button) {
    const { stashKind: kind, stashTo: to, stashName: name } = button.dataset;
    button.disabled = true;
    try {
        draw(box, await call('POST', { kind, name, to }));
        globalThis.toastr?.success(to === 'stash' ? `"${name}"을(를) 보관함에 넣었어요. 새로고침하면 실리태번 목록에서 빠져요.` : `"${name}"을(를) 꺼냈어요. 새로고침하면 실리태번 목록에 다시 나와요.`, 'MyStTheme');
    } catch (err) {
        button.disabled = false;
        const why = err.message === 'exists' ? '같은 이름이 이미 있어요.' : err.message === 'old' ? '서버 플러그인을 업데이트해 주세요.' : err.message;
        globalThis.toastr?.warning(why, '옮기지 못했어요');
    }
}
