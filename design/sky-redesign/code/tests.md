> 0.1.151 코드를 읽고 적은 지도 (시험). 줄 번호는 그때 기준이라 조금 어긋날 수 있어요. 순서는 `../PLAN.md`.

# Test suite report for building the new look

I read the code and ran no test. LOOK = needs a twin for the new look. KEEP = behaviour the new look must also pass. All theme tests address old ids, so even KEEP checks need new selectors unless ids are kept.

## 1. Start SillyTavern and run one test
Scratch copies exist now, and vanish with the container. S=`<임시 폴더>`:
- `$S/st/SillyTavern` (1.19.1): data in `data/default-user`, port 8000. `third-party/MyStTheme` links to `<저장소>`; plugin `plugins/mst` installed.
- `$S/stnew/staging` (1.20.1): same extension link and plugin.

No server was running when I looked.
```
cd $S/st/SillyTavern && node server.js --port 8000 --listen false > ../server.log 2>&1 &
until curl --noproxy '*' -s -o /dev/null http://127.0.0.1:8000/; do sleep 1; done
cd <저장소>
ST_URL=http://127.0.0.1:8000/ ST_DATA=$S/st/SillyTavern/data/default-user SHOT_DIR=$S/shots node tests/theme2.cjs
```
- Playwright resolves through the already-set `NODE_PATH`.
- `ONLY=a,b` limits theme7/8/9. `audit.cjs` takes a regex argument.
- **Isolated run:** `bash $S/iso.sh <name> MyStTheme breeze,ST-Interpres-Codeblocks <test>` copies the data, uses its own network and port 8300, and prints ok count and FAILs (280 s limit). It does not set `ST_DATA`, so for theme3/4 export `ST_DATA=$S/iso-<name>/data/default-user` first; otherwise fixtures go into the original data.
- **From scratch** (notes/MYSTTHEME.md:1081-1090): SillyTavern staging, `npm install`, link the repo into `public/scripts/extensions/third-party/MyStTheme`, start once, set `firstRun:false` and `main_api:"textgenerationwebui"` in settings.json. First webpack start takes 15 s+ (:891).
- **Data needed:** `default_Seraphina.png`; presets "MST 시험" (theme6), "MST 큰 프리셋 A/B" (theme19).
- Never run two tests on one data dir: each rewrites module settings, most end with every module off. The notes (:356) record smoke failing on settings saves when run back to back.

## 2. Switching a module or option on
Every theme test copies this (theme2.cjs:22-42):
```js
const c = SillyTavern.getContext(), mods = c.extensionSettings.MyStTheme.modules;
for (const r of Object.values(mods)) r.enabled = false;
mods[id].enabled = true; c.saveSettingsDebounced();
const l = await import('/scripts/extensions/third-party/MyStTheme/core/loader.js');
await l.syncModules(); l.getModuleState(id).status   // 'on'
// option: mods[id].options[key]=v; l.notifyOptionChange(id,key)
```
- Wait about 2.5 s before a reload (save debounce).
- `devices` defaults to phone only (registry.js:43): use `S22U`.
- I found no "one theme excludes the other" mechanism in core/ or ui/panel.js. Someone must decide what happens when both are on, and test it.

## 3. Fake AI
- **Real generation:** `tests/fake-ai.cjs`, OpenAI-compatible. Env: `PORT` (default 5005; tests use 5006), `STEP_MS` per chunk, `FIRST_MS` delay before the first word. Reply: 14 "Paragraph N…" paragraphs. `/v1/last` and `/v1/lastany` return the last task / any chat request.
- theme2.cjs:310 spawns it, `connect()` (:42) wires SillyTavern: main_api openai, source custom, `#custom_api_url_text`, `#custom_model_id`, `#stream_toggle` off, `#api_button_openai`, wait for `onlineStatus==='Valid'`. conv3.cjs covers streaming.
- **NAI:** theme4 `stub()` replaces `ConnectionManagerRequestService.sendRequest` the `/imagine` callback and SceneBook+'s plugin (`/api/plugins/autopic2/generate`); `sky-nai.cjs` has a stand-in plugin that takes one picture at a time. Nothing paid is called. Reuse it.
- **Fixed chats:** POST `/api/chats/save`, then `selectCharacterById`, `openCharacterChat`.

