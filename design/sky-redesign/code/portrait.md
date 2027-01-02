> 0.1.153 update. This is the pre-refactor map. For current code, begin with `portrait.js` (shared draw queue, character and swipe records), `side.js` (picker, shortcuts and lobby), then `sky/pictures.js` and `sky/album.js`. Sky injects its renderer into startSide. Never start another auto-draw listener. Section 5 is addressed. The classic panel keeps auto-draw when closed and leaves ST’s own stop control visible. Sky has a separate stop control. The album uses the selected swipe of each reply in the current chat. Removing from the album clears records only, never gallery files.

> 0.1.151 코드를 읽고 적은 지도 (NAI 그림). 줄 번호는 그때 기준이라 조금 어긋날 수 있어요. 순서는 `../PLAN.md`.

Files are in `modules/dream-theme/` unless noted. "ST" = the SillyTavern 1.20.1 staging copy in the scratchpad (`stnew/staging/public/`). Nothing was changed or run.

## 1. Exports, hooks, callers

**side.js**: one export, `startSide(ctx)` (75), called by index.js:223. Returns null without `#sheld`, else `{ refresh, openPicker, closePicker, runShortcut, setOpen, openShorts, hooks }` (945).
- `runShortcut(id)` 212: also called by dial.js:178-179 (`'preset'`, `'quick'`). **A new view must supply it, or the dial/pill menu loses those two.**
- `hooks {menu, quick, preset}` 95: filled by index.js:233-243 (`dial.openTools`, `quick.toggle`, `preset.toggle`; the last two close each other).
- The other returned functions have no outside caller.

**nai.js**
- Used by side.js:18: `buildPortrait` 121, `cannotDraw` 153, `drawPicture` 162, `findPerson` 94, `sceneBook` 77.
- `pictureSize` 22 is used only inside `drawPicture`.

**tuck.js**: `startTuck(ctx)` 25, called at index.js:222; its `{reset}` is unused.
- Makes `#mst-tuck-handle` in `#form_sheld`, html classes `mst-tuck`/`mst-untuck`, var `--mst-tuck-h`. Option `tapHide`.
- **A tap on anything inside `#chat` tucks after 400 ms** (79-90). `#mst-side` is outside `#chat`; an in-message picture is not.

**Other code tied to the panel**
- motion.js:16 (needs `#mst-side .mst-side-photo`), loading.js:175 (waits for `#mst-side img`).
- lobby.css:72-73, 269; preset.css:28; deco.css:189, 327-368, 576-643; icons.css (`#mst-side .mst-side-short`).
- Tests: audit, theme3, 4, 6, 10, 11, 13, 17.
- `mst_portrait` appears only in side.js.
- Same storage pattern (extra + swipe_info): `mst_wi` (wi-fired), `mst_status` (status-board), `mst_para_regen` (para-regen).

**Settings**: `ctx.data().side` = `extensionSettings.MyStTheme.modules['dream-theme'].data.side`
- `open`, `followTags`, `naiAuto` (all default true)
- `pick[avatar] = {src:'card'} | {src:'gallery', url}`
- `fit[url] = {x,y,z}`, `looks[avatar]` (tag string)
- `shorts[]` (max 5), `shortInfo[key]`

`ctx.data()` is per module id (core/context.js:40), so a separate module id would not see these.

## 2. Life of a NAI portrait

**Trigger**: `MESSAGE_RECEIVED(id, type)`, side.js:490-496.
- Skipped when `side.naiAuto` is false or the type is in SKIP_TYPES (489): quiet, impersonate, first_message, continue, command.
- `draw(id, manual)` (431) also stops when:
  - `cannotDraw`: only without SceneBook+ settings: no `/imagine`, or `extensionSettings.sd.source !== 'novel'`. Auto shows this notice once.
  - already drawing: keeps only the LAST request in `pending` (439-442).
  - no message, user/system message, or no character (443-446).

**Request**
- `buildPortrait` makes one AI call for expression tags, plus one for the look if there is no SceneBook+ person and no `looks[avatar]`. It uses SceneBook+'s profile, else `generateRaw`. SceneBook+ settings (`extensionSettings.autopic2`) are read only.
- The picture itself is drawn by SceneBook+'s server plugin (`draw-scenebook.js`, 0.1.169); `/imagine` only when there are no SceneBook+ settings. The two take turns, because the plugin refuses a second picture at a time.
- Without SceneBook+ settings `drawPicture` calls `SlashCommandParser.commands.imagine.callback({quiet:'true', width, height, negative, extend:'false'}, prompt)`.
- Size follows the panel frame, else the last ratio, never narrower than 832×1216 (0.1.169); narrower frames show its middle.

