> 0.1.151 코드를 읽고 적은 지도 (화면 곳곳과 함정). 줄 번호는 그때 기준이라 조금 어긋날 수 있어요. 순서는 `../PLAN.md`.

Paths are relative to `<저장소>`. CSS names are in `modules/dream-theme/`. "N123" = line 123 of `notes/MYSTTHEME.md`. ST facts come from staging b48ed9a, the user's version. Everything was read, nothing run; guesses are marked.

## 0. Scope and cascade
- Everything is scoped by `html.mst-dream` (index.js:131). `:not(.mst-dream-nodeco)` = decoration on (deco.css, deco9.css).
- style.css `@import`s chat, side, dial, qr, preset, windows, deco, st, lobby, loading, icons, deco9. The **body of style.css beats its imports** at equal weight (N964).
- **Other code keyed to `mst-dream` or the id `dream-theme`. A new root class or id must be added here:**
  - `modules/light-ui/index.js:18-65`: `html:not(.mst-dream)` guards
  - `modules/bg-shrink/index.js:117`
  - `modules/status-board/index.js:1016`: `mst-dream-still`
  - `modules/css-editor/style.css:57`
  - `core/plugin.js:31-33,59`: start splash
  - `server-plugin/mst/index.mjs:41,53,63` and `splash.css:15-16`: file paths
  - `core/registry.js:36`

## 1. Coverage by surface
S = structural, keep. D = decorative, replace.

**Global**
- S: scrollbars hidden (style.css:31-40).
- S: SmartTheme variables and `--black30a..90a` overridden with `!important` (:43-69).
- S: `--mst-r-*`, `--mst-surface*`, `--mst-shadow` (:72-78) and `--mst-w-*` (windows.css:16-31) feed MST windows.
- S: no backdrop-filter (:271-286). `touch-action: manipulation`, no tap flash (:350). `overscroll-behavior: contain` (:357). No transitions on `.mes*`, `#send_form` (:367-377).
- S: `#mst-dream-scene` is absolute, z -1, `contain: strict`, 100dvh (:124).
- D: `#bg1` gradients, scene children.

**Chat messages**
- S (chat.css):
  - `#chat` padding `12px 0 70px` (:13; room for the bottom row)
  - `.mesAvatarWrapper` hidden, 24px face in groups (`.mst-dream-group`, :44-78)
  - `.mes_buttons` hidden (:164), but forced visible under `.mst-dc-probe` (:271; chat.js uses it to find available buttons)
  - footer: `.timestamp` / `.swipe_left` / `.swipeRightBlock` absolute, `.mes` bottom padding 30px (:18-160)
  - `.mst-dc-more`, `.mst-dc-pins`; `.mst-dc-gap` puts them at top -31px with `.mes` margin-top 32px (:169-268)
  - `.mst-dc-editing` hides ⋯; edit buttons 30px and wrapping (:278-325)
  - `.lastInContext` line on `.mes_block::before` (:635); `#show_more_messages` (:659)
- S: `.mes_text`/`.mes_block` overflow visible (deco9.css:53). Inline code colour fix (deco9.css:515).
- D: deco9 full-width ruled band (`.mes::before`, inset -1px -12px, z -1, needs `isolation: isolate`), quotes, `pre` memo window, names.
- Not covered: tables, `hr`, images and files inside messages.

**Reasoning** (chat.css:698-873)
- S: header nowrap/min-width 0; actions 26px **without touching display**; arrow hidden, replaced by a rotating `::before`.
- D: moon pictures, masks, "DREAMING…", -44px overlap.

**Input and bottom row**
- S (chat.css):
  - `#form_sheld` position relative, overflow visible (:329); `#mst-dc-row` (classic look; the sky look empties it, its buttons stand in `#leftSendForm` as `#mst-in-*`) absolute at `bottom: 100%`, 64px, `pointer-events: none` with `auto` on buttons, z 31 (:339)
  - two-row layout yields to ST Tailor's `data-stt-input-layout` (:429-450)
  - textarea 16px; `#options_button`, `#mes_continue`, `#mes_impersonate` hidden (:464)
  - `.mst-dc-nohint` (:694)
- S: `#qr--bar` hidden (side.css:239). `#extensionsMenuButton` hidden (dial.css:245).
- icons.css: Lucide masks replacing `fa-*::before` in `#leftSendForm`, `#rightSendForm`, `#mst-dc-row`, `.mst-side-short`, `#stqa_floating_panel`. Reusable, visual only.

**Keyboard / tuck** (S)
- chat.css:593-629 with kb.js. `--mst-app-h` is on `<html>`; `--mst-kb` only on `#form_sheld` (translateY) and `#chat` (margin-bottom), registered `inherits: false`.
- chat.css:885-932 with tuck.js: `.mst-tuck`, `.mst-untuck`, `--mst-tuck-h`, `#mst-tuck-handle` (44px touch).