## 4. The tests

**General**
- **device.cjs**: helper. `S22U` 384x790 @2.8125; `phoneCpu(page,4)` slows CPU.
- **smoke**: 4 devices, uses only `device-badge`: detection, lazy download, live option, persistence, per-device off, safe mode. No theme dependence. KEEP.
- **audit**: taps every window/button on slowed CPU; reports blink, stages, busy >300 ms, left open, errors. Always exits 0: read the text. Turns on *every* non-test module, so it would enable both looks. Selectors are old (`#mst-side`, `#mst-dial`, `#mst-dc-row`, `#mst-tuck-handle`, `.mst-dc-more`). It flags mean brightness <25 or >248 as blink, so night palettes may false-alarm (guess). Twin steps.
- **stylesnap**: hashes computed styles of lobby, chat, 9 drawers to JSON; compare two files. Port and paths hardcoded. Use before/after each step to prove the OLD look did not change.
- **light1**: light-ui on/off and restore, `html.mst-dream` survives. light-ui excludes `html:not(.mst-dream)`; bg-shrink:117, status-board:1016 and css-editor/style.css:57 also key on `mst-dream…`. A new root class must be added there.
- **light2**: status window, saves, temporary chat. KEEP, no look.
- **paint1**: paint-first signal order. KEEP, no look.
- **csscount1**: clean install must report 0 heavy rules from themes. KEEP, but run it with the new look ON: the test does not switch a theme on itself.
- **panel2** (extra): :50 requires the look tab to contain exactly `'dream-theme'`. **Registering a second look module fails it.** Update it.
- **plugin1, boot** (extra): start cover. Plugin state is tied to id `dream-theme` (core/plugin.js:31-59); server-plugin/mst/index.mjs:53,63 read `modules/dream-theme/img`. boot requires every frame's brightness >150, so night loading scenes fail it.