**Busy state**: `.mst-side-busy` on the photo, `html.mst-side-drawing` (450-453). Tapping `.mst-side-busytag` clicks ST's toast stop button (121-124).

**Store** (460-473)
- Dropped if the chat id changed or `chat[id]` is no longer the same object.
- `rec = {url, prompt, at}` → `msg.swipe_info[swipe].extra.mst_portrait`, and `msg.extra.mst_portrait` if that swipe is still current. Then `saveChat()`.
- ST has already saved the file in the character's image folder.

**Show**: `refresh()` 362: portrait → sprite for the last `{{img::}}` tag → `pick` → card. Only the last AI reply is shown.
- Re-runs (60 ms debounce) on CHAT_CHANGED, PERSONA_CHANGED, MESSAGE_RECEIVED/SWIPED/EDITED/DELETED/UPDATED, GENERATION_ENDED, CHARACTER_EDITED.
- Not on MORE_MESSAGES_LOADED, CHARACTER_MESSAGE_RENDERED or MESSAGE_SWIPE_DELETED.

**Replace**: "지금 그리기" overwrites the record; the old file stays in the gallery.

**Delete**: `dropNai` (570) deletes the key from `extra` and the current swipe_info, then saves. It runs from "이 답의 NAI 그림 빼기" and from picking any card/gallery cell. The file is never deleted. Conversely, deleting the file in the picker does not clear `mst_portrait`, which leaves a broken image.

**Special cases**
- Group: `speaker()` 227 = last AI message whose character is found (`original_avatar`, then name), else first member. `characterOf` 426 decides who is drawn. ST saves group pictures under the **group id** folder (sd/index.js:3093), so the character's gallery here does not list them.
- Several group replies in a row: middle ones get no picture, because `pending` holds one.
- GIF/WebP: plain `<img>`. mp4/webm/m4v/mov: `<video autoplay muted loop playsinline>` (52, 334-342).
- Expression tags: `lastTag`, `spriteFolder`, `sprites`, `matchSprite` (257-295). Character Assets link/preset → `expressionOverrides` → character name. Cache clears on CHAT_CHANGED. Tags are stripped before the AI sees the reply.
- Lobby: persona from `persona()` 356 (selected → last PERSONA_CHANGED → default), class `mst-side-me`; retries up to 8 times at 1.5 s. 바꾸기 and 캐릭터 are hidden by CSS. No drawing.

## 3. Reuse

**Import as is**: nai.js `buildPortrait`, `sceneBook`, `findPerson`, `cannotDraw`; all of tools.js.

**nai.js `pictureSize`/`drawPicture`**: tied to `#mst-side .mst-side-photo` at line 23. Add an optional `ratio`/`size` argument.

