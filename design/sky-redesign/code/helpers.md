> 0.1.151 코드를 읽고 적은 지도 (도우미 파일). 줄 번호는 그때 기준이라 조금 어긋날 수 있어요. 순서는 `../PLAN.md`.

# dream-theme helper files: what each does and what can be reused

Paths are relative to `modules/dream-theme/` unless noted. Read from code only; nothing was run.

## Shared facts
- `index.js:220-243` starts, in order: chat, tuck, side, quick, preset, drawers, lobby, loading, motion, toast faces, dial. `warmFonts` is a dynamic import (:156).
- Wiring:
  - `chat.hooks.onDial = dial.open`
  - `side.hooks.menu = dial.openTools`
  - `side.hooks.quick` = close preset, toggle quick
  - `side.hooks.preset` = close quick, toggle preset
- Cleanup goes through `ctx` (`ctx.cleanup/listen/on/observe`, `core/context.js`).
- `ctx.data()` is the module record's `.data`, saved by `ctx.saveData()`. **It is per module id**, so a new module id starts with empty `data.qr.set` and `data.side.*`.
- CSS is scoped to `html.mst-dream`, and `style.css` @imports the rest.
- `tuck.js:69` tests `/\bmst-(dial|qr|preset)-open\b/` on `<html>`. Set the same classes, or a chat tap that closes a panel will also tuck the input.
- Other modules that depend on the old theme:
  - `html.mst-dream`: `light-ui/index.js:18-65`, `bg-shrink/index.js:117`, `status-board/index.js:1016` (`mst-dream-still`), `css-editor/style.css:57`
  - module id `dream-theme`: `core/plugin.js:31,33,59`

## qr.js: quick reply panel
**Export:** `startQuick(ctx)` → `{open, close, toggle, isOpen, render}`, or null without `#form_sheld`. Only index.js calls it.

**DOM**
- `#mst-qr` (uses `hidden`), appended to `#form_sheld` under the input: `.mst-qr-head/-title/-kb`, `.mst-qr-tabs > .mst-qr-tab[data-set]`, `.mst-qr-body`, `.mst-qr-foot`.
- Cells: `.mst-qr-b[data-i]`, plus `.mst-qr-folder` or `.mst-qr-make`.
- `<html>` gets `mst-qr-open`.

**Needs:** `globalThis.quickReplyApi`; without it `open()` only shows a toast. `side.css:239` hides `#qr--bar`.

**Storage:** `data.qr.set` = last tab.

**Sets**
- `barSets` (:25): `settings.config.setList`, then `settings.chatConfig.setList`; visible only, deduplicated by name.
- `allSetNames` (:39) uses `listSets()` and feeds the forms.
- The grid skips `isHidden` buttons.
- `chip` (:142) shows icon, label, or "(이름 없음)". The label is dropped if there is an icon and no `showLabel`.

**Folders**
- A folder is a quick reply whose `contextList` has an entry with `.set` (`hasFolder` :22).
- Tapping pushes `{qr, message, labels, hierarchy, run}` onto `path` (:382) and calls `renderFolder` (:172).
- Each linked set is a section; `.mst-qr-sub` titles appear only with more than one link.
- `folderItems` (:48): a set linked to its own button shows only its hidden buttons that have an icon. Other sets show their non-hidden buttons.
- Nested folders use the same path; `hierarchy` skips sets already entered (loop guard).
- `chainMessage` (:53): if `link.isChained`, prefix `parent | `.
- `runChild` (:232) clones the quick reply, replaces `%%parent%%` / `%%parent-N%%` from `labels`, then calls `set.execute(clone)`. Top-level buttons call `q.execute()`.
- "▶ 이 버튼 실행" (`self`) appears only when the folder has a message.