**Theme**
- **theme1** base. LOOK: :77-86 class, `#3a4560`, font, gradient `#bg1`, `#mst-dream-scene`; scene/motion options :121-137. KEEP: off on PC/iPad :70, no backdrop blur :87, touch-action :88, background catches no taps :93, off restores everything :144-148.
- **theme2** chat + fake AI. LOOK: :131-143 (band, 3-button row, 24px input), dial :189-193. KEEP: message menu :164-184, regenerate/continue/send :201-224, delete asks :239, keyboard lift :243-259, off :292-296.
- **theme3** side panel; needs `ST_DATA`. LOOK: 104px, five labels, closed tab :112-117, :265-273. KEEP: `{{img::}}` matching :116-128, gallery/GIF/video :139-157, upload and multi-delete :178-234, off :284.
- **theme4** NAI. Almost all KEEP: prompt/negative :170-172, picture stored on the message :174, scene-book settings untouched :177, manual/remove :195-218, look cached :226-232, one at a time :242, auto off :253, non-NAI toast :265. LOOK: tall frame size :169, `#mst-side` selectors.
- **theme5** dial/toolbox. LOOK: half-moon geometry :99-106; seven labels :100 (new menu has eight, incl. 페르소나). KEEP: hidden top bar :92, toolbox groups/search/chips :115-129, destinations :140-191, lobby closes the chat :211, off :216.
- **theme6** quick replies, presets, shortcuts. KEEP nearly all: run, folder create/open/back/chain/unlink, long press :116-197; prompt switch flips SillyTavern's :254; preset change :261; shortcut limit 5 :293-318 (if kept). LOOK: position :110/:239, cell texts :112/:131.
- **theme7** (character list, chat files, floor manager, preset folders) and **theme8** (connection list, paragraph regenerate, stamp, world info, edit buttons, find/replace, MST settings): LOOK only (radius, `rgb(250,249,252)`). KEEP: windows open; theme off restores (7:159).
- **theme9** SillyTavern drawers, character panel, popups. LOOK: 8px gap, 24px, colours. KEEP: drawers open :98, off restores :194.
- **theme10**: KEEP: NAI size ×64 and ≤1024² :114, position editor saved :145-146, no rebuild when unchanged :163, finger scroll :177, ✕ on drawers :196-214. LOOK: tab alignment :105-106.
- **theme11**: KEEP: shortcuts :98-130, edit buttons inside the message :145, persona :173, lobby parts gone in chat :178. LOOK: gradient ✓, ink, kaomoji corner :146-161.
- **theme12** input. KEEP: icons do not cover text :122-123, yields to the ST Tailor layout :153, long text grows :163, off :170. LOOK: thin icons :130-139.
- **theme13** decoration. LOOK: :112-124, :163-167, :182. KEEP: no animated filters/ripple/blend :135, still between moments :158, no sideways overflow :164, status bar colour survives SillyTavern's rewrite :161, ≡ items of other extensions run once :223-226, meta restored :234.
- **theme14** photo strips. LOOK. KEEP: ✕ reachable :78.
- **theme15** loading. LOOK: scene name `town`. KEEP: nothing under 300 ms, shown when slow, closes on open or tap, option off, removed when off :84-113.
- **theme16** lobby. LOOK: :67-69. KEEP: SillyTavern welcome parts hidden :64-65, recent chats listed even if hidden :66/:86, rename tappable :90, restored :95.
- **theme17**. KEEP: Tailor, QuickActions, SimpleQRBarToggle buttons open the quick panel, own handlers do not also run :53-78, no ghost tap :114, pictures prefetched :117, off :122. LOOK: 48px side tab :92.
- **theme18** (header comment stale: it tests hide-on-tap). KEEP: :90-146, height held on return :207. LOOK: reasoning strip :173-190, no scrollbars :214.
- **theme19**. KEEP: preset toggles update <1 s, switch writes preset data :81-106. Selector `#mst-preset .mst-pr-row`.
- **theme20** quotes/toasts. LOOK. KEEP: new toast box still styled :102, off cleans up :107.
- **theme21** ⋯ placement. KEEP: pins, × delete, hide :90-111, if those options carry over. LOOK: gap sizes.

## 5. Recommended minimum per step (my recommendation)
**Every step:** `smoke`, new look off = stylesnap identical (ignore random `.mst-wc-cap`), no page errors, the matching old test still green, S22U screenshot. Put new checks in new files (`sky1.cjs`…); do not edit old expectations.

| Step | New checks | Old tests to run |
|---|---|---|
| Base | class/colours/font for 3 palettes × day/night, contrast ≥4.5, only the chosen palette loaded, off restores, both-looks rule, phone only | theme1, panel2 (update), light1, csscount1 with look on |
| Chat | message/time/swipe/menu/edit/delete, 3 reasoning styles, scene divider, width 360 | theme2, 18, 21, conv3 |
| Input + menu | keyboard lift, 8 pill items reach their targets, tap hide, third-party buttons, long text | theme2, 5, 12, 17, 18 |
| Pictures | reuse theme4 stubs; picture outside `.mes_text`, height reserved, last-reply rule, swipe, group, GIF/video, auto off | theme3, 4, 10 |
| Lobby + loading | 2 lobbies, only one picture downloaded, 300 ms rule, tap closes | theme11, 15, 16, plugin1, boot |
| Panels (quick, preset, toolbox) | theme6 flow per quick-reply style, many buttons/long names, inner scroll, folder in folder | theme5, 6, 19 |
| Windows | each opens, stays on screen at 360/384/430, ✕ works, off restores | theme7-10, audit twin |
| Dialogs + toasts | long text or input falls back to text-only dialog, stays above keyboard, delete still asks, 4 toast kinds, later toast box | theme9, 20, delete part of theme2 |

Finish with the audit twin, all theme tests, and theme1 twin on desktop/iPad. The phone itself remains unproven by emulation.
