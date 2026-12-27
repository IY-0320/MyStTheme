> 남은 화면을 만드는 사람(도우미)에게 주는 공통 안내. 파일 이름과 규칙이 다 들어 있어요. 할 일의 상태는 `../progress/`.

# Shared brief: MST "sky corridor" design, remaining phone windows

You are writing production code for a SillyTavern extension (repo <저장소>, plain JS + CSS, no build). The user is a non-developer who already APPROVED every design. Your job is to make the real windows look like the approved pictures while keeping every existing function. Other agents work in the same tree at the same time on other files: **only create or edit the files you own**. If you need a change elsewhere, say so in your report instead. No git commands that change anything (no add, commit, stash, checkout). Do not bump versions or edit notes.

## Look at these first
- Approved pictures (open them with Read, really look): `<비공개 저장소>/좋아요/**.webp` (left = day, right = night). List: `ls -R <비공개 저장소>/좋아요`. What the user said: `<비공개 저장소>/좋아요/README.md`.
- Mockup source, for exact paths, sizes and SVG: `<비공개 저장소>/source/screens*.js`, `css*.css`, `build*.py` (long lines: use grep/python to cut out the function you need). Rendered HTML: `<비공개 저장소>/mockups/*.html` (open with Playwright and read computed sizes if useful). Page guide: 8/9 = toolbox and presets in letters, 10 = lorebook/persona/connection/formatting/background/extensions, 11 = character/past chats/first greeting/group/user settings/butterfly/flowers/notices, 13 = quick reply big moon, text-only question, AI gauges, library, 14/15 = ticket, library 4 views, name list, 16/17 = glass pills, stacked cards, glass notices, glass menu, 18 = MST settings, keyboard, other extensions.
- What was decided and what each design must handle: `design/sky-redesign/README.md` (long; read the parts on your windows) and `PLAN.md` sections 2, 3, 5.
- Code maps of the old behaviour: `design/sky-redesign/code/{helpers,surfaces,tests}.md`.
- SillyTavern source of the user's version: `<시험용 실리태번>/public`.

## The frame that already exists (`modules/dream-theme/sky/`)
- `index.js` starts everything. Windows `quick.js` `preset.js` `tools.js` `library.js` are fetched on first open and must export `startX(ctx)` returning `{open, close, toggle, isOpen}`. Parts `toasts.js` `wait.js` `message.js` `ask.js` `drawers.js` are fetched just after start and called once with ctx. `lobby.js` gets `(ctx, go)`; `go.quick/preset/tools/library()` open the windows.
- `shell.js`: `makeWindow(ctx,{id,title,open:'dial'|'qr'|'preset',tools,onClose})` = full-screen window (title row, ✕, scrolling body, bottom bar), `loadSheet(ctx,'name')` loads sky/name.css once (await it before the first open), `pin(el,left,top)`, `esc()`.
- `window.css`: shared parts `.mst-sk-find` `.mst-sk-row` `.mst-sk-sw` `.mst-sk-note` `.mst-sk-foot`. `icons.js`: `icon(name,size)`, 60+ line icons. `draw.js`: `star(x,y,r,attrs)`, `svgUrl()`, `plate()`, `sceneBreak(kind)`. `glass.js`: `--sk-glass` on html = the blurred background picture.
- Options: `ctx.options.skyQuick` pills|moon|cards, `skyPreset` title|stars, `skyTools` orbit|index, `skyShelf` photo|names|window|strip, `skyAsk` text|ticket, `skyGauge` stars|ruler, `skyLobby` window|plates. `ctx.setOption(key,value)` saves one (check core/context.js). `ctx.watchOption(fn(key))` tells you when any option changes: redraw if yours changed.
- ctx API (core/context.js): `options, data(), saveData(), on(event,fn), listen(target,type,fn,opts), observe(node,fn,opts), cleanup(fn), timeout, addStyle, wrap, st(), log`. Everything you create must be removed through ctx.cleanup, because the module can be switched off live.
- Colours: ONLY custom properties: --sk- lo hi ink dlg th quo sub paper soft bubble bar line star track main danger edge nlo nhi nink swon swdot bg sea moon plate break glass; `--sk-serif` = the big-letter font (Gowun Batang), `--mainFontFamily` the rest. No raw colours in CSS except black/white with alpha for shadows and glass. Night = `html.mst-sky-night`. SVG drawings use currentColor or `var(--sk-star)`.
- Class names start with `mst-sk-`; ids too. Scope CSS under `html.mst-sky`.

## Rules
- Never drop a function the old window had. Never change saved settings on your own. SillyTavern only through `SillyTavern.getContext()`, its events, and pressing its own DOM controls; no imports of SillyTavern files (exception `internal()` in core/internal.js, not needed). Wrap functions only with `ctx.wrap`. No eval. Do not copy code from reference extensions.
- Fixed boxes: never `bottom`/`inset:0` (html has a transform): use left/top + size, `pin()`. Heights use `var(--mst-app-h, 100dvh)`.
- No live `backdrop-filter`, no endless animation, no `:has()` on `#chat` or `.mes`, no blur filters on scrolling things. Short one-time transitions are fine (respect prefers-reduced-motion). No layout reads per scroll frame. Pictures of characters: `<img loading="lazy" decoding="async">` with SillyTavern thumbnails (`getThumbnailUrl` from context, or /thumbnail?type=avatar). Long lists: `content-visibility:auto` + `contain-intrinsic-size`, draw in pieces.
- Never replace the elements under a finger while it is down (the scroll dies). Don't touch `.inline-drawer-content` display.
- Phone 384x790 is the design size; it must also hold at 360 and 430 wide, with long names (Korean, 30+ characters: ellipsis or two lines), empty lists and very long lists. Touch targets at least 44px. Text contrast 4.5 (3 for 24px+), day and night, all three colour sets. Text must not run into decoration, and decoration must never cover text or buttons (`pointer-events:none`).
- UI words: natural, short Korean (~해요체). Code comments: English, plain and brief, saying why. No filler text, no English decoration. No moon on switches. This repo is PUBLIC: never put into it reference photos, cut-outs, watermarked art, or the quick-reply/folder names visible in the mockups (they are the user's own). Draw shapes as SVG or CSS. In tests use invented names.
- Do not call any real API, NAI, or paid service.

## Testing (required before you report)
- `tests/sky-kit.cjs` gives `boot(name, options)` → `{page, check, shot, option, openChat, words, finish}`; `words(selector)` lists words with too little contrast. Write one test file `tests/sky-<yourpart>.cjs` using it (functions really pressed, not only "is visible"), and also use throw-away scripts for screenshots in your scratch folder.
- Run it isolated (own server, own copy of the data; safe in parallel): `bash <임시 폴더>/iso.sh <unique-name> MyStTheme breeze,ST-Interpres-Codeblocks,MyStStatus <test name without .cjs>`. Prints ok count and FAILs; pictures land in `<임시 폴더>/shots-<unique-name>/`, full output in `.../iso-<unique-name>/out.txt`; stops after 280 s. The test must live in `tests/`; delete throw-away ones you made there.
- After it works: take screenshots by day and night in at least dawn and one other colour, OPEN them, and compare side by side with the approved picture. Fix what differs: spacing, size of the big letters, line weight, star shapes, cut-off words. Repeat until it is honestly as good as the picture. This visual step matters most to the user.
- `node --check` every JS file.

## Report (your final message, plain text, short)
Files; what differs from the approved picture and why; functions checked and how; anything not checked; changes you need in files you do not own (exact lines); tests result.