**Create:** `renderMake` (:198) and `makeFolder` (:250)
- Fields: `.mst-qr-name`, `.mst-qr-target`, checkboxes `name="in"`. The target set is left out of the checkboxes.
- Reuses an existing button with that label (`getQrByLabel`), else `createQuickReply(target, label, {message: ''})`.
- Then `createContextItem(target, qr.id, name, false)` per set. The target becomes the current tab.
- "＋ 폴더 만들기" shows only at the top level.

**Long press:** 500 ms, cancelled by 10 px of movement; `skipClick` swallows the click that follows.
- Normal button: `qr.showEditor()`.
- Folder: `renderEdit` (:215) with three actions:
  - 저장: `saveFolder` diffs with `deleteContextItem` / `createContextItem`
  - 실리태번 편집기로
  - 폴더 풀기: `dropFolder`, after a confirm. An empty message deletes the button (`deleteQuickReply`); otherwise `clearContextMenu`.
- After saving a nested folder, `path` is kept.

**Opening and closing**
- Opens from the dial, side shortcut `quick`, and a capture click on `#stt-qr-toggle, #stqa_qr_arrow, #qr_toggle_button` (:117).
- Closes on "⌨ 키보드로" (which also focuses the input), focus on `#send_textarea`, toggle, or opening presets from the dial.
- It stays open after running a button. No Escape or outside-tap close. `CHAT_CHANGED` resets it to the grid.

**Reusable:** :21-55, `runChild`, `runSafe`, the path model, and the API calls in make/save/drop. Make/save read form fields from `body`, so pass values in instead.
**View:** `chip`, `render*`, `setChecks`.
**`acts[]` is rebuilt on every render**, so `data-i` is valid only for the current one.

## preset.js: preset panel
**Export:** `startPreset(ctx)`, same API shape; null without `#sheld`. Only index.js calls it.

**DOM:** `#mst-preset` in `#sheld`: `.mst-pr-head/-x`, `.mst-pr-scroll`, `.mst-pr-list > .mst-pr-item[data-i]`, `.mst-pr-prompts > .mst-pr-row[data-pm][role=switch]`, `.mst-pr-btns [data-drawer]`. `<html>` gets `mst-preset-open`. No storage.

**Functions to keep**
- Preset list with model and temperature (`noteOf` :29); ✓ marks the current one.
- `pick` (:192): `getPresetManager().findPreset`, then `selectPreset`.
- Prompt switches, only when `mainApi === 'openai'`: `promptRows` (:61) reads `chatCompletionSettings.prompts` and `prompt_order`, character_id 100001 only.
- `flip` (:207): if SillyTavern's own switch (`#completion_prompt_manager_list li[data-pm-identifier] .prompt-manager-toggle-action`) exists and agrees with the data, click it. Otherwise change `entry.enabled` and call `saveSettingsDebounced`.
- Drawer buttons: 로어북 `WI-SP-button`, 서식 `advanced-formatting-button`, 연결 `sys-settings-button`, 세부 값 `ai-config-button`.

**Behaviour to keep**
- Redraws wait while a finger is down, then 300 ms (:107-125). `put` skips unchanged HTML.
- `follow` watches the prompt list while the panel is open.
- Refreshes on `PRESET_CHANGED`, `OAI_PRESET_CHANGED_AFTER`, `MAIN_API_CHANGED`, `SETTINGS_UPDATED`.
- **Outside `pointerdown` closes it, except on the selectors at :246.** Add the new menu's opener there, or toggle will close and reopen it.

**Reusable:** :16-79, `flip`, and `pick` minus its button disabling (:197). **View:** the template and `render`.

