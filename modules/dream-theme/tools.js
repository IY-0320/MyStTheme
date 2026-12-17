// Dreamcore theme: everything the toolbox can press, in one list.
//
// Used by the half moon's toolbox (dial.js) and by "꺼내기" (side.js), which
// lets the person put up to five of these on the side panel.
// Each item presses SillyTavern's (or that extension's) own control, so it
// works the same as the original.
//
// Item keys stay the same between visits so a chosen shortcut can be found again:
//   st:<≡ menu id>, wand:<wand menu key>, drawer:<top bar holder id>

import { readMenu, press as pressWand } from '../wand-drawer/menu.js';

// ≡ menu items: [id, label, group]
export const ST_OPTIONS = [
    ['option_impersonate', '대신 쓰기', 'reply'],
    ['option_continue', '이어서', 'reply'],
    ['option_delete_mes', '지우기', 'reply'],
    ['option_toggle_logprobs', '토큰 확률', 'reply'],
    ['option_start_new_chat', '새 대화', 'chat'],
    ['option_select_chat', '대화 기록', 'chat'],
    ['option_new_bookmark', '책갈피', 'chat'],
    ['option_back_to_main', '원래 대화로', 'chat'],
    ['option_toggle_AN', '저자 노트', 'chat'],
    ['option_toggle_CFG', 'CFG', 'chat'],
    ['option_convert_to_group', '단체로', 'chat'],
    ['option_close_chat', '대화 닫기', 'chat'],
];
// left out of the toolbox: on the bottom row / the half moon already
const ST_SKIP = new Set(['option_regenerate', 'option_settings']);

// Top bar drawers: [holder id, label]
export const DRAWERS = [
    ['sys-settings-button', '연결'],
    ['ai-config-button', 'AI 응답'],
    ['advanced-formatting-button', '서식'],
    ['WI-SP-button', '로어북'],
    ['persona-management-button', '페르소나'],
    ['backgrounds-button', '배경'],
    ['extensions-settings-button', '확장'],
    ['user-settings-button', '사용자 설정'],
    ['rightNavHolder', '캐릭터'],
];

export const GROUPS = [['reply', '이 답변'], ['chat', '이 대화'], ['wand', '마법봉'], ['settings', '설정']];

const shown = (el) => !!el && getComputedStyle(el).display !== 'none';

/** Open a top bar drawer (does nothing when it is open already). */
export function openDrawer(holderId) {
    const toggle = document.querySelector(`#${holderId} > .drawer-toggle`);
    const content = document.querySelector(`#${holderId} > .drawer-content`);
    if (!toggle) return false;
    if (content?.classList.contains('openDrawer')) return true;
    toggle.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
}

/** SillyTavern decides these three only when its ≡ menu opens: decide the same way here. */
function applies(c, id, el) {
    const group = !!c.groupId;
    const hasChat = group || !!c.characters?.[c.characterId]?.chat;
    if (id === 'option_back_to_main') return !!c.chatMetadata?.main_chat;
    if (id === 'option_new_bookmark') return !!c.chatMetadata?.main_chat || hasChat;
    if (id === 'option_convert_to_group') return !group;
    return shown(el);
}

/**
 * Everything that can be pressed right now.
 * @param {any} c SillyTavern context
 * @param {{ all?: boolean }} [opt] all: keep ≡ items that do not apply right now (for choosing shortcuts)
 * @returns {{ key: string, group: string, label: string, icon: string, run: () => any }[]}
 */
export function collectTools(c, opt = {}) {
    const items = [];
    const known = new Set();
    for (const [id, label, group] of ST_OPTIONS) {
        known.add(id);
        const el = document.getElementById(id);
        if (!el || (!opt.all && !applies(c, id, el))) continue;
        items.push({ key: `st:${id}`, group, label, icon: el.querySelector('i')?.className || 'fa-solid fa-circle', run: () => $(el).trigger('click') });
    }
    // anything else in the ≡ menu (other extensions add rows there too)
    for (const el of document.querySelectorAll('#options .options-content > a, #options .options-content > div')) {
        if (!el.id || known.has(el.id) || ST_SKIP.has(el.id) || (!opt.all && !shown(el))) continue;
        const label = el.textContent.replace(/\s+/g, ' ').trim();
        if (!label) continue;
        items.push({ key: `st:${el.id}`, group: 'chat', label, icon: el.querySelector('i')?.className || 'fa-solid fa-circle', run: () => $(el).trigger('click') });
    }
    for (const it of readMenu()) {
        items.push({ key: `wand:${it.key}`, group: 'wand', label: it.label, icon: it.icon.fa || 'fa-solid fa-cube', run: () => pressWand(it.key) });
    }
    for (const [holder, label] of DRAWERS) {
        const toggle = document.querySelector(`#${holder} > .drawer-toggle`);
        if (!toggle) continue;
        const icon = toggle.querySelector('.drawer-icon');
        const fa = icon ? [...icon.classList].filter(x => x.startsWith('fa')).join(' ') : '';
        items.push({ key: `drawer:${holder}`, group: 'settings', label, icon: fa || 'fa-solid fa-gear', run: () => openDrawer(holder) });
    }
    return items;
}

/** Press one item by its key. Returns false when it is not there right now. */
export function runTool(c, key) {
    const it = collectTools(c).find(x => x.key === key);
    if (!it) return false;
    it.run();
    return true;
}
