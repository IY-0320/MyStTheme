// MST settings: a strip in SillyTavern's Extensions drawer that opens MST's own window (user 2026-12-19:
// "too many features": tabs 편의 / 최적화 / 테마 / 도구, and a search over every module).

import { CATEGORIES, MODULES, getModuleMeta } from '../core/registry.js';
import { getSettings, getModuleRecord, saveSettings, setModuleOption, exportSettings, importSettings } from '../core/settings.js';
import { DEVICE_KINDS, DEVICE_LABELS } from '../core/device.js';
import { syncModules, getModuleState, onModuleState, notifyOptionChange, shouldRun } from '../core/loader.js';
import { setSafeModeAndReload, SAFE_REASON_TEXT } from '../core/safe-mode.js';
import { getEntries, clearEntries, formatEntries, onLog, createLogger } from '../core/log.js';
import { listPatches } from '../core/patch.js';
import { observerCount } from '../core/observer.js';

const log = createLogger('panel');

/** The window's tabs: categories of core/registry.js, and 도구 (device, settings transfer, log, troubleshooting, test modules). */
const TABS = [
    { key: 'convenience', name: '편의', icon: 'fa-wand-magic-sparkles' },
    { key: 'speed', name: '최적화', icon: 'fa-gauge-high' },
    { key: 'look', name: '테마(β)', icon: 'fa-palette' },
    { key: 'tools', name: '도구', icon: 'fa-toolbox' },
];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function toast(kind, text) {
    globalThis.toastr?.[kind]?.(text, 'MyStTheme');
}