## tools.js and wand-menu.js: pure logic, reuse as they are
**tools.js** (imported by dial, side, preset, lobby)
- Exports `ST_OPTIONS`, `DRAWERS`, `GROUPS`, `openDrawer(holderId)`, `collectTools(c, {all})`, `runTool(c, key)`.
- Items are `{key, group, label, icon, run}`. Keys are `st:<id>`, `wand:<key>`, `drawer:<holder>`. **`data.side.shorts` stores these keys; do not change the format.**
- Groups:
  - reply: 대신 쓰기, 이어서, 지우기, 토큰 확률
  - chat: 새 대화, 대화 기록, 책갈피, 원래 대화로, 저자 노트, CFG, 단체로, 대화 닫기, plus rows other extensions add to `#options`
  - wand: the live wand menu
  - settings: 9 top-bar drawers (연결, AI 응답, 서식, 로어북, 페르소나, 배경, 확장, 사용자 설정, 캐릭터)
- `option_regenerate` and `option_settings` are left out (:29).
- `openDrawer` never closes an open drawer.

**wand-menu.js** (used only by tools.js)
- `readMenu()` returns `{key, label, icon: {fa} | {node}, on, el}` from `#extensionsMenu`; `press(key)` clicks the original row. Rows are never moved.
- `collectTools` drops `on` and replaces svg/img icons with `fa-cube`.

## dial.js: half moon and toolbox
**Export:** `startDial(ctx, side)` → `{open, close, isOpen, toggleTools, buildTools, openTools}`. index.js uses `open` and `openTools`.

**DOM:** `#mst-dial` on `body`: `.mst-dial-shade`, `.mst-dial-tools`, `.mst-dial-find`, `.mst-dial-groups > .mst-dial-group[data-group] .mst-dial-chip[data-i][data-name]`, `.mst-dial-moon`, `.mst-dial-b[data-act]`, `.mst-dial-write`. `<html>` gets `mst-dial-open`. No storage.

**Actions (:170)**

| act | does |
|---|---|
| lobby | `#option_close_chat` click |
| library | dispatches `mst:char-shelf-open` (`detail.handled`, answered by `modules/char-shelf/index.js:1026`); else `rightNavHolder` + `#rm_button_characters` |
| preset, quick | `side.runShortcut(id)` |
| again | `#option_regenerate` click |
| tools | toolbox, with search by name |
| settings | drawer `user-settings-button` |
| write | close, focus `#send_textarea` |

- The design's new pill menu drops the dial and adds 페르소나 (`persona-management-button`). "쓰기" is not in its list; decide where it goes.
- Preset and quick depend on `side`; with no side panel, call the panels directly.
- Closes on shade tap, Escape, `CHAT_CHANGED`, or any action. `open()` hides `#options`.