**Top bar and drawers**
- S: `.mst-dream-notop` (dial.css:216-242): `#top-bar` and `.drawer-toggle` hidden; `#top-settings-holder` height 0, overflow visible, **solid background**; `#sheld` top 0.
- S: st.css:12-41: `.drawer-content`, `#left-nav-panel`, `#right-nav-panel` with 8px margins, width, max-height, all `!important`.
- S: `.mst-dx` sticky ✕ (st.css:252 on, drawers.js) is the **only** way to close a drawer once the bar is hidden. deco.css:505 moves it -68px onto the photo strip; drop that when dropping the strip.
- D: photo `::before` strips (deco.css:483), section headers (st.css:46).
- Connection, AI response, formatting, lorebook, persona, backgrounds, extensions and user settings share these generic rules. Only additions: `#extensions_settings(2)` headers, `#user-settings-block h4`. **World info entries, persona cards, background tiles and API forms have no own rules** (`wi-phone` handles world info layout separately).
- AI response prompt list (preset.css:106-200): the switch is a structural override. It needs the `li.` prefix, `flex: none`, `min-width: 34px`, `::before` content none.

**Character list**: st.css:153-190, D except tag contrast (:175).

**Popups**: `dialog.popup` (st.css:195-238). S: `.popup-input` 16px; opaque background. `#character_popup`, `#dialogue_popup`, `#shadow_popup`: blur removal only. `#select_chat_popup`: windows.css:60, 358.

**Toasts**: style.css:381-420, deco9.css:201-382, toastkao.js. S: `word-break: keep-all`, close button z 5, `overflow: visible`; `html.mst-side-drawing` hides ST's drawing toast (side.css:374). Rest D.

**Selects, sliders, checkboxes**: st.css:112-149, style.css:310-320, D. select2, autocomplete, `#extensionsMenu`, `#floatingPrompt` and `#cfgConfig` get only the variables.

**Lobby** (lobby.css): S: `.mst-lobby` and `.mst-lb-welcome` hide ST's intro (:82); `#chat` padding-top 100px (:67); a list hidden through ST is still shown (:98). Corner and memo cards D.

**MST's own**
- S: `#mst-side` 104px plus `#sheld` padding-left 104px (side.css:12-34); closed tab with 48px touch area (:193-228); `#mst-dial` (dial.css:10); `#mst-preset`, `#mst-qr` positions; `#mst-loading` (loading.css:11).
- windows.css is D (colours, radius) for `.mst-cs`, `.mst-fm`, `.mst-pfw`, `.mst-pf-pop`, `.mst-pr`, `.mst-cl-pop`, `.mst-stamp-panel`, `.mst-wi-pop`, `.mst-wr`, `.mst-eh-buttons`, `#mst-settings`.

## 2. Stacking
- ST:
  - `#sheld`, `#chat`, `#form_sheld` 30
  - `#left-nav-panel` 3000; `#top-bar`, `#top-settings-holder` 3005; `#floatingPrompt`, `#cfgConfig` 4000
  - `#dialogue_popup`, `#shadow_popup` 9999; `#options`, `#extensionsMenu` 29999; `#toast-container` 999999
  - `dialog.popup` is expected in the browser top layer, above any z-index
- Inside `#sheld` (a z 30 context, so always under drawers): `#mst-wc-over`, `#mst-lobby` 30; `#mst-side`, tab 32; `#mst-preset` 36.
- `#mst-wc-over` is appended after `#form_sheld` at equal z, so it paints **over** the input; harmless only because `pointer-events: none` (inferred).
- On `body`: `#mst-dial` 4000; wi/stamp panels 9000; MST settings 9000/9001; `.mst-cs` 9300; status-board 9330; `.mst-fm` 9340/9345; `.mst-pr` 9350/9400; preset folders 9400/9600; message menu and picker 10049/10050; `#mst-loading` 100000.

## 3. Pitfalls
**Fixed layers**
- `html` has `translateZ(0)` and height 0: `bottom` on `position: fixed` lands above the screen. Use top/left, or `top: calc(100dvh - x); translate: 0 -100%` (N1005).
- `inset: 0` on fixed gives height 0. Use left/top 0 + 100vw × 100vh/dvh, then `fixTransform()` (chat.js:26, dial.js:29, side.js:67) (N1066). Inside such a sized box `bottom` works (`#mst-dial`).
- Turn off an opening `scale()` transform while measuring (N1054).