/** Clipboard with a fallback for http:// pages (e.g. a LAN address on an iPad). */
async function copyText(text) {
    try {
        if (window.isSecureContext && navigator.clipboard) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch { /* fall through */ }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px;';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
}

function downloadText(filename, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function statusInfo(id, deviceKind, safe) {
    if (safe) return { cls: 'off', text: '세이프 모드' };
    const state = getModuleState(id);
    const record = getModuleRecord(id);
    switch (state?.status) {
        case 'on': return { cls: 'on', text: '켜짐', plain: true };
        case 'loading': return { cls: 'loading', text: '불러오는 중' };
        case 'error': return { cls: 'error', text: '오류' };
        case 'needs-reload': return { cls: 'reload', text: '새로고침하면 꺼져요' };
        default:
            if (record.enabled && !record.devices[deviceKind]) return { cls: 'off', text: `${DEVICE_LABELS[deviceKind]}에서는 꺼짐` };
            if (record.enabled && !shouldRun(id)) return { cls: 'off', text: '필요한 모듈이 꺼져 있음' };
            return { cls: 'off', text: '꺼짐', plain: true };
    }
}

function optionHtml(meta, opt, value) {
    const name = `mst-opt-${meta.id}-${opt.key}`;
    const data = `data-module="${esc(meta.id)}" data-key="${esc(opt.key)}"`;
    switch (opt.type) {
        case 'bool':
            return `<label class="checkbox_label mst-opt"><input type="checkbox" ${data} data-type="bool" ${value ? 'checked' : ''}><span>${esc(opt.label)}</span></label>`;
        case 'number':
            return `<label class="mst-opt mst-opt-row" for="${name}"><span>${esc(opt.label)}</span>
                <input id="${name}" class="text_pole" type="number" inputmode="decimal" ${data} data-type="number"
                    value="${esc(value)}" ${opt.min !== undefined ? `min="${opt.min}"` : ''} ${opt.max !== undefined ? `max="${opt.max}"` : ''} ${opt.step !== undefined ? `step="${opt.step}"` : ''}></label>`;
        case 'select':
            return `<label class="mst-opt mst-opt-row" for="${name}"><span>${esc(opt.label)}</span>
                <select id="${name}" class="text_pole" ${data} data-type="select">
                    ${opt.choices.map((c) => `<option value="${esc(c.value)}" ${c.value === value ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}
                </select></label>`;
        case 'checks': {
            const picked = Array.isArray(value) ? value : [];
            return `<div class="mst-opt mst-opt-checks"><span>${esc(opt.label)}</span><div class="mst-opt-checks-list">
                ${opt.choices.map((c) => `<label class="checkbox_label"><input type="checkbox" ${data} data-type="checks" data-value="${esc(c.value)}" ${picked.includes(c.value) ? 'checked' : ''}><span>${esc(c.label)}</span></label>`).join('')}
                </div></div>`;
        }
        default:
            return '';
    }
}

/** An option with `list` stands under its card, always in sight: the themes to choose from. */
function listHtml(meta, opt, value) {
    return `<div class="mst-picks" role="radiogroup" aria-label="${esc(opt.label)} 고르기"><b>${esc(opt.label)} 고르기</b>${opt.choices.map((c) => `
        <label><input type="radio" name="mst-pick-${esc(meta.id)}-${esc(opt.key)}" value="${esc(c.value)}" data-module="${esc(meta.id)}" data-key="${esc(opt.key)}" data-type="select" ${c.value === value ? 'checked' : ''}><span>${esc(c.label)}</span></label>`).join('')}
        </div>`;
}

/** An option that belongs to another option's value (registry `when`) is hidden while that value is not picked. */
const optionShown = (opt, options) => !opt.when || options[opt.when.key] === opt.when.value;
const optionWrap = (opt, options, html) => (opt.when ? `<div data-opt-when="${esc(opt.key)}" ${optionShown(opt, options) ? '' : 'hidden'}>${html}</div>` : html);

/** After a change: show and hide the options that depend on it. */
function syncWhen(root, id) {
    const meta = getModuleMeta(id);
    const { options } = getModuleRecord(id);
    const body = root.querySelector(`[data-body-for="${id}"]`);
    for (const opt of meta?.options ?? []) {
        if (opt.when) body?.querySelector(`[data-opt-when="${opt.key}"]`)?.toggleAttribute('hidden', !optionShown(opt, options));
    }
}

function moduleHtml(meta) {
    const record = getModuleRecord(meta.id);
    const devices = DEVICE_KINDS.map((k) => `<button type="button" class="mst-chip" data-module="${esc(meta.id)}" data-device="${k}" aria-pressed="${record.devices[k]}">${DEVICE_LABELS[k]}</button>`).join('');
    const lists = (meta.options ?? []).filter((o) => o.list).map((opt) => listHtml(meta, opt, record.options[opt.key])).join('');
    const options = (meta.options ?? []).filter((o) => !o.list).map((opt) => optionWrap(opt, record.options, optionHtml(meta, opt, record.options[opt.key]))).join('');
    const words = [meta.name, meta.desc, ...(meta.options ?? []).flatMap((o) => [o.label, ...(o.choices ?? []).map((c) => c.label)])].join(' ').toLowerCase();
    return `
        <div class="mst-module" data-module-row="${esc(meta.id)}" data-search="${esc(words)}">
            <div class="mst-module-head">
                <label class="checkbox_label mst-module-name">
                    <input type="checkbox" data-module="${esc(meta.id)}" data-role="enabled" ${record.enabled ? 'checked' : ''}>
                    <span>${esc(meta.name)}</span>
                </label>
                <span class="mst-status" data-status-for="${esc(meta.id)}"></span>
                <button type="button" class="mst-more" data-more="${esc(meta.id)}" aria-expanded="false" title="자세히">
                    <i class="fa-solid fa-chevron-down"></i>
                </button>
            </div>
            <div class="mst-module-short">${esc(meta.short ?? meta.desc)}</div>
            <div class="mst-module-desc">${esc(meta.desc)}</div>
            <div class="mst-error" data-error-for="${esc(meta.id)}" hidden></div>
            ${lists}
            <div class="mst-module-body" data-body-for="${esc(meta.id)}" hidden>
                ${meta.internal ? '<div class="mst-internal"><i class="fa-solid fa-triangle-exclamation"></i> 실리태번 안쪽 파일을 직접 써요. 실리태번을 업데이트한 뒤 오류가 나면 이 모듈을 꺼 주세요.</div>' : ''}
                ${meta.replaces?.length ? `<div class="mst-replaces"><b>같은 일을 하는 기능 (켜기 전에 꺼 주세요)</b><ul>${meta.replaces.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
                <div class="mst-devices"><span>켜는 기기</span>${devices}</div>
                ${options}
            </div>
        </div>`;
}

function categoriesHtml() {
    return CATEGORIES.map((cat) => {
        const mods = MODULES.filter((m) => m.category === cat.key);
        if (!mods.length) return '';
        return `
            <div class="mst-category" data-tab-of="${cat.key === 'test' ? 'tools' : esc(cat.key)}">
                <div class="mst-category-title"><i class="fa-solid ${esc(cat.icon)}"></i> ${esc(cat.name)}</div>
                ${mods.map(moduleHtml).join('')}
            </div>`;
    }).join('');
}

function panelHtml({ device, safe, version }) {
    const settings = getSettings();
    const deviceOptions = [['auto', `자동 (${DEVICE_LABELS[device.detectedKind]})`], ...DEVICE_KINDS.map((k) => [k, DEVICE_LABELS[k]])]
        .map(([v, l]) => `<option value="${v}" ${settings.device === v ? 'selected' : ''}>${esc(l)}</option>`).join('');

    const safeBox = safe.active ? `
        <div class="mst-safe">
            <b><i class="fa-solid fa-shield-halved"></i> 세이프 모드</b>
            <div>${esc(SAFE_REASON_TEXT[safe.reason] ?? '')} 모든 모듈을 끈 채로 시작했어요. 모듈 설정은 그대로 남아 있어요.</div>
            <button type="button" class="menu_button" data-action="safe-off">세이프 모드 끄고 다시 불러오기</button>
        </div>` : '';

    const tabs = TABS.map((t) => `<button type="button" class="mst-tab" role="tab" data-tab="${t.key}" aria-selected="${t.key === TABS[0].key}"><i class="fa-solid ${t.icon}"></i><span>${t.name}</span></button>`).join('');
    return `
    <div id="mst-entry" class="mst-entry extension_settings">
        <div class="inline-drawer">
            <div class="inline-drawer-header mst-entry-head" role="button" tabindex="0" data-action="open" title="MyStTheme 설정 창 열기">
                <b>MyStTheme</b>
                ${version ? `<small class="mst-head-ver">v${esc(version)}</small>` : ''}
                <i class="mst-entry-icon fa-solid fa-arrow-up-right-from-square"></i>
            </div>
        </div>
    </div>
    <div id="mst-settings" class="mst-settings mst-win" role="dialog" aria-label="MyStTheme 설정" data-tab="${TABS[0].key}" hidden>
        <div class="mst-win-head">
            <b>MyStTheme</b>
            ${version ? `<small class="mst-head-ver">v${esc(version)}</small>` : ''}
            <button type="button" class="mst-win-x" data-action="close" title="닫기"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <label class="mst-win-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="search" data-role="search" placeholder="기능 찾기 (이름·설명·옵션)" autocomplete="off">
        </label>
        <div class="mst-win-tabs" role="tablist">${tabs}</div>
        <div class="mst-win-body">
                ${safeBox}
                <div class="mst-modules">${categoriesHtml()}</div>
                <div class="mst-search-empty" data-role="search-empty" hidden>찾는 기능이 없어요.</div>

                <div class="mst-tools-tab" data-tab-of="tools">
                <div class="mst-summary" data-role="summary"></div>

                <label class="mst-opt mst-opt-row" for="mst-device">
                    <span>기기 종류</span>
                    <select id="mst-device" class="text_pole" data-role="device">${deviceOptions}</select>
                </label>
                <details class="mst-tools">
                    <summary>설정 옮기기</summary>
                    <div class="mst-tools-body">
                        <div class="mst-hint">PC에서 맞춘 설정을 폰이나 아이패드로 옮길 때 써요.</div>
                        <div class="mst-buttons">
                            <button type="button" class="menu_button" data-action="export-copy">복사하기</button>
                            <button type="button" class="menu_button" data-action="export-file">파일로 저장</button>
                            <button type="button" class="menu_button" data-action="import-paste">붙여넣어 가져오기</button>
                            <button type="button" class="menu_button" data-action="import-file">파일에서 가져오기</button>
                            <input type="file" accept=".json,application/json" data-role="import-file" hidden>
                        </div>
                    </div>
                </details>

                <details class="mst-tools">
                    <summary>오류 기록 <span class="mst-log-count" data-role="log-count"></span></summary>
                    <div class="mst-tools-body">
                        <div class="mst-hint">문제가 생기면 여기 내용을 복사해서 보내 주세요.</div>
                        <textarea class="text_pole mst-log" data-role="log" readonly rows="8"></textarea>
                        <div class="mst-buttons">
                            <button type="button" class="menu_button" data-action="log-copy">복사하기</button>
                            <button type="button" class="menu_button" data-action="log-clear">지우기</button>
                        </div>
                    </div>
                </details>

                <details class="mst-tools">
                    <summary>문제 해결</summary>
                    <div class="mst-tools-body">
                        <div class="mst-hint">화면이 깨져서 설정을 못 열 때는 주소 끝에 <code>?mst-safe</code>를 붙여 열면 모든 모듈이 꺼진 채로 시작해요.</div>
                        <div class="mst-buttons">
                            ${safe.active ? '' : '<button type="button" class="menu_button" data-action="safe-on">세이프 모드로 다시 시작</button>'}
                        </div>
                        <div class="mst-diag" data-role="diag"></div>
                        <div class="mst-hint">무거운 CSS 규칙 세기: 테마·확장 CSS 가운데 화면을 자주 통째로 다시 계산하게 하는 규칙(body:has 같은 것)을 세요. 한 번만 세고 아무것도 바꾸지 않아요.</div>
                        <div class="mst-buttons">
                            <button type="button" class="menu_button" data-action="css-count">무거운 CSS 규칙 세기</button>
                            <button type="button" class="menu_button" data-action="css-copy" hidden>결과 복사</button>
                        </div>
                        <textarea class="text_pole mst-log" data-role="css-count" readonly rows="8" hidden></textarea>
                    </div>
                </details>

                <details class="mst-tools">
                    <summary>느린 곳 찾기</summary>
                    <div class="mst-tools-body">
                        <div class="mst-hint">채팅 크기 보기: 지금 열린 채팅 파일이 무엇으로 채워져 있는지(답 글·추론·스와이프 등) 크기를 보여 줘요.</div>
                        <div class="mst-hint">시작 시간 보기: 이번에 실리태번을 켤 때 단계마다(확장·캐릭터 목록·설정·채팅) 얼마나 걸렸는지 보여 줘요. 새로고침한 직후에 눌러 주세요.</div>
                        <div class="mst-hint">설정 크기 보기: 실리태번이 켤 때마다 받는 설정이 무엇으로 채워져 있는지 보여 줘요. 설정을 한 번 더 받아서 몇 초 걸릴 수 있어요.</div>
                        <div class="mst-hint">셋 다 보기만 하고 아무것도 바꾸지 않아요.</div>
                        <div class="mst-buttons">
                            <button type="button" class="menu_button" data-action="chat-size">채팅 크기 보기</button>
                            <button type="button" class="menu_button" data-action="boot-time">시작 시간 보기</button>
                            <button type="button" class="menu_button" data-action="settings-size">설정 크기 보기</button>
                            <button type="button" class="menu_button" data-action="speed-copy" hidden>결과 복사</button>
                        </div>
                        <textarea class="text_pole mst-log" data-role="speed" readonly rows="12" hidden></textarea>
                    </div>
                </details>

                <details class="mst-tools" data-role="later-box">
                    <summary>확장 나중에 켜기</summary>
                    <div class="mst-tools-body">
                        <label class="mst-stash-row mst-later-row">
                            <input type="checkbox" data-role="update-later">
                            <span class="mst-stash-name">확장 업데이트 확인도 나중에<small class="mst-later-note">실리태번은 하루에 한 번, 그날 처음 켤 때 확장마다 새 버전이 있는지 확인해요. 켜 두면 화면이 뜨고 1분 뒤부터 하나씩, 답을 받지 않을 때만 확인해요. 확장 관리 창을 열면 바로 확인해요.</small></span>
                        </label>
                        <div class="mst-hint">실리태번은 확장을 하나씩 차례로 켜고, 다 켜질 때까지 화면이 안 떠요. 여기서 고른 확장은 화면이 먼저 뜬 뒤에 켜져요. 그 확장의 버튼은 그만큼 늦게 나타나요. 새로고침하면 적용돼요.</div>
                        <div class="mst-hint">새로고침하자마자 메시지를 보내면, 고른 확장이 다 켜질 때까지 몇 초 기다렸다가 보내요. "그대로 두는 게 좋아요"라고 적힌 확장은 처음부터 켜 두세요.</div>
                        <div class="mst-later" data-role="later"></div>
                    </div>
                </details>

                <details class="mst-tools" data-role="plugin-box">
                    <summary>서버 플러그인</summary>
                    <div class="mst-tools-body">
                        <div class="mst-hint" data-role="plugin-now">확인하는 중…</div>
                        <div class="mst-buttons">
                            <button type="button" class="menu_button" data-action="plugin-update" hidden>플러그인 업데이트</button>
                            <button type="button" class="menu_button" data-action="plugin-copy" hidden>설치 명령 복사</button>
                        </div>
                    </div>
                </details>

                <details class="mst-tools" data-role="stash-box">
                    <summary>프리셋·테마 보관함</summary>
                    <div class="mst-tools-body">
                        <div class="mst-hint">안 쓰는 채팅 완성 프리셋과 UI 테마를 보관함에 넣으면 실리태번이 켤 때 읽지 않아서 시작이 빨라져요. 지우는 게 아니라 옮기기만 해서 언제든 꺼낼 수 있어요. 바꾼 뒤 새로고침하면 실리태번 목록에 반영돼요. MST 서버 플러그인이 필요해요.</div>
                        <div class="mst-stash" data-role="stash"></div>
                    </div>
                </details>

                <div class="mst-version">MyStTheme ${esc(version)}</div>
                </div>
        </div>
    </div>
    <div id="mst-win-shade" hidden></div>`;
}

/**
 * @param {{ baseUrl: string, device: any, safe: {active: boolean, reason: string|null}, applyDeviceOverride: () => Promise<void> }} env
 */
export async function mountPanel(env) {
    const { device, safe } = env;
    const host = document.getElementById('extensions_settings2') ?? document.getElementById('extensions_settings');
    if (!host) {
        log.warn('Extensions panel not found');
        return;
    }

    let version = '';
    try {
        version = (await (await fetch(new URL('manifest.json', env.baseUrl))).json()).version ?? '';
    } catch { /* version is only informative */ }

    const tmp = document.createElement('div');
    tmp.innerHTML = panelHtml({ device, safe, version });
    const entry = /** @type {HTMLElement} */ (tmp.querySelector('#mst-entry'));
    const root = /** @type {HTMLElement} */ (tmp.querySelector('#mst-settings'));
    const shade = /** @type {HTMLElement} */ (tmp.querySelector('#mst-win-shade'));
    host.append(entry);
    // the window lives on <body>: the drawer it opens from is closed (display: none) most of the time
    document.body.append(shade, root);
    const $ = (sel) => root.querySelector(sel);

    function refreshModule(id) {
        const info = statusInfo(id, device.kind, safe.active);
        const badge = root.querySelector(`[data-status-for="${CSS.escape(id)}"]`);
        if (badge) {
            badge.textContent = info.text;
            badge.dataset.state = info.cls;
            badge.toggleAttribute('data-plain', !!info.plain); // says no more than the switch does
        }
        const errorBox = root.querySelector(`[data-error-for="${CSS.escape(id)}"]`);
        const state = getModuleState(id);
        if (errorBox) {
            errorBox.hidden = !(state?.status === 'error' && state.error);
            errorBox.textContent = state?.error ? `오류: ${state.error}` : '';
        }
    }

    function refreshSummary() {
        const running = MODULES.filter((m) => getModuleState(m.id)?.status === 'on').length;
        const width = Math.round(window.innerWidth);
        $('[data-role="summary"]').innerHTML =
            `<span><i class="fa-solid fa-display"></i> ${esc(DEVICE_LABELS[device.kind])}${device.isIPad ? ' (아이패드)' : device.isIOS ? ' (iOS)' : ''} · 너비 ${width}px</span>` +
            `<span><i class="fa-solid fa-cubes"></i> 켜진 모듈 ${running}/${MODULES.length}</span>`;
        const patches = listPatches();
        $('[data-role="diag"]').textContent =
            `감시 ${observerCount()}개 · 가로채기 ${patches.length}개${patches.length ? ` (${patches.map((p) => `${p.owner}: ${p.label}`).join(', ')})` : ''}`;
    }

    function refreshLog() {
        const entries = getEntries();
        const errors = entries.filter((e) => e.level === 'error').length;
        $('[data-role="log"]').value = formatEntries();
        $('[data-role="log-count"]').textContent = errors ? `(${errors})` : '';
    }

    function refreshAll() {
        for (const m of MODULES) refreshModule(m.id);
        refreshSummary();
    }

    refreshAll();
    refreshLog();
    // While the panel is folded, log lines and resizes (the phone keyboard sends many) only mark it
    // stale; it catches up when it is opened.
    const isOpen = () => !root.hidden;
    let staleSummary = false;
    let staleLog = false;
    onModuleState((id) => {
        refreshModule(id);
        if (isOpen()) refreshSummary(); else staleSummary = true;
    });
    onLog(() => { if (isOpen()) refreshLog(); else staleLog = true; });
    window.addEventListener('resize', () => { if (isOpen()) refreshSummary(); else staleSummary = true; }, { passive: true });
    window.addEventListener('resize', () => { if (isOpen()) place(); }, { passive: true });
    window.visualViewport?.addEventListener('resize', () => { if (isOpen()) place(); });

    /* ---------- the window ---------- */

    /** Place it from the top-left (SillyTavern's html transform moves fixed boxes; bottom would go off screen). */
    function place() {
        const vw = window.innerWidth;
        const vh = window.visualViewport?.height ?? window.innerHeight;
        const full = document.documentElement.classList.contains('mst-sky'); // the new theme fills the screen (its sky/settings.js)
        const w = full ? vw : Math.min(560, vw - 16);
        const h = full ? vh : Math.min(820, vh - 16);
        const left = Math.round((vw - w) / 2);
        const top = full ? 0 : Math.round(Math.max(8, (vh - h) / 2));
        root.style.width = `${w}px`;
        root.style.height = `${h}px`;
        for (const [el, x, y] of [[root, left, top], [shade, 0, 0]]) {
            el.style.left = `${x}px`;
            el.style.top = `${y}px`;
            const r = el.getBoundingClientRect();
            if (Math.abs(r.left - x) > 0.5) el.style.left = `${Math.round(2 * x - r.left)}px`;
            if (Math.abs(r.top - y) > 0.5) el.style.top = `${Math.round(2 * y - r.top)}px`;
        }
    }
    function openWin() {
        shade.hidden = false;
        root.hidden = false;
        place();
        if (staleSummary) { staleSummary = false; refreshSummary(); }
        if (staleLog) { staleLog = false; refreshLog(); }
    }
    function closeWin() {
        root.hidden = true;
        shade.hidden = true;
    }
    entry.addEventListener('click', openWin);
    entry.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openWin(); } });
    shade.addEventListener('pointerdown', (e) => { e.preventDefault(); closeWin(); });
    // SillyTavern closes its open drawer on any press outside it (on <html>); a press in this window or on
    // its shade should leave the extensions drawer under it as it was.
    for (const el of [root, shade]) for (const type of ['mousedown', 'touchstart']) el.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    // Escape closes only this window (SillyTavern would close the drawer under it too)
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !isOpen()) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        closeWin();
    }, true);

    function showTab(key) {
        root.dataset.tab = key;
        root.querySelectorAll('.mst-tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === key)));
        $('.mst-win-body').scrollTop = 0;
    }

    // Search: every tab at once, modules whose name, description or option words hold all the typed words.
    function runSearch() {
        const q = $('[data-role="search"]').value.trim().toLowerCase();
        root.classList.toggle('mst-searching', !!q);
        const words = q.split(/\s+/).filter(Boolean);
        let shown = 0;
        root.querySelectorAll('.mst-module').forEach((m) => {
            const hit = !q || words.every((w) => m.dataset.search.includes(w));
            m.hidden = !hit;
            if (hit) shown++;
        });
        root.querySelectorAll('.mst-category').forEach((c) => { c.hidden = !!q && !c.querySelector('.mst-module:not([hidden])'); });
        $('[data-role="search-empty"]').hidden = !q || shown > 0;
    }
    $('[data-role="search"]').addEventListener('input', runSearch);

    // Module switches, device chips, options
    root.addEventListener('change', (event) => {
        const el = /** @type {HTMLInputElement} */ (event.target);
        if (el.dataset.role === 'enabled') {
            getModuleRecord(el.dataset.module).enabled = el.checked;
            saveSettings();
            syncModules().then(refreshAll);
            refreshModule(el.dataset.module);
            return;
        }
        if (el.dataset.role === 'device') {
            getSettings().device = el.value;
            saveSettings();
            env.applyDeviceOverride().then(refreshAll);
            return;
        }
        if (el.dataset.key) {
            let value;
            if (el.dataset.type === 'checks') {
                const group = el.closest('.mst-opt-checks-list');
                value = [...group.querySelectorAll('input[data-type="checks"]')].filter((i) => i.checked).map((i) => i.dataset.value);
            } else {
                value = el.dataset.type === 'bool' ? el.checked : el.dataset.type === 'number' ? Number(el.value) : el.value;
            }
            const stored = setModuleOption(el.dataset.module, el.dataset.key, value);
            if (el.dataset.type === 'number' && String(stored) !== el.value) el.value = String(stored);
            notifyOptionChange(el.dataset.module, el.dataset.key);
            syncWhen(root, el.dataset.module);
        }
    });

    // Choosing a theme from the list means wanting to see it, also the one already marked (no change event then).
    root.addEventListener('click', (event) => {
        const pick = event.target.closest?.('.mst-picks input');
        const box = pick && root.querySelector(`input[data-role="enabled"][data-module="${CSS.escape(pick.dataset.module)}"]`);
        if (box && !box.checked) box.click();
    });

    $('[data-role="later-box"]')?.addEventListener('toggle', async (e) => {
        if (!e.currentTarget.open) return;
        const { showLater, showUpdateLater } = await import('./ext-later.js');
        showUpdateLater($('[data-role="update-later"]'));
        showLater($('[data-role="later"]'));
    });
    // 서버 플러그인: which one is installed, and what can be done about it
    async function showPlugin() {
        const { pluginState } = await import('../core/plugin.js');
        const p = await pluginState();
        $('[data-role="plugin-now"]').textContent = p.next ? `${p.next} 파일을 넣어 뒀어요. 실리태번을 껐다 켜면 바뀌어요.` : !p.now
            ? '설치되어 있지 않아요. 첫 화면을 테마 그림으로 바꾸고, 보관함과 가벼운 설정 읽기를 쓰게 해 줘요. 아래 명령을 터묵스에 붙여넣으면 설치돼요.'
            : !p.old ? `지금 ${p.now}, 가장 새 판이에요.`
                : p.self ? `지금 ${p.now}, 새 판은 ${p.latest}이에요. 버튼을 누르면 깃허브에서 새 파일을 받아 와요(저장소가 공개일 때만 돼요). 그다음 실리태번을 껐다 켜면 바뀌어요.`
                    : `지금 ${p.now}, 새 판은 ${p.latest}이에요. 이번 한 번만 아래 명령을 터묵스에 붙여넣어 주세요. 다음부터는 여기 버튼으로 바꿀 수 있어요.`;
        $('[data-action="plugin-update"]').hidden = !(p.old && p.self) || !!p.next;
        $('[data-action="plugin-copy"]').hidden = !(!p.now || (p.old && !p.self));
    }
    $('[data-role="plugin-box"]')?.addEventListener('toggle', (e) => { if (e.currentTarget.open) showPlugin(); });
    // 보관함: fill the lists when opened
    $('[data-role="stash-box"]')?.addEventListener('toggle', async (e) => {
        if (!e.currentTarget.open) return;
        const { showStash } = await import('./stash.js');
        showStash($('[data-role="stash"]'));
    });
    root.addEventListener('click', async (event) => {
        const stashBtn = event.target.closest?.('[data-stash-kind]');
        if (stashBtn) {
            const { stashClick } = await import('./stash.js');
            stashClick($('[data-role="stash"]'), stashBtn);
            return;
        }
        const target = /** @type {HTMLElement} */ (event.target);

        const tab = target.closest('.mst-tab');
        if (tab instanceof HTMLElement) {
            showTab(tab.dataset.tab);
            return;
        }
        if (target.closest('[data-action="close"]')) {
            closeWin();
            return;
        }

        const chip = target.closest('[data-device]');
        if (chip instanceof HTMLElement && chip.dataset.module) {
            const record = getModuleRecord(chip.dataset.module);
            const kind = chip.dataset.device;
            record.devices[kind] = !record.devices[kind];
            chip.setAttribute('aria-pressed', String(record.devices[kind]));
            saveSettings();
            syncModules().then(refreshAll);
            refreshModule(chip.dataset.module);
            return;
        }

        const more = target.closest('[data-more]');
        if (more instanceof HTMLElement) {
            const body = root.querySelector(`[data-body-for="${CSS.escape(more.dataset.more)}"]`);
            if (body instanceof HTMLElement) {
                body.hidden = !body.hidden;
                more.setAttribute('aria-expanded', String(!body.hidden));
                more.closest('.mst-module')?.classList.toggle('mst-open', !body.hidden);
            }
            return;
        }

        const action = target.closest('[data-action]')?.getAttribute('data-action');
        if (!action) return;
        try {
            await runAction(action);
        } catch (error) {
            log.error(`Action ${action} failed`, error);
            toast('error', error?.message ?? String(error));
        }
    });

    $('[data-role="import-file"]').addEventListener('cancel', (e) => e.stopPropagation()); // must not close a popup around it
    $('[data-role="import-file"]').addEventListener('change', async (event) => {
        const input = /** @type {HTMLInputElement} */ (event.target);
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        try {
            applyImport(await file.text());
        } catch (error) {
            toast('error', `가져오지 못했어요: ${error?.message ?? error}`);
        }
    });

    function applyImport(text) {
        importSettings(text);
        // Rebuild the module list so every control shows the imported values.
        $('.mst-modules').innerHTML = categoriesHtml();
        runSearch();
        $('[data-role="device"]').value = getSettings().device;
        env.applyDeviceOverride().then(refreshAll);
        refreshAll();
        toast('success', '설정을 가져왔어요.');
    }

    async function runAction(action) {
        switch (action) {
            case 'export-copy': {
                const ok = await copyText(exportSettings());
                toast(ok ? 'success' : 'warning', ok ? '설정을 복사했어요.' : '복사하지 못했어요. 파일로 저장을 써 주세요.');
                break;
            }
            case 'export-file':
                downloadText('MyStTheme-settings.json', exportSettings());
                break;
            case 'import-paste': {
                const { callGenericPopup, POPUP_TYPE } = SillyTavern.getContext();
                const text = await callGenericPopup('복사해 둔 MyStTheme 설정을 붙여넣어 주세요.', POPUP_TYPE.INPUT, '', { rows: 10 });
                if (typeof text === 'string' && text.trim()) {
                    try {
                        applyImport(text);
                    } catch (error) {
                        toast('error', `가져오지 못했어요: ${error?.message ?? error}`);
                    }
                }
                break;
            }
            case 'import-file':
                $('[data-role="import-file"]').click();
                break;
            case 'log-copy': {
                const ok = await copyText(formatEntries() || '(기록 없음)');
                toast(ok ? 'success' : 'warning', ok ? '오류 기록을 복사했어요.' : '복사하지 못했어요. 칸을 길게 눌러 직접 복사해 주세요.');
                break;
            }
            case 'log-clear':
                clearEntries();
                break;
            case 'css-count': {
                const { heavyCssReport } = await import('./css-check.js');
                const box = $('[data-role="css-count"]');
                box.value = heavyCssReport().text;
                box.hidden = false;
                $('[data-action="css-copy"]').hidden = false;
                break;
            }
            case 'css-copy': {
                const ok = await copyText(String($('[data-role="css-count"]').value || ''));
                toast(ok ? 'success' : 'warning', ok ? '결과를 복사했어요.' : '복사하지 못했어요. 칸을 길게 눌러 직접 복사해 주세요.');
                break;
            }
            case 'chat-size':
            case 'boot-time':
            case 'settings-size': {
                const m = await import('./speed-check.js');
                const box = $('[data-role="speed"]');
                box.hidden = false;
                box.value = '재는 중…';
                try {
                    box.value = action === 'chat-size' ? m.chatSizeReport() : action === 'boot-time' ? await m.bootTimeReport() : await m.settingsSizeReport();
                } catch (err) {
                    box.value = `재지 못했어요: ${err?.message ?? err}`;
                }
                box.hidden = false;
                $('[data-action="speed-copy"]').hidden = false;
                break;
            }
            case 'speed-copy': {
                const ok = await copyText(String($('[data-role="speed"]').value || ''));
                toast(ok ? 'success' : 'warning', ok ? '결과를 복사했어요.' : '복사하지 못했어요. 칸을 길게 눌러 직접 복사해 주세요.');
                break;
            }
            case 'plugin-update': {
                const btn = $('[data-action="plugin-update"]');
                btn.disabled = true;
                try {
                    const { updatePlugin } = await import('../core/plugin.js');
                    const v = await updatePlugin();
                    btn.hidden = true;
                    $('[data-role="plugin-now"]').textContent = `${v} 파일을 넣었어요. 실리태번을 껐다 켜면 바뀌어요.`;
                    toast('success', '플러그인을 바꿨어요. 실리태번을 껐다 켜 주세요.');
                } finally {
                    btn.disabled = false;
                }
                break;
            }
            case 'plugin-copy': {
                const { INSTALL } = await import('../core/plugin.js');
                const ok = await copyText(INSTALL);
                toast(ok ? 'success' : 'warning', ok ? '설치 명령을 복사했어요. 터묵스에 붙여넣어 주세요.' : '복사하지 못했어요.');
                break;
            }
            case 'safe-on':
                setSafeModeAndReload(true);
                break;
            case 'safe-off':
                setSafeModeAndReload(false);
                break;
        }
    }
}