**Reusable:** `run` (:134, close, then act on the next frame), `openLibrary`, `filter`, `fixTransform` (:29; SillyTavern's `html` transform shifts fixed elements). **View:** `MOON`, templates, `buildTools`.

**Side panel exception:** `side.js:188-190` sends its 프리셋 shortcut to the AI response drawer, so only the dial opens the preset panel.

## drawers.js
- `startDrawers(ctx)`, called only by index.js.
- Prepends `.mst-dx > button.mst-dx-b` (✕) to `#top-settings-holder .drawer > .drawer-content`, `#left-nav-panel`, `#right-nav-panel`.
- `closeOf` clicks the drawer's own `.drawer-toggle`. While the top bar is hidden (`topBar` off), this ✕ is the visible close button.
- Runs once at start; drawers added later get no ✕.
- Reusable: `closeOf`.

## lobby.js
- `startLobby(ctx)` → `{update}` (unused).
- `#mst-lobby` in `#sheld`: `.mst-lb-kao`, `.mst-lb-say`, `.mst-lb-me` ("나", opens the persona drawer). The design removes the greeting and "나".
- Reusable: `inLobby` and `update`, which set `mst-lobby` and `mst-lb-welcome` on `<html>`. Triggers: `#chat` childList, `CHAT_CHANGED`, `APP_READY`.
- Recent chats are SillyTavern's own `.welcomePanel` / `.recentChat` restyled by `lobby.css`; there is no JS list to reuse. Pin, delete and "show more" are SillyTavern's buttons.

## loading.js
**Export:** `startLoading(ctx)`, returns nothing. Option `loading`.

**1. Chat-change screen**
- `#mst-loading` on `body`, `data-scene`, `.mst-ld-*`.
- A capture click on `OPENERS` (:29) schedules scene `town` after 300 ms. It stays at least 700 ms and gives up at 12 s; a tap closes it.
- `CHAT_CHANGED` hides it after two frames. `isCurrent` skips the chat already open.
- `SCENES.pool` is never scheduled.
- The new library's rows must match `OPENERS`, or no loading screen appears.
- Reusable: everything except `SCENES` and `paint`.

**2. Start cover, `holdStartCover` (:130)**
- SillyTavern removes `#preloader` too early. A MutationObserver puts it back, moves `#loader.splash-screen` into it, waits for the first `#chat .mes`, a quiet page and images, then fades it out (3 s cap; a tap releases it).
- Classes: `mst-pre-glint`, `mst-pre-held`, `mst-pre-out`.
- **It runs only if the preloader's computed background matches `/arch|data:image/` (:133).** A new splash must still match.

**Server plugin link**
- The extension loads too late to draw the first frame. `server-plugin/mst/index.mjs` therefore adds an `@import` of `/api/plugins/mst/splash.css` to `data/_css/user.css` (`ensureImport` :107).
- Installed by `server-plugin/install.sh` (Termux), which copies the files and sets `enableServerPlugins: true`.
- `GET /splash.css` serves the pool scene with a random kaomoji and inlined pictures, or a comment when off. State is in the plugin's `state.json`.
- `core/plugin.js`: `initPlugin` (root `index.js:68`, skipped in safe mode) → `syncSplash` reads `/ping` and POSTs `/splash {on}`. `refreshSplash` is also called when `loading` changes (`index.js:256`).
- `wantSplash` returns `null` (no change) if the theme is enabled but not running on this device.
- To change for a new theme:
  - `wantSplash` and `initPlugin` know only id `dream-theme`. **With the old theme off and only a new id on, the splash is switched off.**
  - `IMG_URL` (index.mjs:53) and `extensionImgDirs` inline only `modules/dream-theme/img/*.webp`.
  - `splash.css` is read once at plugin start. There is one on/off flag and no theme or color field, so ten random scenes need plugin changes.
  - Any plugin change means raising `VERSION` (index.mjs:34) and `PLUGIN_LATEST` (plugin.js:10). The user must rerun the installer and restart SillyTavern; an old plugin triggers a daily toast (localStorage `mst-plugin-told`).
  - The kaomoji list is duplicated in `kaomoji.js` and index.mjs.

## toastkao.js
- `startToastFaces(ctx)` puts `span.mst-kao` in each toast title (adds `.toast-title.mst-kao-only` if there is none). Marker: `data-mst-kao`.
- Watches `body` for `#toast-container`, then its children. Reusable: the watcher and `kindOf`. View: `dress`, `KAO`.

## motion.js
- `startMotion(ctx)`: every 10-18 s adds one short `mst-wc-*` class to `<html>` or a visible message. Only with `mst-dream-gentle` and without `mst-dream-nodeco`.
- Skips when hidden, generating, within 1.5 s of a scroll, or with reduced motion.
- Reusable: scheduler and guards. `MOMENTS` belongs to the old decoration (`deco.css:622+`).

## fontwarm.js
- `warmFonts(ctx)`: 6 s after `APP_READY`, while idle, loads the font pieces for characters found in the UI and MST's own files.
- Logic only. `THEME_FAMILIES` (:8) is `Gowun Dodum`, `Gaegu`; add `Gowun Batang` here and to `FONT_URL` (`index.js:48`).

## Tests tied to this DOM
`tests/theme5` (dial), `theme6` (qr, preset, 꺼내기), `theme10`/`theme11` (drawers, lobby), `theme15` (loading), `theme17` (qr arrow), `theme19` (preset), `plugin1`, `audit`.