**Drawers and closing**
- ST's phone drawer rules are `!important`; match them (N1000).
- Never hide `#top-settings-holder` whole: the drawers live in it. Hide only `.drawer-toggle` (N1073).
- ST closes drawers on `touchstart`/`mousedown` outside them: stop both on body-level windows; catch Esc in capture (N950, ui/panel.js:394-398).
- `.inline-drawer-content` and `.mes_reasoning_actions`: never set `display`; ST toggles it (N959 for reasoning).
- Judge a panel open by real visibility, not `.openDrawer` (N911).
- Open ≡ with `triggerHandler('click')` (N1066). Press other extensions' items with `el.click()`, not jQuery `trigger` (N997).

**Height, keyboard, scroll**
- `#chat` has ST's `max-height: calc(100vh - …)`; lift it when moving the input (N967).
- A negative margin on the input still counts in `#sheld`'s scroll size: set `overflow: hidden` and reset scrollTop (N960, N958).
- Visible scrollbars take width and re-wrap text: keep them hidden (N956).
- Triple tap edits a message: tuck waits 400ms and never runs while editing (N958).
- "Typing" means a text field has focus, not `form.contains(activeElement)` (N963).
- After returning from the home screen heights are wrong for a moment; kb.js holds 1s.
- Re-writing innerHTML under a finger stops the scroll: write only on change and wait for pointerup (N999, preset.js `put`).
- Opening on `pointerup` lets the following click hit the new window: swallow it (N981).
- Clear a "skip next click" flag on every new pointerdown (N1075).

**Heat and lag (user's top complaint)**
- Any endless animation, however small, keeps the phone redrawing: idle 20s cost 2.1s of work vs 0.04s. Default must be still, with rare short moments (N38, N985, motion.js).
- No animated SVG filters or `filter`/blur keyframes, no blur+blend passing over the screen; only transform/opacity (N987).
- No live `backdrop-filter`; the redesign README requires a pre-blurred small canvas instead.
- No `:has()` on `#chat` or `.mes`: streaming took 53s vs 9.7s. Use JS classes (N977).
- Don't end selectors in multi-item `:is()` or `::selection` (N976). `:is(.a, #id)` takes the id's weight (N1074).
- Frequently changing variables go on the element, not `<html>` (N952).
- `#chat` is a flex column: `content-visibility: auto` needs `flex-shrink: 0` (N1011). It also clips anything sticking out, such as open menus (N1021); by inference also the gap ⋯ and wide bands on skipped messages.

**Blinking**
- Preload and `decode()` pictures first seen on opening (N957). Warm Korean font pieces (fontwarm.js `THEME_FAMILIES`; add Gowun Batang).
- ST removes `#preloader` before the lobby is drawn (N946).

**Colour and selectors**
- Inverting `--black*` variables breaks `code`/`kbd`: set their text colour too (N948).
- `body.noShadows` kills text-shadow; needed ones require `!important` (N995).
- SmartTheme values are inline on `<html>`; override with `!important` (N1067). Blur tint is see-through, so floating windows need opaque backgrounds (N1055).
- The web view app colours the phone's top and bottom bars from `#top-settings-holder`'s background; ST rewrites `meta theme-color`, so guard it (N988, N993, index.js:160-175). **Both need values per palette and day/night.**
- `font: inherit` on `.fa-solid` buttons makes empty boxes (N1059).
- `:is(#leftSendForm,#rightSendForm)>:not(#send_but):not(.mes_stop)` has two-id weight (N994).
- A double comma drops the whole rule (N992).
- `pre code` clips pseudo-elements; attach to `pre` (N965).
- Don't share an occupied `::before`/`::after` (N979).

**Other extensions**
- Yield to ST Tailor's markers (N998). Three buttons that open the QR bar are intercepted at qr.js:117 (N969).
- PromptManager redraws about 1s late: read `chatCompletionSettings`, not the DOM (N966).
- File input `cancel` bubbles and closes popups: stop it (N885).
- When an option's default changes, rename its key (N996).

## 4. User rules
- Korean only; explain and show a mockup before coding; raise only the last version digit; push only to the assigned branch.
- Phone is a Galaxy S22 Ultra Android web view, 384px wide; test with `tests/device.cjs` S22U + 4x slower CPU (N939, N980).
- Theme is phone-only for now and must switch off cleanly; off modules load nothing.
- Never shake text; no photo behind chat messages, and no full-screen photo in the lobby (N990). No glitch on message bubbles.
- Not ST's default shapes merely recoloured. Change only what was pointed at.
- ↻ means Regenerate, not swipe.
- Tapping chat only hides the input; the handle or focus brings it back (N152).
- Record work in notes sections 0 and 4, in the same commit.
- Where design/README.md's older rules clash with `design/sky-redesign/README.md`, the latter is newer.