**DOM-free but closed inside `startSide`, so they need extracting**
- `speaker`, `characterOf`, `spriteFolder`, `sprites`, `lastTag`, `matchSprite`, `cardUrl`, `thumbUrl`
- `galleryFolder`, `sanitized`, `galleryItems`, `pickedUrl`, `fitOf`
- `dropNai` (closes over the picker's `msg`)
- `draw`: its only DOM parts are lines 450, 453, 479, 480

**Tied to the panel**: `setOpen`, `placeTabs`, `drawShorts`, `showMedia`, `refresh`, the picker/fit/wand/shorts windows (`#mst-side-pick` + `#mst-side-shade` on body). `openFit` takes its frame ratio from the panel photo (772).

**Smallest change (my proposal)**
1. Move the DOM-free functions, `draw`, `pending`, SKIP_TYPES and `dropNai(msg)` into e.g. `portrait.js`, with callbacks `onBusy(id, on)` and `onChanged(id)`. side.js keeps its look and calls it.
2. New view: `paint(mes)` reads `chat[mes.getAttribute('mesid')].extra.mst_portrait` and adds, updates or removes one `.mst-…` box.
   - Put it inside `.mes_block`, before or after `.mes_text`, or on `.mes`.
   - ST's swipe update fills existing child elements (script.js:2701-2708, 2789-2825), so the box survives a swipe with the OLD picture. Repaint every time.
3. Repaint all on CHAT_CHANGED, MESSAGE_SWIPED, MESSAGE_DELETED, MESSAGE_UPDATED, MESSAGE_SWIPE_DELETED, MORE_MESSAGES_LOADED; one on CHARACTER_MESSAGE_RENDERED and after a draw. Working model: `paint`/`paintAll`, `modules/wi-fired/index.js:76-101`, 197-201.
4. Fix the box height up front, `loading="lazy"`. Remove boxes in `ctx.cleanup`.
5. Taps: add the box to `OWN_TAP` (chat.js:14) or the ⋯ menu shows. Stop propagation or `mst-tuck` hides the input.
6. **Only one view may register auto-draw.** Both on = double AI calls and pictures.

## 4. Everything the user can reach

**Panel**
- Tap "그리는 중…" = stop; 바꾸기; shortcut buttons; ＋ 꺼내기; ‹ close; `#mst-side-tab` open (state remembered).
- On the panel, `preset` opens the ST AI-response drawer (188-191). From the dial it opens the MST preset panel.

**바꾸기 window** (512)
- 지금 그리기
- 이 답의 NAI 그림 빼기 (only when there is one)
- check: 답이 올 때마다 자동으로 그리기
- note: which look source is used, or why it cannot draw
- 지금 그림 위치 맞추기
- card picture cell
- gallery cells (tap = pick)
- ＋ 올리기 (images/videos, several)
- long press 550 ms = multi-delete: 지우기 (N개) with confirm, 취소
- check: `{{img::}}` 표정 에셋 먼저
- ✕ or tap outside

**위치 맞추기** (770): drag, zoom 1-3, 처음대로, 저장, ✕.

**꺼내기** (884): switches, up to 5, with preview and count.
- Fixed (37-47): 메뉴, 빠른, 프리셋, 캐릭터, 로어북, 서식, 연결, 세부 값, 마법봉. Defaults: the first four.
- Plus every `collectTools(all)` item: 이 답변, 이 대화, 마법봉, 설정.

**마법봉 list** (858): each row runs a wand item.

**Tuck**: tap chat = hide input; handle or focus = show.

## 5. The two known bugs: both confirmed

**A. Drawing continues while the panel is closed.**
- side.js:492 checks only `naiAuto` and type; `draw` never reads `side.open`.
- The stop tag is inside `#mst-side`, which is `display:none` when closed (side.css:8-14).
- side.css:374 hides ST's own toast whenever `html.mst-side-drawing` is set, and 453 sets it regardless of open/closed. So nothing is shown and nothing can stop it.
- Fix: show busy/stop where the user can see it, or add that class only when our own tag is visible. Whether to skip auto-draw when closed is a user decision.

**B. `appendFinal` missing** (side.js:489).
- ST non-streaming Continue calls `saveReply({type:'appendFinal'})` (script.js:5791) and emits MESSAGE_RECEIVED with it (6993), so it redraws and overwrites. Streaming Continue emits `continue` and is skipped.
- Fix: add `'appendFinal'`. Adding `'append'` is harmless; I found no caller.

## 6. More problems found by reading (not run)

1. **`'extension'` also missing.** ST's image extension emits it for a picture message it posts (sd/index.js:5161). If that message is not `is_system`, a portrait is drawn for it (1:1 chats).
2. **A new swipe inherits the old portrait.** `clearMessageData` (script.js:10605) does not remove `mst_portrait`, and the extra is cloned into the new swipe. With auto off, or a failed draw, the wrong picture stays. para-regen's `SWIPE_ONLY` (`modules/para-regen/index.js:480`) also lacks it, though its text is mostly the same. This matters much more in-message.
3. **`pending` survives a chat change** (481-485): the same id is then drawn in the NEW chat. Store the chat id or clear on CHAT_CHANGED. It also ignores auto being turned off meanwhile.
4. **Stop does nothing during the tag-writing AI call**: no ST toast yet, and `buildPortrait`'s `signal` is never passed. A real stop returns no URL, so a "그림을 못 그렸어요" warning follows (459, 476).
5. **URL forms may differ**: gallery cells use `user/images/…`; the upload path probably has a leading `/` (guess). `side.fit` is keyed by URL, so one picture could have two positions.
6. A streaming error on a normal reply also emits MESSAGE_RECEIVED (script.js:3985-3988), so a partial reply gets drawn.