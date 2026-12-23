# MST (MyStTheme) 작업 기록 (다른 세션에서 이어서 하기)

## 0. 지금 상태 (2026-12-18 기준, 먼저 읽기)

### 이게 뭔가
실리태번(SillyTavern) 확장 하나에 **테마(화면 구조를 크게 바꾸는 CSS)** 와 **지금 쓰는 최적화·구조 변경 확장들의 기능**을 모듈로 나눠 담는 프로젝트.
- PC / 폰 / 태블릿(아이패드 사파리 포함) 모두 지원.
- 모듈마다 설정에서 켜고 끄고, 기기별로도 켜고 끔. **꺼진 모듈은 JS도 CSS도 불러오지 않음.**
- 사용자 실리태번: **1.20.1 staging(b48ed9a)**, Node v24.22.3 (2026-12-22 업데이트. 기본 이미지 생성에 NAI V5를 넣으려고 stable-diffusion/index.js·src/endpoints/novelai.js를 직접 고쳐 둠 → 업데이트는 `git stash` → `git pull && npm install` → `git stash pop`). Memoria는 기록 지연 5·묶어 기록 4. 롤플레이는 한국어·영어·일본어 위주(중국어 모름).

### 사용자 규칙 (꼭 지킬 것)
- **답은 항상 한국어로** — 작업 끝 보고, 계획 설명, 질문까지 전부. 영어로 답했다가 "한글로 해 그냥 규칙에 써놔"(2026-12-17)를 포함해 여러 번 지적받음.
- 참고 확장 코드는 **복사하지 않고 처음부터 새로 쓴다**. 막힐 때 동작만 참고 (2026-12-16 사용자 결정).
- 사용자는 개발자가 아님. 쉬운 말, 단계별 설명.
- 코드 짜기 전에 구성안을 먼저 보여 주고 확인받기 (처음 요청).
- 버전은 뒷자리만 올린다 (사용자 요청, 2026-12-16).
- **무엇을 고칠지 먼저 자세히 설명하고 진행한다** (2026-12-16 사용자 요청). 사용자가 질문만 했을 때는 답부터 하고, 고치기는 설명한 뒤에. "이름"처럼 헷갈리는 말은 무엇의 이름인지(확장 이름인지, 설정 화면 안내 문구인지) 분명히 말할 것.
- **실리태번 내부 파일 import 예외 허용** (2026-12-16 사용자: "다 넣자! 나중에 쓰다가 필요없으면 빼면 되니까! 지금 쓰는 최적화 확장들 안 쓰는 게 목표니까"). 원래 확장들을 안 쓰는 게 목표라, getContext로 안 되는 기능도 넣는다. 규칙: 내부 import는 꼭 `core/internal.js`의 `internal()`을 거치고, 받은 것은 `expectFunctions`로 확인, 레지스트리에 `internal: true`(설정 화면에 경고 줄이 뜸). getContext로 되는 건 계속 getContext로.
- 긴 메시지 접기(600px)는 **그대로 켜 둔다** (사용자 확인).
- 꾸미기(테마별 스크립트, 로딩 화면, 브라우저 탭 그림)는 **PC·태블릿 기본 켜짐, 폰 기본 꺼짐** (폰은 웹뷰 앱이 해 줌).
- **작업한 내용은 다음 세션을 위해 이 파일에 꼼꼼히 기록한다** (2026-12-16 사용자 요청). 바꿀 때마다 같은 커밋에서 0번 칸(상태·한 일·열린 일)과 4번 칸(겪은 문제)을 고칠 것. 사용자가 새로 정해 준 것은 바로 여기 "꼭 지킬 것"에 적을 것.

### 버전
- **버전은 뒷자리만 올린다** (0.1.2 → 0.1.3 …). 사용자 규칙 (2026-12-16).
- 0.1.0: 1단계 뼈대 (아래 "한 일").
- 0.1.1: 시험용 "기기 표시"가 폰에서 화면 밖으로 나가던 것 고침 + 표시 위치 진단 기록.
- 0.1.31: 테마 3단계 — 다이얼 반달 메뉴(로비·서재·프리셋·퀵리플·다시·도구판·설정 + 가운데 쓰기)와 전체 도구판(찾기, 이 답변·이 대화·마법봉·설정), 위쪽 아이콘 막대 숨김(옵션 topBar).
- 0.1.46: 사용자 — 굴러 내려가는 밝은 띠는 채팅 칸 위 말고 **배경에만** → .mst-wc-band를 #mst-wc-over에서 #mst-dream-scene(배경, 채팅 뒤)으로. 시간 글씨가 너무 큼 → VT323 12px, 주황 대신 테마 라벤더 #A79DC6 + 청록·분홍 유령, ▶ 9px. theme13 통과.
- 0.1.47: 사용자 — 메모창(memo.txt)에 연분홍이나 하늘색 포인트 → 제목줄 연분홍 #EED6E2 + `_ □ ×` 하늘색 #6F8FBF (변수 --mst-wc-memo-bar / --mst-wc-memo-btn, 하늘색판은 #D3E3F2 + #C77A9E). 견본 둘을 보여 주고 고르게 함. 같이 받은 것: 입력창 아이콘(조절·플러그·번역)이 밤티, 폰에서 화면 위·아래가 하얌 → 다음 판에서 고칠 계획 설명함. theme13 통과.
- 0.1.48: 사용자 — 메모창은 연분홍·하늘색을 **섞어서**, 입력창 아이콘이 밤티, 폰 화면 위(상태 줄)·아래(입력창 밑)가 하얌. 사용자가 레트로 창 그림(Pngtree 미리보기, 워터마크 있음)을 "그냥 쓰렴" → 워터마크 지우기는 안 하고(미리보기 + 회색 체크무늬가 박힌 jpg라 누끼도 안 됨) **그 느낌대로 직접 그림**. ① memo.txt: 검은 2px 테두리 + 안쪽 흰 선, 제목줄 연분홍, 그 밑 하늘색 선(--mst-wc-memo-line), 오른쪽 `NE.SE ⇕` 하늘색 + 픽셀 창 버튼 3개 그림(_·□ 하늘색, × 분홍, --mst-px-winbtns), 바깥 노랑·하늘·분홍 글리치 테두리 + 단단한 그림자, 가끔 옆으로 튐(mst-wc-memo), 안쪽 종이에 하늘색 공책 줄(글줄마다). ② 입력창 버튼을 픽셀 네모 상자 + 픽셀 아이콘으로 만들어 견본을 보여 줌 → 사용자: "아이콘 별로" → **뺌** (커밋 전에 되돌림, 원래 가는 선 아이콘 그대로). 사용자가 같이 말함: 아래 줄 → (이어 쓰기, 글이 있으면 보내기)와 입력창 ↑ 보내기가 겹침 → 드림 테마에 보내기 버튼 켜고 끄는 옵션을 원함(다음 판). ③ 하얀 위아래: 뿌연 테두리(.mst-wc-haze)가 사방 하얀 빛이라 위아래가 띠로 보였음 → 양옆만. 그리고 `meta[name=theme-color]`(폰 상태 줄 색)를 #E2E5EC로(실리태번이 테마 적용 때 blur tint로 다시 씀 → MutationObserver로 되돌리고, 끌 때 실리태번이 마지막으로 쓴 값으로 돌려놓음). html·body 바탕도 #E2E5EC. ④ 덤으로 고침: deco.css 움직임 멈춤 규칙 목록에 쉼표가 두 개씩(,,) 있어서 규칙 통째로 무시되고 있었음 → "빛 번짐·반짝임 움직이기" 끄기·폰 움직임 줄이기가 꾸밈 움직임을 못 멈췄음. 고침. theme13 통과(픽셀 상자·아이콘, 상태 줄 색, 실리태번이 다시 써도 유지, 끄면 돌아옴, 옆만 뿌옇게).
- 0.1.49: 사용자가 준 사진 13장으로 누끼 (사용자: "그냥 일단 해, 저장소는 비공개, 업데이트할 때만 공개로 돌림"). rembg(scratchpad venv, isnet-general-use / u2net / birefnet-general-lite 중 잘 나온 것)로 따고, PIL로 테마 색(채도 0.82 + 라벤더 흰색 16%) + 청록·분홍·노랑 어긋난 그림자. **장면 조각** img/pc-*: exitcloud(구름 위 EXIT 문, 문과 구름을 따로 따서 합침), ladderdoor, qdoor(? 문), pinkhouse, house → 바닥 아치 문 왼쪽(.mst-wc-piece, 물결 일렁임 + 살짝 흐렸다 맑아짐), **채팅을 열 때마다 다른 조각**(index.js pickPiece, CHAT_CHANGED). **초록 달** img/st-moon(분홍 집 사진) 하늘 위에서 아주 천천히 흘러감. **말풍선 스티커**: 메시지 번호 끝자리로 고름(0·3 구름3, 1·5 구름1, 2 웃는 별, 4 털 구름, 6 브라운관 TV, 7 눈 셋 고양이, 8 찻상, 9 옛 모니터). 풍선은 다른 풍선에 가려져 깔끔히 안 따져서 뺌, Exit? 아치도 지저분해서 뺌. **보내기 버튼 옵션** sendBtn(기본 보임, 끄면 #send_but 숨김 → 아래 줄 →와 엔터로 보냄). 아직 안 함: 세로창 둘레 스티커, 로비·로딩 통째 장면(분홍 사무실·풍선 사무실·분홍 하늘 전철·밤 꽃밭·산 창문 의자), Hello 창 느낌의 확인 창. theme13 통과(조각·달·스티커·보내기 옵션).
- 0.1.50: 사용자 — **채팅 화면에는 배경을 더 넣지 말 것**, 사진은 **로비·설정 창·로딩 창 등**에 쓰라고 준 것. 그리고 **그대로 쓰지 말고 테마 색에 맞게 잘 조합**하고, 다 쓸 필요 없이 테마 색감에 맞는 것만 쓰거나 색을 맞출 것 → 0.1.49의 바닥 조각·초록 달·새 스티커를 채팅에서 뺌(img/pc-*, st-* 지움, 말풍선 스티커는 원래 구름 2개 번갈아). 보내기 버튼 옵션은 그대로. 누끼 원본은 scratchpad/cut에 있음(세션 끝나면 사라짐 → 다시 딸 때는 노트 4번 칸 rembg 방법). theme13 통과.
- 0.1.51: 사용자가 색 견본에서 고른 6장(1 구름 위 EXIT 문, 2 분홍 집, 3 분홍 사무실, 4 풍선 사무실, 5 산 창문 앞 의자, 8 분홍 하늘 전철)을 **원래 색 그대로** img/ph-*.webp(긴 쪽 720 이하)로. 6 꽃밭·7 사다리는 표시가 없어서 안 씀, 나머지(9~13)도 안 씀. deco.css 9번: 창 머리를 사진 띠로(높이 70px, 제목·버튼은 흰 알약 위에, 색 갈라진 테두리) — 프리셋 창(#mst-preset .mst-pr-head) 사무실, 캐릭터 목록(.mst-cs-top) 의자, MST 설정 머리(#mst-settings 첫 inline-drawer-header) EXIT 문. 실리태번 서랍은 ::before로 위에 64px 사진 띠 — 연결·AI 응답·월드인포·배경은 분홍 집, 나머지는 풍선 사무실. 로비(html.mst-lobby)는 #mst-dream-scene 뒤에 분홍 전철 사진 + 옅은 흰 막, 로비에선 바닥·아치·무지개·구름·문구 숨김. 꾸밈 끄면 다 없어짐. 채팅 화면엔 없음. 새 시험 theme14 통과. 남은 것: 서랍 사진 띠 아래에 실리태번 ✕ 닫기가 따로 한 줄 차지함(나중에 띠 위로 올릴지).
- 0.1.52: 사용자 — **로비 화면에 사진을 배경으로 통째로 깔지 말 것, 로비도 일단 채팅 배경과 똑같이** → deco.css에서 로비 분홍 전철(html.mst-lobby #mst-dream-scene 사진·흰 막·장식 숨김)을 뺌. img/ph-train.webp는 나중 로비 시안 때 쓸지 몰라 남겨 둠. 창 머리·서랍 사진 띠는 그대로. theme14 로비 점검을 '사진 없음'으로 바꿈, 통과. 
- 0.1.53: **로딩 화면** (사용자 시안 PL·TN, 사용자: 보통 처음 들어갈 때가 김) — `loading.js`·`loading.css`(새), 옵션 `loading`(기본 켬). 처음 켤 때 = **꿈속 수영장**(아치 속 하늘, 물, 거울 조각, '물 아래로 내려가는 중'), MST가 뜬 뒤부터 APP_READY까지(그 전 1~2초는 실리태번 자기 로딩 화면). 다른 채팅으로 옮길 때 = **꿈속 동네**(분홍 집, 반짝이 길, 덤불 img/hedge.webp는 TN 시안에서 딴 것, '골목을 지나는 중') — 최근 채팅·채팅 파일·캐릭터·그룹·MST 캐릭터 목록을 누르고 0.3초 넘게 걸릴 때만, CHAT_CHANGED 뒤 사라짐, 최소 0.7초, 12초면 포기, 누르면 바로 닫힘, 지금 열린 채팅을 누르면 안 뜸. 테마를 나중에 켜면 수영장 안 뜸. 움직임 끄기 따름. **서랍 ✕를 사진 띠 위로** (deco.css `.mst-dx` margin-top -68px). 새 시험 theme15 통과, theme14에 ✕ 위치 점검.
- 0.1.54: 사용자 — **로비에 실리태번이 기본으로 띄우던 것 다 없애고 최근 채팅만 테마 모양으로** ("일단 진행, 실제 화면에서 별로면 캡처"). lobby.css 끝: 드림 테마가 켜진 로비에서 실리태번 로고·버전, 도움말·깃헙·디스코드·임시 채팅, Recent Chats 제목, `#chat:has(> .welcomePanel) > .mes`(Assistant 안내·Hint·API/캐릭터/확장 버튼)를 **숨김**(지우지 않음, 테마 끄면 돌아옴). 'Recent chats 숨기기' 상태여도 목록은 보이게. 제목 '최근 꿈'(Gaegu, 청록·분홍 겹침). 채팅 하나 = memo.txt 같은 작은 창: 2px 진한 테두리, 연분홍 제목줄(이름·채팅 이름·날짜 VT323), 하늘색 선, 공책 줄 종이, 동그란 사진 44px, 마지막 말 두 줄, 고정·이름 바꾸기·지우기 = 제목줄 오른쪽 17px 픽셀 칸(기능은 실리태번 것), **고정한 채팅은 하늘색 제목줄**, 대화 수·파일 크기 숨김, ∨ 더 보기도 픽셀 칸. 새 시험 theme16 통과.
- 0.1.55: 사용자 — 입력창 아이콘 밤티(안 고쳤던 것), 위아래 흰 줄, **발열이 엄청남**. (1) **발열**: 움직이는 SVG 물결(feTurbulence `<animate>`)을 멈춘 물결로(index.js), 아치와 세로창 사진은 SVG 필터 대신 transform 흔들림 `mst-wc-sway`(사진·움짤은 SVG 필터 아예 없앰: 움짤이면 매 장면 다시 계산), 말풍선·사진 테두리 겹침 `mst-wc-double`은 그림자 크기 대신 opacity만, 배경 글씨 흐림 `mst-wc-focus`도 opacity만(깜빡임 합침, 고정 blur 0.9px), 굴러가는 띠는 blur·mix-blend 빼고 그라데이션, 노이즈는 will-change. 아직 뜨거우면 '가벼운 꾸밈' 옵션을 넣기로 말해 둠. (2) **흰 줄**: 사용자는 **안드로이드 웹뷰 앱**(st-1.19.0 v7.0 APK, 'ST launcher')을 씀. 앱이 `#top-settings-holder`(없으면 #top-bar, body)의 배경색을 읽어 폰 위·아래 막대를 칠함(APP_READY 0.3초 뒤와 앱이 다시 앞에 올 때), 투명이면 --SmartThemeBlurTintColor(거의 흰색) → 위 막대 숨김일 때 #top-settings-holder에 #E8E8EE(폰 사진에서 잰 화면 색), meta theme-color도 #E8E8EE. (3) **아이콘**: `icons.css`(새) — 입력창·아래 줄(↻·다이얼·→)·세로창 바로가기의 Font Awesome 아이콘을 fa-* 이름으로 찾아 **Lucide 가는 선 아이콘**(ISC, 선 굵기 1.6, img/LUCIDE-LICENSE)으로 mask. 76개 이름 → 66개 그림, 크기 20px(아래 줄 19, 세로창 22, 보내기 18). Interpres 번역 버튼의 예전 손그림은 지우고 Lucide languages로. theme12(아이콘)·theme13(막대 색·발열 점검) 고침.
- 0.1.56: 사용자 — **발열 여전함, 가장 큰 문제** (폰: **갤럭시 S22 울트라**, 2022년 구입, 2025년 9~10월 배터리 교체, 램 12GB, 안드로이드 웹뷰 앱). 잼: CDP Performance.getMetrics로 채팅을 20초 가만히 두고 TaskDuration — MST 끔 0.04초, 드림 테마(계속 움직임) **2.1초**, 움직임 다 멈춤 0.04초. **원인 = 끝없이 도는 CSS 애니메이션 12개**(가볍게 바꿔도 하나라도 돌면 매 장면 다시 그림). 고침: 옵션 `motionMode`(새, 옛 `motion` bool 대신) = **gentle(기본)** / live(예전) / still. gentle = html.mst-dream-gentle: 모든 꾸밈은 멈춘 모양(still 목록을 `:is(.mst-dream-still, .mst-dream-gentle)`로, `animation: none !important` — 더 구체적인 규칙(nth-child 말풍선, 말풍선 구석 구름 bob)이 still을 이기던 것도 고침), **motion.js**(새)가 10~18초마다 한 번 짧은 순간 하나: 화면 안 말풍선 글리치+겹친 테두리(.mst-wc-bx 1.3초), 이름 조각(.mst-wc-bn), 인용·코드 흔들(.mst-wc-bq), html 클래스 mst-wc-b-band/static/rec/cap/sway. 숨은 화면·AI가 쓰는 동안(3분 넘으면 포기)·스크롤 1.5초 안·reduce-motion이면 건너뜀. 결과 gentle **0.19초**(11배 줄음). theme1(옵션 셋)·theme13(사이엔 아무것도 안 돎, 순간 클래스로 재생) 고침.
- 0.1.62: 세로창 탭 **유령 터치** 고침 (사용자 승인): 손을 뗄 때(pointerup) 세로창을 열면 0.7초 안의 다음 click 하나를 document 캡처 단계에서 막음(탭 자체 click은 통과). 0.1.57부터 그 click이 새로 열린 세로창의 '캐릭터' 바로가기를 눌러 캐릭터 서랍이 같이 열렸음. 열림 판단은 side.open이 아니라 html의 mst-side-open으로. theme17에 터치 확인 추가.
- 0.1.63: **MST 서버 플러그인 1단계 = 첫 로딩 화면** (사용자 "플러그인 계획대로 진행해!"). `server-plugin/mst/`(index.mjs·splash.css) + `server-plugin/install.sh`(터묵스 한 줄 설치 `curl -fsSL https://raw.githubusercontent.com/iy-0320/MyStTheme/main/server-plugin/install.sh | bash`, 지우기는 `| bash -s -- remove`. 실리태번 폴더 찾기(~/SillyTavern 등, ST_DIR로 지정), plugins/mst에 파일 받기, config.yaml 백업 뒤 enableServerPlugins: true. **저장소가 공개 + main에 있어야** 받아짐). 플러그인은 실리태번 요청 순서를 건드리지 않고, 시작할 때 `data/_css/user.css` 맨 위에 `@import url("/api/plugins/mst/splash.css")` 두 줄만 넣음(user.css는 실리태번 첫 화면 `<head>`에서 바로 불림). splash.css = 실리태번 시작 덮개 `#preloader`를 꿈속 수영장(구름·아치·물·카오모지·"물 아래로 내려가는 중")으로, 위에 뜨는 "초기화 중…" 창은 투명·로고 숨김·글 = "물결이 잦아들면 들어갈게"·톱니(fa-spin)는 돌지 않는 가는 막대로·나갈 때 흐림 없앰. `core/plugin.js`: 확장이 드림 테마·로딩 화면 옵션을 보고 `/api/plugins/mst/splash`로 켜고 끔(테마가 켜져 있는데 이 기기에서 안 도는 경우 = PC는 건드리지 않음). 플러그인이 없으면 아무 일도 안 함. loading.js의 늦은 시작 수영장(0.7초 번쩍)은 뺌, 동네 로딩은 그대로. `tests/plugin1.cjs`(S22U·CPU 4배 느리게): 첫 순간부터 수영장, 초기화 창 글·로고·회전·흐림, 확장 수영장 안 나옴, 테마 끄면 원래 화면. theme15 시작 검사 바꿈.
- 0.1.64: 사용자 폰에서 플러그인 설치·수영장 첫 화면 확인됨("수영장 화면 잘 나와!"). 사용자 요청 "카오모지도 접속할 때마다 다르게" → `modules/dream-theme/kaomoji.js`(24개, < > & " \ 없음) + 플러그인 index.mjs에 같은 목록, splash.css의 `__MST_KAOMOJI__`를 보낼 때마다 무작위로 바꿈(no-store). 동네 로딩도 열 때마다 다른 것(바로 전 것은 피함). 플러그인 0.1.1 — `core/plugin.js`가 깔린 플러그인이 옛 판이면 하루 한 번 "설치 명령을 한 번 더" 알림(파일 복사 설치라 저절로 안 바뀜). 플러그인 2단계 시작: **새 모듈 `paint-first` "메시지 먼저 그리기"**(속도, 모든 기기, 기본 켜짐, breeze srv:paint_first 대신 — 서버 없이 `ctx.wrap(eventSource,'emit')`): 신호 6개(CHAT_ID_CHANGED·MESSAGE_SWIPED·USER/CHARACTER_MESSAGE_RENDERED·MESSAGE_UPDATED·MORE_MESSAGES_LOADED)만 첫 처리기 전에 한 프레임 기다리고, 처리기들이 8ms 넘게 돌면 한 박자 쉼. 순서·하나씩 기다리기·오류 처리·autoFire는 원래 emit과 같게 다시 씀. 숨은 탭은 안 기다림. `tests/paint1.cjs`. 실리태번 채팅 열기는 메시지마다 신호를 안 보내서(printMessages) 긴 채팅 열기가 느려지지 않음.
- (2026-12-23) MST 메인을 0.1.150으로 옮김. **STATUS.exe 0.1.1**(사용자가 올리라고 함): 확장 메뉴 이름 옆에 버전, 누르면 업데이트 내역 창. 내역은 MyStStatus `core/changes.js`(맨 위가 지금 버전, manifest.json과 같아야 함 — tests/host.cjs가 봄). 다음 버전도 사용자가 말할 때만 올리고 내역을 같이 적음.
- (2026-12-23) **켜는 시간 더 줄일 곳 조사 (아직 안 고침, 사용자 답 기다림).** 시험 서버 값이고 폰 값은 모두 어림. 10~20분 뒤에 왜 느려지는지는 여전히 모름(뼈대·설정·확장 단계도 저장이 나가기 전부터 느림).
  - 확장만 고치면 되는 것
    1. **켜는 도중의 설정 저장(8MB) 미루기**: 실리태번이 바뀐 게 없어도 켤 때마다 두 번 저장을 부름(samplerSelect.js validateDisabledSamplers / initCustomSelectedSamplers, 1초 디바운스). 마무리가 1초를 넘으면 저장이 그 한가운데 끼어 서버를 막음 → 마무리 4초 ↔ 1.4~2.1초(시험). 방법: SETTINGS_LOADED부터 0.4초마다 getContext().saveSettingsDebounced()를 다시 불러 미룸. APP_READY + 편의 모듈 켜기(최대 4초)·화면 숨김·전체 25~40초에서 멈춤. **완성된 요청을 붙잡아 두는 방식은 금지**(옛 설정이 새 설정을 덮을 수 있음). 첫 터치에 내보내지 말 것(그 터치가 버벅임). 안전 모드면 안 함. 빠른 시작에는 효과 없음.
    2. **다음 차례 확장 파일 미리 받기**: 실리태번은 확장 차례가 돼야 파일을 청함(SceneBook 0.9초가 전부 파일 기다림). MST가 켜질 때 뒤 확장의 파일을 modulepreload(+ css preload)로 미리 받기만 함(실행 차례 그대로). 만든 확장 9개로 차례 1.0~1.4초 → 0.1~0.2초(시험). 지난번에 받은 주소를 localStorage에 기억. 확인할 것: 미리 받기가 실패했을 때 그 페이지에서 실패가 기억되는지.
    3. STATUS.exe index.js의 정적 import를 APP_READY 안으로(약 0.3초). 4. 모듈 css도 js처럼 한꺼번에(MST 기능이 1초쯤 먼저 켜짐). 5. request-diet의 /version 새로 묻기를 준비 10~20초 뒤로.
    6. 시작마다 숫자 몇 개(뼈대, 설정 받는 시간, 마무리, 저장이 끼었는지, 기본 파일 수, /version)를 mst-boot-history에 남기기.
  - 서버 플러그인 다시 설치가 필요한 것: 7. **/version 답 기억**(실리태번이 켤 때 git을 6번 돌리고 기다림, 어림 0.3~0.8초, 빠른 시작에도 효과. 파일 시간이 바뀌면 다시 물음). 8. **'안 바뀜' 빨리 답하기**(파일마다 크기·시간은 매번 확인하므로 손으로 고친 파일도 바로 보임. 229개 116~184ms → 22~30ms 시험. /lib.js 제외, third-party는 사용자 폴더 먼저).
  - 안 하기로: 브라우저에 오래 보관(max-age — 옛 파일이 보일 위험), /api/users/me 기억, 설정 창 늦게 만들기(40~80ms).
- 0.1.151: **켜기 기록에 '실리태번 기본 파일 나눠 보기'** (버튼을 누를 때만 도는 코드, `ui/speed-check.js` coreParts). 사용자 "접속한지 10~20분만 돼도 시간이 늘어나버린다"(8.6 → 13.4초).
  - 찾은 것: 2026-12-20부터의 기록 21개를 나란히 보면 **빠른 때는 기본 파일이 251~286개, 느린 때는 312~417개**이고, 마무리도 0.5~1.2초 ↔ 2.8~7.5초. 13.4초 기록은 8.6초 때보다 133개·3.2MB 많음(하나 평균 24KB = 한글 웹글꼴 조각 크기와 비슷 → 사용자 테마·확장의 CDN 글꼴 의심, **아직 확인 안 됨**). 시작이 길어져서 더 많이 세어진 것일 수도 있음(첫 화면까지 온 것만 셈). 시험 서버에서는 브라우저를 껐다 켜도 이 차이가 안 나옴.
  - 새 줄: 글꼴 / 다른 사이트 / 실리태번 파일로 나눈 개수·크기·언제, 많이 온 곳, 마무리 때부터 온 개수, 다시 물어본 파일 수, 지난번 켠 뒤 몇 분. 시험 tests/boottime1.cjs 5, smoke 80, later1 31 통과.
  - **다음 할 일: 사용자가 새 기록(10~20분 뒤에 켠 것 + 바로 새로고침한 것)을 보내면 늘어난 파일이 무엇인지 보고 고칠 것을 정함.**
- (2026-12-23) 사용자 폰 0.1.150 켜기 기록: 업데이트 후 처음 **18.8초**(뼈대 5.2초), 여러 번 새로고침 뒤 **8.6초**(나중에 켤 확장 11개).
  - **폰 빠르기 재는 법: 설정 파일(늘 12.65MB) 받는 시간.** 5.3초 기록 때 0.3초, 8.9·8.8·8.6초 기록 때 0.9초, 18.8초 때 1.2초. 같은 빠르기(0.9초)끼리 보면 8.9 → 8.6초로 켜기는 거의 그대로. 5.3초는 폰이 유난히 빨랐던 때.
  - 처음 켤 때끼리: 19.1초(뼈대 2.0, 마무리 6.3, 업데이트 확인 6.1초) → 18.8초(뼈대 5.2, 마무리 2.8, 업데이트 확인 없음). 뼈대 뒤만 보면 17.1 → 13.6초. 뼈대가 5.2초 걸린 까닭은 모름(MST가 켜지기 전).
  - 볼 것: MST 기능이 다 켜진 때가 준비 끝 뒤 2.2초(전 0.4~1.6초). 다른 확장을 기다리게 하지 않은 대신 늦어진 것일 수 있음, 기록 하나라 확실하지 않음.
- 0.1.150: **최적화 한 번 더 (사용자 "최적화 한번만 더 봐줘 상태창도!")**. 메시지 355개·17MB 채팅, S22U 흉내(CPU 4배 느리게), 가짜 AI로 재고, 코드를 세 갈래로 읽은 뒤 하나씩 반박해 남은 것만 고침. STATUS.exe에도 같이 넣음(버전 0.1.0 그대로).
  - **채팅 저장 줄이기 (core/chat-save.js)**: 프리셋 스탬프·들어간 월드인포가 답이 끝난 뒤 채팅을 통째로 한 번 더 저장하던 것 → 그 사이 나간 저장에 그 메시지가 지금 모습 그대로 들어 있으면(본문에서 글자 그대로 확인) 안 보냄. 상태창은 번역·Memoria 줄이 뒤따라오면 최대 10초 기다려 같이 저장(MORE_MS), 보기만 바꾼 것도 10초. 앱을 내리거나 채팅·입력칸·상태창 밖을 누르면 기다리던 저장을 바로 보냄. **실리태번은 저장이 1초 넘게 걸리는 동안 들어온 저장을 말없이 버림**(saveChatConditional) → 정말 나갔는지 보고 2초 뒤 다시(5번까지).
  - **상태창**: 커서가 끝없이 깜빡여 가만히 있어도 화면을 계속 그리던 것 → 4번 깜빡이고 멈춤. 창 누르기·접기·옮기기가 설정 파일(12MB)을 통째로 저장하던 것 → localStorage `mst-sb-window`(설정에는 다음 저장 때 같이 감). 여러 카드를 그릴 때 먼저 다 보고 나서 고침(fit.js look). 만드는 중 막대는 steps(12). Y2K 모양에서 안 쓰는 카드 사진을 안 받음. **버그: 2,500자 넘는 답은 앞부분만 보내서 '지금' 상태를 앞쪽으로 적던 것** → 새 답은 끝에서 8,000자, 전 메시지는 끝에서 2,000자.
  - **채팅 파일 창**: 저장·열기마다 17MB를 한 번 더 읽던 것 → 열린 채팅이면 메모리의 목록을 보고, 열 때는 실리태번이 읽은 것을 같이 봄(보관함 규칙은 그대로). 보관 사본은 글자째로 옮김. 1초마다 보던 타이머 뺌. chat-guard도 두 번 읽지 않음.
  - **켤 때**: 층 관리기·가벼운 화면이 바뀐 게 없어도 매번 설정을 저장하던 것 뺌. MST·STATUS.exe의 APP_READY 일은 기다리게 하지 않음(뒤 확장이 최대 몇 초 기다렸음). request-diet를 맨 먼저 켬. 글꼴 미리 받기는 준비 끝 6초 뒤. 테마가 가리는 배경 그림은 줄이지 않음.
  - **버그: 임시 채팅을 막 시작했을 때 최근 채팅 목록이 늦게 오면 임시 채팅이 지워지던 것** 고침(recent-direct).
  - 결과(시험 서버, 앞→뒤): 답 하나에 하는 일 약 13.1→10.1초, 스와이프 13.1→9.5, 지난 메시지 불러오기 4.1→1.9, 가만히 있을 때 화면 계산 10초에 426번→15번. 앞쪽은 코드 읽기와 같이 돌던 때라 조금 불리함. 저장 한 번 값은 시험 도구가 몇 배 부풀림(도구 없이 재면 이 컴퓨터에서 17MB 글자로 만들기 0.06 + 보내기 0.1초). **폰에서 잰 값은 아직 없음.**
  - 시험: 새 tests/saves1.cjs 12, light2.cjs 8(옛 코드는 4개 실패), status1·2·3, saverace 18, scenebook1 14, later1 31, later2 14, smoke 80, boot 3, conv2·8·15·16·17, bai1, light1, paint1, panel2, host 13 통과. status1 "module on (loading)" 1개와 conv4는 옛 코드에서도 실패.
- 0.1.149: **확장 나중에 켜기 다듬기 + 업데이트 확인 미루기 고침**. 사용자 0.1.147 결과 "개빨라짐": 준비 끝 **5.3초**(전 기록 8.9 / 19.1 / 17.6 / 11.6). 9개 미룸(llm-translator-custom, AlternateDescriptions, Slow-Plot, SceneVoice, sideleaf, st-memo, QuickActions, Batch-Manager, Gemini-Cost-Calculator). 8.9초 기록과 비교하면 3.6초 가운데 MST가 켜지기 전에 줄어든 1.3초는 이 기능과 상관없음(그때 폰이 빨랐음), 미룬 확장 몫은 그 기록으로 약 1.3초, 나머지는 다른 확장도 빨리 켜진 것 → **한 번 기록으로 이 기능 덕이라고 다 말하지 말 것**.
  - 고친 것: (1) 늦게 켠 확장이 놓친 알림을 script 뒤 0.05초에 한 번만 전해 줘서, 나중에 듣기 시작하는 확장(QuickActions는 index.js가 main.js를 따로 import, 번역기는 html 두 개를 받은 뒤)은 놓칠 수 있었음 → `eventSource.on/makeFirst/makeLast`를 켜는 동안만(마지막 script 뒤 10초까지) 감싸 호출 스택으로 누가 붙였는지 보고, 놓친 것만 한 번 전함. (2) 다 켜지기 전에 보낸 메시지는 GENERATION_STARTED에서 기다림(남은 것을 쉬지 않고 켬, 길어야 8초. 시험 생성(dryRun)과 APP_READY 도중은 안 기다림) → 0.1.147에서는 켜자마자 보낸 메시지가 번역·비용 기록에서 빠지는 것을 진짜 확장으로 확인, 이제 됨. (3) 확장 사이 쉬는 시간 최대 1초→0.3초(폰에서 9개 켜는 일은 0.8초인데 6.8~12.7초에 걸침). (4) **0.1.148의 업데이트 확인 미루기는 폰에서 안 됐을 것**: 부른 곳을 호출 스택으로 보는데 크롬은 10줄만 남김 → MST 모듈을 다 켜면 fetch를 7번 감싸 잘림. `core/patch.js` `callStack()`(60줄)으로 고침.
  - 진짜 확장 6개(번역기, QuickActions, AlternateDescriptions, sideleaf, Batch-Manager, Gemini-Cost)를 처음부터/나중에 켜서 비교: 메시지 버튼·요술봉·설정·명령어 같음, 오류 0 → 목록에 '미뤄도 괜찮아요'. **SceneVoice·Slow-Plot은 저장소 읽기가 막혔고 st-memo는 못 찾아서 확인 못 함.**
  - 시험: later1 31(3번), later2 14, smoke 80, status3 80, boot 3, paint1 9 통과.
- 0.1.148: **확장 업데이트 확인도 나중에** (도구 탭 '확장 나중에 켜기' 안, `core/update-later.js`, 설정 `MyStTheme.updateLater` 기본 켬, 사용자 "좋아 일단 해보자"). 사용자 19.1초 기록(업데이트 전 0.1.146)에 `/api/extensions/version` 4.4초 여러 개 + 마무리 6.3초(8.9초 기록은 0.6초) → 실리태번이 그날 첫 시작에 auto_update 확장마다 서버에서 git fetch(5개씩). 자동 확인만(extensions.js에서 불렀고 signal이 없는 것) 붙잡아 화면 뜨고 1분 뒤부터 하나씩(사이 3초), 답 받는 중엔 멈춤. 확장 관리 창(#extensions_details)을 누르면 모두 바로 보냄. 같은 기록에서 확장 켜기도 4.4→7.0초였으니 19초가 전부 이것 때문은 아님. 예전 느린 기록엔 이 요청이 없었음. 시험 `tests/later2.cjs`(12), later1 21, smoke 80, boot 통과. **열린 일:** 다음 날 첫 시작 기록을 받아 마무리 시간 비교, 1분 뒤 버벅이는지 묻기.
- 0.1.147: **확장 나중에 켜기** (도구 탭, 사용자 "가보자고"). `core/ext-later.js` + `ui/ext-later.js`, 설정 `MyStTheme.later`(확장 이름 목록, 기본 빈 칸 = 아무것도 안 함). 실리태번은 확장 `<script>`를 하나 넣고 다 돌 때까지 기다린 뒤 다음 것을 켬 → 고른 확장의 script는 `document.body.appendChild`(ctx.wrap 방식)에서 빼 두고 '불러왔음'으로 답한 뒤, APP_READY가 완전히 끝나면 원래 순서대로 하나씩 넣음. 놓친 시작 알림(SETTINGS_LOADED·EXTENSION_SETTINGS_LOADED·CHAT_CHANGED 등)은 새로 붙은 듣는 쪽에만 한 번 알려 줌. **서버 플러그인은 안 고침**(처음엔 플러그인으로 하려 했지만 화면 쪽만으로 됨, 0.1.7 그대로). 못 미루는 것: `generate_interceptor`, `hooks.activate`(실리태번이 바로 import 함 → 기본 tts도 못 미룸), 다른 확장이 쓰는 것, MST보다 먼저 켜지는 것(목록에 안 나옴). sideleaf·Batch-Manager는 코드를 읽고 진짜로 켜 봄(버튼·설정 그대로). SceneVoice는 코드가 없어 확인 못 함. 시작 시간 보기에 따로 나옴. 시험 `tests/later1.cjs`(21), smoke 80, status3 80, boot 통과. `plugin1.cjs`의 "theme off: plugin start screen off / splash.css is empty" 2칸은 0.1.146 코드에서도 실패(이번 것 아님, 원인 안 봄). **폰에서 얼마나 빨라지는지는 아직 못 잼.**
- 0.1.146: 상태창 기본 모양 이름을 **'은박 터미널'**로 (사용자 결정, 저장 값은 그대로 `g1`).
- (버전 그대로) 두 저장소에 `LICENSE` 추가: 사용자 결정 — **상업적 이용 금지, 무단 재배포 금지**, 개인 비상업 사용만. 글꼴·라이브러리·아이콘은 각자 라이선스(파일 안에 목록). 바깥 것을 새로 넣으면 LICENSE 목록에도 적기.
- 0.1.145: 답 조각에 **order 번호를 매겨 flex로 줄 세우는 테마**에서도 상태창이 제자리·제 폭으로 나오게 함(`fit.js`: 글과 같은 order + 한 줄 전체). 프로필 사진이 float인 테마는 `clear: both`. 이런 테마 8벌로 폰·PC × 모양 4종 × 아래/위/떠 있는 창 확인.
- 0.1.144: 상태창 '모양' 고르기도 우리 창으로(`templates.js` pickButton/bindPick, 숨긴 select는 그대로 값 담당). 답을 **grid로 배치하는 테마**에서 상태창이 28px 칸에 끼던 것 고침(`status-board/fit.js`: 글 칸에 같이 넣고 글에 상태창 높이만큼 여백). 사용자가 자주 쓰는 테마로 폰·PC, 모양 4종 × 아래/위/떠 있는 창 확인.
- 0.1.143: 상태창 틀 고르기를 폰 기본 선택 창 대신 **우리 창**으로(크기 고정·안에서 스크롤, 줄마다 붉은 쓰레기통, 여러 개 골라 한 번에 지우기). 미리보기에서 사람 탭이 안 눌리던 것 고침(늘 첫 사람만 그렸음).
- 0.1.142: 상태창 '내 HTML·CSS 틀'을 **여러 개 저장**(templates.js, `data.templates` [{id,name,html,css}], 쓰는 것은 전처럼 `data.template`에도). 새 틀·복사·이름 바꾸기·지우기, 설정 창 저장을 눌러야 남음. 빈 틀은 저장하지 않음(쓰는 중인 것 빼고).
- 0.1.141: 상태창 사람 설명에 **페르소나**(지금 것 또는 고른 것)와 **저장할 곳**(이 채팅방만 `chat_metadata.mst_status_descs` → 이 캐릭터만 `data.charDescs[아바타 파일 또는 group:id]` → 공용 `data.descs`, 좁은 쪽 먼저). 저장해 둔 사람은 누구 상태에서 눌러 넣기. '캐릭터 카드 설명을 기본으로 보내기'(charDesc)는 뺌(사용자 요청: 설명 창에서 고르면 됨). STATUS.exe에서는 'MST 설정 가져오기' 버튼도 뺌(처음 켤 때 복사는 그대로).
- 0.1.140: 상태창 '답에 붙는 자리'에 **본문에 안 보이기**(만들기·저장은 그대로, 떠 있는 창에만 보임), 떠 있는 창 아래에 **지금 만들기** 줄(마지막 AI 답에 상태창이 없을 때만 — 자동을 껐거나 첫 인사말). MyStStatus에도 같이 넣음 — **그쪽 버전은 사용자가 말할 때까지 0.1.0 유지**.
- 0.1.139: 앨범 표지에 **봇카드** 버튼(이름이 같은 카드가 있으면 고른 사진을 빼고, 없으면 지금 봇의 카드를 `card:<파일>`로 저장). 무덤덤 토끼(A21)의 볼 선을 지워 입을 일자로(사용자 요청, 그림을 고친 것). 사용자 폰 확인(0.1.137): Y2K 창·음악 재생·떠 있는 창·번역·언어 고정·씬북·메모리아·본문 드래그 수정 모두 통과. 여러 명일 때(설명 반영, 내용 섞임)만 남음 — 사용자가 다인봇 쓸 때 알려 주기로 함.
- 0.1.138: 상태창 설정에서 사진 고르기를 취소하면 설정 창이 닫히던 것 고침(파일 칸의 cancel 신호를 거기서 멈춤). 세로창 사진·설정 가져오기 파일 칸도 같이.
- 0.1.137: 상태창 모양 'Y2K 창' 추가(`look-y2k.js/css`, `moods.js`, img/y2k-*.webp·mood.webp). 사람 = 브라우저 탭, 항목 = status.txt, 속마음 = 겹친 창 + 기분 그림(43가지). 이 모양일 때만 상태창 요청에 사람마다 '표정 낱말' 한 줄을 더 받음(`persons[i].mood`, ✎에서 바꿀 수 있음, 다른 모양에서 만든 상태창은 무덤덤 토끼). 흥분·NSFW는 요청에 '성인 인물에게만' 조건을 붙임(빼지 말 것).
- 0.1.136: 떠 있는 상태창에서 틀(바탕·테두리)을 없앰. 위 막대(제목·⚙·−·×)와 카드만 따로 보이고, 카드를 누르면 막대가 숨고 다시 누르면 나옴(`float.bare`, 자리는 남겨 카드가 안 움직임, 기억됨). 막대만 테마 색을 입음.
- 0.1.135: 상태창 모양 '음악 재생' 추가(`look-music.js/.css`, `img/`, 고를 때만 불러옴: index.js `LOOKS`·`loadLook`). ⏪⏩ = 사람 바꾸기, ⏸ = 접기, 첫 칸이 34자 이하면 이름 아래, 속마음 = 가사 칸. 앨범 표지(`covers.js`) = 설정에서 고른 사진(336px webp, `data.covers`에 이름별) → 같은 이름 캐릭터 카드 사진(한 번 줄여 blob으로 기억) → 없으면 레코드판만. 레코드는 만드는 중에만 돎. 새 모양은 LOOKS에 한 줄 + 파일 2개로 더함.
- 0.1.134: 은박 위로 지나가던 대각선 빛(.bag::after) 뺌. 레퍼 41~44·누끼 추가, 상태창 새 모양 2개(Y2K 창, 음악 재생)는 견본 단계 — 사용자 승인 뒤 카드 모양으로 만들기(design/README.md 상태창 칸).
- 0.1.133: 떠 있는 상태창의 바탕·글자색·모서리가 테마를 따라감(`theme-colors.js`). 변수만 읽지 않고 숨은 팝업을 잠깐 만들어 실제 색을 잼(팝업 색을 CSS로만 바꾸는 테마 때문). 반투명은 불투명하게, 글자가 안 보이는 조합이면 글자색을 바꿈. 테마 바꿈은 SETTINGS_UPDATED·CHAT_CHANGED 때 다시 잼. 시험 status1에 추가.
- 0.1.132: 상태창 꾸미기. ① 카드 아래 버튼 = 은박에 눌린 얇은 띠 하나(가운데, 24px, 버튼 사이는 뜯는 점선, 누르는 영역은 위아래로 더 넓음), 재번역 아이콘은 다시와 다르게(`TOOL.retr`). ② 설정 창 = 요청·누구 상태·항목·모양 네 묶음, 사람·항목은 한 목록에 얇은 줄로, 색은 글자색에서 섞어(color-mix) 어느 테마에도 맞음. ③ 내 틀: 이름표 누르면 커서 자리에 들어감, 예시 넣기(`exampleTemplate`), 미리보기. 시험 status3에 추가.
- 0.1.131: 상태창 세 가지(사용자 요청). ① **재번역** 버튼: 번역이 보일 때만, 원문은 두고 번역만 다시 받음(직접 고친 번역은 덮임). ② **사람마다 설명**(`modules/status-board/people-desc.js`): 누구 상태의 '설명' 버튼 → 안 보냄/캐릭터 카드/월드인포 항목(연결만 저장하고 보낼 때마다 다시 읽음, 없어진 항목은 건너뜀)/직접 쓰기. 이름(소문자)으로 모듈 data.descs에 저장해 다른 방에서도 씀. 한 사람 6,000자까지. 옵션 charDesc는 고르지 않은 {{char}}의 기본값. RP 프롬프트에는 안 들어감. ③ **상태창 언어**(data.lang·langText): 채팅 따라가기(기본, Interpres가 있으면 모델어)/한/영/일/중 간체/중 번체/직접 입력. 감상어와 같으면 자동 번역·번역 버튼 없음. (0.1.122 때 넣자고 해 놓고 빠뜨렸던 것.) 시험 `tests/status3.cjs`, status2에 재번역·감상어 확인 추가.
- 0.1.130: **그림이 붙은 답을 고칠 때 고치는 칸 아래 확인·취소 버튼이 안 뜨던 것 고침**(사용자 제보, 전부터 있던 문제). edit-helper의 `foreignBar`가 고치는 칸 옆에 다른 요소가 있기만 하면 남의 버튼 줄로 여겨 비켜났음 → 확인(fa-check)과 취소(fa-xmark) 아이콘이 둘 다 있고 그림이 없는 요소만 버튼 줄로 봄. 사용자 확인: 0.1.129 뒤 SceneBook 그림 잘 나옴.
- 0.1.129: **상태창 Memoria 숨은 줄이 SceneBook 그림을 막던 것 고침**(사용자 폰: "자동 처리 실패 · 분석 중 답변이 변경되었습니다"). SceneBook은 답 글자가 한 자라도 바뀌면 분석·생성을 버리고, 그림도 글 전체로 만든 열쇠에 저장함 → ① `modules/status-board/scenebook.js`: 분석·생성 중(#ap2-status 글자, .ap2-pending)이거나 SceneBook 창이 열려 있으면 기다리고, 4초 넘게 조용해야 줄을 씀. ② 줄을 쓰거나 바꿀 때(새 상태창·🔄·✎) 그 답의 그림 기록(extra.autopic2.views, swipe_info 쪽도)을 새 글 열쇠로 옮김. ③ 줄 모양을 `<div class="mst-status" hidden><!-- >…--></div>`로(태그 덩어리는 SceneBook이 문단으로 셈). 예전 `<mst-status>` 줄도 알아보고 상태창을 다시 만들거나 고칠 때 새 모양으로 바뀜. ④ 기다리는 중에 채팅을 닫아 못 쓴 줄은 다음에 열 때 최근 메시지 12개에서 채움. SceneBook 코드는 안 건드림. 시험 `tests/scenebook1.cjs`(진짜 SceneBook을 third-party에 두고 그림 서버만 가짜): 고치기 전 코드는 사용자와 같은 알림이 나며 8개 실패, 고친 뒤 통과.
- (2026-12-22, 코드 바꿈 없음) **실리태번 업데이트 점검**: 사용자 1.19.1 staging → 1.20.1(591f1eb)과 staging 최신(b48ed9a)을 따로 설치해 MST 0.1.128을 올려 봄. 1.20.1에서 시험 전체, staging에서 smoke·saverace·status1·status2·conv2·theme3 통과, 시작 시간 차이 없음(컨테이너). 업데이트 때문에 고칠 곳은 못 찾음. 예전 버전에서도 똑같이 실패: conv4(꿈 테마를 끈 기본 화면에서 긴 답의 도장 버튼이 아바타에 가려짐), theme20(토스트 작은 누끼 개수 2,3,4). bai1·bai2·conv14는 여러 시험을 겹쳐 돌릴 때만 가끔 실패. Interpres·Memoria·QuickActions·SceneBook·TCP가 import 하는 실리태번 이름은 새 버전에 다 있음(코드 대조만, 실행은 Interpres만). 새 버전은 채팅을 여는 동안의 저장을 실리태번이 스스로 막음(#6330), core/chat-save.js와 같이 있어도 됨. 1.20.1 태그에는 채팅 저장 검사가 파일 정보만 바뀌어도 저장을 거절하는 문제가 있고 staging에서 고침(#6530) → staging 권함. `privateAddressWhitelist`가 auto로 바뀌어 listen: true면 같은 공유기의 다른 기기 주소로 가는 요청이 막힘(127.0.0.1은 됨).
- 0.1.128: 요술봉 앱 서랍 모듈을 다시 없앰(사용자가 안 씀, 0.1.120 되돌리기 때 되살아났던 것). 요술봉 메뉴를 읽고 누르는 코드는 테마 단축 버튼이 써서 `modules/dream-theme/wand-menu.js`로 옮김(서랍 전용이던 부분은 뺌), 설정에 남은 기록은 켤 때 지움, 테마 windows.css의 서랍 모양·conv9 시험도 지움. 설정 화면 이름 몇 개 고침. 되돌리기 때 빠진 것 중 속도 측정(chat-mark)·fastChat은 느려진 원인일 수 있어 일부러 안 넣음. 시험: theme5·8·11, conv2·7·8, smoke, 서랍을 켜 둔 옛 설정으로 시작.
- 0.1.127: 전체 점검(사용자 "지금까지 한 작업 괜찮게 됐는지랑 최적화 한번 싹 훑어줘"). ① **채팅 파일이 비워질 수 있던 버그 고침**: 상태창(0.6초)·들어간 월드인포·프리셋 스탬프(0.8초)의 늦은 저장이, 다른 채팅을 여는 도중(실리태번이 chat을 비우고 파일을 기다리는 동안)에 나가면 여는 채팅 파일이 빈 목록으로 덮임(시험 채팅 22줄 → 1줄로 재현, 무결성 검사는 메타도 비어 있어 못 막음). → 새 `core/chat-save.js`: `createChatSaver(ms)`는 그 메시지가 지금 열린 채팅에 있을 때만 저장, `guardChatSaves()`는 불러오는 중인 채팅의 빈 저장을 막음(다른 확장이 낸 저장도, 채팅을 일부러 비운 저장은 통과). 층 관리기도 saveChatFor 사용. **모듈에서 늦게 저장할 땐 꼭 이걸 쓸 것.** 막혀서 못 적은 기록(그 0.6~0.8초 안에 채팅을 옮긴 답의 상태창 등)은 파일에 안 남음. ② 상태창: 🔄 두 번 누르면 새 작업의 '만드는 중'이 지워지던 것, 모듈을 꺼도 요청이 안 멈추던 것(정리 때 s가 이미 null), 같은 번호의 다른 메시지에 적힐 수 있던 것 고침. ③ 속도: 채팅 300개, S22U 흉내로 모듈 전부 끔/전부 켬을 재 봄 — 켠 쪽이 채팅 열기·답 흘러나오기에서 더 가볍거나 비슷, 계속 도는 애니메이션 없음. 시험: 새 tests/saverace.cjs, status1·2, conv2·15·16·17, smoke 통과.
- 0.1.126: Memoria 숨은 줄을 `<mst-status><!-- >⏎…⏎--></mst-status>`(태그 덩어리 안 주석)로 바꿈. 사용자가 쓰는 QuickActions(남의 확장 zxvniqi/ST-QuickActions, 읽기만)의 '번역 드래그 수정 → 원문 전환'은 번역 범위에 맞는 원문 범위를 문단·문장 짝 맞추기로 찾는데, 주석만이면 문단 하나로 세서 짝이 밀림(번역 5곳 고르기 중 4곳이 엉뚱한 원문, 숨은 줄 안을 가리키기도). QuickActions는 한쪽에만 있는 태그 덩어리는 빼고 맞추니 태그로 감싸면 5/5 맞음(번역 쪽에도 덩어리가 있어도 5/5). 확인은 QuickActions의 text-locate.js와 Memoria scene-engine.mjs를 node에서 그대로 불러 돌림(복사 아님). status1에 '사용자가 원문을 고친 뒤 ✎·🔄 해도 고친 글 그대로, 숨은 줄은 하나만, 다시 불러와도 그대로' 확인 추가(숨은 줄은 쓸 때마다 그때의 본문에서 옛 줄만 빼고 새 줄을 붙임 — 본문 사본을 들고 있다가 덮어쓰지 않음). 문단터치 원문보기·Interpres·화면 숨김·프롬프트 빼기 다시 통과.
- 0.1.125: 상태창 **Memoria 연결 칸**(옵션 memoria, 기본 꺼짐). Memoria(남의 확장 tincansimagine/ST-memoria, 수정·재배포 금지라 읽기만, 코드 안 가져옴)는 답 본문(mes)에서 시간·날짜·장소·날씨 줄을 모델 없이 읽어 날짜 세기·D-day·연표·장면 바뀜·최신 상태창 주입(statusInject)에 씀. MST 상태창은 extra에 있어 못 봤음. → 켜면 상태창이 만들어지거나(원문을) 고칠 때 답 본문 끝에 숨은 줄을 붙임: `<!-- > mst-status⏎날짜: …⏎시간: …⏎장소: …⏎날씨: …⏎-->`(첫 사람 = 장면, 항목 이름을 날짜/시간/장소 종류로 맞춰 바꿔 적음, 날짜·시간이 없으면 안 붙임). HTML 주석이라 화면에 안 나오고 Interpres는 주석을 봉인해서 번역 안 함, '<!-- >'로 열어서 Memoria의 태그 지우기(< 부터 첫 > 까지)를 지나 줄이 남음(Memoria scene-engine로 한국어·영어·일본어·'3일째 밤' 다 읽히는 것 확인). 롤플레이 프롬프트에서는 CHAT_COMPLETION_PROMPT_READY·GENERATE_AFTER_COMBINE_PROMPTS에서 빼고 보냄(모듈이 켜져 있을 때만). 본문을 바꾸면 Interpres가 번역을 버리거나 다시 하니까: 그 답을 Interpres가 번역 중(.icb_msg_btn.fa-hourglass-half)이면 기다렸다가, 번역 도장(extra.interpres_codeblocks_src)이 옛 본문 것이면 새 본문 해시(실리태번과 같은 cyrb53, request.js strHash)로 옮김. 지금 스와이프(swipes[swipe_id])도 같이 바꿈. 문단 재생성은 주석만 있는 덩어리를 못 고르게 둬서 그대로 남음. 시험: status1(숨은 줄·스와이프·화면에 안 나옴·다시 불러와도 안 나옴·다음 롤플레이 프롬프트에 없음, MEMORIA_ENGINE=… 주면 Memoria가 읽는지까지), status2(Interpres 켠 채 도장 따라감·다시 불러와도 번역 다시 안 함), smoke·conv13 통과. 가짜 AI에 /v1/lastany(모든 요청 기록) 추가 — 전에는 롤플레이 요청이 기록 안 돼서 'RP 프롬프트에 상태창 없음' 확인이 비어 있었음.
- 0.1.124: 상태창 모양 다듬기(사용자: "너무 맘에 들어", 풍선 떼고 아래 버튼을 은박지랑 어울리게, 아이콘도). 오른쪽 위 분홍 풍선 스티커 뺌(dream-theme 풍선 그림은 그대로 둠, 상태창이 더는 안 씀). 아래 버튼 줄은 흰 반투명 알약 → 봉지와 같은 은색 금속 그라데이션의 작은 각진(3px) 은박 단추(위 하이라이트·아래 그림자, 누르면 들어감, 진한 회색 픽셀 글씨), 높이 28px. 아이콘은 이모지(🌐↻✎) 대신 16×16 픽셀 SVG(지구·화살표·연필), 내 틀(.sb-tools)도 같은 아이콘. 시험: status1·status2·smoke 통과.
- 0.1.123: 상태창 **'누구 상태' (여러 명)**. 사용자가 스크립트로 {{char}}를 다른 등장인물로 바꿔 써도 상태창은 카드 이름으로 나왔음(상태창 요청은 따로라 그 바꿈이 안 들어감, 원인은 스크립트를 봐야 확실). → 설정 창에 '누구 상태' 목록(채팅방마다 chat_metadata.mst_status_people, 없으면 {{char}}, 매크로 됨, ↑·✕·+사람 넣기). 여러 명이면 한 번의 요청으로 같이 받음: 형식은 날씨 한 줄 + "[이름]" 블록마다 항목 줄, 항목 설명의 {{char}}는 '이 사람'으로. 저장 모양이 { persons:[{name, values}], weather, …, tr:{persons,…} }로 바뀜 — 예전 것({values})은 R.norm()이 한 사람으로 읽음. 답에서 빠진 사람은 전 상태 값을 이어 씀. 카드에 이름 탭(G1은 터미널식 [> 이름], 내 틀은 .sb-tabs, {{이름}} 자리표시), 고른 탭은 답에 붙은 것과 떠 있는 창이 같이 바뀜(새로고침하면 첫 사람). 고치기는 고른 사람만. 번역도 블록째 보내고 [이름] 줄은 그대로. 시험: status1에 여러 명·탭 동기화·예전 모양 확인 추가, status1·status2·smoke 통과.
- 0.1.122: 상태창 **번역(Interpres 연동)**. Interpres는 답 본문(mes→display_text)만 번역하고 남이 부를 수 있는 함수가 없어서(남의 저장소라 안 고침), MST가 Interpres 설정을 읽기만 해서 직접 번역: 상태창은 Interpres '모델어'로 만들고(없으면 이야기 언어), 감상어로 번역(Interpres가 연결 프로필 모드면 그 프로필, 아니면 상태창 프로필), 그 채팅방 Interpres 용어집(chat_metadata.interpres_codeblocks, chatId 도장이 맞을 때만)을 같이 보냄. 번역은 mst_status.tr에 원문과 같이 저장(스와이프마다). 보이는 쪽: 답이 Interpres 지구 버튼으로 원문 보기면(extra.interpres_codeblocks_original) 상태창도 원문, 아니면 번역. 카드·떠 있는 창의 🌐 버튼이 그 답만 바꿈(mst_status.show), 답의 보기가 다시 바뀌면(#chat 하위 .mes_text 다시 그림을 관찰) 🌐 선택은 지워짐. 답에 붙은 것과 떠 있는 창은 같은 저장값이라 늘 같음. 고치기는 지금 보이는 쪽(번역/원문)을 고침, 날씨는 아이콘 종류로 고름. 제목 줄 영어로(C:\STATUS> LOADING / LOAD OK / TRANSLATING / ERROR), 막대 'SYNC'. 픽셀 글꼴에 일본어(가나+JIS 1수준 한자 2965자)를 따로 파일로(galmuri11-ja.woff2 134KB, unicode-range라 일본어가 보일 때만 받음). 설정 창 '+ 항목 넣기' 버튼이 폰에서 세로로 꺾이던 것 고침. 시험: tests/status2.cjs(Interpres를 켜고 새로고침, 끝나면 되돌림) 폰·PC 통과, status1·smoke 통과.
- 0.1.121: **상태창 모듈(status-board, 편의, 기본 꺼짐)** 새로 만듦. AI 답이 끝나면(GENERATION_ENDED, 그 생성의 답인지 gen_started로 확인) 상태창 전용 연결 프로필로 따로 요청(ConnectionManagerRequestService.sendRequest, 프로필을 안 고르면 generateRaw) → "항목: 값" 줄을 읽어 message.extra.mst_status와 swipe_info[스와이프].extra에 같이 저장(스와이프마다 따로). 롤플레이 프롬프트에는 아무것도 안 넣음. 그림은 shadow root 안에(card.js/card.css, 기본 모양 G1 은박 봉지 + 터미널 화면, 픽셀 글꼴 Galmuri11 한글 2350자로 줄여 45KB). 답 글 위/아래는 설정에서, 떠 있는 창(폰은 처음에 접힌 채)에 최신 것. 카드 버튼: 제목 누르면 접기, ↻ 다시, ✎ 고치기. ⚙ 설정 창: 연결 프로필, 항목(이름·설명·한 줄/속마음 칸·순서), 날씨 아이콘, 추가 지시, 내 HTML·CSS 틀(design/status-board.md). 새 답이 시작되면 만들던 상태창 요청은 취소. 시험: tests/status1.cjs(가짜 AI 둘: 5006 롤플레이, 5007 상태창 프로필) 폰·PC 통과, smoke 통과. 코드는 0.1.120(롤백) 위에 올림.
- 0.1.120: **시험용 롤백** (사용자 요청: 0.1.119가 10~17초, 0.1.115 때 8.8초). 코드 전체를 0.1.115(c8acad8) 그대로 되돌리고 버전만 0.1.120. 노트는 그대로 둠. 돌아올 때는 c9ceb44(0.1.119) 코드를 다시 올리면 됨. 비교해 보니 사용자 쪽 확장 파일이 482 → 511개, 실리태번 기본 파일 286 → 318개로 늘어 있었음(LALib·prompt-panel·AlternateDescriptions·Interpres 등이 새로 보임).
  - 0.1.120 결과(사용자 폰): 8.9초(0.1.119는 10~17초). 그때 비교: 실리태번 기본 파일 318→286개, 확장 파일 511→450개, MST 파일 711KB→130KB, 사진 2.3~5.9MB→2KB, /api/users/me 294KB 5초→196KB 1.3초. 사용자: 페르소나는 그대로였음. 시험 환경(PC, S22U 흉내)에서는 두 판의 시작 파일 목록이 거의 같아(355 vs 356, 차이는 core/chat-mark.js) 재현 안 됨 — 원인 모름.
  - **열린 일 (사용자: 나중에, 지금은 0.1.120 그대로 씀)**: 0.1.121 = 0.1.120(0.1.115 코드)에 시작 때 일하지 않는 것만 다시 넣기 — 기능 이름 바꾼 것(0.1.119의 registry name 11개 + fastList 라벨 '최근 채팅 목록 바로 보이기', 프리셋 정리함 창 제목·버튼 설명, 캐릭터 서재 설명), 요술봉 서랍 없애기(menu.js → dream-theme/wand-menu.js), 채팅 파일 빨리 받기(request-diet fastChat + plugin.js PLUGIN_LATEST 0.1.8; 플러그인 0.1.8은 이미 사용자 폰에 깔림). 시간 재는 코드(core/chat-mark.js 채팅 열기·확장별 '채팅 바뀜')는 빼고 재 보기. 코드는 c9ceb44(0.1.119)에 있음.
  - 같이 넣을 것 (사용자 OK): **측정 코드 없이 시작 시간 재기** — 시작할 때는 아무것도 안 하고, '시작 시간 보기'를 누를 때만 브라우저가 원래 적어 두는 기록(performance navigation/resource 항목, ST가 남기는 표시)만 읽는 가벼운 판. 이걸로 0.1.120 / 0.1.121 / 측정 코드 넣은 판을 폰에서 같은 조건으로 비교. PC에서 재는 건 폰과 차이가 커서(시험 환경에서 0.1.115·0.1.119 차이 0) 가리는 데 안 맞음 — 사용자에게 F12 → Network의 DOMContentLoaded/Load/Finish로 대략 볼 수는 있다고 안내함.
- 0.1.119: 0.1.118의 화면 글 일부를 되돌림(사용자 요청, 기능 이름 몇 개만 바꿈).
- 0.1.118: ① **속도 측정 켜고 끄기**: 도구 탭 '느린 곳 찾기' 맨 아래 칸(설정 MyStTheme.measure, 기본 켬). 끄면 index.js가 core/boot-mark.js·core/chat-mark.js를 아예 불러오지 않음(처음 켤 때 시간, 채팅 열기 시간, 확장별 '채팅 바뀜' 시간 모두). 바꾼 뒤 새로고침해야 적용(처음부터 재야 해서). 꺼져 있으면 '시작 시간 보기'·'채팅 열기 시간 보기'는 켜라는 안내만. 모듈별 켜는 시간은 core/loader.js의 moduleTimes로 옮김(loader가 boot-mark를 import 하지 않게). ② **요술봉 앱 서랍(wand-drawer) 없앰**(사용자: 안 씀). 드림 테마 도구판이 쓰던 요술봉 메뉴 읽기(menu.js)만 modules/dream-theme/wand-menu.js로 옮김. 설정에 남은 기록은 settings.js normalize에서 지움. tests/conv9.cjs 지움. ③ 사용자 결과(0.1.117): 서버 준비 1.1~1.3 → 0.9초, 확장 처리 1.2~1.4초 중 ST-memoria 0.6초(사용자가 잘 쓰는 확장, 그대로), 실리태번 본체 personas.js 0.6초(채팅 열 때마다 /api/avatars/get — 사용자: 0.5초면 그대로 둠).
- 0.1.117: 사용자 채팅 열기 결과(17.42MB: 서버 준비 1.1~1.3초, 확장 처리 1.0~1.7초)에 맞춰 두 가지. ① **채팅 파일 빨리 받기**: 플러그인 0.1.8에 POST /chat-get·/group-chat-get. 실리태번 /api/chats/get은 파일 줄마다 JSON.parse 한 뒤 다시 통째로 stringify 해서 보내는데, 플러그인은 같은 길(아바타 이름에서 '.png' 한 번 뺀 폴더 + sanitize-filename(`${file_name}.jsonl`), 그룹은 groupChats + sanitize(`${id}.jsonl`))로 파일을 찾아 빈 줄 뺀 줄들을 '[' + join(',') + ']'로 그대로 보내고 X-MST-Lines에 줄 수. 이름에 / \ \0 .. 이 있거나, 폴더 밖이거나, 파일이 없거나 비면 409 → 확장은 원래 요청. 읽기만 함(쓰기 없음). sanitize-filename은 실리태번 node_modules에서 createRequire로; 없으면 기능 꺼짐(로그 'fast chat read off'). Cache-Control은 markPlain의 no-transform을 지우지 않게 덧붙임(처음엔 덮어써서 gzip 됐었음). 확장 request-diet 새 옵션 fastChat(기본 켬): POST /api/chats/get·/group/get(같은 주소, 쿼리 없음)을 플러그인으로 보내고, JSON.parse 되고 배열 길이 = X-MST-Lines이고 모두 객체일 때만 씀(아니면 원래 요청, 404면 그 뒤로 안 물어봄). 고장 줄 있는 파일은 parse 실패 → 원래 요청(실리태번은 고장 줄만 빼고 읽음). ② **확장별 '채팅 바뀜' 시간**: core/chat-mark.js startHandlerTiming — index.js main() 맨 앞(startBootMarks 옆)에서 core/patch.js wrap으로 eventSource.on/makeFirst/makeLast를 감싸 CHAT_CHANGED 처리기를 누가 달았는지 스택에서 이름(third-party 폴더 이름 / '기본: <이름>' / 'MST: <모듈>' / '실리태번 본체 (파일)'), MST 전에 달린 것은 '실리태번 본체·먼저 켜진 확장 (함수 이름)'. emit을 감싸 CHAT_CHANGED 때만 목록을 시간 재는 대리 함수로 잠깐 바꿔 원래 emit에 넘기고(emit이 바로 slice 함) 곧바로 원래 목록으로 되돌림 → removeListener 그대로 됨(시험). 보고 '확장들이 채팅 바뀜을 처리' 아래에 0.02초 넘는 것 상위 8개. 시험(tests/chatget1.cjs): 테스트 채팅 40개 모두 실리태번 답과 같음, 고장 줄·CRLF·그룹·이상한 이름 확인, 처리기 이름 나옴.
- 0.1.116: 사용자 '채팅 열고 닫는 거 느려! 만들어줘' → 도구 탭 '느린 곳 찾기'에 **'채팅 열기 시간 보기'**. 새 core/chat-mark.js(index.js가 준비 뒤 startChatMarks): pointerdown 시각, PerformanceObserver(resource)로 /api/chats/get·save(그룹 포함) 시간·크기, #chat MutationObserver로 요청 뒤 첫 .mes, eventSource.makeFirst로 CHAT_CHANGED·CHAT_LOADED 시작, 그 뒤 두 프레임, longtask. 실리태번 순서: 저장 기다림 → clearChat → /api/chats/get → JSON → (saveChatConditional) loadItemizedPrompts → printMessages → CHAT_CHANGED(확장 처리기 차례로 await) → CHAT_LOADED. 보고(ui/speed-check.js chatOpenReport): 최근 5번, 단계 = 누른 뒤 요청까지(앞 채팅 저장 크기·시간)·서버 준비·받기(압축 여부)·폰이 읽고 준비·메시지 그리기·확장들 '채팅 바뀜' 처리·화면에 나오기·폰이 바쁨 + 최근 채팅 저장 5개. 시험(폰 CPU 4배, 300메시지 538KB): 모두 2.7~4.2초 = 읽기 0.9~1.3 + 그리기 0.9~1.7 + 확장들 0.7~1.0, 서버·받기 0초.
- (결과) 사용자 결과(0.1.115 + 플러그인 0.1.7): **준비 끝 8.8초, 최근 3번 12.1/9.0/8.8 (가운데 9.0초) — 10초 아래 달성** (처음 21.2초). 설정 받기 2.7초 → 0.9초(같은 폰 안 압축 안 함 효과), JS-Slash-Runner 0.3초(버전 답 기억), 확장 켜기 모두 4.1초, 마무리 0.9초. '확장별 파일 받은 폭' MyStTheme 486KB(전 124~135KB) — 이 줄은 버튼 누를 때까지 나중에 불린 파일도 셈. 시험: css-editor의 CodeMirror는 시작·패널 열기로는 안 불리고 사용자 CSS 칸이 실제로 보일 때만 → 버그 아님.
- 0.1.115: 사용자 (프리셋 창 사진) '토글 토큰이랑 총 토큰 수가 안 보여' → '프롬프트 목록 가볍게(prompt-list-lite)' 끄니 보임. 원인: lazyRender가 '패널이 열렸나'를 #left-nav-panel의 openDrawer/pinnedOpen 클래스로만 봄 → 클래스 없이 패널을 보여 주는 배치(어느 확장인지는 모름 — sideleaf는 메시지 보관함 확장이라 아님, 사용자 확장 중 prompt-panel 등이 후보)에서는 늘 '닫힘'으로 보고 render(토큰 세기 포함)를 끝없이 미룸. 시험: #left-nav-panel을 CSS로 강제로 보이고 목록까지 스크롤 → 고치기 전 토큰 전부 '-'·총 0(재현), 고친 뒤 2452. 고침: panelOpen()이 목록(없으면 #completion_prompt_manager) 자체의 checkVisibility(visibilityProperty)로 봄 + IntersectionObserver(#completion_prompt_manager)가 화면에 들어오면 미룬 그림을 그림(클래스 감시는 그대로 둠). 로비(채팅 안 엶)에서는 실리태번도 원래 토큰을 안 셈('-'·0) — 시험 서버에서 MST 끔/켬 같음 확인.
- 0.1.114: 사용자 결과(0.1.113): 보관소 켬 14.4초('보관소를 거친 파일 799개, 바로 나온 것 166개' = 폰에서는 서비스 워커가 Cache Storage에서 꺼내는 것도 바쁜 CPU 줄에 섬), **웹뷰 앱 로고가 바꾼 대로 안 나옴 → 보관소 끄니 돌아옴**(사용자가 손으로 바꾼 파일은 fingerprint가 못 알아챔), 끔 12.4초. 한 번 잰 값이 10.7~14.4초로 흔들림. 확실한 효과는 /version(JS-Slash-Runner 1.1→0.4초)뿐. 사용자 승인 4개: (1) **file-vault 모듈 뺌**(모듈·tests/vault1 지움). 기기에 남은 것은 index.js가 한 번(localStorage `mst-vault-cleaned`) 등록 해제·캐시 지움, 플러그인 sw.js는 스스로 지우는 워커로 바꿈, /fingerprint 뺌. (2) request-diet 새 옵션 versionMemo(기본 켬): GET /version(같은 출처, 쿼리 없음)에 localStorage `mst-version-answer`를 바로 주고 진짜 답은 페이지마다 한 번 뒤에서 받아 바꿔 둠. MST(loading_order 5)가 JS-Slash-Runner보다 먼저 켜져서 됨. 실리태번 켤 때 자기 /version(getClientVersion)은 MST 전이라 그대로. 시험: 0.05초 → 0.001초. (3) '시작 시간 보기'에 '최근 5번 준비 끝 … (가운데 값)' — index.js가 켤 때마다 localStorage `mst-boot-history`(최근 10개)에 appReady를 적음. (4) **플러그인 0.1.7 '같은 폰 안에서는 압축 안 함'**: 실리태번 compression()이 모든 답(켤 때 설정 12MB, 채팅 열 때 채팅 파일 전체)을 gzip, 서버·브라우저가 같은 폰이라 헛일. 실리태번 첫 설정 요청은 확장보다 먼저라 브라우저 쪽에서는 못 잡음 → 플러그인이 http/https.Server.prototype.emit을 감싸 'request' 때 127.0.0.1·::1에서 온 /api/ 요청(X-Forwarded-For 없음)에 `Cache-Control: no-transform`(compression이 건너뜀). 정적 파일은 자기 Cache-Control을 써서 그대로. state.json plainLocal, POST /plain-local, ping에 plainLocal. request-diet 새 옵션 localPlain(기본 켬)이 켤 때 3초 뒤·옵션 바꿀 때 맞춤. 시험(설정 9.9MB): 0.39~0.51초 → 0.24~0.30초(보내는 양 2.3MB→9.9MB, 같은 폰 안이라 상관없음). PLUGIN_LATEST 0.1.7.
- 0.1.113: 사용자 결과(0.1.112, 보관소 켜고 세 번째 새로고침): 준비 끝 11.8초. 확장 켜기 5.0→3.5초, JS-Slash-Runner 1.1→0.4초(/version 기다림 없어짐 = 보관소가 씀). 대신 '확장 다 켠 뒤 마무리' 3.0초(/api/characters/all 서버 준비 0.9초 — 실리태번을 막 다시 켜서 서버 캐릭터 캐시가 빔, /api/settings/save 0.8, chat-completions/status 0.5). 실리태번 시작 순서(firstLoadInit): getSettings(설정 12MB, 확장 켜기) → getUserAvatars → getCharacters → getBackgrounds → initTokenizers → initPersonas … → APP_INITIALIZED → 로딩 덮개 숨김 → APP_READY, 모두 차례로 await. 서버 compression()이 모든 답(설정 12MB 포함)을 gzip함(다음 후보). '시작 시간 보기'에 '파일 보관소: 이번에 씀 (보관소를 거친 파일 N개, 그중 바로 나온 것 M개)' 줄(PerformanceResourceTiming.workerStart > 0).
- 0.1.112: 사용자 결과(0.1.111): 계정 사진 작게 → /api/users/me 1.57MB→1KB인데 시작 시간은 그대로(원래 나란히 돌던 요청). 사용자 '계정 사진 작게 정하기는 없애자' → 버튼 뺌, index.js가 한 번만(localStorage `mst-avatar-restored`) tinyAccountPicture(false)로 되돌림(MST가 정한 작은 사진일 때만). 사용자 '10초 미만, 엄~청 획기적으로' → 원인: 실리태번 express.static이 Cache-Control max-age=0(+ compression) → 새로고침마다 파일 ~700개를 서버에 다시 물어봄, 서버·화면이 한 폰이라 줄을 섬. **새 모듈 `file-vault` '파일 보관소'(speed, 기본 꺼짐)** + **플러그인 0.1.6**: GET /api/plugins/mst/sw.js(Service-Worker-Allowed: / → scope '/') · GET /fingerprint(sha1: 플러그인 판, 실리태번 폴더와 확장 폴더마다(전역 third-party + 사용자 extensions, 링크 폴더도) .git/HEAD·index·FETCH_HEAD·ORIG_HEAD·manifest.json·package.json·public/script.js·index.html 크기·시간 + HEAD ref, 0.01초). sw.js: /scripts/ /lib/ /css/ /img/ /webfonts/ /locales/ + /lib.js /script.js /style.css 안의 프로그램 파일(js·css·글꼴·그림·json·html·wasm)과 /version(실리태번이 git 명령 6개를 돌림, JS-Slash-Runner가 0.7초 기다림)만 cache-first. 확장 폴더의 .json, /css/user.css, /api/ 와 데이터는 안 둠. 페이지 열 때마다(navigate) fingerprint 비교 → 다르면 보관소 비움(파일 내주기 전에 기다림). MST가 켤 때마다 'alive' → 두 번 연속 없으면 스스로 지움·등록 해제. fingerprint 404(플러그인 없음)면 지움. 모듈 끄면 'clear' + unregister + caches 지움. 127.0.0.1/localhost(보안 주소, 포트는 상관없음)에서만, 아니면 지금 포트를 넣은 주소로 한 번 알림. 시험(폰 CPU 4배 + 요청마다 30ms): 준비 끝 중간값 9.8초 → 8.3초. 새 시험 tests/vault1.cjs(보관·데이터 안 둠·script.js가 보관소에서·업데이트 뒤 비움·MST 두 번 없으면 지움·끄면 다 지움). install.sh FILES에 sw.js, PLUGIN_LATEST 0.1.6.
- 0.1.111: 사용자 결과(0.1.110): 그냥 새로고침 10.7초(가장 빠름), 터묵스 새로 켠 직후 14.6초(서버가 막 켜져 데워지는 시간 + 서버·화면이 한 폰이라 서로 느려짐). MST 기능은 모두 0.6초 아래·준비 뒤. 남은 큰 것: /api/users/me 2.0~5.1초(1.6~2.4MB) — 계정 사진을 따로 안 정하면 서버가 settings.json(8MB)을 통째로 읽고 지금 페르소나 사진을 base64로 보냄(src/users.js getUserAvatar). 도구 탭 '느린 곳 찾기'에 '계정 사진 작게 정하기 / 원래대로' 버튼(ui/speed-check.js tinyAccountPicture: /api/users/me로 handle 읽고 /api/users/change-avatar에 48px 보라 동그라미 PNG(약 370바이트) 또는 ''(빈 값 = 원래대로, 다시 페르소나 사진)). MST가 정한 사진일 때만 되돌림. 시험: 68KB→499바이트→되돌림 확인. /api/settings/save는 실리태번이 켤 때 스스로 한 번 저장(script.js saveSettings) + 저장마다 settings.json 8MB를 통째로 보냄 → '설정 크기 보기'에 큰 확장 칸 3개(200KB 넘는 것)의 안쪽을 3단계까지(5개씩, 목록은 이름·title·id로) 보여 줌(tavern_helper 2.5MB, scenebookSettingsHistory 1.21MB 확인용).
- 0.1.110: 사용자 결과(0.1.109 + config.yaml lazyLoadCharacters 켬): 준비 끝 13.1초, 캐릭터 목록 5.09MB→11KB(0.3초), 캐릭터 목록 창 카드 글 잘 보임. 마지막 칸 고침 확인(TCP 0.3초, '마무리' 0.8초). 기본 stable-diffusion 1.3초(ComfyUI 워크플로 목록 기다림) → 씬북(SceneBook-add)은 그림을 autopic2 플러그인과 /api/images/upload·delete로만 하고 실리태번 이미지 생성은 안 씀(코드 확인) → 사용자에게 끄라고 안내. MST mobile-input 1.0초·preset-folders 0.9초: 폰 속도로 재니 거의 다 '파일 기다림'(켜는 일은 몇 ms) — 모듈 파일을 하나씩 차례로 받아서 서버가 바쁠 때 줄줄이 기다린 것. 고침: core/loader.js가 지금 켤 모듈 파일을 한꺼번에 요청(fetchModule, 같은 약속을 start가 씀)하고, 켜는 순서는 그대로. 시험(폰 속도): bg-shrink 382ms→25ms, chat-guard 386→(목록 밖). bootMarks.modules에 loaded(파일 다 온 때) 더하고 보고에 '파일 기다림 / 켜는 일'을 나눠 보여 줌.
- 0.1.109: 사용자 결과(0.1.108): TCP에 '다음 차례'가 없음 = TCP가 마지막 확장(loading_order 100)이라, 그 칸이 실리태번 준비 끝까지 늘어나 확장을 다 켠 뒤 실리태번이 하는 일(/api/characters/all 등)이 TCP 탓으로 잡혔던 것. 고침: 마지막 확장 칸은 그 확장 파일이 다 온 때에 끝나고, 나머지는 '확장 다 켠 뒤 실리태번 마무리: X초 (확장 탓 아니에요)' 줄(그사이 0.2초 넘는 요청 4개)로 따로 보여 줌. 캐릭터 목록 창은 카드 글을 서버(/api/characters/get)에서 통째로 읽어서 config.yaml `performance.lazyLoadCharacters: true`(캐릭터 목록을 가볍게 받음)에서도 그대로 됨 — 시험 실리태번에서 켜고 conv10~12·speed1·2·boot 통과 확인 후 되돌림. 다른 MST 기능: recent-direct는 이미 shallow 처리, 층 관리기·NAI는 열린 캐릭터(실리태번이 채팅 열 때 다 받음)만 씀.
- 0.1.108: 사용자 결과(0.1.107): 이번엔 페이지 뼈대가 4.0초(평소 0.7~1.1)라 전체가 늦게 시작, 뼈대→실리태번 준비 12.5초(전 13.3). MST 시작 중 파일 700KB→124KB, 편의 기능은 준비 뒤에 잘 켜짐(층 관리기·캐릭터 목록 창 확인). TCP(사용자 확장 IY-0320/ThemeCssPlus, 읽기만 함) 3.0초 = 파일 0.3 + 폰 바쁨 0.9 + 나머지 1.8초. TCP 코드: init()은 await 안 함, 정적 import(prism-code-editor), style.css의 @import 둘(UserSettings.style.css, hljs.css, 로컬). 시험 서버에 TCP를 링크해서 폰 속도로 재니 0.17초(스니펫 없음) → TCP 자체는 빠름, 사용자 폰에서는 그 자리에서 다른 무언가를 기다림. 보고에 오래 걸린 확장마다 '그사이 오래 걸린 요청'(다른 폴더, 0.3초 넘게 겹친 것 3개)과 '다음 차례' 확장 이름을 더함. (TCP가 꺼졌을 때 3초가 SimpleQRBarToggle로 옮겨 간 것과 맞춰 보면 그 자리 다음 확장을 켜기 전 단계일 가능성.)
- 0.1.107: 사용자 결과(TCP 다시 켬): TCP 3.3초 = 파일 기다림 0.5 + 폰이 바쁨 1.4. MST가 그 무렵(5.9초~) 자기 모듈 30개를 차례로 켜고 있었음 → 시험 서버(폰 속도)에서 'MST 기능 켜기' 줄을 넣고 재 보니 MST 모듈 켜기(4.8~6.8초, 폰 바쁨 0.9초)가 실리태번 확장 켜기와 겹쳐서 그때 켜지던 확장을 늦춤. 고침: core/loader.js가 **편의(convenience) 모듈은 실리태번 준비(APP_READY) 뒤, requestIdleCallback(최대 1.5초) 다음에 켬**(최적화·테마 모듈은 첫 화면에 필요해서 바로). 기다리는 동안 상태는 'loading'('불러오는 중'), 그 사이 꺼지면 'off'. registry에 early: true를 주면 바로 켬(지금은 없음). 다른 모듈 상태를 보는 모듈 없음(확인). markBootStable은 편의 모듈까지 켠 뒤. 시험 서버: 실리태번 준비 8.1초 → 7.3~7.6초. 보고에 'MST 기능 켜기: 시작~끝, 그동안 폰이 바쁨, 오래 걸린 모듈 6개' 추가(loader가 bootMarks.modules에 적음). tests/plugin1.cjs: 0.1.98부터 시작 화면 그림이 data URI라 그림 확인이 늘 실패하던 것 고침. conv4는 마지막 단계(mesid 7의 도장 버튼 tap) 타임아웃이 이번 변경 전에도 같음(앞의 검사는 다 통과).
- 0.1.106: 사용자 결과: 필요 없는 확장 끄고 13.4초, TCP(ThemeCssPlus)가 3.2초로 맨 위 → TCP 끄고 다시 재니 12.6초, 이번엔 SimpleQRBarToggle이 3.0초로 맨 위(줄어든 건 0.7초뿐) → 그 무렵 3초쯤 무언가가 멈추고 그때 켜지던 확장 몫으로 잡히는 것(TCP 탓 아님, 다시 켜도 된다고 안내). 가려내려고 오래 걸린(0.8초 넘는) 확장마다 '파일 기다림'(그 확장 폴더 파일이 그 사이에 다 올 때까지)과 '폰이 바쁨'(boot-mark가 적는 longtask가 그 사이에 겹친 시간)을 나눠 보여 줌. /api/users/me(294KB)가 4.7초 걸린 걸 보면 서버가 바쁜 쪽일 수도 있음.
- 0.1.105: 사용자 결과(폰, 0.1.104 뒤): 시작 21.2초 → 14.9초, 설정 1개 12.37MB(1.9~4.2초). 남은 큰 몫은 설정 다 받은 뒤 캐릭터 목록 전까지 약 7.5초 = 확장을 하나씩 켜는 시간(파일 582개 18.88MB). 사용자 "응!!" → '시작 시간 보기'에 '확장별로 켜는 데 걸린 시간' 추가. 실리태번 extensions.js는 확장마다 <script id="<이름>-js">를 붙이고 await한 뒤 다음으로 감(차례로). core/boot-mark.js가 MutationObserver(head·body childList, APP_READY까지)로 그 script가 붙은 때를 적고, 보고는 다음 확장 script까지의 간격을 그 확장 몫으로 셈(MST 자신은 mstStart, MST 전에 켜진 것은 파일 시간이 있으면). 처음에 파일 시간(resource timing)으로만 했더니 틀림: regex처럼 실리태번이 미리 import하는 기본 확장은 첫 파일이 훨씬 이르고, 이미 불러온 모듈은 resource 항목이 아예 없음(0초). 예전 '오래 걸린 확장'은 '확장별 파일 받은 폭'으로 이름을 바꿈.
- 0.1.104: 사용자 결과(폰, 보관함 쓴 뒤): 시작 21.2초 → 17.3초. '설정' 2개 24.75MB = 같은 /api/settings/get을 두 번 받음. 두 번째는 실리태번 기본 확장 Quick Reply의 loadSets(켤 때마다, QR 세트 목록만 읽으려고 전체를 받음). world-info.js updateWorldInfoList도 world_names만 읽으려고 전체를 받음. → 서버 플러그인 0.1.5에 POST /api/plugins/mst/settings-part {part: quickReplyPresets|world_names}(실리태번 settings.js와 같은 방식으로 그 부분만 만듦). 요청 줄이기(request-diet)에 settingsParts 옵션(기본 켬): /api/settings/get POST를 부른 쪽을 호출 스택으로 보고(Error.stackTraceLimit 잠깐 40) quick-reply/·world-info.js면 그 부분만 받음. 플러그인 없음(404)·오류면 원래 요청. 시험 서버: 켤 때 settings/get 1번 + settings-part 1번, QR 세트 3개·월드인포 목록 그대로. PLUGIN_LATEST 0.1.5.
- 0.1.103: 사용자 결과(폰): 설정 18.12MB = settings.json 8.43MB(extension_settings 6.46MB: tavern_helper 2.50MB, scenebookSettingsHistory 1.21MB, NaiStudio 590KB, regex 464KB, TavernHelper 363KB …; 144칸, 지운 확장 남은 정보는 작음) + 채팅 완성 프리셋 33개 7.46MB(1MB 넘는 것 2개) + UI 테마 1.18MB + QR 세트 997KB. 큰 채팅 16.89MB: autopic2 3.90MB와 display_text 1.05MB가 extra와 swipe_info[].extra에 두 번씩(실리태번 syncMesToSwipe가 일부러 복사), chat_metadata 3.50MB(interpres_codeblocks 1.99MB, memoria 1.41MB). 사용자 "그래!" → **프리셋·테마 보관함**: 서버 플러그인 0.1.4에 GET/POST /api/plugins/mst/stash. 사용자 데이터 폴더의 OpenAI Settings·themes에 있는 .json을 <사용자 폴더>/mst-stash/presets|themes/로 옮기고 되돌림(rename만, 지우거나 고치지 않음, 목록에 있는 이름만, 같은 이름이 있으면 안 옮김). 도구 탭 '프리셋·테마 보관함'(ui/stash.js, 펼칠 때 불러옴): 크기순 목록, 보관/꺼내기, 지금 쓰는 프리셋(getPresetManager('openai'))·테마(powerUserSettings.theme)는 '지금 쓰는 중'으로 못 옮김. 새로고침해야 실리태번 목록에 반영. core/plugin.js PLUGIN_LATEST 0.1.1 → 0.1.4(그동안 안 올렸음). 채팅 속 중복 빼기는 플러그인을 지우면 꼬일 위험에 비해 얻는 게 작아서 안 하기로 함(사용자에게 설명함).
- 0.1.102: 사용자 결과(폰): 시작 21.2초, **설정(/api/settings/get) 36.24MB를 받는 데 약 10초**, settings/save 4.2초, 확장 파일 578개 18.85MB, 캐릭터 목록 5.09MB. 큰 채팅 16.89MB 중 글은 2MB 남짓, swipe_info 5.57MB, extra 5.28MB(autopic2 3.90MB, display_text 1.05MB), '채팅 정보·이름·시간 등' 3.62MB. → 읽기만 하는 '설정 크기 보기' 추가(설정을 한 번 받아 칸별로: 프리셋 종류별, 채팅 완성 프리셋 큰 것 5개, settings.json 안 큰 칸, extension_settings 큰 것 15개). '채팅 크기 보기'에 swipe_info 안(extra.x 포함)·메시지 다른 칸·chat_metadata 키별 큰 것을 더함. 결과를 받아서 지운 확장의 남은 정보처럼 안전하게 뺄 수 있는 것만 백업 뒤 정리하는 도구를 제안하기로 함.
- 0.1.101: 사용자 "테마 글씨 옆에 베타의 의미로 β 붙여서 테마(β)". MST 창 탭 이름 '테마(β)'(ui/panel.js), 칸 제목 '테마·꾸미기(β)'(core/registry.js CATEGORIES).
- 0.1.100: 사용자 "최적화는 이걸로 충분할까? / 300챗 넘고 삽화 287장 있는 채팅방(16.85MB)을 열고 닫을 때 로딩이 오래 / 새로고침하거나 처음 실행할 때 로딩 오래 걸리는 것도 왜 그런지". 원인을 재는 도구 두 개를 도구 탭 '느린 곳 찾기'에 넣음(읽기만 함, ui/speed-check.js, 누를 때만 불러옴). ① 채팅 크기 보기: 지금 열린 채팅(메모리의 c.chat)을 저장 모양(JSON 한 줄씩)대로 재서 답 글 / 같은 글이 swipes에 한 번 더 / 추론(extra.reasoning) / 안 보이는 스와이프 / swipe_info / 그 밖의 extra(키별 상위 6개) / 나머지로 나눠 보여 줌. ② 시작 시간 보기: core/boot-mark.js가 index.js 맨 앞에서 MST 시작·APP_READY·첫 화면(CHAT_CHANGED 다음 그림, 로비로 시작하면 APP_READY 0.3초 뒤) 시간을 적고 resource timing 버퍼를 2000으로 늘림. 보고는 파일을 단계(실리태번 기본 파일·확장·설정·캐릭터 목록·그 밖의 목록·채팅·사진)로 나눠 받은 때를 보여 주고, 캐릭터 목록·채팅은 서버 준비 시간과 받는 시간도. 확장별 시간은 '첫 파일~마지막 파일' 폭이라 늦게 불러오는 모듈이 있는 확장(MST 등)은 길게 나옴(느리다는 뜻은 아님). 사용자 결과를 받아서 다음에 무엇을 줄일지 정하기로 함.
- 0.1.99: 사용자 "추론칸 펼칠 때 달 배경 넓어지고 크게 변하는 거 좋았는데 원래대로 / 펼쳤을 때 별 - 눈 - 별 구분선 / 너 테스트 좀 똑바로 해줄래? 내 모바일 환경으로 테스트 돌리는 거 맞지? / 창이란 창, 버튼이란 버튼 다 눌러보고 깜빡이거나 렉걸리거나 로딩 부분 다 체크해 (봇카드·태그 있는 봇카드 불러오기 등)". ① 추론칸: 펼치면 위로 넓어지며 달밤 하늘(rs-moonsky)이 다시 깔림. 상자선 없음, 가장자리는 mask로 번지듯 사라짐(0.1.97 요청 유지). 펼친 칸 위쪽에 별-눈-별 구분선(SVG, ::after). ② 시작 화면: 폰 속도(CPU 4배 느리게)에서 보니 사라지는 도중 옆창 사진이 '?'에서 진짜 사진으로 바뀌는 게 비침 → 대화가 생긴 뒤 화면이 0.2초 동안 안 바뀔 때까지(최대 1.5초) 기다렸다가 사라지게. 플러그인은 실리태번 켤 때 그림을 미리 읽어 둠(첫 요청이 느리지 않게). ③ 진한 배경색 태그(예: ST Default)는 글씨가 안 보였음 → 배경색이 있는 태그는 흰 글씨+그림자. ④ 층 관리기 '앞 대화 몇 턴 같이 보내기'가 한 글자씩 꺾이던 것 → 숫자칸 70px 고정. ⑤ 새 시험 tests/audit.cjs: S22 울트라 크기·CPU 4배 느리게, 모듈 거의 다 켜고 옆창·반달·도구판·입력줄·메시지·MST 창·캐릭터(태그 있는 것 포함) 43곳을 눌러 보며 깜빡임/여러 번 나눠 그려짐/렉(긴 작업 합)을 잼. 결과: 깜빡임 0, 오류 0. 남은 무게는 실리태번 자체 일(프리셋 서랍 열 때 토큰 다시 세기, 로비로 나갈 때 태그 목록 다시 그리기, 캐릭터 열기). 시험 도구들(boot 등)도 사용자 폰 크기(tests/device.cjs S22U)로 맞춤. ⑥ 전송하면 글이 다 올라가는 문제: 폰 크기·키보드·스트리밍 켬/끔·생각 시간 5초·전송 뒤 채팅 누르기까지 해 봤지만 재현 안 됨 → 사용자에게 어느 버튼을 눌렀는지 물어봄.
- 0.1.98: 사용자 "처음 화면 들어갈 때 기다리다 보면 2번 정도 화면이 깜빡거려 / 물결 좀 더 화질 선명하게 하고 일렁이는 애니메이션". 시작을 화면 녹화(CDP screencast)해 보니 바뀌는 곳 두 군데: ① 시작 화면 그림(아치·물)이 따로 받아져서 첫 화면 뒤에 '툭' 나타남 ② 실리태번이 로더를 닫자마자 #preloader를 지움(action-loader.js yoinkPreloader) → 빈 로비가 보이고 최근 대화·옆 사진이 차례로 채워짐. 고침: ① 서버 플러그인 0.1.3이 splash.css 안의 그림 주소를 확장 폴더(public/scripts/extensions/third-party/MyStTheme 또는 data/<사용자>/extensions/MyStTheme)의 파일로 바꿔 data URI로 넣어 보냄(못 찾으면 주소 그대로) ② loading.js holdStartCover: 확장이 켜질 때 #preloader가 플러그인 시작 화면이면(배경에 arch/data:image), 실리태번이 지우는 순간 MutationObserver가 그 자리에 다시 붙임(그림 그리기 전에 실행돼서 빈 프레임 없음). 실리태번이 흐리게 지운 로더(#loader.splash-screen, '물결이 잦아들면…'과 막대)도 시작 화면 안으로 옮기고 막대 애니메이션 startTime을 되돌림. #chat .mes가 생기고 그 안·옆 사진 그림이 decode되면(최대 0.7초) 두 프레임 뒤 0.35초 동안 흐려지며 사라짐. 최대 3초, 누르면 바로. '로딩 화면' 옵션이 꺼져 있으면 안 함. ③ 물: water.webp를 2배(720×324)로 키우고 선명하게(UnsharpMask), 새 그림 img/caustic.webp(직접 그린 물빛 그물, 가로로 이어짐, 위쪽은 투명). `.mst-glint` 두 겹이 반대 방향으로 16초·23초에 한 바퀴씩 transform으로만 흘러감(물 다시 그리기 없음). 수영장 로딩 장면과 시작 화면(확장이 켜진 뒤 0.9초 동안 나타남)에 넣음. 짧은 화면이라 '움직임 줄이기(still)'에서도 움직이고, 기기 설정 '동작 줄이기'에서만 멈춤. 시험: tests/boot.cjs(새, 시작 녹화해서 어두운 프레임·갑자기 바뀌는 프레임 셈: 예전 코드 2번 → 0번).
- 0.1.97: 사용자 (사진 3장) "········ 없애고 싶어 / 유저 메시지 텍스트 가운데 정렬 아니야 / 저거 글자 하얀 네모칸 뭐지 왜 안보이는 걸까 / 추론칸 박스 하지 말라고 했잖아, 펼치면 스머징한 것처럼 끝부분이 퍼지게 / 달 배경 테마 그림은 그냥 지워줘". ① ST-QuickActions 바로가기 줄 위 점선(deco9 `#stqa_floating_panel.stqa_in_flow` border-top) 없앰. ② 내 메시지 `margin-left: 40px` 없앰 → 봇 메시지와 같은 왼쪽에서 시작(deco9의 띠 left -40px 보정도 지움). ③ 하얀 네모 = 인라인 코드(`` `…` ``). 테마가 --black70a를 흰색으로 바꿔서 흰 상자 + 흰 글씨가 됨 → 연보라 35% 바탕, #5B6681 글씨, 테두리 없음(deco9 맨 아래). ④ 펼친 추론 칸: 흰 테두리·그림자·큰 달밤 그림(::before, img/rs-moonsky.webp 파일도 지움, 미리 불러오기도 뺌) 없앰. 바탕은 가운데 진하고 가장자리로 갈수록 사라지는 연보라 안개(radial-gradient). 위 머리는 접혔을 때와 같은 달밤 띠(rs-strip, 아래로 사라짐)를 펼쳐도 그대로 둠(그 위 흰 글씨가 보이게). theme18·theme2 기준 고침.
- 0.1.96: 사용자 "MST 기능이 너무 많아서 breeze·편의성 모음·번역문 원문 스크립트처럼 따로 창이 뜨면 좋겠어 / 편의·최적화·테마로 창 나누고 검색 기능도". ui/panel.js: 확장 서랍에는 **달밤 띠 한 줄(`#mst-entry`, 'MyStTheme v… ↗')만** 두고, 누르면 `<body>`에 붙은 MST 창(`#mst-settings.mst-win`, 처음엔 hidden)이 열림. 창 = 머리(달밤 띠 + ×) + 검색칸 + 탭 4개(편의 / 최적화 / 테마 / 도구 — 도구 = 시험용 모듈 + 기기 종류·요약·설정 옮기기·오류 기록·문제 해결) + 본문. 검색은 모든 탭에서 이름·설명·옵션 글(choices 포함)을 찾음(띄어쓴 낱말이 다 들어간 것만), 없으면 '찾는 기능이 없어요'. 닫기: ×, 바깥 어둠, Esc(실리태번이 서랍까지 닫지 않게 capture에서 멈춤). 창 안을 누르면 실리태번이 서랍을 닫던 것(html touchstart/mousedown)도 막음. 자리: 위·왼쪽 기준(bottom 안 씀) + html transform 보정, 폭 min(560, 화면-16), 높이 min(820, 화면-16). 접힌 모듈은 설명 2줄만, ⌄로 다 보임(.mst-open). 창이 닫혀 있을 땐 로그·크기 다시 그리기 안 함(0.1.91과 같음). 테마 색: windows.css(흰 창 26px 둥글게, 연보라 탭), deco9.css(창 머리도 달밤 띠). 시험: panel2(새), smoke·theme8·theme14·stylesnap을 새 구조에 맞게 고침.
- 0.1.95 고침: 사용자 "수영장 화면 구름만 지우라 했는데 집 로딩창 구름을 지웠어" → 0.1.94에서 골목(town, 집) 로딩 장면 구름까지 지웠던 것을 되살림(tc1·tc2, mst-ld-drift). 수영장(pool) 장면과 첫 시작 화면의 구름은 지운 채 둠. **교훈: 사진 한 장을 보여 주며 '이 화면'이라고 하면 그 화면만.**
- 0.1.95: 사용자 (말풍선 사진, 화살표) "메시지 간 여백 늘리고 ⋯를 저기(메시지 사이 오른쪽)로 / ⋯ 메뉴 안의 지우기를 ×로 / 지금 방식이랑 새 방식 둘 다 골라 쓰게 / ⋯ 안 기능을 골라서 밖에 꺼내 놓게". 드림 테마 옵션 두 개: ① `dcPlace` '메시지 ⋯ 메뉴 자리' = 'gap'(기본, 새 방식: html.mst-dc-gap, 메시지 위 여백 32px, ⋯가 말풍선 위 여백 오른쪽에 늘 보임) / 'inside'(예전: 말풍선 안 오른쪽 위, 누르면 보임). ② `dcPins` '⋯ 옆에 꺼내 둘 버튼'(체크, 기본 없음): 고치기·복사·번역·그림 만들기·읽어 주기·눈(프롬프트에서 빼기/넣기, 빠진 메시지면 줄 그은 눈)·체크포인트·분기·지우기(×). chat.js의 PINS 목록, 각 말풍선에 `.mst-dc-pins`(⋯ 왼쪽), 누르면 실리태번 버튼을 대신 누름(지우기는 메뉴와 같은 deleteMes). ⋯ 메뉴 안에도 그대로 남음. 메뉴의 지우기 아이콘 쓰레기통 → ×. 시험 theme21(새) 통과, theme2는 예전 방식(inside)으로 돌게 고침.
- 0.1.94: 사용자 (로딩 화면 사진) "이 화면에서도 구름 빼줘" → 로딩 화면 두 장면(물 아래 pool, 골목 town)의 구름(loading.js·loading.css, mst-ld-drift 움직임)과 플러그인 첫 시작 화면(server-plugin/mst/splash.css, 플러그인 0.1.2)의 구름 두 개를 뺌. 첫 시작 화면은 플러그인이 켜질 때 파일을 읽어서, **메인으로 옮긴 뒤 터묵스 설치 명령을 다시 실행하고 실리태번을 껐다 켜야** 바뀜. theme14의 'MST 머리 = EXIT 문' 확인은 0.1.89 달밤 띠에 맞게 고침.
- 0.1.93: 사용자 (답 정보 알림 사진, 동그라미) → 파란(정보) 알림창의 달(오른쪽 위 회색 점)과 웃는 별(왼쪽 아래)을 뺌. 우체통·작은 집·구름은 그대로. 같은 메시지의 '메시지 간격 넓히기 / ⋯ 메뉴 옮기기 / 지우기를 ×로 / ⋯ 안 기능 골라서 밖에 꺼내기'는 두 번째 사진이 안 와서 다음에.
- 0.1.92: 사용자 "챗화면에서 배경 구름은 없애자!" → 채팅 배경(#mst-dream-scene)의 떠다니는 구름 두 개(cloud1·cloud2)를 index.js에서 빼고 deco.css 규칙·mst-wc-drift 움직임도 지움. 로비는 채팅과 같은 배경이라 거기서도 사라짐. 알림창·로딩 화면의 구름 누끼는 그대로. theme13 확인을 '구름 없음'으로 바꿈.
- 0.1.91: 최적화 1차 (사용자 "이번 업데이트 하고 최적화 한 번 하자"). 재어 보니 가만히 있을 때 돌아가는 애니메이션 0개, 대기 중 일 거의 없음 → 문제는 **<html>에 CSS 변수를 바꾸는 곳**: 바뀔 때마다 페이지 전체(노드 약 1만 개, 대부분 실리태번 설정 창) 스타일을 다시 계산. ① 키보드 높이 --mst-kb: 키보드가 올라오는 동안 매 프레임 바뀜 → #form_sheld·#chat 두 곳에만 넣고 `@property --mst-kb { inherits: false }`(chat.css) → 50프레임 232ms → 1.3ms (PC 크로미움). tuck.js는 html[data-mst-kb]로 읽음. ② 입력창 숨기기 --mst-tuck-h: #form_sheld에. ③ 마법봉 바로가기 --mst-wd-px/py: #extensionsMenu에 (누를 때 두 번 전체 계산하던 것). ④ MST 설정 칸이 접혀 있을 땐 로그·크기 변경 때 다시 그리지 않고, 펼칠 때 한 번에. 시험: theme2(키보드)·theme18·conv9·theme8·smoke 통과. theme2의 '둥근 말풍선' 확인은 0.1.87 줄무늬 띠에 맞게 고침.
- 0.1.90: 사용자 "ST-QuickActions 바로가기 버튼 아이콘 내 테마에 맞게". 그 확장은 고치지 않고 우리 쪽 CSS만: icons.css 끝에 `#stqa_floating_panel` 안의 fa-* 아이콘(휴지통·맨 위/아래·한 칸 위/아래·#·숨기기·이름표·지우개·돋보기 등 47개)을 입력창과 같은 Lucide 얇은 선 아이콘으로 (새 아이콘 10개 추가). deco9.css 끝: 그 확장이 입력창 색을 베껴 오는 변수(--stqa_shortcut_color)를 테마 잉크 #5B6681로, 줄 위 선은 연보라 점선, 누르거나 켜진 버튼은 연보라 둥근 칸, 글자 버튼은 타자기 글씨, 떠 있는 판은 흰 둥근 판. 시험은 가짜 줄(그 확장 style.css만 붙여서)로 확인.
- 0.1.89: MST 설정 칸 머리 꾸밈. 사용자 "추론칸 달밤띠 처럼!" → 달밤 띠를 붙였다가 "완전 똑같이 하라는 건 아니었어, 느낌처럼" → EXIT 문 사진 띠도 해 봄 → 사용자 "달이 더 예뻐!!" → **달밤 띠로 정함**. deco9.css 끝: 머리 = img/rs-strip.webp 44px 띠(달 오른쪽, mask로 아래로 사라짐, 테두리 없음) + '▶ MyStTheme' 흰 타자기 글씨 + 옆 작은 버전 + 달 앞에 동그라미 없는 흰 화살표. ▶는 펼치면 ▼(머리 :has(.inline-drawer-icon.up), 한 곳뿐이라 가벼움).
- 0.1.88: 사용자 (확장 창 사진) "다른 테마랑 다르게 접히는 게 반대야 / MST 확장칸 디자인 좀 더 유니크했으면 / 버전 표시도 작게". ① 원인: ui/panel.css가 `.inline-drawer-content`에 display:flex를 줘서 처음부터 펼쳐진 채 ⌄ 표시 → 실리태번이 열고 닫으며 화살표가 반대. display를 빼고 칸 사이는 margin으로. 이제 처음엔 접힘(⌄), 펼치면 ⌃. ② 머리에 작은 버전(`.mst-head-ver`, 'v0.1.88'). ③ 꾸밈 시안(분홍 memo 막대 제목·타자기 글씨, 위에 고양이·풍선·별, 흰 동그라미 화살표, 각진 모서리)은 사용자 "디자인 너무 별로야" → **넣지 않음** (0.1.89에서 달밤 띠로 정함).
- 0.1.87: 사용자 (말풍선 사진에 선을 그려 보냄) "말풍선에 있는 풍선, 구름 스티커 빼고 지금 꼭짓점이 둥근 라운드 박스잖아! 그냥 내가 그린 것처럼 선이 쭉쭉 그어져있으면 좋겠어". deco9.css: 말풍선 = **상자 없음**. .mes 바탕·둥근 모서리·그림자 없앰(isolation: isolate), .mes::before가 채팅 폭 끝에서 끝까지(inset -1px -12px, 내 메시지는 left -40px) **위아래 가로줄**(1.5px #D4C9EA) + 같은 폭의 연한 바탕 띠(z-index -1, --mst-band), 옆줄 없음 → 메시지 사이에 두 줄(=). 말풍선 스티커(내 풍선·별, 봇 구석 구름) 전부 없앰(.mes::after content none). 인용·메모·알림 누끼는 그대로. tests/theme13 검사 바꿈.
- 0.1.86: 사용자 (확장 창 사진) "여기도 스크롤 바 때문에 처음 들어갈 때랑 스크롤바 생기고 난 후 비율이 달라 / 스크롤바 그냥 다른 창에서도 다 없애줘". style.css(import 바로 뒤): 테마가 켜져 있으면 `html.mst-dream *`에 `scrollbar-width: none` + `::-webkit-scrollbar` 크기 0. 막대만 안 보이고 손가락 스크롤은 그대로. 테마를 끄면 원래대로.
- 0.1.85: 사용자 (답 정보 알림 사진) "위 아래 여백 간격이 안맞아!". 원인: 끝 장식 '˚ ·'(toast-message::after)가 줄 나눔(div) 뒤에 붙어 **혼자 한 줄**을 더 차지, 그리고 한국어가 '책갈/피'처럼 글자 사이에서 끊김. deco9.css: 장식을 줄바꿈 없는 빈칸(\00A0)으로 마지막 낱말에 붙임, 줄이 여러 개(div)면 마지막 줄에 붙임(:has(> div)는 알림 안에서만), 알림 글은 `word-break: keep-all`. 오류 알림·제목 장식도 같은 방식.
- 0.1.84: 사용자 "('잠시 생각함'과 ⌄) 글씨 없애고 ▶ 삼각형으로 접었다 폈다 표시 / 폈을 때도 글리치 느낌 안 나게 / 추론칸 처음 펼 때 깜빡 / 홈화면 갔다 오면 화면이 잠깐 위로 올라갔다 내려감". ① 추론 띠: 시간 글(.mes_reasoning_header_title 글자 크기 0)과 ⌄(.mes_reasoning_arrow) 숨김, 머리 앞 ▶(header::before)가 펼치면 90° 돌아 ▼. 'DREAMING…'만 남김. ② 펼친 칸의 분홍·하늘 겹선 그림자 뺌(부드러운 그림자만). ③ index.js가 테마 켤 때 rs-moonsky·rs-strip을 미리 불러 decode(처음 펼 때 그림 불러오느라 깜빡). ④ kb.js: 화면이 숨으면 높이 재기를 멈추고, 다시 보이면 1초 기다렸다가 한 번만 잼(돌아올 때 폰이 잠깐 이상한 높이를 알려 줘서 #sheld 높이가 흔들림, 추정).
- 0.1.83: 사용자 폰 확인(2026-12-19) "탭 3번하면 수정되잖아 그러면 아예 화면에서 말풍선이 안보이는 거야 위로 스크롤하니까 보이네". 세 번 톡(edit-helper)의 첫 톡에 입력창이 숨고, 고치기 칸에 커서·키보드가 오면서 바깥 틀(#sheld)이 밀려 올라간 것으로 봄. tuck.js: ① 톡 하고 **0.4초 뒤에** 숨김(그 사이 또 톡 하면 다시 기다림, 고치기가 열리면 취소). ② 메시지·추론을 고치는 중(.edit_textarea / .reasoning_edit_textarea)엔 숨기지 않음. ③ 채팅 안 글 칸에 커서가 가면 숨은 입력창을 다시 보임. ④ 숨은 동안 #sheld가 스크롤되면 바로 0으로 되돌림.
- 0.1.82: 사용자 "(접힌 띠) 아래 선 없는 게 좋아 / 추론 박스 열면 기존 디자인이 좋아, 버튼들 너무 존재감이 강해". 접힌 띠: 테두리·겹선 그림자 없앰, 띠 자체를 mask로 아래로 사라지게(위 진하고 아래 투명). 펼침: **0.1.79 모양으로 되돌림** — 생각 칸 위쪽 큰 달밤(img/rs-moonsky.webp 되살림) + 머리 글·화살표·단추가 그 하늘 위에 얹힘(생각 칸 margin-top -44px, 머리는 배경 없음). 단추: 동그라미·테두리·배경 없앰, 흰 70% 아이콘 + 어두운 빛만(누를 때만 살짝 밝게).
- 0.1.81: 사용자 "추론창 너무 예뻐 / 접혔을 때 길쭉한 바 형태로 (달밤 부분이) 얇게, 위는 진한데 아래는 점점 연해지게 / 우측상단 아이콘들은 테마에 예쁘게, 위치도 잘 배치". 추론 머리(`.mes_reasoning_summary`)를 **44px 달밤 띠**로: 그림 img/rs-strip.webp(31번 레퍼 달밤을 띠로 다시 짬, 달은 오른쪽 끝, 별은 좌우 뒤집어 이어 붙임) + 위 투명 → 아래 연보라 흐림. 띠 안에 '▶ DREAMING…  잠시 생각함'(흰 글씨, 어두운 빛) + 화살표, 접혔을 땐 글이 달 앞에서 멈춤(padding-right 50px). 알약·커튼 문(rs-door) 없앰, 펼친 칸 안 큰 밤하늘(rs-moonsky)도 없앰(둘 다 그림 지움). 펼치면 띠 아래에 생각 칸이 바로 붙음(위 모서리 각지게). 모두 접기·복사·연필(편집 중엔 ✓·휴지통·✕)은 **띠 오른쪽 끝 안에 28px 동그란 유리 단추**(흰 반투명, 분홍·하늘 겹선). 주의: 단추에 display를 주면 실리태번이 숨기는 편집 단추까지 보임 → display는 건드리지 않음.
- 0.1.80: 사용자 폰 확인(2026-12-19) "입력창 있을 때랑 사라질 때 자꾸 말풍선 칸 크기가 바뀌어서 글자 줄수가 바뀌니 눈이 어지러워 / 입력창 외에 다른 곳을 누르면 입력창이 사라지는 건 아까 걸로 / qr 창 누르거나 할 때는 사라지면 안돼". ① 원인: 입력창을 음수 margin으로 내리면 바깥 틀 #sheld(overflow auto)의 내용이 58px 길어져 **#sheld에 스크롤 막대가 생기고 채팅 폭이 좁아짐** → 숨긴 동안 `#sheld { overflow: hidden }` + scrollTop 0. ② 누르는 규칙: 채팅 안(메시지·메시지 버튼·빈 곳 어디든)을 누르면 **숨기기만** 함(다시 눌러도 안 나옴), **손잡이나 글 칸 커서로만 다시 나옴**. 입력창 영역(QR 창은 form 안에 있음)·다이얼·프리셋·서랍·옆 패널·팝업은 안 숨김, 그런 창이나 키보드가 열려 있던 누름도 안 숨김. 옵션 글: '입력창 밖(채팅)을 누르면 아래 입력창 숨기기 (아래 손잡이를 누르면 다시 나와요)'.
- 0.1.79: 사용자 요청(2026-12-19) "입력창 숨길 때 그냥 우리 방식대로 숨기자 / 다른 부분 톡하고 터치하면 메시지창 안보이게, 껐다켰다 / 추론 부분은 왜 내가 좋다고 했던 거 안넣었어?". ① **0.1.78 투명 방식을 없애고 0.1.73 '아래로 내리기 + 손잡이'로 되돌림** (tuck.js, chat.css의 mst-tuck 규칙). ② 누르는 곳을 넓힘: 채팅의 **메시지 위도** 누르면 숨김/다시 보임(빈 곳만 → 채팅 어디나). 버튼·링크·메시지 버튼(.mes_button 등)·아바타·그림·스와이프·추론 머리·코드 복사·팝업은 뺌, 글자를 꾹 눌러 고른 중이면 안 함, 서랍·다이얼·QR·프리셋·키보드가 열려 있던 누름도 안 함. 옵션 `tapHide` 글 바꿈(기본 켬). ③ **추론 칸 = 견본 1차 '커튼 너머 밤하늘'**: 접힘 알약에 작은 아치 커튼 문(img/rs-door.webp), 펼치면 위에 달 뜬 밤하늘(img/rs-moonsky.webp, 아래로 흐려짐) + '▶ DREAMING...' 글씨, 생각 글은 기울임+빛. tests/theme18.cjs를 되돌린 뒤 메시지 누름·메시지 버튼·추론 칸 검사 추가(시작할 때 tapHide를 켬: 다른 시험이 꺼 둔 값이 저장돼 있음).
- 0.1.76: 사용자 요청(2026-12-19) '그림 바꾸기' 창 갤러리 다듬기. ① **꾹 누르면 지우기 모드**(0.1.75의 바로 묻기 대신): 꾹 누른 그림 체크, 다른 그림은 한 번씩 눌러 고르기·빼기, 아래 '지우기 (n개)'·'취소' 막대(sticky). 지우기 = 한 번 묻고 하나씩 `/api/images/delete` + MEDIA_ATTACHMENT_DELETED, 보이던 그림이면 카드 사진으로. 고르는 동안 카드 사진 칸은 안 눌림. ② **'＋ 올리기'**: 갤러리 칸 오른쪽 버튼 → 파일 고르기(image/*,video/*, 여러 개). 실리태번 갤러리 올리기와 같게 `/api/images/upload` {image: base64, format: 확장자, ch_name: 갤러리 폴더(gallery.folders 또는 캐릭터 이름), filename}. 같은 이름이 있으면 _시간을 붙임. 올린 뒤 목록 다시 읽음. 사용자 질문 답: 실리태번 갤러리는 배경이 아니라 캐릭터마다 있는 그림 보관함(캐릭터 ⋯ → Show Gallery, 또는 도구판의 Show Gallery). 시험 tests/theme3.cjs(올리기 2개 → 꾹 → 하나 더 → 지우기, 취소).
- 0.1.75: **'그림 바꾸기' 창에서 갤러리 그림을 꾹 누르면(0.55초) 지울지 물어봄** → 네면 실리태번 갤러리 지우기와 같은 `/api/images/delete` + MEDIA_ATTACHMENT_DELETED. 창은 열린 채 그 칸만 빠짐, 지금 보이던 그림이면 카드 사진으로 돌아감. 10px 넘게 움직이면 취소(스크롤), 꾹 누른 뒤의 click은 무시, 폰의 '이미지 저장' 메뉴 막음(contextmenu, -webkit-touch-callout). 시험 tests/theme3.cjs에 더함. 도구판 ≡ 확장 버튼은 0.1.41에 이미 고쳐져 있었음(시험용에 ST-Batch-Manager 깔아 확인).
- 0.1.74: **프리셋을 바꾸면 토글이 늦게 바뀌던 것 고침.** 원인: (1) 우리 프리셋 창이 실리태번의 숨은 프롬프트 목록을 베껴 읽었는데, 실리태번은 프리셋을 바꾸고 1초 뒤에야 목록을 다시 그림(renderDebounced = 1000 ms). (2) '프롬프트 목록 가볍게'(lazyRender)를 켜면 숨은 목록은 아예 안 그려져서 우리 창이 영영 옛 토글을 보여 줌. 고침: preset.js가 프리셋 자료(`chatCompletionSettings.prompts` + `prompt_order`의 character_id 100001 목록)를 직접 읽음, 스위치 보이는 조건은 실리태번 `isPromptToggleAllowed`와 같게(marker는 FORCE_TOGGLE 9개만). 켜고 끌 때: 실리태번 목록이 그려져 있고 상태가 같으면 그 스위치를 누름, 아니면 order 항목 `enabled`를 바꾸고 saveSettingsDebounced. prompt-list-lite에 옵션 `fastPreset`(기본 켬): OAI_PRESET_CHANGED_BEFORE~AFTER 사이의 renderDebounced는 다음 프레임에 한 번만 그림. 잰 값(토글 140개 프리셋, 폰 크기): 우리 창 '안 바뀜' → 약 0.4초, 열린 실리태번 목록 약 1.6초 → 약 0.5~0.7초. 시험 tests/theme19.cjs.
- 0.1.73: (0.1.78에서 바뀌었다가 0.1.79에서 다시 이 방식, 메시지 위도 누르면 됨) 묶음 요청 7 끝. **채팅 빈 곳을 누르면 아래 입력창·동그라미 줄이 숨음**(tuck.js, 옵션 `tapHide` 기본 켬). 숨으면 입력창이 아래로 내려가고(음수 margin-bottom + 짧은 내려가기 애니메이션), 채팅 칸이 그만큼 늘어남, 아래에 분홍·하늘 손잡이(#mst-tuck-handle). 손잡이·빈 곳 다시 누르기·입력창 초점·채팅 바뀜이면 다시 나옴. 메시지·버튼·세로창·서랍·팝업 누르기는 안 건드림, 키보드·다이얼·서랍·≡ 메뉴가 열려 있던 누르기도 안 건드림. 막혔던 원인: 실리태번이 `#chat`에 `max-height: calc(100vh - 위 막대 - 입력창)`을 줘서 입력창을 밀어도 채팅이 안 늘어남 → 숨긴 동안 `max-height: none`. 시험 tests/theme18.cjs. 메인에 0.1.72까지 옮김(사용자 "메인 옮겨").
- (버전 그대로) 디자인 자료 정리: 사용자 "레퍼 파일 만들어서 정리해놔, 누끼도, 체계적으로 하자" → `design/` 새 폴더. refs/ 레퍼 40장(번호-이름.webp), cutouts/ 누끼 22개, mockups/ 사용자 시안 9장, README.md(표: 무엇·색·쓴 곳, 디자인 규칙 9개, 견본 1~5차 기록). CLAUDE.md에 "디자인 전에 design/README.md" 규칙 추가. 다음: 레퍼 사진을 직접 잘라 쓴 알림·말풍선 견본 6차.
- 0.1.72: 입력창 옆 QR 아이콘(SimpleQRBarToggle 확장의 `#qr_toggle_button`, 마법봉 뒤 ⌃)을 눌러도 QR이 안 나오던 것: 그 확장은 실리태번 QR 막대(#qr--bar)를 펼치는데 테마가 막대를 숨겨서 아무것도 안 보였음 → qr.js가 #stt-qr-toggle·#stqa_qr_arrow처럼 이 버튼도 가로채서 MST QR 판을 엶. theme17에 시험 추가. 디자인 견본: 4차(전광판·TV 알림, 비눗방울·수영장 말풍선) → 사용자 "말풍선 느낌 좋아졌다, 색감은 레퍼 하나씩 말고 여러 레퍼를 섞어서(다꾸)".
- 0.1.71: 사용자 고침 "말풍선 자체 흔드는 거랑 대사만 시킨거만 해": 0.1.69에서 같이 뺐던 인용 칸 떨림(mst-wc-jitter), 코드 상자 움직임(mst-wc-memo), 가끔 모드의 인용·코드 순간(mst-wc-bq, mst-wc-b-glitch)을 되돌림. 말풍선 흔들림·대사 빛은 계속 뺌. 입력창 숨기기(tuck.js, tapHide)는 덜 됨(4px만 내려감, 원인: #chat 음수 margin이 form을 끌어올림 의심) → 기본 꺼 둠. 사용자: "디자인 맘에 안들어… 기본에서 색깔만 바꾼 거잖아… 내가 준 레퍼는 다 어디갔어" → 앞으로 레퍼(시안 HTML 3개·무드보드 누끼·새 사진 11장)로 부분별 견본 그림을 먼저 보여 주고 만들기로 제안함(답 기다리는 중).
- 0.1.70: 묶음 요청 6. 프롬프트 목록(preset.css 끝 칸): 줄마다 둥근 칸, 꺼진 줄 이름 #9C95B4(전엔 white30a라 안 보임), 켜고 끄기 = 알약 스위치(34×20, 켜짐 라벤더·꺼짐 회보라, 흰 동그라미). 머리 줄 오른쪽에 구름 누끼(cloud2.webp). 연필·끊기 아이콘 색 맞춤.
- 0.1.69: 사용자 묶음 요청 1~5. ① 글 있는 말풍선은 안 움직임: 말풍선 흔들림(3번째마다 mst-wc-glitch, 가끔 모드 mst-wc-bx의 말풍선 자체), 인용(jitter)·코드 상자(memo) 흔들림 뺌, motion.js의 mst-wc-bq 순간 뺌. 테두리 겹침(::before)·구름·이름 조각은 그대로. "대사" 빛 번짐(q text-shadow) 뺌. ② 입력창 안내 글: chat.js가 `placeholder === connected_text`일 때 `mst-dc-nohint` → ::placeholder 투명. 'Not connected to API!'는 보임. ③ 세로창 NAI 그릴 때 `html.mst-side-drawing` → 실리태번 action-loader 알림(`data-slug="sd-image-generation"`) 숨김, '그리는 중…'을 누르면 그 알림의 멈춤 버튼을 대신 누름. ④ 추론 칸: 머리 = 반투명 알약+겹친 테두리+☁, 내용 = 안개 상자(라벤더 왼쪽 선). ⑤ 알림(toastr): 반투명 카드+겹친 테두리, 종류별 점·테두리 색(정보 라벤더·성공 민트·경고 살구·오류 분홍), 원래 아이콘 그림 없앰 (style.css 6번 칸).
- 0.1.68: 사용자 "확장 서랍도 진행". 잰 것(`tests/drawercost.cjs`): 서랍 열기는 MST 켬·끔이 거의 같고(첫 0.45 대 0.33초) 대부분 실리태번 자체 그리기. 다만 CSS 선택자 맞추기 263ms 중 **MST가 113ms**, 그중 92ms가 '모든 요소에 대 보는' 선택자: 끝이 `:is(…)`(묶음), `html.mst-dream ::selection`. 크롬은 선택자 오른쪽 끝의 클래스·id·태그로 후보를 거르는데 여러 개짜리 `:is()`는 못 거름(한 개짜리 `:is(x)`·`:where(x)`는 거름). `tools/isexpand.py`로 끝의 `:is(A, B)`를 `A, B`로 풀어 씀: 우선순위가 다른 인자는 `:where(A)` + `:not(#mst-x)`/`:not(.mst-x)`/`:not(mst-x)`로 원래 우선순위(인자 중 최대)를 똑같이 맞춤. dream-theme CSS 8개 + wi-phone + light-ui(JS 안 CSS 글). `::selection`은 앞의 html.mst-dream을 뺌(테마 켤 때만 불러오는 파일). 확인: `tests/stylesnap.cjs`로 12개 화면 요소 약 11만 개의 계산된 모양값을 전·후 비교 → 다른 것 0개(무작위 문구만). 결과 선택자 맞추기 263 → 86ms, MST 몫 113 → 20ms (화면이 바뀔 때마다 듦).
- 0.1.67: 사용자 답 (가) 1번(테마에 맞게, 글은 빼기) (나) 제안대로. ① 실리태번 `.lastInContext`(이 위 메시지는 AI에게 안 보냄)의 굵은 점선 → 말풍선 위 틈에 얇은 라벤더 선 + 분홍·청록 어긋남(chat.css, `.mes_block::before`에 그림: 말풍선 ::before/::after는 꾸밈 것). ② NAI 세로창 그림 배경: EXPRESSION_SYSTEM이 끝에 분위기 색 단색 배경 태그 하나(답에 장소가 분명할 때만 짧은 장소 태그), 어둡거나 무서운 배경 금지 → 프롬프트 끝에 `simple background`, 네거티브에 detailed/dark background·horror·chaotic background, 씬북+ 그림체(style)에서 background·scenery·landscape·foliage·bokeh 말은 빼고 씀(씬북+ 설정은 안 바꿈). 표정 태그 최대 15. ③ 사용자 "Show more messages도 테마에 맞게" → 반투명 알약 + 라벤더 테두리 + 색 어긋남, 글 "↑ 이전 이야기 더 보기"(영어는 font-size 0). 사용자: 버튼은 원래 보였는데 처음에 늦게 떴던 것(0.1.65).
- 0.1.66: 사용자 "최적화는 끊임없이 잡자"(렉에 예민함). (1) 사용자 캡처의 입력창 왼쪽 ⌃는 ST-QuickActions의 `#stqa_qr_arrow` → qr.js가 이것도 MST 퀵리플 판으로 엶(theme17에 채팅·로비 검사). (2) 창을 처음 열 때 깜빡임 = 웹 글꼴 조각(unicode-range)을 그 순간 받아서 → `modules/dream-theme/fontwarm.js`: 켜고 4초 + 쉬는 틈에 화면·MST 글에 쓰인 한글·기호를 모아 `document.fonts.load`로 미리 받음(한 번 약 630KB), 서랍 화살표 그림·아이콘 글꼴도. 첫 열기 때 글꼴 요청 10 → 0. (3) **스트리밍 렉**: 새 `tests/speed1.cjs`(S22U·CPU 4배, 사용자 설정 vs MST 끔, 시작·240개 채팅 열기·스크롤·150단어 스트리밍·확장 서랍)로 재 보니 스트리밍 53초(끔 8초). 원인 = 드림 테마의 `#chat:has(> .welcomePanel)`(lobby.css), `.mes:has(#curEditTextarea)`(chat.css) → 글자 하나 들어올 때마다 채팅 전체(약 3900개)를 다시 계산. 클래스로 바꿈: lobby.js가 `html.mst-lb-welcome`, chat.js가 편집 중인 .mes에 `mst-dc-editing`. 한 번 바꿀 때 다시 계산하는 요소 3893 → 4, 스트리밍 53 → 9.7초. '긴 채팅 가볍게'까지 켜면 6.1초(150단어×33ms 기다림만 5초라 거의 걸림 없음; 끔 7.2초). (4) breeze 'CSS 규칙 가볍게 바꾸기'를 옮겨 봤다가(css-light) 재 보니 오히려 느려져서(긴 작업 349 → 1945ms) 지움. QuickActions 무거운 규칙 1개는 그대로 둠(잰 차이 없음). (5) NAI 그림 그리는 동안 세로창 사진 옆으로 흰 아치가 삐져나오던 것: '그리는 중…' 표시가 사진의 `::before`를 위어드코어 이중 테두리와 같이 써서, 글자는 사라지고 흰 바탕+translateX(-50%)만 남음 → 사진 아래 따로 `.mst-side-busytag`.
- 0.1.65: 사용자 "세는 칸 넣고 메인으로도". MST 설정 → 문제 해결에 **"무거운 CSS 규칙 세기"** 버튼(`ui/css-check.js`, 누를 때만 import, 한 번 훑고 아무것도 안 바꿈): 선택자 첫 부분이 body/html/:root + :has(…)인 규칙(@import·@media·@supports·@layer·중첩까지), breeze가 이미 바꿔 둔 것(첫 부분 body + :where(.class)/breeze-pad), 가벼운 :has, 못 읽은 시트, 어디서 왔나(확장 폴더·사용자 CSS·실리태번 파일·style id), 예 5개. 실리태번 본체(style.css)에도 원래 1개 있음(`body:has(.drawer-content.maximized) #top-settings-holder…`) → 결과는 본체 것과 테마·확장 것을 나눠 말함. 잰 것: 시험 채팅(짧음)에서 S22U·CPU 4배로 화면 600번 바꾸기 = 본체 규칙 있음 1.5~1.8초 / 뺌 1.6~1.8초 / +20개 1.6초 → 재는 오차 안, 큰 차이 없음(긴 채팅·복잡한 :has에서는 다를 수 있음). 사용자 숫자를 보고 breeze '가볍게 바꾸기'를 옮길지 정함. `tests/csscount1.cjs`.
  - 사용자 폰 결과 (2026-12-18, breeze 켠 채): 무거운 0 / breeze가 바꾼 1(확장 ST-QuickActions) / 가벼운 :has 375 / 못 읽은 시트 7(다른 주소, 글꼴 등). 본체 규칙이 0으로 나온 건 breeze 서버가 style.css를 보낼 때 이미 바꿔서(표시가 안 남아 '바꾼 것'으로도 안 잡힘) → breeze를 지우면 본체 1 + QuickActions 1 = 2개. 잰 값으로는 차이가 작아서 '가볍게 바꾸기'는 안 옮기고 breeze를 지우자고 권함(지운 뒤 렉·발열이 늘면 알려 달라고 함). breeze 서버 플러그인 폴더 = `SillyTavern/plugins/breeze-server`.
- 0.1.61: **바이바이 6 = 새 모듈 `wi-phone` "월드북 폰 화면"** (편의, 폰·태블릿, CSS만). 바이바이는 Vue로 목록을 다시 그리고 칸을 옮기지만, 여기선 아무것도 옮기지 않고 중간 상자들을 `display: contents`로 하고 머리줄을 grid로: 1줄 ▾·켜기·제목·상태, 2줄 위치·깊이·순서·확률(작은 글씨 이름표) + ⇄⧉🗑. 깊이 칸은 실리태번이 숨길 때(@D 아닐 때) 자리도 안 차지. 닫힌 항목 머리 138px → 98px(S22). 연 항목은 글씨·칸 높이만 줄이고 '전역 설정 사용' 넷은 두 칸씩. 체크박스 줄을 grid로 바꿔 봤다가 엉켜서 뺌. 보이는 것만 그리기는 기존 `worldinfo-lite`가 맡음. **→ 바이바이 옮기기 끝: 바이바이 지워도 됨** (柏宝库 탭은 원래 아무것도 안 함). 새 시험 bai3.
- 0.1.60: (1) **로비에서도 세로창** (사용자 요청): lobby.css의 '로비엔 세로창 없음' 규칙을 없애고, 말할 캐릭터가 없으면 세로창이 **내 페르소나**를 보여 줌(side.js `persona()`: 실리태번 페르소나 목록의 `.avatar-container.selected[data-avatar-id]` → PERSONA_CHANGED로 받은 값 → default_persona. 목록이 늦게 그려져서 못 찾으면 1.5초마다 8번 다시 봄). 사진 `User Avatars/<파일>`, 이름 name1, `.mst-side-me`일 때 바꾸기·캐릭터 바로가기 숨김, 로비 구석(카오모지·말풍선)은 세로창이 열리면 104px 오른쪽으로. (2) **시험 폰을 사용자 폰으로** (사용자 요청 "내 핸드폰 환경으로 계속 체크"): `tests/device.cjs`의 `S22U`(갤럭시 S22 울트라 FHD+ — 화면 384×823, 앱 창 384×790, DPR 2.8125, 안드로이드 웹뷰 UA) + `phoneCpu(page, 4)`(CPU 4배 느리게). Pixel 7을 쓰던 시험 37개를 모두 S22U로 바꿈. (3) 그 좁은 폭에서 찾은 것: 마지막 답의 시간 글씨가 스와이프 ‹ 와 2px 겹침 → deco.css 최대 폭 100%-122px. 다음 사용자 답 기다림: 세로창 탭 '유령 터치'(손을 뗄 때 열리면서 뒤이은 click이 열린 세로창의 '캐릭터' 바로가기를 눌러 캐릭터 서랍이 열림 — 재현됨, 고칠 방법 설명함), 처음 켤 때 수영장이 끝에 0.7초 번쩍(플러그인 전까지 시작 수영장 끄기 제안). 사용자 첫 화면의 흰 카드+그림은 MST 것이 아님(사용자 CSS나 다른 것으로 보임, 물어봄).
- 0.1.59: **바이바이 1~5** (사용자 승인한 순서). (1) `chat-files-lite` 새 옵션 fastList: 빈 검색 /api/chats/search 답을 캐릭터별로 localStorage(`mst-chat-files-lite`, 최근 6명, 40만 자까지)에 두고, 다음에 열 때 그것부터 돌려줌. 실리태번 요청은 그대로 나가고, 답이 다르면 빈 검색칸에 input 이벤트를 쏴서 실리태번이 다시 그리게 함(그 두 번째 요청은 받아 둔 답으로, 새 요청 없음). 처음 여는 캐릭터는 예전처럼 기다림(바이바이의 '이름만 먼저'는 날짜가 없어 순서가 엉켜서 안 함). (2) `request-diet` 새 옵션 translateIdle: 기본 번역 확장의 MESSAGE_UPDATED 리스너(소스에 shouldTranslateFunction)를 ctx.wrap으로 감싸, auto_mode가 none이고 그 메시지에 번역이 없으면 건너뜀(1.19는 시스템 메시지에서 헛저장). (3) `mobile-input` 새 옵션 resizeCalm: jQuery `$._data(window,'events').resize`에서 실리태번 power-user 리사이즈 핸들러(movingUIState·setHotswapsDebounced)를 찾아 handler를 ctx.wrap — 폭이 그대로면(키보드) 건너뜀. AutoComplete의 isActive 막기는 1.19에 이미 있어서 안 함. (4) 새 모듈 `preset-collapse` "프리셋 화면 접기": #range_block_openai, #openai_settings 첫 div, `> div.range-block.m-t-1`을 "프리셋 설정" inline-drawer(실리태번 자기 접기 손잡이)로 옮김, 자리는 주석 표시로 기억해 끌 때 되돌림, SillyTavern-Layout의 #te-preset-wrapper가 있으면 안 함. (5) 새 모듈 `css-editor` "사용자 CSS 편집기": #customCSS 요소 하나에 value 속성을 덮어 글은 메모리에(칸은 비어서 테마 바꿀 때 배치 계산이 없음), 실리태번은 그대로 val()로 읽고 씀. 칸이 처음 보일 때(IntersectionObserver — 감싼 div들이 display: contents라 칸 자체를 봐야 함) `vendor/codemirror.js`(CodeMirror 6 + lang-css, esbuild로 묶음 420KB, MIT, vendor/LICENSE)를 불러 편집기로 바꿈. 편집기에서 나올 때 input을 쏴서 실리태번이 저장·적용(옵션으로 0.7초 멈출 때마다). 불러오기 실패하면 원래 칸으로. 남은 것: (6) 월드북 새 화면. 새 시험 bai1, bai2.
- 0.1.58: **PO 남은 6개 → 새 모듈 `light-ui` "가벼운 화면"** (속도, 폰·태블릿, 기본 꺼짐). 스위치 6개: effects(흐림·그림자·글자빛 — `html:not(.mst-dream)`로 드림 테마 꾸밈은 안 건드림, 움직임 0.12s), settings(실리태번 자기 #fast_ui_mode·#blur_strength 칸을 바꾸고 이벤트를 쏴서 실리태번이 처리. 원래 값은 모듈 data.saved에 두고 끌 때 되돌림. PO의 reduced_motion은 뺌 — 드림 테마의 '가끔' 움직임까지 죽여서), scroll(overscroll contain), layout(시작 높이를 `--mst-stable-h`로 재 두고 폭이 바뀔 때만 다시 잼, 배경·#sheld·서랍 높이에 씀, 드림 테마는 자기 kbStable이 있어 배경·#sheld는 비켜감), touch(manipulation·탭 회색 없앰·당겨 새로고침 막음), render(터치 기기에서 말풍선·버튼 0.01s). 새 시험 light1. **사용자: 이걸 켜고 PO를 지우면 됨.**
- 0.1.57: (1) 입력창 왼쪽 ⌃ = **ST 재단사 스크립트**의 `#stt-qr-toggle`(실리태번 #qr--bar를 펼침 — 테마가 #qr--bar를 숨겨서 아무 일도 없었음). 사용자: 재단사로 켜고 끌 수 있으니 작동하게, MST 퀵리플 판이 열리게 → qr.js가 document 캡처 단계에서 그 버튼 클릭을 받아 판을 열고 닫음(재단사 자기 처리는 막음, 테마 끄면 원래대로). **사용자: 퀵리플 디자인은 나중에 싹 고칠 것.** (2) 닫힌 세로창 탭: 보이는 폭 22px 그대로, `::after`로 48px 폭·위아래 16px 더 큰 터치 칸, touch-action manipulation, 손가락을 뗄 때(pointerup, 12px 안 움직임)도 열림 — 웹뷰에서 가장자리 탭이 click을 못 받을 때가 있어서. (3) 창 열 때 깜빡임: 창·서랍 사진 띠 그림이 처음 열 때 받아져서 늦게 뜨는 것으로 보고 테마가 켜질 때 한가할 때 미리 받아 decode(index.js PRELOAD). 앱의 '서랍 움직임(부드럽게)'과 부딪히는지는 사용자 확인 필요(앱 설정에서 native로 바꿔 보기). 새 시험 theme17 통과.
- 0.1.45: **그라데이션 → 효과로** (사용자: "싹 다 진행", memo 창은 "뮤트한 보랏빛 섞기"). 말풍선 홀로그램 테두리 → 라벤더 선 하나 + 분홍·청록 유령선이 벌어졌다 겹쳤다(::before border + drop-shadow 애니메이션 mst-wc-double), 말풍선 3개 중 하나씩 가끔 글리치(살짝 밀리고 기울어짐), 이름(말풍선·세로창) = 뮤트 보라 한 색 + 그레인 + 겹쳐 보임 + 가끔 가로로 잘리는 글리치(clip-path), 인용 막대 = 라벤더 한 색 + 유령선 + 가끔 떨림, memo 창 = 뮤트 보라 섞은 회색, 세로창 그림 링 = 흰 선 + 유령선, 세로창 그림·배경 아치 = 물속처럼 일렁임(SVG feTurbulence+feDisplacementMap 필터 #mst-wc-wave, index.js가 body에 #mst-wc-defs로 넣음; 움직임 끄면 #mst-wc-wave-still로 멈춘 물결), 이상한 문구 = 초점이 나갔다 돌아옴(blur 숨쉬기), 채팅 위 덮개 #mst-wc-over(#sheld 안, z 30, 버튼 아래): 움직이는 TV 정전기, 가끔 굴러 내려가는 밝은 띠(트래킹), 가장자리 흰 안개. 남은 linear-gradient는 뷰파인더 꺾쇠·주사선 같은 한 색 선뿐. 시험: theme13, theme1~12, smoke 모두 통과.
- 0.1.44: 사용자 사진 지적 3개 — (1) 세로창 바로가기 버튼엔 갈라짐 효과 빼기(아래 ↻·다이얼·→·입력판은 그대로), (2) 꺼내기에 **마법봉** 넣기: 누르면 마법봉(확장 메뉴) 목록 창이 뜨고 누르면 그 항목 실행(side.js openWand, tools.js collectTools의 wand 묶음), (3) memo.txt 창을 사용자 참고 사진(옛날 회색 창)처럼 **뮤트하게, 그라데이션 없이**: 평평한 회베이지 제목줄(inset box-shadow로 띠·선), 진한 테두리, 안쪽 종이 칸, VT323 진한 글자. **사용자 방향 (중요): "웬만하면 그라데이션 넣지 말고 효과로 — 글리치, 지지직, 뿌옇게, 물결 일렁임, 왜곡, 겹쳐 보이기, 흐릿하게 등 다양하게"** → 다음 단계 계획을 물어봄.
- 0.1.43: 위어드코어 꾸밈 2단계 (사용자: "다음 꾸밈 단계 진행") — deco.css 6·7: 세로창 그림 = 캠코더 뷰파인더(아치 안쪽 홀로그램 링 ::before, 모서리 꺾쇠 8개 + 깜빡이는 분홍 ● REC + 옅은 주사선 ::after, 그림은 살짝 바래고 청록·분홍 1.5px 갈라짐), 세로창 이름 = 노이즈 홀로그램 글자, 바로가기 버튼·↻ 다이얼 →·입력판 = 반투명 + 테두리 청록/분홍 테이프 갈라짐 + 흰 빛, 아이콘도 갈라짐, 보내기 누르면 반짝 빛. 다이얼 글자에 VT323은 한글이 없어 뺌. 시험: theme13 통과, theme1~12 통과, smoke는 연달아 돌리면 설정 저장 3개가 실패하고 혼자 돌리면 통과(예전과 같은 부하 탓). CSS 배경 위치는 `9px bottom 9px`처럼 쓰면 통째로 무효 → `left 9px bottom 9px`. 다음 꾸밈 단계: 구분선·빈 곳, 창들(프리셋·퀵리플·도구판·반달·실리태번 서랍) 머리·모서리.
- 0.1.42: **위어드코어 꾸미기 확정·기본 켬** (사용자: "좋아 확정하고 꾸밈 기본으로 켜자"). 옵션 키를 `deco` → `weirdDeco`로 바꿈(0.1.41에서 기본 꺼짐이 사용자 설정에 이미 저장됐을 수 있어서, 새 키라야 기본 켬이 닿음). 시간 글 안 잘리게(VT323 14px, 마지막 캐릭터 말풍선만 스와이프 자리 비움). 말풍선 뒤 흐림(backdrop blur)은 빼고 반투명만(style.css가 스크롤 성능 때문에 끔 — 승인받은 견본도 흐림 없이 그린 것). 빛 번짐 text-shadow에 !important (실리태번 "글자 그림자 없음" body.noShadows가 모든 text-shadow를 !important로 지움). theme13을 새 꾸밈 기준으로 다시 씀.
- 0.1.41: 드림코어 꾸미기 1단계(말풍선·글 속) — `modules/dream-theme/deco.css`(새): 말풍선 테두리 초록·분홍 색수차, 캐릭터 말풍선 오른쪽 위 스티커(구름·거울 조각·반짝이가 nth-child(3n)로 돌아감, ::after), 이름 = 티켓 이름표(양끝 반원 홈 mask), "대사"(q) 분홍 형광펜, *생각*(em) 뿌연 유리(줄마다 clone), 인용 = 왼쪽 물결선, 코드블록 = 꿈 일지(하늘 모눈 + 분홍 테이프 pre::before, hljs 색을 파스텔로). 옵션 `deco`(말풍선·글 꾸미기, 기본 켬, 끄면 html.mst-dream-nodeco). 도구판 ≡ 메뉴 확장 버튼 고침: `$(el).trigger('click')` → `el.click()` (jQuery는 `<a>`에 진짜 click을 안 보내서 확장 장바구니처럼 addEventListener로 단 확장이 안 열렸음). **사용자 반응: "별로다, 드림코어랑 어울리게! 저건 그냥 파스텔 톤이고 아무런 효과도 없잖니, 필요하면 외부자료 끌어다가 써"** → deco 옵션 기본 꺼짐(시험판), 새로 짬. 새 계획(사용자에게 물어봄): 사용자 로딩 시안 속 사진 조각(무지개 테두리 구름 3·수영장 물결·아치+풀밭+거울·분홍 집·반짝이 길·덤불, scratchpad/design/assets/에 뽑아 둠)을 스티커·배경으로, 말풍선 = 뿌연 유리(backdrop blur)+홀로그램 테두리+물결 빛, 이름 홀로그램 글자, 대사 빛 번짐, 반짝임, 캠코더 날짜 글씨, 과다노출·비네트·VHS 번짐. 견본 화면 한 장을 먼저 그림으로 보여 주고 승인 받은 뒤 적용. 예전 계획: 꾸미기는 차근차근 — 다음 3 구분선·빈 곳, 4 세로창 떠다니는 거울 조각·물결 빛, 5 입력창 무지개 선·보내기 반짝이, 6 창 머리 구름 띠·별 스티커.
- 0.1.40: Interpres 번역 아이콘을 테마에 맞는 가는 선 그림(말풍선 두 개, A·가, 22px, 테마 글자색)으로 — 사용자: 무료판 A文 아이콘이 "너무 구리다, 테마랑 안 어울려".
- 0.1.39: 입력창 두 줄(위 글 칸, 아래 아이콘 줄)이 기본, 옵션으로 한 줄. ST 재단사 스크립트가 입력창 줄 수를 정하면 그쪽을 따름. Interpres 입력창 번역 아이콘 깨짐(⊠) 고침.
- 0.1.38: 세로창 달 "프리셋" = 실리태번 AI 응답(세부 값) 서랍(반달 ☰ 프리셋은 그대로 MST 프리셋 창), 꺼내기 바로가기에 로어북·서식·연결·세부 값, 고치기 버튼 줄·입력칸 아이콘 테마 모양(버튼이 말풍선 밖으로 안 나가게), 로비 6단계 1부(카오모지·말풍선·나).
- 0.1.37: NAI 그림 프롬 끝말을 'solo, cowboy shot'으로 되돌림(사용자가 좋다고 함).
- 0.1.36: 사용자 폰 사진으로 고침 — 세로창 탭 두 개 같은 높이(↻ 줄 바로 위), NAI 그림을 틀 모양(576×1728, Opus 무료 범위)으로, 그림 위치 맞추기(끌기+확대), 프리셋 창 스크롤, 실리태번 서랍 ✕ 닫기.
- 0.1.35: 테마 5단계 3부 — 실리태번 자체 창(위 막대 서랍 8개, 캐릭터 패널·편집, 실리태번 확인·입력 팝업)을 테마 모양으로(st.css).
- 0.1.34: 테마 5단계 2부 — 나머지 MST 창 8개(연결 프로필 목록, 요술봉 서랍, 문단 재생성, 답 정보 창, 들어간 월드인포, 월드인포 찾아 바꾸기, 고치기 아래 취소·확인, MST 설정)도 테마 모양으로.
- 0.1.33: 테마 5단계 1부 — MST 큰 창 4개(캐릭터 목록, 채팅 파일, 층 관리기, 프리셋 폴더 목록·자세히 보기)를 테마 모양으로(windows.css). 테마 끄면 원래 모양.
- 0.1.32: 테마 4단계 — 퀵리플 판(입력칸 아래, 세트 탭, 번호 2칸, 📁 폴더 = /qr-contextadd, 폴더 만들기·고치기·풀기), 프리셋 판(프리셋 목록 + 모델·온도, 함께 보낼 것 = 프롬프트 스위치 전부, 로어북·서식·연결·세부 값), 꺼내기(세로창 바로가기 최대 5개, 도구판 항목까지). 실리태번 퀵리플 줄은 테마 켜면 숨김.
- 0.1.30: 테마 아래 줄 → 버튼 — 입력칸에 글이 있거나 마지막이 내 글이면 보내기, 봇 답이 마지막이고 입력칸이 비었을 때만 이어 쓰기.
- 0.1.29: 고치기 편하게 — 번역 원문 보기 스크립트(Tap-Original)와 세 번 탭 같이 되게, breeze 취소·확인 줄 숨겨서 한 줄만.
- 0.1.28: 테마 2-3판 — 세로창 NAI 그림. 답이 올 때마다 자동(끌 수 있음) + 바꾸기 창 "지금 그리기". 씬북+ 설정은 읽기만(그림체·인물 외형·분석 연결 프로필), 그림은 실리태번 /imagine quiet=true(NovelAI, 832×1216), 그림 주소는 그 답(스와이프별)에 저장.
- 0.1.27: 테마 2-2판 — 왼쪽 세로창(아치 틀 그림·이름·바꾸기·바로가기 4개·꺼내기 자리·‹ 닫기·닫힌 탭, 열고 닫음 기억). 그림 = 답의 {{img::…}} 표정 태그가 있으면 표정 에셋, 없으면 바꾸기로 고른 카드 사진/갤러리 그림·움짤·영상.
- 0.1.26: 2-1판 고침 — ↻는 실리태번 재생성(마지막 답을 지우고 새로), 옵션 "말풍선 아래 스와이프 표시"(끄면 ‹ 1/2 › 숨김).
- 0.1.25: 테마 2-1판 — 채팅 화면: 말풍선(시안 모양, 아래 줄에 시간·‹ 1/2 ›), 아래 줄 ↻(새 스와이프)·다이얼(지금은 실리태번 ≡ 메뉴)·→(이어 쓰기), 흰 알약 입력 칸 + 둥근 ↑, 말풍선을 누르면 ⋯ → 메뉴, 그룹 채팅 작은 얼굴, 화면 높이 고정 + 키보드 위로 입력칸만 올리기(옵션).
- 0.1.24: 테마 1단계 — 공통 색 이름표(`ui/tokens.css`, `--mst-*`), 드림코어 테마 모듈(폰만, 처음 꺼짐): 실리태번 테마 색을 파스텔로, Gowun Dodum, 하늘 복도 배경(CSS로 그림), 기본 창 모양, 폰 터치 다듬기.
- 0.1.23: 층 관리기 3부 — 고치기 탭 찾아 바꾸기(정규식·/패턴/플래그)·규칙 저장·켜 둔 규칙 한 번에(柏 replaceRules 가져오기), 여러 개 고르기(문단 체크 + 요구 → 각 문단 메모에 더함), 직접 고치기(문단마다 글 상자, 버리기·층에 저장).
- 0.1.22: 층 관리기 2부 — 고치기 탭 표시 모드(문단 메모·전체 요구·빠른 문구·문맥 턴·월드인포/캐릭터/유저 체크), AI 보내기, 결과 화면(문단 카드 버리기·넣기·연필로 손보기·다시 생성·n개 넣기), 층 글 바꾸기 + 한 번 되돌리기.
- 0.1.21: 층 관리기 1부 — 창(폰 아래 판·PC 창), 요술봉 메뉴·떠 있는 버튼, 목록 탭(거르기·찾기·스크린샷·숨기기·그 층부터 끝까지 지우기), 설정 탭(기본 연결·턴 수·빠른 문구·내 추가 지시). 고치기 탭은 보기만.
- 0.1.20: 편의 4차 둘째 — 월드인포 찾아 바꾸기 모듈(월드인포 창 목록 위 접히는 줄, 세기·모두 바꾸기·되돌리기).
- 0.1.19: 편의 4차 첫째 — 문단 재생성 모듈(마지막 답에서 고른 문단만 다시 써서 새 스와이프로).
- 0.1.18: 캐릭터 목록 창에 디스크립션 보기 창 — 대화를 바꾸지 않고 다른 캐릭터 카드 글(디스크립션·성격 요약·시나리오·첫 메시지·예시 대화·캐릭터 노트·크리에이터 노트)을 보고 고침.
- 0.1.17: 캐릭터 목록 창 2부 — 정보 화면(ⓘ), 창 안 카드·그룹 편집(실리태번 편집 칸을 빌려 옴, 채팅 중이면 버튼 → 편집부터), 태그 메뉴(🏷, 붙이기·떼기·새 태그), 고르기(즐겨찾기·태그·복제·삭제), 폴더 관리(이름·색·종류·지우기·끌어서 차례·새 폴더·태그를 폴더로 쓰기).
- 0.1.16: 편의 3차 다섯째 모듈 char-shelf(캐릭터 목록 창) 1부 — 맨 위 캐릭터 버튼 → 떠 있는 창, 선반·목록·격자, 초성 찾기, 정렬 6가지, 즐겨찾기만·그룹만·폴더만·태그(켜기/빼기) 거르기, 태그 폴더(실리태번 '태그를 폴더로 쓰기'), 즐겨찾기 별, + 메뉴(실리태번 원래 버튼), 카드 버튼 = 실리태번 서랍. 기본 꺼짐.
- 0.1.15: 편의 3차 넷째 모듈 wand-drawer(요술봉 앱 서랍) — 요술봉 목록 대신 아이콘 서랍 창, 폴더로 묶기, 끌어서 순서, 이름·그림·색 바꾸기, 숨기기, 고정, 늘 떠 있는 줄(dock), 모양·색·투명·흐림·크기, breeze 순서·폴더·이름·아이콘 가져오기. 기본 꺼짐.
- 0.1.14: 편의 3차 셋째 모듈 chat-files(채팅 파일 창 정리) — 줄마다 언제·메시지 수·며칠 동안·지금 표시, ∨ 열지 않고 처음·끝 두 마디, 정렬, 여러 개 내보내기(zip)·지우기, 보관함(지운 채팅·메시지 빠지기 전 채팅, 7일, 되돌리기), breeze 보관함 가져오기. 기본 꺼짐.
- 0.1.13: 프리셋 폴더 2부 — 자세히 보기 창(detail.js, 열 때만 불러옴): 폴더 만들기·이름·위 폴더·색·메모·지우기, 프리셋 줄 펼쳐 이름 바꾸기·폴더 옮기기·메모(쓰는 대로 저장)·즐겨찾기·쓰기·휴지통, 끌어 옮기기(마우스는 조금 움직이면, 폰은 0.4초 꾹), 여러 개 고르기(폴더로·즐겨찾기·이름 정리 미리보기·휴지통), 휴지통(7일, 되살리기·아주 지우기), 같은 내용 찾기, 지난 버전 한 번에 고르기, 폴더 밖 프리셋 이름별 폴더 만들기. 프리셋 칸 옆 폴더 버튼, 목록 머리 버튼. 자료·바꾸기는 model.js로 나눔.
- 0.1.12: 편의 3차 둘째 모듈 preset-folders(프리셋 폴더) 1부 — 목록 창(내 폴더·이름별, 즐겨찾기, 초성 찾기, 지난 버전 접기, 폴더 색·아이콘, 입력창 버튼). 자세히 보기 창(폴더 만들기·옮기기·이름 바꾸기·휴지통·메모)은 2부. 기본 꺼짐.
- 0.1.11: 편의 3차 첫 모듈 connection-list(연결 프로필 목록) + 공용 목록 창 `ui/select-popup.js` + 모듈 저장 자료 `ctx.data()`. 기본 꺼짐.
- 0.1.10: 프리셋 스탬프에 Interpres 번역 모델 기록, 실리태번 토큰 수 설정이 꺼져 있어도 패널에서 토큰 수 셈. 답 정보 기능을 진짜 생성으로 모두 점검(`tests/conv4.cjs`).
- 0.1.9: 사용자 확인 결과 고침. 답 끝나면 새 메시지 보기가 두 번째 답부터 안 되던 것, 고치는 칸 아래 버튼이 두 줄로 보이던 것, 긴 채팅 가볍게가 크롬·안드로이드에서 화면 위치를 두 번 보정하던 것.
- 0.1.8: 편의 모듈 2차 2개 (preset-stamp 프리셋 스탬프, wi-fired 들어간 월드인포) + 설정 화면 새 옵션 종류 `checks`(여러 칸 체크). 모두 기본 꺼짐.
- 0.1.7: 편의 모듈 1차 2개 (edit-helper 고치기 돕기, reply-focus 답 끝나면 새 답 첫 줄로). 모두 기본 꺼짐.
- 0.1.6: 설정 화면 "같은 일을 하는 기능" 안내 문구를 원래 확장 화면에 실제로 나오는 이름으로 고침 (사용자가 "PO: 네트워크 요청 합치기"를 못 찾음 → 실제 이름은 "🌐 네트워크 최적화"). 확장 이름은 안 바꿈.
- 0.1.5: 줄인 판이던 기능 채움 (최근 채팅 목록 먼저 띄우기, 프롬프트 빠른 켜고 끄기·나중에 그리기·끌기 선·폰 꾹 눌러 끌기, 월드인포 자동완성). 실리태번 내부 파일 사용 시작 (`core/internal.js`).
- 0.1.4: 최적화 3차 5개 (chat-files-lite, recent-direct, prompt-list-lite, regex-lite, worldinfo-lite). **이로써 B 목록 13개 모두 첫 판 완성** (일부는 줄인 판, 아래 참고).
- 0.1.3: 최적화 2차 4개 (bg-shrink, mobile-input, chat-guard, request-diet). 모두 기본 꺼짐.
- 0.1.2 (처음엔 0.2.0으로 올렸다가 사용자 요청으로 0.1.2로 바꿈): 최적화 모듈 1차 4개 (long-chat, frame-pause, lazy-media, search-ime). 모두 기본 꺼짐.

### 사용자 환경 (알게 된 것)
- 폰: 안드로이드로 보임(상태 표시줄·네이버 키보드 화면). 폰에서는 **웹뷰 앱**으로 실리태번을 씀. 너비 384px.
- PC와 아이패드도 씀.
- 설치: 확장 설치 창에 `https://github.com/iy-0320/MyStTheme` + 브랜치 `claude/laughing-ramanujan-z6fhp8` 로 "나에게만 설치" (2026-12-16). 아직 `main`에는 안 합침.
- 확장 목록에 보이던 다른 확장: Slow Plot, 미트볼, breeze 1.9.1, 확장 UI 한국어 번역, 태번 헬퍼(주점 도우미), Gemini 비용 계산기 v3.5.1, Prompt Panel, 빠른 답장(Quick Reply), 채팅 번역(실리태번 기본, 쓰는지는 모름 — 사용자는 번역은 아래 2종을 쓴다고 함), LLM Translator custom_V5, 정규식, 바이바이 보물상자(柏宝箱), 鸡尾酒+(cocktail-plus), Performance Optimizer, Interpres Custom.
  - 실리태번 화면 언어는 한국어로 씀.

### 한 일
- 2026-12-16: 참고 확장 4개 분석, 통합 모듈 목록 확정 (아래 "통합 모듈 목록").
- 2026-12-16: 1단계 뼈대 — 로더, 설정, 기기 감지, 세이프 모드, 오류 기록, 가로채기 장부, 공용 DOM 감시, 설정 화면, 시험용 모듈 `device-badge`, 자동 점검 `tests/smoke.cjs`.
  로컬 실리태번 1.19.1 staging에서 PC / iPhone 13 / iPad Pro 11 / 아이패드(Mac UA) 네 가지로 점검 통과.
- 2026-12-16: 사용자 폰(실물)에 설치. 설정 화면 뜸, **기기 감지 맞음("폰 · 너비 384px")**, 모듈 상태 "켜짐". 그런데 기기 표시가 안 보임 → 원인: 실리태번의 `html` transform + 높이 0 (4번 칸). 0.1.1에서 고침.
  - 표시를 `<html>`에 붙이고 핵심 속성은 inline `!important`로 (다른 테마 CSS가 숨기지 못하게).
  - 켠 뒤 1.5초에 표시 위치·크기·가려짐을 오류 기록에 남김 (`[device-badge] badge ...` 줄). 안 보이면 WARN.
  - `tests/smoke.cjs`에 "네 위치 모두 화면 안" 점검 추가.
- 2026-12-16: **0.1.1 사용자 폰(실물, 안드로이드 웹뷰 앱)에서 확인 완료** — 왼쪽 아래에 "MST · 폰 · 384px" 잘 보임. 확장 창이 열린 상태에서도 위에 뜸.

- 2026-12-16: 화면 방향은 사용자가 구상 중 → 그동안 **최적화 모듈(B)부터** 만들기로 (사용자 요청).
- 2026-12-16 (0.1.2): 최적화 1차 4개. 설정 화면 모듈 칸에 "같은 일을 하는 기능 (켜기 전에 꺼 주세요)" 목록(`replaces`)도 보이게 함.
  - `long-chat` (B-1): 먼 메시지 `content-visibility:auto` + 잰 높이를 `contain-intrinsic-size`로. 가까운 것·마지막 N개·편집 중은 그대로. 긴 메시지 접기 + 펼치기/접기 버튼(가장 새 메시지는 안 접음). 실리태번 "불러올 메시지 수"(`power_user.chat_truncation`)를 N개로 줄이고 끌 때 원래 값으로 돌려놓음.
  - `frame-pause` (B-2): 화면 밖 상태창(iframe)의 CSS 애니메이션을 멈추고 영상·소리 일시정지, 돌아오면 다시 재생. 같은 출처 iframe만 가능.
  - `lazy-media` (B-3): 캐릭터·페르소나·그룹 목록 틀(template)의 img와 메시지 안 img에 `loading=lazy`, `decoding=async`. 원래 있던 값은 안 건드림.
  - `search-ime` (B-12): 캐릭터 검색창에서 한글·일본어 조합 중에는 검색을 안 돌리고, 조합이 끝나면 한 번만.
  - 자동 점검 `tests/speed.cjs` 추가 (300개 메시지 채팅을 만들어서 PC·아이폰·아이패드로 확인). 전부 통과. smoke도 통과.

- 2026-12-16: 사용자가 0.1.2를 받아서 겹치는 기능을 원래 확장에서 끄고 MST 모듈로 바꿈 ("다 했어"). **자잘한 디자인·UI가 걸린다고 함 → 나중에 고치기로 하고 다음 진행** (어디가 걸리는지는 아직 안 들음. 2단계 테마 때 물어볼 것).
- 2026-12-16 (0.1.3): 최적화 2차 4개.
  - `bg-shrink` (B-4): `#bg1`의 배경 그림이 화면(긴 변 × 픽셀 비율, 최대 2배)보다 1.5배 넘게 크면 캔버스로 줄인 사본(WebP, 안 되면 JPEG, 투명하면 PNG)을 blob 주소로 보여 줌. 원래 값은 끌 때·실리태번이 배경을 바꿀 때 돌려놓음. gif/webp/apng/영상은 그대로.
  - `mobile-input` (B-5, 기본 태블릿·폰만): ① 실리태번이 스스로 초점을 주는 칸(`#send_textarea`, `#select_chat_search`, `.edit_textarea`)에 사람이 그 칸을 누르지 않았는데 초점이 오면 바로 뺌. 글쇠(하드웨어 키보드)를 쓴 뒤거나 보내기·계속 버튼 뒤면 그대로 둠. ② 연필을 누른 뒤 1.5초 동안 그 메시지 첫머리를 제자리에 둠(채팅을 만지면 그만둠).
  - `chat-guard` (B-8): 보던 채팅의 메시지 목록(얕은 사본)을 이벤트마다 들고 있다가, **같은 채팅** 다시 읽기 요청(`/api/chats/get`, `/api/chats/group/get`)이 실패(끊김·오류 응답·JSON 아님·목록 아님)하면 사본을 답으로 줌. 빈 목록([])은 실리태번 그대로.
  - `request-diet` (B-13): ① 같은 출처 파일 GET(/api/ 제외)이 동시에 두 번이면 하나로. 캐시는 안 함. ② 밖(공인 주소)에서 접속하면 채팅 저장(32KB 이상)을 gzip으로. 서버(body-parser)가 알아서 풂. 거절(400/415)하면 압축 없이 다시 보내고 새로고침 전까지 끔. "집 안에서도 압축" 옵션(기본 꺼짐).
  - `chat-guard`와 `request-diet`가 둘 다 `window.fetch`를 감쌈 → 우리끼리 겹치는 건 괜찮아서 가로채기 장부 알림을 WARN → INFO로 낮춤.
  - 자동 점검 `tests/speed2.cjs` 추가. smoke, speed, speed2 모두 통과.

- 2026-12-16 (0.1.4): 최적화 3차 5개.
  - `chat-files-lite` (B-6): 채팅 파일 관리 창 줄(`#select_chat_div > .select_chat_block_wrapper`)에 content-visibility. 창이 닫히면(`#shadow_select_chat_popup` display none) 목록 비움 — 실리태번이 열 때마다 다시 채움.
  - `recent-direct` (B-7): 홈 화면 최근 채팅을 누르는 순간(window capture) 그 캐릭터의 `chat`(마지막 채팅)을 누른 채팅으로 적어 둠 → 채팅 한 번만 불러옴(시험: 2번 → 1번). 그룹은 그대로. 요약본 캐릭터(`shallow`)면 `getOneCharacter`로 먼저 받고 다시 누름. 답 생성 중이면 손 안 댐.
    - **"최근 채팅 목록 먼저 띄우기"(적어 둔 목록 바로 보여 주기)는 안 넣음**: 달라졌을 때 홈 화면을 다시 그리려면 실리태번 내부 함수(`openWelcomeScreen`)를 import 해야 함(breeze가 그렇게 함). 우리 규칙상 안 함. 2단계에서 홈 화면을 테마가 직접 그리게 되면 그때 넣을 것.
  - `prompt-list-lite` (B-9): 프롬프트 줄에 content-visibility (끄는 중·초점 있는 줄은 제외). **줄인 판**: 빠른 조작(켜고 끌 때 목록 전체 다시 그리지 않기), 끌기 개선, 폰 줄 전체 끌기, 화면 접기는 안 넣음 — `promptManager`가 getContext에 없어서 내부 import 없이는 못 함. 화면 접기는 테마(2단계) 일로.
  - `regex-lite` (B-10): 정규식 줄의 켜기/끄기 아이콘 누름을 window capture로 가로채서 우리가 `disabled`를 바꾸고 실리태번과 같은 길로 저장(전역: `extensionSettings.regex` + saveSettingsDebounced, 캐릭터: `writeExtensionField(characterId,'regex_scripts')`, 프리셋: `getPresetManager().writePresetExtensionField`). 그 줄 체크박스만 고침. 정규식 칸이 화면에서 사라지면(0.5초마다, 미룬 게 있을 때만 확인) `reloadCurrentChat` 한 번. 시험: 3번 누름 → 다시 읽기 3번 → 0번, 닫을 때 1번. 편집·지우기·옮기기·한꺼번에는 실리태번 그대로.
  - `worldinfo-lite` (B-11): 월드인포 항목에 content-visibility (초점 있는 항목·select2 열린 항목 제외). **줄인 판**: 굴릴 때 자동완성 닫기 처리 바꾸기, 무거운 칸 늦게 만들기는 내부 함수 필요해서 안 넣음.
  - 자동 점검 `tests/speed3.cjs` 추가. 모든 점검(speed/2/3)이 시작할 때 모듈을 전부 끄고 시작하게 고침.

- 2026-12-16 (0.1.5): 사용자가 줄인 판 기능도 다 넣자고 함 → 넣음.
  - `core/internal.js`: `internal('scripts/openai.js')`처럼 실리태번 파일을 불러옴. 주소는 확장 폴더에서 네 칸 위(`/scripts/...`)라 실리태번이 쓰는 것과 같은 모듈(같은 URL이어야 같은 객체). 실패하면 알아보기 쉬운 오류로 모듈만 멈춤.
  - `recent-direct` 옵션 `fastList`(기본 켬)·`direct`(기본 켬): 홈 화면이 `/api/chats/recent`를 물으면 지난 목록(localStorage `mst:recent-chats:<요청 본문>`, 하나만 보관)을 바로 주고 뒤에서 진짜를 받아 다르면 저장 + `welcome-screen.js`의 `openWelcomeScreen({force:true})`로 다시 그림(그 다시 그리기의 요청엔 방금 받은 걸 줘서 요청은 한 번). 홈 화면일 때만.
  - `prompt-list-lite` (이제 JS도 있음, 옵션 5개 모두 기본 켬): `openai.js`의 `promptManager`를 씀.
    - lazyRender: `render`, `renderDebounced`를 감쌈. 목록이 든 `.drawer-content`(왼쪽 `#left-nav-panel`)가 `openDrawer`/`pinnedOpen`이 아니면 "다시 그려야 함"만 적고, 패널이 열리면(class 감시) 한 번 그림.
    - lazyDrag: `makeDraggable`을 감싸서 목록을 처음 누를 때(document capture mousedown/touchstart) 붙임. 같은 목록에 이미 sortable이 있으면 다시 안 붙임.
    - quickToggle: 켜기/끄기 아이콘을 window capture로 가로채서 `getPromptOrderEntry(...).enabled` 바꾸고 그 줄 class·아이콘만 고침 → `saveServiceSettings` → 1.2초 뒤 `render()` 한 번(토큰 수 갱신).
    - dragLine: sortable `placeholder: 'mst-pm-drop'` + CSS로 3px 선.
    - rowDrag(터치 기기, 실리태번이 손잡이로만 끌게 해 둔 곳=폰): 줄을 0.45초 누르고 있으면 그 줄 `.drag-handle`에 가짜 mousedown → touchmove마다 mousemove(스크롤 막음) → touchend에 mouseup. 0.45초 전에 10px 넘게 움직이면 그냥 스크롤. 끝난 뒤 손을 떼는 게 탭이 되지 않게 touchend preventDefault (안 그러면 프롬프트 보기 창이 열림). sortable `delay`는 그동안만 0.
  - `worldinfo-lite` 옵션 `autocompleteScroll`(기본 켬): `$._data(#WorldInfo,'events').scroll`에서 내용에 autocomplete·automationId·close가 든 실리태번 처리기를 찾아 `off` 하고, 초점 있는 칸 하나만 닫는 처리기를 붙임. 끄면 원래 것 다시 붙임. 못 찾으면 아무것도 안 함.
  - 설정 화면: `internal: true` 모듈에 "실리태번 안쪽 파일을 직접 써요. 업데이트 뒤 오류가 나면 이 모듈을 꺼 주세요." 줄.
  - 자동 점검 `tests/speed4.cjs` 추가 (API를 잠깐 Chat Completion으로 바꿨다가 되돌림). 전부 통과. smoke/speed/2/3도 통과.
- **0.1.7 편의 1차** (category `convenience`, 기본 꺼짐):
  - `edit-helper` (CSS 있음). 옵션:
    - `tapEdit` '3'/'2'/'0' (세 번/두 번 눌러 고치기/끔, 기본 3): document bubble click으로 `#chat .mes .mes_text` 누름을 셈(0.45초 안, 30px 안). 버튼·링크·입력칸·고치는 칸 위 누름은 안 셈. N번째에 글 선택 지우고 `.mes_edit` 누름.
    - `bottomButtons`: `#curEditTextarea` 뒤에 `.mst-eh-buttons`(확인/취소) 붙임 → 실리태번 `.mes_edit_done`/`.mes_edit_cancel`을 누름. 연필/↑키 뒤 rAF로 40프레임까지 고치는 칸을 찾음.
    - `deleteThenEdit`: `#dialogue_del_mes_ok` 누른 뒤 MESSAGE_DELETED 전(저장 중, 실리태번이 `is_delete_mode`라 연필을 무시하는 동안) 누른 연필을 막고 기억 → MESSAGE_DELETED 뒤 다시 누르고 화면 위치를 되돌림. 8초 넘으면 잊음.
    - `commitBeforeSend`: 고치는 칸이 열린 채 보내기·다시 생성·이어 쓰기·대신 쓰기를 누르면(window capture) 먼저 `.mes_edit_done` → 칸이 닫히면(3초까지) 누른 것을 다시 실행. Enter 보내기(`shouldSendOnEnter`, Shift 없음)도 같음. 못 닫히면 실행 안 하고 알림.
  - `reply-focus` 옵션 `position` middle/top: GENERATION_STARTED(dryRun·quiet 빼고) 때 채팅이 맨 아래 근처(60px)면 준비 → 사용자가 휠·터치로 움직이면 취소 → GENERATION_ENDED 때 새 답이 화면에 다 안 들어오면 답 첫 줄을 채팅 높이 45%(가운데) 또는 12px(위)에 둠. 0.7초 동안 실리태번이 맨 아래로 다시 내리면 또 맞춤. GENERATION_STOPPED는 취소.
  - 자동 점검 `tests/conv1.cjs` (PC·폰, 채팅 `mst-edittest`를 새로 만들어 씀). 전부 통과. smoke·speed도 통과.
- **0.1.8 편의 2차** (기본 꺼짐, 내부 파일 안 씀: 전부 getContext):
  - 설정 옵션 새 종류 `checks`: `{ key, type: 'checks', label, default: [값...], choices }` → 값은 고른 값 목록(choices 순서). `core/settings.js` sanitize, `ui/panel.js` 그리기·저장, `ui/panel.css`.
  - `preset-stamp` (CSS 있음). 옵션 nameToast(AI 이름 누르면 알림, 켬), chip(토글 바뀌면 이름 줄 "토글 n개 바뀜", 켬), toast/panel(checks, 13칸. 기본값은 사용자 breeze 설정 그대로: 알림=모델·연결 프로필·프리셋·템플릿·토글·번역 모델 / 패널=연결 프로필·엔드포인트·프리셋·템플릿·걸린 시간·토큰 수·추론 세기·추론 시간·토글·번역 모델).
    - **기록 형식은 breeze와 같게 둠** (사용자가 breeze로 받은 옛 답도 보이게): `extra.preset_stamp` {model, api, preset, profile?, endpoint?, context?, instruct?, sysprompt?, reasoning?, toggles_key?, at, via}, 토글 목록은 `chat_metadata.preset_stamp_toggles[열쇠]` = [[identifier, 이름, 1|0]] 한 번만, 번역 `extra.preset_stamp_translation`. 열쇠 만드는 방법(해시)은 우리 것(`m...`), breeze 것(`t...`)도 그대로 읽음.
    - GENERATION_STARTED(dryRun·quiet·impersonate 빼고)에 도장 → MESSAGE_RECEIVED에 그 메시지와 지금 스와이프 extra에 씀. continue는 첫 도장 유지. MESSAGE_RECEIVED 없이 끝나면 1.5초 뒤 마지막 AI 답의 gen_started가 이번 생성 뒤면 찍음. 채팅을 연 3초 뒤 안 쓰는 토글 목록 지움.
    - 모델: openai는 `getChatCompletionModel()`, textgen은 `onlineStatus`. 토글은 `chatCompletionSettings.prompt_order`에서 character_id 100001(실리태번 global 순서) 것. 엔드포인트는 커스텀 주소의 호스트만.
    - 번역 모델: `EXTENSION_LLM_TRANSLATE_DONE` 신호. 공개판 LLM Translator는 신호에 모델을 안 실어서 `extensionSettings['llm-translator-custom']`의 llm_model(custom이면 custom_model)·llm_provider를 읽음. 번역문(extra.display_text)이 있을 때만 보임.
    - 보이기: 메시지 "…" 버튼 줄에 도장 버튼(#message_template에도 넣어 새 메시지에 따라옴) → 위에서 띄우는 패널(바뀐 토글 먼저, "새로 켬/끔/프리셋에서 빠짐" 표시). 패널 끌어 옮기기·크기 바꾸기는 아직 없음.
  - `wi-fired` (CSS 있음): WORLD_INFO_ACTIVATED 목록을 그 생성의 답에 `extra.mst_wi` [{w, u, c, t}]로 씀(breeze `extra.breeze_wi`도 읽음). 이름 줄 "월드인포 n" → 책별 목록(파랑=항상, 초록=키워드) → 누르면 월드인포 창 열고 `#world_editor_select`를 그 책으로, `.world_entry[uid]`를 찾아 펼치고 잠깐 테두리. 그 쪽에 없으면 알림.
    - breeze에 있던 "예전 답은 남은 프롬프트 기록에서 찾기"와 "늦게 붙는 답" 처리는 안 넣음.
  - 자동 점검 `tests/conv2.cjs` (PC·폰, 채팅 `mst-stamptest`, 월드인포 `MST Test Book` 만듦, API를 잠깐 Chat Completion으로). 전부 통과. smoke·conv1·speed4도 통과.
- **0.1.9 고친 것** (사용자 폰 확인: 세 번 눌러 고치기·지운 뒤 바로 고치기·보내기 전 넣기는 됨, 답 끝나면 첫 줄로는 안 됨, 버튼 두 줄):
  - `reply-focus`: 예전엔 GENERATION_STARTED 때 채팅이 맨 아래일 때만 준비했음 → 첫 답 뒤 화면이 그 답 가운데에 있으니 **두 번째 답부터 늘 안 됨**. 이제 답마다 준비하고, 받는 동안 채팅을 만지면(wheel·touchstart·touchmove·pointerdown·스크롤 키) 취소. 끝난 뒤(GENERATION_ENDED + rAF + 60ms, 그리고 MESSAGE_RECEIVED·CHARACTER_MESSAGE_RENDERED 때 한 번 더) 맞추고 **3초 동안** 첫 줄이 24px 넘게 밀리면 다시 맞춤(다른 확장이 맨 아래로 내려도). 만지면 바로 놓음.
  - `edit-helper` 아래 버튼: 고치는 칸 옆(같은 부모)에 다른 확장 요소가 있으면 안 붙이고, 1.5초 안에 생기면 뗌. `position: sticky; bottom: 0`(긴 칸을 고칠 때 화면 아래에 붙어 따라옴), 순서 "취소, 확인". 사용자 화면의 다른 줄(동그란 "취소/확인")은 breeze 기본 동작(`lib/edit_bottom_buttons.js`, breeze 확장이 켜져 있으면 설정과 상관없이 붙음)으로 보았으나 사용자는 MST 것이라고 함 → 다음 확인 때 한 줄인지 볼 것.
  - `long-chat`: 접힌 메시지 높이만큼 직접 scrollTop을 빼던 보정을 **스크롤 고정(overflow-anchor)이 없는 브라우저(사파리)에서만** 함. 크롬·안드로이드는 브라우저가 이미 보정해서 두 번 빠짐(메시지를 보낼 때 scrollTop이 6141 → 97로 튐을 봄).
  - 가짜 AI 서버 `tests/fake-ai.cjs`(OpenAI 호환, 스트리밍)와 진짜 생성 점검 `tests/conv3.cjs`(PC·폰: 스트리밍/비스트리밍, 늦게 맨 아래로 내리는 다른 확장 흉내, 받는 동안 스크롤, 버튼 줄) 추가. 전부 통과. smoke·speed·conv1·conv2도 통과.
- **0.1.10** (사용자가 "체크 항목을 네 환경에서 다 해 줘" + 번역기는 Interpres로):
  - 사용자 번역기는 **Interpres Custom (ST-Interpres-Codeblocks)**. 번역 끝 신호가 없음 → `preset-stamp`가 #chat 변화를 공유 관찰자로 보다가 메시지의 `extra.interpres_codeblocks_src`(번역한 원문 해시)가 **열려 있는 동안 바뀌면** 새 번역으로 보고, 그때 Interpres 설정(`extensionSettings.interpres_codeblocks.apiMode`: current=지금 모델·연결 프로필 / profile=그 프로필의 model·api·name / custom=customApi.model / proxy=reverseProxy.model·provider)을 읽어 `extra.preset_stamp_translation`에 적음. 처음 본 해시는 기억만 함(옛 번역에 지금 설정을 잘못 적지 않게). Interpres는 새 답을 스스로 번역함(autoIn).
  - 토큰 수: 실리태번은 "메시지 토큰 수" 설정이 켜져 있을 때만 `extra.token_count`를 저장 → 없으면 패널을 열 때 `getTokenCountAsync`로 세서 보여 줌(메시지 객체별 캐시, 글이 바뀌면 다시 셈).
  - 사용자가 말한 "모델 아이콘 표시를 켜야 보인다"는 실리태번 자체 모델 아이콘. 스탬프는 아이콘 설정과 상관없이 연결 설정에서 모델을 읽음.
  - `tests/conv4.cjs`: 가짜 AI를 custom 연결로 붙여 진짜로 답 받기 → 스탬프(모델·연결·엔드포인트·프리셋), 이름 누르면 알림, "…" → 도장 → 패널(화면 안), 토글 하나 바꾸면 "토글 1개 바뀜", 스와이프별 도장·표시, 월드인포 표시·목록·편집 창 열기 (PC·폰). interpres 단계: Interpres를 켜고 번역 → 번역 모델 기록·알림. breeze 단계: breeze를 켜고 답 받기(breeze가 도장·breeze_wi 기록) → breeze 끄고 MST로 보임. 전부 통과.
  - 시험 실리태번 third-party에 `breeze`, `ST-Interpres-Codeblocks` 심볼릭 링크를 둠(평소엔 disabledExtensions로 꺼 둠, conv4가 단계마다 켰다 끔). `tests/fake-ai.cjs`는 번역 요청(번역/translat 글이 있는 비스트리밍)이면 한국어로, 원문 길이만큼 답함(Interpres가 언어·길이를 검사함).
- **0.1.11** (편의 3차 창 정리 시작. 순서: 연결 프로필 목록 → 프리셋 폴더 → 채팅 파일 창 정리 → 요술봉 앱 서랍 → 캐릭터 목록 창. 사용자: "캡처 필요한 거 생기면 그때 그때 말해줘"):
  - `connection-list`: `#connection_profiles`를 누르면(마우스는 mousedown, 손가락은 움직이지 않은 touchend에서 막음) 기본 선택 창 대신 목록. 줄을 누르면 select 값을 바꾸고 change를 보냄(불러오기는 실리태번이 함). "편집": 손잡이로 끌어 순서(포인터 이벤트, `touch-action: none`), 구분선 넣기·이름·지우기, 프로필 이름 바꾸기·복사(원본 바로 아래)·지우기(확인 창). 프로필을 고칠 때 `extensionSettings.connectionManager`를 바꾸고 select의 option도 직접 고친 뒤 CONNECTION_PROFILE_UPDATED/CREATED/DELETED를 보냄(실리태번의 다시 그리기 함수는 내부라 안 씀). 입력창 옆 버튼(`#rightSendForm` 맨 앞, 아이콘 옵션 8개).
  - 저장: 모듈 기록의 `data` = `{ order: [{p:id}|{s:id,label}], imported }`. 목록에 없는 프로필은 이름순으로 끝에. **breeze 자료는 처음 한 번만 복사**(`extensionSettings.breeze.options.connection_list`의 order·quick→button·icon). breeze 쪽은 읽기만.
  - `ui/select-popup.js`: 목록 창 공용(프리셋 폴더도 쓸 것). 위 기준으로 놓고 실제 위치를 재서 보정(html transform), 아래 자리가 모자라면 위로. 안에서 누른 것은 위로 안 보냄(실리태번 서랍이 닫히지 않게). 바깥 누르기·Esc로 닫힘, 실리태번 대화창(이름 입력·확인)이 떠 있는 동안은 안 닫힘.
  - `ctx.data()` / `ctx.saveData()`: 모듈이 목록·순서 같은 자료를 자기 설정 기록 안(`modules[id].data`)에 둠. 설정 내보내기·가져오기에 같이 따라감.
  - `tests/conv5.cjs` (PC·폰): breeze 자료 가져오기, 순서, 화면 안, 고르기, 프로필 칸에서 열기·서랍 유지, 편집(이름·복사·구분선·끌기·지우기), 바깥 누르기, 버튼 옵션, 모듈 끄기. 전부 통과. smoke 통과.
  - breeze의 버튼 자리 옵션(`quick_place.cp.place`: 입력창 줄/떠 있는 버튼/띠)은 아직 "입력창 줄"만 함. 사용자가 다른 자리를 썼으면 추가.
- **0.1.12** (사용자가 breeze 프리셋 폴더 설정 캡처를 줌: 지난 버전 접기·폴더 아이콘·폴더 색 켬, 버튼 자리 "입력창 버튼", 입력창 프리셋 버튼 켬, 아이콘 조절 막대 fa-sliders. "체크는 나중에 한번에"):
  - breeze 프리셋 폴더가 약 2500줄이라 **두 부분으로 나눔**. 1부(이번) = 목록 창. 2부(다음) = "자세히 보기" 창(폴더 만들기·이름·색·메모·지우기, 프리셋 끌어 옮기기, 프리셋 이름 바꾸기·휴지통·여러 개 이름 정리). 2부 전까지 폴더 정리는 breeze에서 만든 것을 가져와 보기만 함(즐겨찾기 별은 목록에서 바로 됨).
  - `modules/preset-folders/logic.js`: 화면 없는 계산(새로 씀). 이름별 폴더(낱말 1~4개 묶음 중 다른 이름과 가장 많이 겹치는 것, 혼자 남으면 60% 넘게 포함하는 폴더로, 폴더 이름은 모두에 있는 가장 긴 묶음·한 글자 종류), 버전 견주기(6.9 > 6.82), 계열 열쇠(숫자·v·(2)·이모지 뗌), 지난 버전 접기(지난 것 3개 이상일 때만, 지금 프리셋은 안 접음), 폴더 나무, 자동 색(14색, 이웃과 다르게, 한 번 붙이면 기억; 기억된 색은 팔레트 밖 색도 그대로 = breeze 색 유지), 이름 앞 이모지 색(캔버스), 초성·치는 중 글자 찾기. **breeze와 같은 자료 모양**이라 처음 켤 때 `extensionSettings.breeze.options.preset_folders`를 통째로 복사(읽기만). 이름별 보기 열쇠도 같은 규칙으로 만들어서 breeze에서 이름별 보기에 손댄 것(nameFixed 등)이 맞게 붙음.
  - `index.js`: `#settings_preset_openai`(옵션 글 = 프리셋 이름)을 누르면 목록. 고르면 jQuery로 val + change(실리태번이 불러옴). 머리: 내 폴더/이름별, 모두 접기, 두 단. 찾기 칸. 입력창 버튼(`#rightSendForm` 맨 앞, 전개지시 `.dm-compact--button`이 있으면 그 왼쪽)에서 열면 짧은 목록(찾기 + 줄, 한 단). 지금 프리셋까지 가는 폴더는 이번에만 열어 보여 줌. 연 폴더는 저장. 새 프리셋은 같은 계열이 가장 많은 내 폴더 맨 앞에 자동으로(breeze와 같음). 프리셋 목록이 바뀌면(옵션 변화 관찰) 다시 그림.
  - `tests/conv6.cjs` (PC·폰): 시험 프리셋 10개 저장(끝에 지움), breeze 자료 복사, 폴더·즐겨찾기·폴더 밖, 화면 안, 지금 표시, 이모지 색, 지난 버전 접기·펼치기, 하위 폴더, 연 폴더 기억, 고르기, 초성 찾기+폴더 이름 힌트, 별, 이름별 보기, 두 단, 바깥 누르기, 입력창 버튼 짧은 목록, 끄기. 전부 통과. smoke·conv5도 통과.

- **0.1.13** (사용자: "응 2부 진행하자~"):
  - `model.js`: 자료(D, save, onChange 알림)와 모든 바꾸기(폴더 만들기·옮기기·지우기, 프리셋 옮기기, 즐겨찾기, 메모)를 index.js에서 떼어 냄. 목록 창과 자세히 보기 창이 같은 것을 씀.
  - **프리셋 파일은 내부 파일 없이 다룸**: `getContext().getPresetManager('openai').getPresetList()`가 살아 있는 `{presets, preset_names, settings}`를 줌. 이름 바꾸기 = `/api/presets/save`(새 이름) → `PRESET_RENAMED_BEFORE` → `/api/presets/delete`(옛 이름) → preset_names·옵션 글·`preset_settings_openai`·연결 프로필의 preset 고치기 → 폴더·즐겨찾기·메모 이름도 옮김 → `PRESET_RENAMED`. `manager.savePreset`은 그 프리셋을 골라 버려서(쓰던 바뀐 설정이 날아감) 안 씀.
  - **휴지통** = 지우기 전에 `/api/files/upload`로 `user/files/mst-preset-trash-<id>.json`({name, at, preset}) 사본 → 지우기 → `d.trash`에 {id,name,at,path}. 되살리기는 사본을 읽어 save + 옵션 추가. 7일 지나면 목록을 열 때 사본 파일까지 지움. 지금 쓰는 프리셋은 휴지통으로 못 보냄.
  - `detail.js`: PC = 왼쪽 폴더 + 오른쪽 프리셋, 위 막대로 옮기고 오른쪽 아래로 크기 바꿈(화면 폭 200px 단위마다 따로 기억). 폰(700px 아래) = 아래에서 올라오는 판, 위 손잡이로 높이, 위쪽 옆으로 미는 줄에 전체·즐겨찾기·폴더 펼치기·**모든 폴더**·폴더 밖(꾹 눌러 끈 프리셋을 그 위에 놓을 수 있게). 창 안 누름은 위로 안 보냄(서랍 안 닫힘). 글 쓰는 중·끄는 중에는 다시 그리지 않음.
  - `tests/conv7.cjs` (PC·폰): 버튼으로 열기·화면 안·서랍 유지, 새 폴더·이름·색·메모, 찾기, 메뉴로 옮기기, 메모 자동 저장, 이름 바꾸기(서버 파일까지·메모·폴더 따라감), 끌어 옮기기(PC 마우스, 폰 CDP 터치 꾹), 별, 휴지통·되살리기(서버 파일까지)·아주 지우기(사본 파일까지), 이름 정리 미리보기·바꾸기·즐겨찾기 따라감, 같은 내용 찾기, 닫기, 목록 머리 버튼, 끄기. 전부 통과. conv6·conv5·smoke도 통과.

- **0.1.14** (사용자가 breeze 채팅 파일 창 정리 설정 캡처를 줌: 보관 기간 7일, 보관할 것 "내가 지운 것도", 채팅 날아감 방지 끔(MST chat-guard가 같은 일), breeze 보관함 24묶음(같은 채팅 "덮어쓰기 전" 하루 24개). 사용자 결정: **같은 채팅의 덮어쓰기 전 사본은 10분에 한 번만**):
  - `modules/chat-files/archive.js`: 보관함 자료(모듈 data.trash = 사본 하나에 한 줄 {id, at, until, scope, file, count, why, path, from?}), 사본 = `/api/files/upload`로 `user/files/mst-chat-trash-<id>.json`({scope, file, chat} = breeze와 같은 꼴), 되돌리기(캐릭터 /api/chats/save force, 그룹 /api/chats/group/save + group.chats에 넣고 /api/groups/edit, 같은 이름이면 " (되돌림)"), 비우기(파일까지), 날짜 지난 것 지우기, **breeze 보관함 목록 한 번 가져오기**(`extensionSettings.breeze.options.chat_file_list.trash`의 묶음 → 한 줄씩, 파일은 그 자리 `user/files/<store>`, breeze 쪽은 읽기만).
  - `index.js`: `ctx.wrap(window,'fetch')`로
    - `/api/chats/search` 답을 옆에서 읽어 파일마다 {count, last, size} (답은 그대로).
    - `/api/chats/get` 답으로 이 탭이 아는 메시지(보낸 시각+누가 = id, 같은 시각 여럿은 개수로) 기억. 켤 때 열려 있는 채팅은 `ctx.chat`으로.
    - 저장(`/api/chats/save`, `group/save`, 몸통이 gzip이면 풀어서 읽음) 전에: 메시지 수가 10개 이상에서 절반 이하로 줄면 'lost', "내가 지운 것도"면 수가 줄거나 마지막이 아닌 메시지가 빠지면 'shrink' → 서버에 있던 채팅을 사본으로(같은 채팅 10분에 한 번, `SHRINK_GAP`). **스와이프는 마지막 메시지 시각만 바뀌어서 빼고 봄.** 사본이 실패해도 저장은 보냄(막으면 더 잃을 수 있음).
    - 지우기(`/api/chats/delete`, `group/delete`) 전에 "내가 지운 것도"면 사본. **사본이 실패하면 지우기를 보내지 않고 500을 돌려줌**(실리태번은 지우기 실패로 받음).
    - 창: 실리태번 줄의 정보·버튼은 CSS로 숨기고 우리 줄(언제·수·며칠 동안·지금)과 ∨ 버튼. 펼친 곳의 내보내기·글로 내보내기·지우기는 **숨긴 실리태번 버튼을 대신 누름**(실리태번 흐름 그대로, 지우기는 실리태번 확인창 + 우리 보관). 미리 보기 글 = 번역문(extra.display_text) 먼저, `getContext().messageFormatting`(화면 표시 정규식 포함)을 거친 글자.
    - 정렬은 우리가 줄을 옮김(최근 대화순은 실리태번 순서 그대로). 여러 개 고르기: 줄 누름을 문서 캡처 단계에서 막아 고르기로. 내보내기 = `/api/chats/export` jsonl을 JSZip(`/lib/jszip.min.js`)으로 묶음. 지우기 = 우리 확인창 한 번 → 지금 채팅이 아닌 것은 직접 지우기 요청(보관은 fetch 감싸기가 함), 지금 채팅은 실리태번 지우기 버튼을 `fromSlashCommand`로 눌러서 다른 채팅으로 넘어가게.
    - 보관함 보기는 목록 자리를 바꿈(목록은 CSS로 숨김). 목록 다시 받기 = 검색 칸에 input 이벤트(실리태번 리스너).
  - 채팅 파일 창 가볍게(chat-files-lite)와 같이 켜도 됨 (그쪽은 content-visibility와 닫을 때 비우기만).
  - `tests/conv8.cjs` (PC·폰): breeze 보관함 가져오기, 줄 정보·지금 표시, 미리 보기(처음 둘·끝 둘·사이 수, 창 안 닫힘, 며칠 동안), 정렬 두 가지, 고르기(채팅 안 열림), zip(내용에 두 채팅), 여러 개 지우기 → 보관, 보관함 보기·되돌리기·비우기(파일까지)·breeze 것 되돌리기, 메시지 지우고 저장 → 사본 하나·10분 안엔 더 없음·더하기는 사본 없음, 줄 지우기 버튼 → 보관, 업로드 실패 → 지우기 안 됨, 끄기. 전부 통과. smoke 통과.

- **0.1.15** (사용자가 breeze 요술봉 앱 서랍 캡처 7장을 줌: 3칸, 색 아이콘·테마 색, 투명 0·흐림 0, 크기 가운데, 숨긴 것 0, 늘 떠 있는 줄 끔, 창 색 흰색):
  - `modules/wand-drawer/menu.js`: `#extensionsMenu` 줄 읽기(key = breeze와 같은 순서의 속성으로 → 가져온 key가 맞음), 누르기 = 원래 줄을 click. 옆 메뉴를 여는 확장(그림 생성 등)이 자리를 잡도록 두 프레임 동안 숨긴 목록을 우리 아이콘 밑에 둠(html.mst-wd-probe + --mst-wd-px/py).
  - `model.js`: 모듈 data(order, hidden, folders, names, icons, place, tints, dock, look…) 고치기·저장(300ms), 폴더 만들기·넣기·빼기, 자체 색(황금각, oklch), **breeze `extensionSettings.breeze.options.wand_window` 한 번 가져오기**(c4→여러 색, c3→테마 색, 읽기만).
  - `index.js`: 창(위 줄: 고정·늘 떠 있는 줄·손잡이·편집), 폴더 줄, 아이콘 칸, 크기 바꾸기 모서리, 자리 저장(폭 구간별·폰), 요술봉 버튼은 window capture click으로 가로챔(실리태번 jQuery 핸들러 막음), 바깥 누르면 닫힘(고정이면 안 닫힘), Escape, dock(손잡이로 옮김). edit.js는 편집할 때만 불러옴.
  - `edit.js`: 편집 판(모양·크기·숨긴 것·더 보기), 고른 아이콘 고치기(이름, 그림 36개, 색 12개, dock에 두기), 끌기(마우스 8px, 터치 250ms 꾹 → touchmove preventDefault), 가운데 놓으면 폴더, 폴더 줄에 놓으면 빼기, 가장자리면 순서.
  - `tests/conv9.cjs` (PC·폰): 줄 읽기, 목록 숨김, 화면 안, breeze 순서·이름·숨김·폴더 가져오기, 누르기·폴더 안 누르기, 고정, 바깥 닫기, 편집·여러 색·크기·숨기기·되살리기·이름·그림, dock, 끌어서 순서·폴더(마우스, CDP 터치), Escape, 끄기 → 실리태번 목록 다시 열림. 전부 통과. smoke 통과.
  - 고른 탭·버튼 글이 안 보이던 것 고침(아래 4번 칸).

- **0.1.16** (사용자가 breeze 캐릭터 목록 창 캡처 8장을 줌: 선반(즐겨찾기 얼굴 줄·최근에 이야기한·대화가 많은), 목록(별·태그·정보 버튼), 격자, 고르기(즐겨찾기·태그·복제·페르소나·삭제), + 메뉴 4개, 폴더 관리(태그 8, 끌어서 차례, '태그로만', '태그를 폴더로 쓰기' 꺼짐), 정보 버튼 → 창 안 카드 편집):
  - **1부만** 만듦. 2부 = 정보 화면, 창 안 카드·그룹 편집(채팅을 연 채 캐릭터 버튼 → 지금 캐릭터 편집부터), 폴더 관리, 고르기(여러 개 일), 줄·카드의 태그 버튼.
  - `modules/char-shelf/data.js`: 캐릭터·그룹을 한 꼴로(entries), 태그·폴더(`powerUserSettings.bogus_folders`, folder_type OPEN·CLOSED, 닫힌 폴더 구성원은 폴더 안에서만), 정렬, 거르기, 선반 줄(최근·대화 많은·한동안 안 본·아직 이야기 안 한, 줄마다 12), 열기(캐릭터 = `selectCharacterById`, 그룹 = 숨긴 `.group_select`를 눌러 실리태번 문서 처리기 `openGroupById`로), 즐겨찾기(캐릭터 `/api/characters/merge-attributes` = 실리태번 여러 개 고르기와 같은 요청, 그룹 `/api/groups/edit`), 실리태번 목록 다시 그리기 = `#character_search_bar`에 input 신호. breeze `options.character_shelf`(layout, place) 한 번 가져오기.
  - `view.js`(HTML), `index.js`(창·자리·누름), `style.css`. 찾기 함수는 `core/search.js`로 옮겨 프리셋 폴더와 같이 씀(logic.js는 다시 내보냄).
  - 캐릭터 버튼은 `isTrusted`인 누름만 가로챔 → 실리태번·다른 확장이 스크립트로 누르면 원래 서랍. 실리태번 서랍이 열려 있으면 버튼은 그 서랍을 닫음.
  - + 메뉴: 파일로·주소로 가져오기는 기다리지 않고 바로 원래 버튼을 누름(사파리는 사용자 누름 안에서만 파일 창이 열림). 새 캐릭터·새 그룹은 서랍을 연 뒤 누름.
  - `tests/conv10.cjs` (PC·폰): 시험 캐릭터 3·그룹 1·태그 2를 만들고 지움. breeze 보기 가져오기, 버튼 → 창(서랍 안 열림), 화면 안, 선반, 별 → 서버 저장, 목록·정렬 둘·초성 찾기(입력칸 포커스 유지)·거르기 셋·태그 켜기/빼기, 닫힌 폴더·폴더 열기·뒤로, 캐릭터·그룹 열기, 지금 채팅 표시, + 메뉴 → 새 캐릭터 칸, 서랍 닫기, 카드 버튼, 스크립트 누름 → 서랍, Escape, 바깥 누르기, 자리 기억(PC), 끄기. 전부 통과. conv6·smoke 통과.

- **0.1.39** (입력창 두 줄 + 재단사 호환, 2026-12-18):
  - 사용자 요청: 재단사(ST Tailor, Tavern Helper 스크립트 — 사용자가 json으로 줌, 공개 저장소 아님)는 입력창을 두 줄(위 채팅 칸, 아래 아이콘 줄)로 보여 주는데 우리 테마는 한 줄만 → **우리 입력창도 두 줄, 재단사와 호환(바꾸고 싶으면 바꾸게)**. 사용자 답: 글 칸은 위.
  - 재단사 동작(코드는 안 가져옴): #nonQRFormItems 안의 진짜 버튼·입력칸을 옮기지 않고 inline 스타일로 order·폭만 바꿈. 줄 수 설정 = 테마 그대로 / 한 줄 / 두 줄(위·아래), 적용하면 #nonQRFormItems에 `data-stt-input-layout` = `theme` / `single` / `double-top` / `double-bottom`.
  - 우리: chat.css만. `html.mst-dream:not(.mst-dream-in1) #nonQRFormItems:not([data-stt-input-layout="single"]):not([data-stt-input-layout^="double"])` 일 때 flex-wrap, #send_textarea order -1 + 폭 100%, #rightSendForm margin-left auto, 판 둥글기 24px. 재단사가 한 줄·두 줄을 정하면 선택자가 안 맞아서 물러남, "테마 그대로"거나 꺼져 있으면 우리 두 줄. 옵션 inputRows(두 줄 기본 / 한 줄) → html.mst-dream-in1.
  - ⊠ 원인: Interpres(#icb_input_translate)가 `fa-graphite fa-thin fa-language`(Font Awesome 유료판)를 씀 → 실리태번엔 무료판만이라 깨짐. 재단사가 켜져 있으면 재단사 아이콘으로 덮여서 멀쩡했음. 테마에서 그 i를 'Font Awesome 6 Free' 900 + \f1ab, 18px로. → 0.1.40에서 우리 가는 선 SVG(::before mask, currentColor, 22px)로 바꿈. 시험 theme12가 mask·22px·글자색을 확인.
  - `tests/theme12.cjs`(새, Pixel 7): 두 줄 모양, 오른쪽 버튼 오른쪽 끝, Interpres 아이콘 글꼴, 한 줄 옵션, 재단사 표시(single)면 물러남·theme이면 두 줄, 긴 글, 테마 끄면 원래대로. 통과. theme2는 입력판 둥글기 기대값 27→24px로. theme1·2·3·5·6·10·11·smoke 통과(smoke는 연달아 돌릴 때 설정 저장 3개가 한 번 실패 → 혼자 다시 돌리니 통과, 부하 탓으로 봄).
- **0.1.38** (사용자 사진 5장, 2026-12-18):
  - 세로창 달 "프리셋" → `openDrawer('ai-config-button')`(실리태번 AI 응답 = 세부 값). 반달 ☰ "프리셋"(dial.js → side.runShortcut('preset') → hooks.preset)은 **그대로 MST 프리셋 창, 아래 네 버튼도 그대로** (사용자: "1, 2번 사진 보면돼 이건 그대로 둬"). 세로창 버튼 누름만 side.js 클릭 처리에서 DRAWER_OF로 갈라짐.
  - 꺼내기 "바로가기" 묶음에 로어북(WI-SP)·서식(advanced-formatting)·연결(sys-settings)·세부 값(ai-config) 추가, 가는 선 SVG 아이콘(book·quill·link·dial). 세로창 버튼은 그 서랍을 엶.
  - 고치기 버튼 줄(.mes_edit_buttons): 흰 30px 동그라미, ✓ 그라데이션, ✕ 분홍 글자. 이름과 한 줄에 안 들어가면 .ch_name을 flex-wrap으로 해서 버튼이 다음 줄로(사용자: "삐져나오는데" → 시험에서 7개가 말풍선 안인지 확인).
  - 입력칸 아이콘(#leftSendForm·#rightSendForm 안, 보내기 빼고): 테마 글자색 #5B6681, 상자·그림자 없음, 그림 아이콘은 회색조로. 사용자 폰의 ⊠ = Interpres 입력창 번역(0.1.39에서 고침).
  - 로비 6단계 1부: `lobby.js`·`lobby.css`(새). 대화가 안 열려 있을 때(html.mst-lobby: characterId 없음·groupId 없음, CHAT_CHANGED) 왼쪽 위 카오모지 ⸜( ◜࿁◝ )⸝(Gaegu 글꼴 — FONT_URL에 더함) + 말풍선 "여기 와 본 적 있지?", 오른쪽 위 "나" 48px 동그라미 = 페르소나 서랍. 실리태번 첫 화면(최근 채팅 등)은 그대로 아래에(#chat padding-top 100px) (사용자: "그대로 둬"). 로비에선 세로창·탭 숨김(보여 줄 캐릭터가 없고 카오모지를 가려서).
  - 나머지 로비(캐릭터 카드·반달 최근 캐릭터·이어서 대화·서재·프리셋)는 사용자가 시안 고친 뒤.
  - `tests/theme11.cjs`(새, Pixel 7) 통과. theme3·6·10은 세로창 달 대신 반달 프리셋으로 창을 열게 고침. theme1~11·smoke 통과(smoke는 버튼 크기 css 바꾸기 전에 돌림).
- **0.1.36** (사용자 폰 사진 4가지, 2026-12-17):
  - 세로창 탭: side.js가 #form_sheld 위치를 재서 #sheld에 `--mst-tab-c`(탭 가운데 높이)를 넣음(ResizeObserver). 닫힌 얼굴 탭(84px)과 열린 ‹(54px)이 같은 가운데, 큰 탭 아래가 ↻ 줄 8px 위. 사용자: "1. 맞아 그렇게 해".
  - NAI 크기: nai.js `pictureSize()` = 세로창 그림 틀 비율(1:1~1:3로 묶음), 변 64배수, 1024×1024 픽셀 이하(Opus 무료). 지금 틀 → 576×1728. 실리태번 sd.steps > 28이고 Anlas 가드가 꺼져 있으면 한 번 알림. 프롬 끝은 'solo, cowboy shot' 그대로(한때 'full body'로 바꿨다가 사용자가 "카우보이 샷이 좋아"라고 해서 되돌림). 사용자: Opus 티어라 Anlas 안 들어야 함, **나중에 아치 틀을 여러 프레임으로 바꿀 수 있게 할 것** → 크기는 틀 비율을 따라가게 해 둠. 길쭉하게 그리는 것 사용자가 좋다고 함.
  - 그림 위치 맞추기(사용자 고름: (가) 끌어서): 바꾸기 창 "지금 그림 위치 맞추기" → 틀 모양 미리보기에서 끌기 + 확대(1~3), 저장 = `data.side.fit[url] = {x,y,z}`(object-position %, scale, transform-origin 같은 점). 그림 주소마다라 NAI 그림에도 됨. 표정 태그 체크 줄은 글을 span 하나로 묶어서 이상하게 끊기던 것 고침.
  - 프리셋 창 스크롤: 시험 폰에선 재현 안 됨. 짐작: 실리태번 프롬프트 목록이 바뀔 때마다 목록을 통째로 다시 그려서 손가락 아래 버튼이 바뀜 → 폰이 스크롤을 멈춤. 고침: 같은 내용이면 안 그림(dataset.h 비교), 손가락이 닿아 있는 동안엔 미뤘다가 뗀 뒤 그림.
  - 서랍 ✕: `modules/dream-theme/drawers.js`(새). 위 막대 서랍들과 왼쪽·오른쪽 패널 맨 위에 sticky ✕(.mst-dx). 누르면 그 서랍의 위 막대 아이콘을 대신 눌러 닫음. 테마 끄면 없어짐.
  - `tests/theme10.cjs`(새, Pixel 7): 위 다섯 가지. 통과. 예전 시험 theme1~9·smoke 다시 돌림 → 전부 통과(theme4는 그림 크기·끝말이 바뀌어서 기대값만 새로 맞춤: 틀 모양·64배수·1024² 이하, 'solo, cowboy shot').
- **0.1.35** (테마 5단계 3부, 2026-12-17):
  - `modules/dream-theme/st.css`(새, style.css에서 windows.css 다음 @import). 전부 `html.mst-dream` 아래.
  - 서랍 8개(연결·AI 응답·서식·로어북·페르소나·배경·확장·사용자 설정)와 왼쪽·오른쪽 패널: 화면 가장자리 8px 띄운 24px 카드(실리태번 폰 규칙이 !important라 left·width·top도 !important), 바탕 --mst-w-bg. 위 막대 숨김(mst-dream-notop)이면 top 8px, 켜져 있으면 실리태번 원래 위치(막대 아래).
  - 1단계 style.css의 서랍 규칙이 뒤에 와서 이겼음 → 그 규칙 바탕을 var(--mst-w-bg), 둥글기 24px로 바꿈.
  - 확장 서랍 머리줄(어두운 그라데이션)·사용자 설정 h4·.standoutHeader → 흰 14px 카드, 그라데이션·filter 없앰. 서랍 안 글 버튼 = 흰 16px 알약, 입력칸 12px 흰색, 체크박스 = 흰 6px(체크되면 #A99BC8, 체크 표시 색은 --SmartThemeCheckboxTickColor로 흰색), 슬라이더 = 연보라 줄 + 흰 손잡이.
  - 캐릭터 목록 줄 18px + 누르면 연보라, 태그 = 알약(태그 색은 사용자가 정한 색 그대로), 실리태번 팝업(dialog.popup) = 24px 카드 + 흐린 뒤 배경, 확인 버튼 = 그라데이션 알약, 취소 = 흰 알약, 입력칸 16px 글씨(아이폰 확대 막기).
  - 채팅 파일 창 머리 줄은 1부에서 이미 테마였음 → 그대로.
  - `tests/theme9.cjs`(새, 폰): 서랍 8개 모양, 위 막대 켬/끔 위치, 캐릭터 패널·편집·확인 팝업·입력 팝업·채팅 파일 창, 테마 끄면 원래 모양. 통과. theme1~8·smoke 통과.
- **0.1.34** (테마 5단계 2부, 2026-12-17):
  - windows.css 아래쪽에 2부 규칙(같은 --mst-w-* 값). 문단 재생성 .mst-pr(--pr-* 이름표를 테마 값으로, 창 26px, 폰 시트는 위만 둥글게), 요술봉 서랍 .mst-wd(창 26px, 앱 아이콘은 제 색 그대로 + 18px 둥근 틀, 탭·세그먼트 알약, 스위치), 연결 프로필 목록 .mst-cl-pop·답 정보 .mst-stamp-panel·들어간 월드인포 .mst-wi-pop(20px 팝업), 줄 14px + 지금 것 연보라, 채팅 안 "월드인포 n"·도장 칩 = 연한 알약, 문단 재생성 버튼 알약 + 주 버튼 그라데이션, 월드인포 찾아 바꾸기 .mst-wr = 흰 18px 카드(서랍 안), 고치기 아래 취소·확인 = 흰 알약 18px + **확인은 그라데이션**, MST 설정 #mst-settings = 모듈마다 흰 18px 카드, 상태·칩 알약.
  - `tests/theme8.cjs`(새, 폰): 시험 채팅(마지막 답에 preset_stamp·mst_wi extra)과 시험 월드인포 책을 만들고 8개를 다 열어서 둥글기·바탕 확인, 확인 버튼 그라데이션, 설정 카드. 연결 프로필 목록 버튼은 옵션(button, 기본 끔)이라 시험이 잠깐 켰다가 되돌림. 통과. theme7·smoke·conv1·conv5 통과.
  - 참고: 요술봉 서랍 창은 테마에서 요술봉 버튼이 숨겨져서 평소엔 안 열림(도구판 마법봉 묶음이 대신함). 그래도 모양은 맞춰 둠.
- **0.1.33** (테마 5단계 1부, 2026-12-17):
  - 사용자 결정: 5단계에 **실리태번 자체 창(AI 응답 서랍, 캐릭터 편집, 확장 서랍, 확인 창 등)도 같이 손봄**. 순서: 1부 = MST 큰 창 4개(이번), 2부 = 나머지 MST 창(연결 프로필 목록, 요술봉 서랍, 문단 재생성, 도장 알림·자세히, 월드인포 찾아 바꾸기, 들어간 월드인포, 고치기 아래 확인·취소 줄, MST 설정 화면), 그다음 실리태번 창.
  - 색은 이미 테마를 따라가고 있었음(드림 테마가 SmartTheme 변수를 바꾸고 모듈 색 이름표 --cs-*, --fm-* 등이 그걸 씀) → 이번엔 **모양**. `modules/dream-theme/windows.css`(style.css에서 @import), 전부 `html.mst-dream` 아래라 테마 끄면 원래대로. 모듈 css 파일은 안 건드림.
  - 공통 값(html.mst-dream에 --mst-w-*): 글 #3A4560 / 부 #5B6681 / 흐림 #7C8399, 창 바탕 #FAF9FC(**불투명** — 반투명이면 열릴 때 뒤 글씨가 비침), 칩 #F2EEF7·고른 칩 #E4DCEE, 고른 줄 rgba(238,228,238,.62), 선 #EEE9F3, 강조 #8C78AE, 입력칸 #F6F3F9, 주 버튼 그라데이션(#CDB8F0→#A9C6F2), 위험 #B0607A, 그림자 0 10px 40px rgba(58,69,96,.14).
  - 창 26px 둥글게(폰 아래 시트 = 층 관리기·프리셋 자세히는 위쪽만), 프리셋 폴더 목록 팝업 22px. 제목 19px 보통 굵기. 머리 아이콘 버튼 동그랗게. 찾기 칸 둥근 알약(#F6F3F9). 칩·탭·세그먼트 = 알약 17px(묶음 띠 바탕 없앰). 버튼 = 흰 알약, 주 버튼 그라데이션. 줄·카드 = 흰 18px, 지금 것/고른 것 연보라. 층 관리기 내 층 = #F5F0FA. 스위치·작은 메뉴·아래 줄도.
  - 모듈 색 이름표를 테마 값으로: .mst-cs(--cs-ink/base/solid/accent/soft/line/dim), .mst-fm(--fm-*).
  - `tests/theme7.cjs`(새, 폰): 네 창 열어서 둥글기·바탕(캐릭터 목록 26, 채팅 파일 26 + 줄 카드 18 흰색, 층 관리기 시트 위만 둥글고 고른 탭 연보라 알약, 프리셋 목록 22 + 지금 줄 연보라, 자세히 26), 테마 끄면 캐릭터 목록이 원래 28·어두운 바탕, 오류 없음. 통과. smoke·theme1·conv8 통과.
- **0.1.32** (테마 4단계, 2026-12-17):
  - 사용자 결정: 추천대로 — 함께 보낼 것 = 프리셋의 프롬프트 전부(스크롤), 꺼내기에 마법봉·설정 항목까지, 실리태번 퀵리플 줄 숨김, 퀵리플 꾹 = 실리태번 편집기. 그리고 사용자 요청: `/qr-contextadd set="QR 정리" label="헬퍼" 헬퍼프롬`처럼 컨텍스트 메뉴로 묶어 쓰는 퀵리플을 **폴더**로 보이게, 누르면 목록, **폴더 만들기** 버튼이 그 명령을 대신 해 줌(이름은 사용자 마음대로).
  - `modules/dream-theme/tools.js`(새): 도구판 항목 목록을 한곳에(≡ 메뉴 줄·요술봉 메뉴·위 막대 서랍). 키는 `st:<id>`, `wand:<key>`, `drawer:<holder>` — 꺼내기 저장용. `collectTools(c, {all})`(all = 지금 안 맞는 ≡ 줄도 포함, 고르기 창용), `runTool(c, key)`, `openDrawer`. dial.js가 이걸 씀(전엔 dial.js 안에 있었음). dial에 `openTools()`(반달 + 도구판 바로 열기) 추가.
  - `modules/dream-theme/qr.js` + `qr.css`(새): `#mst-qr`를 `#form_sheld` 안 입력칸 아래에 붙임(키보드 자리, 높이 min(46vh,380px)). 탭 = `quickReplyApi.settings.config.setList` + `chatConfig.setList` 중 isVisible(실리태번 줄에 보이는 세트), 마지막 탭은 `data.qr.set`에 기억. 누르면 `qr.execute()`. 꾹(500ms) = `qr.showEditor()`. 폴더 = `contextList`에 set 있는 퀵리플 → 📁, 누르면 담긴 세트들의 퀵리플(실리태번 컨텍스트 메뉴 규칙 그대로: 자기 세트를 담으면 숨김+아이콘 있는 것만, 이어 달기(isChained)면 "부모 글 | 자식 글", %%parent%% 바꿈, `set.execute(복사본)`), 폴더 안 폴더도 됨(같은 세트 되풀이 막음), 폴더 버튼에 글이 있으면 "▶ 이 버튼 실행". 폴더 만들기 = 이름·둘 세트·담을 세트(둘 세트 자신은 빼고) → 없으면 `createQuickReply(set,label,{message:''})`, 있으면 그 버튼에 더함, 그리고 `createContextItem(set, qr.id, 담을세트, false)`. 폴더 꾹 = 담을 세트 고치기(`deleteContextItem`/`createContextItem`), "실리태번 편집기로", "폴더 풀기"(글 없는 폴더 버튼은 지움 `deleteQuickReply`, 글 있으면 `clearContextMenu`만; 실리태번 확인 창). 입력칸에 포커스 가면 닫힘, "⌨ 키보드로" = 닫고 입력칸. 실리태번 `#qr--bar`는 테마 켜면 숨김(side.css).
  - `modules/dream-theme/preset.js` + `preset.css`(새): `#mst-preset`를 `#sheld` 안 absolute로(세로창 열리면 left 112px). 프리셋 = `getPresetManager()`의 `getAllPresets()`(gui 빼고), ✓ = `getSelectedPresetName()`, 아래 글 = 채팅 완성이면 `getCompletionPresetByName`의 `<source>_model`(makersuite는 google_model) · temp_openai, 그 밖은 "온도 n". 누르면 `selectPreset(findPreset(name))`. 함께 보낼 것 = `#completion_prompt_manager_list li[data-pm-identifier]` 중 스위치(`.prompt-manager-toggle-action`) 있는 줄 전부, 누르면 그 스위치를 대신 누름(저장은 실리태번이). 채팅 완성이 아니면 안내 글. 열린 동안 그 목록을 MutationObserver로 지켜서 다시 그림. 아래 버튼 로어북·서식·연결·세부 값 = 위 막대 서랍(닫고 열기). ✕·바깥 누르기로 닫힘(여는 버튼은 제외 — 다시 누르면 닫힘).
  - side.js: 바로가기를 `data.side.shorts`(기본 menu,quick,preset,char)로 그림, 도구판 항목은 이름·아이콘을 `data.side.shortInfo`에 기억(지금 없으면 "지금은 쓸 수 없어요"). ＋ 꺼내기 = 시안 "꺼내 놓을 메뉴" 창(n/5, 미리보기, 바로가기·이 답변·이 대화·마법봉·설정 묶음 스위치, 6번째는 안내). 메뉴 = 반달+도구판(전엔 요술봉 메뉴), 빠른 = 퀵리플 판, 프리셋 = 프리셋 판(index.js가 side.hooks에 연결, 둘은 서로 닫음). 반달의 퀵리플·프리셋도 같은 판.
  - `tests/theme6.cjs`(새, 폰): 줄 숨김, 판이 입력칸 아래, 탭, 번호, 누르면 실행(변수로 확인), 폴더 만들기 = contextList, 📁, 열기·실행·뒤로, 이어 달기 폴더(부모 먼저), ▶, 꾹 → 고치기 → 빼면 폴더 아님, 보통 버튼 꾹 → 실리태번 편집기, 폴더 풀기, 키보드로·입력칸 포커스로 닫힘, 반달 퀵리플; 프리셋 판 자리, 목록 ✓·모델·온도, 프롬프트 줄 수 = 실리태번 스위치 수, 스위치 뒤집기, 프리셋 바꾸기, 로어북 서랍, 반달 프리셋, 바깥 닫기; 꺼내기 기본 4개, 창, 5/5, 6번째 거절, 새 바로가기 동작(대화 기록 창), 저장, 끄기, 메뉴 = 도구판. 통과. 시험 실리태번에 퀵리플 세트 `MST기본`·`MST헬퍼프롬`과 프리셋 `MST 시험`(온도 0.7) 파일을 만들어 둠. theme3·theme5는 새 동작으로 고침. theme1~5·smoke 통과.
- **0.1.31** (테마 3단계, 2026-12-17):
  - 사용자 답: 1) 위쪽 막대 처음부터 숨김 + 다시 보이게 하는 옵션 2) 로비는 지금은 채팅 닫기 3) 설정 = 실리태번 사용자 설정(내 추천 — 막대를 숨기면 열 길이가 도구판뿐이라).
  - `modules/dream-theme/dial.js` + `dial.css`(style.css에서 @import): 다이얼 누르면 `#mst-dial`(body에 붙는 fixed 층, top/left 0 + 100vw × var(--mst-app-h, 100vh), fixTransform — 높이가 있는 상자라 안쪽은 bottom 써도 됨, z 4000). 덮개(연분홍 반투명, 누르면 닫힘) + 흰 반달(시안 좌표: 좌우 -40px, 바닥 -306px, 높이 560px 타원) + 버튼 7개(시안 390px 폰 자리: 가로 비율 0.054/0.131/0.292/0.5/0.708/0.869/0.946, 바닥에서 7/85/139/159/139/85/7px, 62px 원) + 가운데 90px "쓰기"(닫고 입력칸에 포커스). Esc·채팅 바뀜에도 닫힘. 다이얼이 실리태번 ≡ 메뉴를 열던 것(chat.js openStMenu)은 hooks.onDial이 없을 때만.
  - 버튼: 로비 = `#option_close_chat`, 서재 = `mst:char-shelf-open` 이벤트(캐릭터 목록 창 모듈이 켜져 있으면 그 창이 받아서 열고 detail.handled = true) 아니면 오른쪽 서랍 + `#rm_button_characters`, 프리셋·퀵리플 = side.runShortcut, 다시 = `#option_regenerate`, 설정 = `#user-settings-button` 서랍, 도구판 = 반달 위 도구판 켜고 끄기. 누르면 반달을 먼저 닫고 다음 프레임에 실행(실리태번 바깥 누름 닫기와 안 부딪히게).
  - 도구판(`.mst-dial-tools`, 위 40px, 반달 위까지, 넘치면 스크롤): 찾기 칸(이름으로 걸러 맞는 묶음만), 묶음 4개를 열 때마다 새로 만듦 — 이 답변(대신 쓰기·이어서·지우기·토큰 확률), 이 대화(새 대화·대화 기록·책갈피·원래 대화로·저자 노트·CFG·단체로·대화 닫기 + ≡ 메뉴에 다른 확장이 넣은 줄), 마법봉(dream-theme/wand-menu.js의 readMenu/press를 씀 — 요술봉 메뉴 그대로), 설정(연결·AI 응답·서식·로어북·페르소나·배경·확장·사용자 설정·캐릭터 = 위 막대 서랍들의 .drawer-toggle 클릭). 책갈피·원래 대화로·단체로는 실리태번이 ≡ 메뉴를 열 때만 보이기를 정해서(bookmarks.js showBookmarksButtons) 같은 규칙으로 직접 판단(main_chat, 캐릭터 chat 있음, 그룹 아님).
  - 위 막대 숨김(html.mst-dream-notop, 옵션 topBar 기본 끔): #top-bar 숨김, #top-settings-holder 높이 0 + 그 안 .drawer-toggle(아이콘)만 숨김 — 서랍 내용(.drawer-content)은 그대로라 도구판에서 열림, #sheld top 0·높이 100dvh(키보드 모드면 --mst-app-h), 입력칸 요술봉 버튼 숨김(도구판 마법봉으로). 서랍은 실리태번처럼 바깥(위쪽 빈 줄)을 누르면 닫힘.
  - `tests/theme5.cjs`(폰): 막대·아이콘 숨김·채팅이 맨 위부터, 요술봉 숨김, 반달 열림(화면 전체), 버튼 7개 순서·호 모양·화면 안, 쓰기 가운데 아래, 도구판(반달 위, 묶음 4개, 원래 대화로는 갈래 채팅 아닐 땐 없음, 마법봉 = 요술봉 메뉴 줄 수), 찾기, 칩 → 서랍 열림·반달 닫힘, 설정·프리셋·서재(목록 창 끔/켬)·다시·쓰기·덮개 닫기, 옵션 켜면 막대 돌아옴, 로비 = 채팅 닫힘, 끄면 다 사라짐, 오류 없음. 통과. theme2의 다이얼 시험은 반달로 바꿈. theme1~4·conv10·smoke 통과.
- **0.1.30** (사용자 신고 "답이 내 글에 들어감" 원인 찾음, 2026-12-17):
  - 증상: 그리팅 없는 캐릭터 새 채팅에서 보내면 봇 말풍선이 안 생기고, 답이 **내 말풍선 글 뒤에 붙음**, Interpres "응답 번역"이 내 말풍선에서 돎, 세로창 NAI "그릴 답이 없어요". 드림 테마 끄면 정상.
  - 원인: 사용자가 아래 줄 **→(이어 쓰기)를 보내기 버튼으로 알고 누름**. 마지막 메시지가 내 글일 때 실리태번 이어 쓰기는 내 글에 이어 붙임. 코드 버그가 아니라 버튼이 보내기처럼 생긴 문제.
  - 고침: → = 입력칸에 글이 있거나 마지막이 내 글(또는 시스템/없음)이면 `#send_but` 누르기, 봇 답이 마지막이고 입력칸이 비었을 때만 `#option_continue`. title도 그렇게.
  - theme2에 시험 2개 더함(글 쓰고 → = 보내짐, `/send`로 내 글만 넣고 → = 새 답 생기고 내 글 그대로). 지우기 시험은 첫 내 말풍선으로.
- **0.1.29** (사용자 신고 2개, 2026-12-17):
  - **세 번 탭이 안 열림**: 사용자가 쓰는 태번 헬퍼 스크립트 "문단 터치: 원문/번역문 보기"(사용자 깃헙 IY-0320/Tap-Original, json 안 content = 스크립트, 읽기만 — 고치지 않음)를 켜면 안 되고 끄면 됨. 그 스크립트는 document 캡처 click에서 문단 아래 원문 칸을 만드는데, 글이 길면 문단 짝 맞추기가 무거워 한 번 누를 때마다 수백 ms 걸림 → 그동안 다음 탭의 click이 늦게 와서 우리가 잰 탭 간격(450ms)을 넘김. 재현: 캡처 click에서 500ms 바쁘게 도는 처리 + 200ms 간격 탭 3번 → 예전 코드는 안 열리고 새 코드는 열림. **고침**: 탭 시간·위치를 손가락이 닿은 때(window 캡처 pointerdown의 timeStamp)로 재고, click도 window 캡처에서 받음(그 스크립트보다 먼저). 진짜 스크립트를 시험 실리태번에 넣고 테마 켜고도 열림 확인.
  - **취소·확인 줄이 2개**: 위 보라색 줄은 **breeze** `lib/edit_bottom_buttons.js`(목록에 없는 기본 동작이라 breeze를 켜 두면 늘 붙음, 고치는 칸에 포커스가 갈 때 `.etk-edit-bottom`을 칸 바로 뒤에 붙임 — 우리 '물러나기' 검사(90프레임)보다 늦게 와서 둘 다 남음). 사용자는 breeze 서버 기능 때문에 breeze를 켜 둠. **고침**: 우리 줄(bottomButtons)이 켜져 있으면 html.mst-eh-own → breeze 줄 숨김, foreignBar는 breeze 줄을 무시. 우리 줄은 5단계에서 테마 모양으로 바꿀 것.
  - 사용자 신고 "답을 받으면 내가 보낸 글이 안 보이고 온 답이 내 글처럼 보임" → 0.1.30에서 원인 찾음(→ 이어 쓰기).
- **0.1.28** (테마 2-3판 NAI 그림, 2026-12-17):
  - 사용자 결정: 씬북+(IY-0320/SceneBook-add, 사용자 공유용 확장)는 **절대 고치지 않음** ("씬북에 코드 추가 하지 말고 내 MST에서… 공유용으로 쓰고있는 거라"). 저장소는 읽기만(scratchpad/ext/scenebook-add). `/scenegen`은 채팅에 삽화를 붙여서 안 맞음. 1) **자동(답 올 때마다) + 수동 버튼 둘 다** 2) **그림체는 씬북+에서** 3) **표정·자세 태그는 씬북+가 쓰는 연결 프로필로**.
  - `modules/dream-theme/nai.js`: 씬북+ 설정 키 `autopic2`를 읽기만 함 — style(메인 프롬)·negative·profileId(없으면 separateProfileId)·library(인물 {name, appearance, outfit, negative}). 인물 목록은 계정 → `characterVisuals[아바타].library` → `chatMetadata.autopic2.visual.library` 순으로 덮음. 이름 같은 인물(대소문자 무시, 없으면 첫 단어) 찾기.
    - 외형: 씬북+ 인물 appearance+outfit, 없으면 카드 description을 AI에 한 번 물어 태그로 받고 `data.side.looks[아바타]`에 저장(다시 안 물음).
    - 표정·자세: 마지막 답(`{{img::}}` 뺌, 끝 2500자)을 AI에 → 영어 Danbooru 태그 14개까지. AI 요청 = 씬북+ 프로필이 있으면 `ConnectionManagerRequestService.sendRequest(id, messages, 400, {stream:false, extractData:true, includePreset:true})`, 없으면 `generateRaw`. 답은 cleanTags로 한 줄·중복·`Tags:` 머리 지움. AI에 보내는 글은 전부 영어.
    - 프롬 = 씬북+ style, 외형, 표정 태그, `solo, cowboy shot`. 네거티브 = 씬북+ negative, 인물 negative, `multiple people, text, speech bubble, watermark`.
    - 그리기 = `SlashCommandParser.commands.imagine.callback({quiet:'true', width:'832', height:'1216', negative, extend:'false'}, prompt)` → 주소. 실리태번이 그 캐릭터 갤러리에 저장, NAI 키는 실리태번 것. 실리태번 이미지 생성 설정의 머리 프롬(prefix)도 붙음. `cannotDraw`: imagine 없음 / `extensionSettings.sd.source !== 'novel'`이면 안내 글.
  - `side.js`: 그림 순서 = **그 답의 NAI 그림(`msg.extra.mst_portrait.url`) → 표정 태그 → 고른 그림**. MESSAGE_RECEIVED(type이 quiet·impersonate·first_message·continue·command면 건너뜀)에서 `side.naiAuto`(기본 켬)면 그림. 한 번에 하나, 그리는 동안 온 것은 마지막 것 하나만 기다렸다 그림. 그리는 동안 그림 칸에 "그리는 중…"(.mst-side-busy). 다 그렸을 때 채팅이 바뀌었거나 그 메시지가 아니면 버림. 저장 = `swipe_info[그때 스와이프].extra.mst_portrait`, 아직 같은 스와이프면 `msg.extra.mst_portrait`, `saveChat()`. 안 되는 이유(소스가 NovelAI 아님 등)는 자동일 땐 한 번만 알림.
  - 바꾸기 창 맨 위에 NAI 칸(갤러리가 길면 아래에선 안 보여서 위로): "지금 그리기", 그 답에 NAI 그림이 있으면 "이 답의 NAI 그림 빼기", "답이 올 때마다 자동으로 그리기" 체크, 안내 줄(씬북+ 인물 이름 / 카드 설명으로 / NovelAI로 골라 달라). 카드·갤러리를 고르면 그 답의 NAI 그림은 빠짐(안 그러면 고른 게 안 보임). 표정 태그 체크는 `.mst-side-tags`로 이름 바꿈(theme3도 고침).
  - `tests/theme4.cjs` (폰): /imagine·sendRequest를 가짜로 바꾸고 씬북+ 설정을 시험용으로 넣었다가 되돌림(진짜 그림·AI 안 부름). 자동 그림·"그리는 중"·크기·프롬(씬북+ 그림체+인물+태그)·네거티브·씬북+ 프로필로 물음·답에 저장·세로창에 보임·씬북+ 설정 그대로, 바꾸기 창 안내·자동 체크·빼기 버튼, 지금 그리기, 카드 고르면 NAI 빠짐, 빼기, 인물 없으면 카드 외형 한 번만 물음, 연달아 두 답 → 하나씩, 자동 끄면 안 그림, 소스가 NovelAI 아니면 알림만. 전부 통과. theme1·2·3·smoke 통과.
- **0.1.27** (테마 2-2판 왼쪽 세로창, 2026-12-17 사용자 답 받고 진행):
  - 사용자 답: 1) 표정은 내 추천대로 — **답에 `{{img::…}}` 태그가 있으면 그 표정 에셋, 없으면 "바꾸기"로 직접 고른 그림**. 직접 고르는 그림은 **봇 카드 사진 또는 갤러리 그림**, **움짤도 되어야 함**. 2) 세로창 처음부터 열림(닫을 수 있으니). 3) 바로가기 임시 연결 OK(언제든 바꿀 수 있으니).
  - **NAI(2-3판) 미정**: 사용자가 "씬북+로 따로 요청할까, 별도 프롬을 짤까"를 물음 → 둘의 장단(씬북+ = 이미 맞춘 NAI 설정 재사용, 부를 수 있는 길이 있는지 봐야 함 / 우리 프롬 = 카드 외모 + 마지막 답 표정·자세 → 영어 태그, 세로 긴 크기 832×1216, 키는 실리태번에 저장된 NovelAI 키로 실리태번 기본 이미지 생성 기능 사용) 설명하고 **씬북+ 깃헙 주소를 달라고 함.** 그림 칸 크기에 맞게 표정·자세가 보이게 할 것(사용자).
  - 캐릭터 에셋 확장(tincansimagine/character-assets, 라이선스 표기 없음 — 코드 복사 금지, 동작만 봄): 그림을 **실리태번 표정(sprites) 폴더**에 둠(`/api/sprites/get?name=폴더` → [{label, path:'/characters/폴더/파일?t=…'}]), 폴더 = 캐릭터 이름, 그 확장 설정 `extensionSettings['character-assets'].characterAssets[이름]`의 linkedCharacter(다른 캐릭터 폴더)·activeAssetPreset(하위 폴더 `이름/프리셋`)이 있으면 그것. 실리태번 표정 확장은 `extensionSettings.expressionOverrides`(name = 아바타 파일 이름 확장자 없이, path = 폴더). 갤러리 = `POST /api/images/list {folder, type: 0b011}` → 파일 이름들, 주소 `user/images/<sanitize-filename 거친 폴더>/<파일>`, 폴더 = `extensionSettings.gallery.folders[아바타] ?? 이름`. 카드 원본 = `/characters/<아바타 파일>`.
  - `modules/dream-theme/side.js` + `side.css`(style.css에서 @import): `#mst-side`(#sheld 안 맨 앞, absolute 왼쪽 104px, 열려 있으면 html.mst-side-open → #sheld padding-left 104px !important라 채팅·아래 줄·입력 칸이 같이 오른쪽으로), 그림 칸(높이 clamp(150px, 38vh, 320px), 둥글기 52/52/16/16, 테두리는 ::after), 이름(2줄까지), 바꾸기, 바로가기 4개(메뉴=확장 메뉴 `$('#extensionsMenuButton').triggerHandler('click')`, 빠른=#qr--bar 숨기기/보이기(html.mst-side-qr-hidden, 없으면 알림), 프리셋=#leftNavDrawerIcon의 .drawer-toggle 클릭, 캐릭터=#rightNavDrawerIcon), ＋ 꺼내기(4단계 알림만), ‹ 닫기(오른쪽 가장자리에 걸침, 손가락 영역 ::after로 넓힘) → `#mst-side-tab`(작은 얼굴 + ›). 열고 닫음은 `data.side.open`.
  - 누가: 그룹이면 마지막으로 말한 캐릭터(original_avatar), 없으면 첫 멤버. 1:1은 characterId.
  - 그림 정하기: `side.followTags`(기본 켬)이면 마지막 봇 답의 마지막 `{{img::이름}}`을 표정 폴더에서 찾음 — 파일 이름(확장자·대소문자·공백·_-. 무시) 같음 → label 같음 → 이름+숫자(angry → angry_1). 못 찾으면 고른 그림(`data.side.pick[아바타]` = {src:'card'} 또는 {src:'gallery', url}). mp4·webm·m4v·mov는 `<video autoplay muted loop playsinline>`, 나머지(GIF·WebP 움짤 포함)는 img. 같은 주소면 다시 안 그림. 다시 정하는 때: 채팅 바뀜(표정 목록 캐시 비움)·받음·스와이프·고침·지움·생성 끝·카드 고침.
  - 바꾸기 창(`#mst-side-pick`, fixed 가운데, 덮개는 100vw/100vh — inset 0 쓰면 높이 0): 카드 사진 1칸 + 갤러리(최근 것 먼저, 영상은 소리 없이) 3열 + "답에 표정 태그가 있으면 표정 에셋 먼저" 체크. 고르면 저장하고 닫힘.
  - `tests/theme3.cjs` (폰): 시험용 표정 파일(happy.png, sad_face.png, angry_1.png)·갤러리(mst-still.png, mst-wave.gif, mst-clip.mp4)를 시험 실리태번 data 폴더에 만들었다가 지움(ST_DATA). 처음 열림·104px·채팅이 오른쪽으로, 이름, 바로가기, happy 태그 → 표정, "Sad Face" → sad_face.png, 마지막 태그 angry → angry_1.png, 없는 태그 → 카드, 바꾸기 창(카드 선택됨·갤러리 3개·영상), GIF 고르기, 태그가 먼저, 태그 끄고 mp4 → video, 바깥 누르면 닫힘, 프리셋·캐릭터 서랍 열림(폰에서는 서랍이 화면을 덮어 세로창 버튼으로 못 닫음 — 실리태번 버튼으로 닫음), 메뉴 → 확장 메뉴, 빠른(시험 환경엔 퀵리플 없음 → 알림), ‹ 닫기 → 탭·전체 폭, 껐다 켜도 닫힌 채, 탭으로 열기, 끄면 다 없어짐, 오류 없음. 전부 통과. theme1·theme2·smoke 통과.
- **0.1.26** (2-1판 사용자 확인 뒤 고침, 2026-12-17): 사용자 확인 — 키보드 위 입력칸 잘 됨, 말풍선 누르면 ⋯ → 메뉴 잘 됨, 시간은 지금(실리태번 날짜 글 그대로)이 좋음. **↻는 스와이프 말고 실리태번 재생성으로** ("내가 스와이프 기능은 잘 안쓰거든") → `#option_regenerate` 누르기로 되돌림. 스와이프는 실리태번처럼 답 아래 ›로 생성. **스와이프 표시 켜고 끄기** 옵션 `swipes`(기본 켬, 끄면 html.mst-dream-noswipe → .swipe_left·.swipeRightBlock 숨김). theme2 시험: ↻ = 답 바뀜·스와이프 1개·메시지 수 그대로, 옵션 끄고 켜기. 통과.
- **0.1.25** (테마 2-1판 채팅 화면, 사용자 "응 2단계 진행하자!" + 다른 세션 전달 "다음 단계 계속"):
  - 2단계를 3판으로 나눔(사용자에게 설명함): 2-1 말풍선·아래 줄·입력 칸·키보드(이번), 2-2 왼쪽 세로창(그림·이름·바꾸기·바로가기 4개·‹ 손잡이·닫힌 탭, 그림 = 카드 사진/에셋), 2-3 NAI로 그림 만들기.
  - 사용자 답 (2026-12-17): **1) 메뉴는 꾹 누르기가 아니라 "말풍선을 누르면 실리태번처럼 위에 점 3개가 보이고, 그걸 누르면 메뉴"** — 처음엔 꾹 누르기로 만들었다가 바로 바꿈. **2) 그룹 채팅에서만 이름 옆 작은 얼굴 = 좋음.** **3) 에셋은 캐릭터 표정 에셋만**, 참고 확장 https://github.com/tincansimagine/character-assets (코드는 새로 씀, 이 확장과 호환되게 해도 됨) → 2-2판에서.
  - `modules/dream-theme/chat.css` (style.css 맨 위 @import): 말풍선(.mes = 둥글기 18, 봇 흰 0.86, 내 것 라벤더·왼쪽 40px 띄움, 큰 얼굴 숨김), 이름 12px 굵게, 시간은 말풍선 아래 왼쪽(내 것은 오른쪽), ‹ 숫자 ›는 아래 오른쪽(.swipeRightBlock을 row-reverse로), 실리태번 메시지 아이콘 줄(.mes_buttons) 숨김. 아래 줄 `#mst-dc-row`(#form_sheld 안 맨 앞, absolute bottom:100% = 채팅 위에 떠 있음, 채팅 아래 여백 70px). 입력 줄 = 흰 알약(둥글기 27, #E6DEEF 테두리), #send_but은 42px 둥근 ↑(FA 글자만 \f062로), ≡·이어 쓰기·대신 쓰기 버튼 숨김(아래 줄·다이얼로 감). 요술봉(확장 메뉴)은 3단계까지 알약 안에 그대로.
  - `modules/dream-theme/chat.js`: (0.1.26에서 ↻는 실리태번 재생성으로 바뀜) ↻ = **새 스와이프**(마지막 스와이프로 간 뒤 `ctx.swipe.right()`; 실리태번 Regenerate는 마지막 답을 지우고 새로 받아서 스와이프가 1로 줄어듦 — 시험에서 2→1 확인 → 답을 잃지 않게 바꿈. 마지막이 내 메시지면 실리태번 regenerate). → = `#option_continue` 누르기. 다이얼 = 실리태번 ≡ 메뉴를 `$('#options_button').triggerHandler('click')`로 열고 다이얼 위에 놓음(!important 인라인 위치, 끌 때 지움). 말풍선마다 `.mst-dc-more`(⋯, 처음엔 안 보임) — 말풍선을 누르면(글자를 드래그로 고른 때·버튼·스와이프 화살표·그림 빼고) 그 말풍선만 ⋯가 보이고, ⋯를 누르면 메뉴: 고치기(.mes_edit), 복사(.mes_copy — pointerup으로 들어서 pointerup+click 둘 다 보냄), 그 메시지에 실제로 보이는 아이콘 전부(잠깐 .mst-dc-probe로 아이콘 줄을 펴서 보이는 것만, 이름은 title), 지우기(`deleteMessage(id, 스와이프가 여럿이면 swipe_id, 확인 창)` → 실리태번 창에서 스와이프만/메시지 전체 고름). 고치는 중엔 ⋯ 숨김. 그룹 채팅이면 html.mst-dream-group → 작은 얼굴 24px.
  - `modules/dream-theme/kb.js` (옵션 kbStable, 기본 켬, 따로 켜고 끔): 화면 높이 H를 재서 `--mst-app-h`로 body·#bg1·장면·#sheld(H-36)·서랍(H-45)·.scrollableInner(H-90)에 `!important`. 글을 쓰는 중엔 H를 안 줄임(늘어나는 건 받음), 안 쓸 때·화면 돌릴 때 다시 잼. 키보드 = H - (visualViewport 높이 + offsetTop) → `--mst-kb`만큼 #form_sheld를 translateY로 올리고 #chat 아래 여백도 같은 만큼, 채팅이 맨 아래였으면 맨 아래 유지. = PO 📱 모바일 레이아웃 안정화(옵션 켰을 때). **실기기(안드로이드·아이폰 사파리) 확인 필요**, 이상하면 옵션 끄면 원래대로.
  - `tests/theme2.cjs` (폰 Pixel 7, 가짜 AI 5006): 말풍선 3개·⋯, 둥글기·얼굴 숨김·아이콘 줄 숨김·내 것 오른쪽, 시간·‹ 1/2 ›가 말풍선 아래 줄에 안 겹치게, 아래 줄 3개·입력 칸 위, ≡ 숨김, 알약, ⋯ 처음엔 안 보임 → 누르면 그 말풍선만 → 다른 말풍선 누르면 옮겨감 → ⋯로 메뉴(고치기·복사·아이콘들·지우기), 메뉴가 화면 안, 고치기 → 편집 칸·⋯ 숨김, 바깥 누르면 닫힘, 다이얼 → 실리태번 메뉴가 다이얼 위·바깥 누르면 닫힘, ↻ → 스와이프 +1, → → 이어 씀, 지우기 → 확인 → 지워짐, 높이 고정·키보드(창 높이를 300 줄여 흉내) → 높이 그대로·키보드 300·입력 칸이 보이는 아래·채팅이 줄 위에서 끝남·닫으면 내려옴, 옵션 끄고 켜기, 끄면 줄·⋯·클래스·높이·≡ 버튼·메뉴 위치·얼굴 다 원래대로, 오류 없음. 전부 통과. theme1·smoke·conv1·conv2·conv13 통과.
- **0.1.24** (테마 1단계 바탕, 사용자 "응 진행해!"):
  - `ui/tokens.css` (panel.css가 @import): **공통 색 이름표** `--mst-text`, `--mst-text-dim`, `--mst-surface`, `--mst-surface-alt`, `--mst-line`, `--mst-accent`, `--mst-accent-soft`, `--mst-accent-text`, `--mst-shadow-color`, `--mst-danger`, 모양 `--mst-r-s/m/l`, `--mst-shadow`, 글꼴 `--mst-font`. 기본값은 실리태번 SmartTheme 변수를 가리킴 → MST 테마가 꺼져 있으면 쓰는 테마 색을 따라감. 설정 패널은 이 이름표로 바꿈. **편의 기능 창들은 아직 안 바꿈(5단계에서 창마다).** 앞으로 새 창은 색을 직접 박지 말고 이 이름표만 쓸 것.
  - `modules/dream-theme/` (레지스트리 맨 앞, 테마·꾸미기, devices 폰만, 처음 꺼짐): html.mst-dream 아래에만 적용.
    - 색: 실리태번 SmartTheme 변수(글자 #3A4560, Em #7C8399, Quote #8C78AE, BlurTint, 말풍선 틴트, 테두리, 체크박스 RGB)와 `--black30a~90a`(어두운 반투명 → 밝은 반투명)를 `!important`로 바꿈 — 실리태번 테마 고르기는 `<html>` 인라인 style로 쓰는데 스타일시트 `!important`가 이김, 저장된 테마는 안 바뀌고 끄면 돌아옴. 이름표가 SmartTheme를 따라가니 MST 창도 같이 바뀜. 모양 이름표는 둥글기 12/18/24.
    - 글꼴: Gowun Dodum(fonts.googleapis.com 링크, 끄면 지움). 글꼴 고르기는 나중.
    - 배경: `#bg1`에 하늘 그라데이션·구름(가장자리 초록/분홍 색 번짐)을 `!important`로, `#mst-dream-scene`(#bg1 바로 뒤, absolute 100vw×100dvh, z -1, pointer-events none, contain strict)에 무지개·원근 체크 바닥(perspective + rotateX, 위로 갈수록 마스크)·아치 문·작은 선 아이콘 6개·필름 노이즈(SVG feTurbulence 데이터 URL)·가로 결·무지개 빛 번짐(opacity만 11초)·반짝이(opacity steps 7초). 옵션: 배경 = 하늘 복도 / 실리태번 배경 그림 + 필름 효과(그림 위에 노이즈·빛만), 바닥·아치·무지개·그림 그리기, 빛 번짐·반짝임 움직이기. prefers-reduced-motion이면 안 움직임.
    - 실리태번 창: 패널 뒤 흐림(backdrop-filter) 끔·글자 그림자 끔(스크롤마다 다시 그려서), 서랍(불투명 rgb(248,247,250), 아래 둥글게), 팝업(둥글기 24), 입력 칸·select·버튼(흰 반투명, 둥글기 12), 입력 줄(#send_form 둥글게).
    - 폰 다듬기: touch-action manipulation(두 번 눌러 확대 대기 없앰), 탭 번쩍임 없앰, 채팅·서랍·팝업 overscroll-behavior contain, 자주 누르는 곳(.mes·버튼·스와이프 화살표·입력 줄) 전환 효과 끔. = PO 🤟 모바일 터치 최적화, 🎬 모바일 렌더링 최적화 (테마를 켰을 때만).
    - **PO 📐 모바일 레이아웃 안정화는 아직 안 옮김** → 2단계(채팅 화면·입력 줄·다이얼을 새로 짤 때 화면 틀과 같이). 키보드에 따라 높이를 고정하면 안드로이드 웹뷰에서 입력 칸이 키보드에 가릴 수 있어서 실기기 없이 덮어쓰지 않음. PO CSS 최적화·설정 자동 최적화·스크롤 최적화도 아직.
  - `tests/theme1.cjs` (폰 Pixel 7·PC·아이패드): 꺼져 있을 때 이름표가 실리태번 색, 폰에서 켜짐·글자색·변수·이름표·글꼴·#bg1 하늘·장면 층이 화면을 덮음·입력 줄 흐림 없음·touch-action·장면이 누르기를 안 막음, 채팅·서랍·팝업 화면 찍기, 옵션 3개, 끄면 클래스·장면·글꼴 링크·색·배경이 다 원래대로, PC·아이패드는 처음엔 안 켜짐. 전부 통과. smoke·conv15·conv6 통과.
- **0.1.23** (층 관리기 3부, 사용자 "렛츠고우"):
  - `replace.js`: `makeRe`(정규식이 아니면 글자 그대로 g, 정규식은 `/본문/플래그` 모양도 받고 g를 늘 붙임), `replaceIn`(글자 그대로면 바꿀 말의 `$1`·`$&`를 그대로 넣음 — 함수로 넘김, 정규식이면 `$1` 씀), `runRules`(켜 둔 규칙 차례로, 몇 군데 바꿨는지), `normRules`, `importBaibaiRules`(`extensionSettings.baibai_pen.replaceRules` {name, pattern, replacement, isRegex, enabled}, 찾을 말+바꿀 말+정규식이 같으면 안 겹침). 처음 켤 때 한 번(data.imported.rules), 설정 탭 가져오기 버튼은 빠른 문구·규칙 둘 다.
  - 표시 모드의 전체 요구 아래 "찾아 바꾸기" 접기 상자: 찾을 말·바꿀 말·정규식 체크·규칙으로 저장·바꾸기, 규칙 목록(체크로 켜고 끄기, 누르면 고치기 폼 — 이름·찾을 말·바꿀 말·정규식·지우기·취소·저장, 저장할 때 정규식 검사), "켜 둔 규칙 n개 돌리기". 바꾸기는 그 층 글 전체(코드 블록 포함)에 하고 `applyText`로 씀 → 한 번 되돌리기 됨. 잘못된 정규식은 알림만, 글은 그대로.
  - 여러 개 고르기: 문단 체크(코드 블록 빼고) + 빠른 문구 칩 + 글 → "n문단에 넣기" = 고른 문단 메모 끝에 줄 바꿔 더하고 표시 모드로 돌아감(柏처럼 AI 결과 화면은 표시 모드에서 생성).
  - 직접 고치기: 문단(블록 포함)마다 글 상자. 바뀐 게 있을 때만 버리기·층에 저장. 글 상자를 비우면 그 문단은 빠짐. 저장하지 않고 모드를 바꾸면 확인 창.
  - `applyText`(넣기·바꾸기·직접 저장이 같이 씀: 받는 중·그 층 고치는 중·글이 바뀌었으면 안 함) 뒤에, 되돌리기 뒤에, 그리고 **바깥에서 층 글이 바뀌어 고치기 상태를 새로 만들 때도** 찾을 말·바꿀 말·정규식·상자 열림·규칙 폼(`keepView`)은 그대로 둠 — 처음엔 시험에서 상자가 닫히고 규칙 폼이 사라졌음.
  - `tests/conv17.cjs` (PC·폰): 柏 규칙 가져오기, 글자 그대로 `$2`, 파일 저장, 쓴 뒤 찾을 말 그대로, 되돌리기, `/(gamma) three/i` → `$1 THREE`, 잘못된 정규식, 규칙으로 저장·켜고 끄기·2개 돌리기·지우기, 여러 개 고르기(문구 + 글 → 메모), 직접 고치기(버리기·비운 문단 빠짐·저장·되돌리기). 전부 통과. conv15·conv16·conv13·smoke 통과.
- **0.1.22** (층 관리기 2부, 사용자 "응 층 관리기 2부 진행하자!" + "파일에 잘 정리하면서 하고 있지?" → 네, 커밋마다 0번·4번 칸):
  - `rewrite.js`: 문단 나누기는 문단 재생성 `para-regen/text.js` split/join 그대로(코드·태그 블록은 못 고름). **프롬프트는 MST가 직접 짬(실리태번 프리셋 안 씀, 柏처럼)**: system = 내 추가 지시 + 규칙(영어, 柏 破限·思维链은 안 옮김) + 답 모양 `<edits><pN>…</pN><pN related="이유">…</pN><pN delete="1"></pN></edits>`. user = `[Floor rewrite task]` + `<character>`(getCharacterCardFields description·personality·scenario) + `<user_persona>`(persona) + `<world_info>`(`getWorldInfoPrompt(줄들 최신 먼저, maxContext, true)` dry run이라 신호 안 나감) + `<story_so_far>`(그 층 앞 숨기지 않은 메시지 턴×2개, 원문) + `<message speaker floor>` `<pN>` + `<requests>`(Overall: 빠른 문구 글 + 적은 글, pN: 메모). 보내기는 문단 재생성과 같은 방법(연결 프로필 sendRequest / 지금 연결 generateRaw 배열).
  - 답 읽기 `parse`: 번호가 없는 문단·같은 글은 버림. 종류 marked(메모 있음)/overall(메모 없고 전체 요구 있음, related 아님)/related. **처음 상태: marked·overall = 넣기, related = 버리기**(사용자 결정 "柏과 똑같이"). 지우기 제안은 `delete="1"`.
  - `apply`: 넣기로 고른 것만 바꾸고 지우기는 문단과 사이 빈 줄 하나를 같이 뺌. `writeFloor`: mes + 지금 스와이프 글, MESSAGE_EDITED → updateMessageBlock → MESSAGE_UPDATED(Interpres가 글이 바뀐 걸 알고 다시 번역) → saveChat. **되돌리기**: 넣기 직전 글을 한 번(같은 메시지 객체·글이 그대로·같은 채팅일 때만). 넣기는 받는 중·그 층 채팅에서 고치는 중·연 뒤 글이 바뀌었으면 안 함.
  - `edit.js`: 위쪽(#n·이름·표시 n개 / 결과면 "AI 제안 n개 · 고른 것 n개" + 표시로 돌아가기), 되돌리기 줄, 모드(표시 / 여러 개 고르기·직접 고치기는 3부 안내). 전체 요구 접기(빠른 문구 칩 ×, 글, 턴 수, 체크 3개 — 체크는 data.ctxWi/ctxChar/ctxUser로 기억), 문단 카드(번역 한 줄, 누르면 메모 칸 + 빠른 문구 넣기·표시 지우기·확인, 생각 블록은 안 보임). 결과 카드(P번호·종류·이유·연필, 원래 글/고친 글, 버리기|넣기). 아래 줄 `.mst-fm-foot`: 연결 고르기(data.profile, 설정 탭과 같은 값) + 생성 / 생성 중…·취소 / 다시 생성·n개 넣기 / 결과 보기.
  - 창을 다시 그려도 글 상자 포커스·커서 지킴(data-field/data-note/data-patchtext/data-pf). Escape: 빠른 문구 목록 → 메모 칸 → 창 순서로 닫음. 채팅이 바뀌면 고치기 상태·되돌리기를 버림.
  - `tests/conv16.cjs` (PC·폰, 가짜 AI 5006을 경우마다 새로 띄움 — 라운드 숫자가 이어져서): 4문단·코드 블록 고정, 번역 줄, 메모·빠른 문구 메모·전체 요구 칩·체크, 요청 내용(내 지시 먼저, 카드·페르소나, 월드인포 끔, 앞 한 턴만, 코드 빠짐, 메모·Overall), 결과 종류·처음 상태·이유·숫자, 같이 고친 것 넣기, 손보기, 다시 생성, 표시로 돌아가도 메모 그대로, 넣기(코드 블록 그대로·스와이프·채팅 화면·파일), 되돌리기(파일까지), 지우기 제안, 글이 바뀌면 안 넣음. 전부 통과. conv15(고치기 탭 확인을 바꿈)·conv13·smoke 통과. `tests/fake-ai.cjs`에 `[Floor rewrite task]` 답(메모 문단 다시 쓰기, 다음 문단 related, 메모에 delete면 지우기, 전체 요구만이면 p1).
- **0.1.21** (층 관리기 1부 `modules/floor-manager/`, 사용자 "응 층 관리기 1부 진행하자!"):
  - `index.js`: 창 `.mst-fm`(폰 < 700px 너비면 아래 판 — 손잡이를 90px 넘게 끌어내리면 닫힘, PC는 끌어 옮기기·크기 data.place, 처음 자리는 오른쪽). 탭 목록·고치기·설정(아래 줄). 요술봉 메뉴 줄 `#mst_fm_wand`(요술봉 서랍에도 저절로 나옴). 떠 있는 버튼 `.mst-fm-orb`(설정에서 켬, 처음 꺼짐, 끌어 옮김 6px 넘으면 끌기, 창보다 위 z-index 9345 — 처음엔 창 밑에 깔렸음). 채팅·메시지 신호마다 다시 그림(찾기 칸 포커스·커서 지킴). Escape: 문구 고치는 중이면 그것만 닫고 아니면 창 닫기.
  - `list.js`: 층 = `chat[]` 전부. 거르기 전부/캐릭터/유저/숨김(is_system), 차례 최근부터/처음부터(data). 찾기: 숫자(#12, 12)는 그 번호만, 그 밖은 `core/search.js`(초성) — 이름+원문+번역, 칸마다 캐시. 50개씩 + "더 보기"(거르기·찾기를 바꾸면 50으로). 미리 보기 두 줄: 번역(display_text) 있으면 번역(옵션), `<think|thinking|reasoning>` 빼기(옵션), 코드 블록은 [코드], 태그·마크다운 기호 뺌.
  - 숨기기 `/hide n`·`/unhide n`, 지우기 = 확인 창 뒤 `/cut n-(끝)` (柏처럼 그 층부터 끝까지, 사용자 결정). 받는 중엔 안 함. 확인 창 사이 채팅 길이가 바뀌면 안 함.
  - `shot.js`: 스크린샷 = **snapdom**(MIT, `vendor/snapdom.mjs` + `LICENSE-snapdom.txt`, 처음 누를 때만 불러옴). 채팅에 그 층 블록이 보이면 그것을, 없거나 높이 0이면 `#message_template`로 복사본(이름·같은 사람 아바타 빌려 옴·`messageFormatting`)을 #chat 안 화면 밖에 만들어 찍고 지움. 버튼 줄·스와이프 화살표 등은 뺌. 배경은 위로 올라가며 처음 불투명한 색. PNG 2배, `이름 #n 날짜-시간.png`로 내려받기(<a download>). 柏은 정규식 깊이 0 다시 그리기·주점 도우미 iframe 합성까지 함 — MST는 아직 안 함(필요하면).
  - `settings.js`: 기본 연결(지금 연결 + 연결 프로필), 기본 문맥 턴 수(0~20, 처음 1), 생각 블록 숨기기(처음 켬), 번역으로 미리 보기(처음 켬), 떠 있는 버튼(켜기·크기 32~80·불투명 20~100), 빠른 문구(찾기 초성, 추가·고치기·지우기·☆고정 = 맨 위), 내 추가 지시(textarea). **柏 빠른 문구는 처음 켤 때 한 번 `extensionSettings.baibai_pen.phrases`({name, instruction, favorite})에서 복사**(이름+글이 같으면 안 겹침, data.imported.phrases). 설정 탭에 다시 가져오기 버튼(柏 설정이 있을 때만). 柏 기본 문구 글 자체는 코드에 안 넣음.
  - 고치기 탭: 고른 층 글만 보여 줌 + "다음 판에서" 안내.
  - `tests/conv15.cjs` (PC·폰, 세라피나 70층 시험 채팅): 요술봉 줄로 열기, 화면 안, 50개·더 보기·차례, 번역 미리 보기·think 빠짐, 거르기, 번호·초성 찾기·포커스, 숨기기/숨김 거르기/다시 보이기(채팅 블록 is_system도), 스크린샷 두 가지(보이는 층·화면에 없는 층 → 복사본 지워짐), 카드 → 고치기 탭, 지우기 취소·끝까지 지우기(채팅·블록·목록), 柏 문구 가져오기·추가·고정·고치기·지우기·찾기·저장, 떠 있는 버튼 화면 안·열고 닫기, Escape, 끄면 다 사라짐. 전부 통과. smoke·conv9(요술봉 서랍) 통과.
- **0.1.20** (편의 4차 둘째: 월드인포 찾아 바꾸기 `modules/wi-replace/`, 사용자가 柏 캡처 보냄. 층 관리기는 사용자가 "바이바이랑 똑같이" — 아래 열린 일):
  - 실리태번 월드인포 창 `#world_popup_entries_list` 바로 앞에 접히는 줄. 월드인포를 안 골랐으면 숨김. `#world_editor_select`의 jQuery change(`.on('change.mstwr')` — addEventListener로는 jQuery trigger가 안 들림)로 다시 놓음.
  - 찾을 말·바꿀 말(비우면 지움)·대소문자 구분·항목 이름도 포함(柏와 같은 칸). 글자 그대로 찾음(정규식 아님). 접힘·체크는 data에 저장.
  - 세기: 항목마다 몇 번인지 목록, 누르면 그 항목 열기 — 지금 쪽에 있으면 펼치고 스크롤·반짝, 다른 쪽이면 실리태번 검색 칸에 그 낱말을 넣어 나오게 한 뒤 열기.
  - 모두 바꾸기: 실리태번 확인 창(항목 n개, m군데) → `loadWorldInfo`가 돌려준 같은 객체(편집기가 쥔 것)를 고치고 `saveWorldInfo(name, data, true)`. 캐릭터 카드에 묶인 책의 `originalData.entries`도 같이(실리태번 setWIOriginalDataValue처럼). 열린 항목 글 상자는 값만 바꿔 다시 그리지 않음.
  - 되돌리기: 바꾸기 전 칸 값을 메모리에 책마다 한 번(새로고침하면 사라짐). 柏엔 없음.
  - `tests/conv14.cjs` (PC·폰, 시험 책 120항목, 115번은 Order가 낮아 뒤쪽 쪽에): 책 안 고르면 숨김, 목록 위, 대소문자 무시/구분 세기, 이름 포함, 다른 쪽 항목 열기, 파일에 바뀜·다른 항목 그대로·화면 글 상자, 되돌리기, 취소하면 그대로, 끄면 사라짐. 전부 통과. smoke 통과.
- **0.1.19** (편의 4차 첫째: 문단 재생성 `modules/para-regen/`, 사용자가 breeze 캡처 3장 보냄, 프리셋은 "지금 프리셋으로!"):
  - 여는 곳: 마지막 AI 답의 "…" 버튼 줄 ↻(`.extraMesButtons`, 다른 답은 CSS `.mes:not(.last_mes)`로 숨김), 마지막 답 글을 드래그하면 뜨는 "문단 재생성" 버튼(옵션 selButton, 처음 켜짐). 고른 글이 걸친 문단이 체크된 채로 열림. 화면에 보이는 글이 Interpres 번역(`extra.display_text`)이어도, 번역을 같은 방식으로 나눠 문단 수가 같으면 같은 자리 문단을 체크.
  - `text.js`: 빈 줄로 문단 나누기, 코드 블록(``` 안 빈 줄 포함)과 태그만 있는 블록은 못 고름. 견줄 땐 글자·숫자만. 지시(영어): 모든 문단을 `<pN>` 태그로, 다시 쓸 것은 `<pN rewrite>`로 보내고 `<pN>…</pN>`만 받음. 하나만 골랐는데 태그 없이 오면 통째로 씀.
  - `request.js`: **프롬프트는 실리태번이 짬** — `generate('swipe', {}, true)`(dry run, swipe라 마지막 답이 빠짐)에서 `CHAT_COMPLETION_PROMPT_READY`(dryRun: true)로 받은 chat을 복사, 끝의 assistant(프리필)는 뺌, 지시를 user로 붙임. 보내기: "지금 연결"은 `generateRaw({prompt: 배열})`, 연결 프로필은 `ConnectionManagerRequestService.sendRequest(id, messages, max, {stream:false, extractData:true, includePreset:true})` — **실리태번 연결을 바꾸지 않음**(breeze는 프로필을 잠깐 바꿨음). 채팅 완성(openai)만.
  - 창: 연결 고르기 + 프리셋(지금 프리셋 이름만 보임), 문단 체크, 번역 한 줄, "더 바라는 점", 결과 여러 개 ‹ 1/2 ›, 새 문단은 강조 + 원래 글 취소선. PC는 끌어 옮기기·크기(data.place), 폰은 아래에서 올라오는 판(top으로 놓음). 폰은 바깥 누르면 닫힘.
  - 넣기: `swipes`·`swipe_info`에 새 칸(extra는 복사하되 번역·스탬프·토큰 수 같은 그 스와이프만의 것은 뺌, `extra.mst_para_regen` 남김) → `swipe.to(null,'right',{source:'swipe_picker', forceSwipeId})`로 실리태번이 넘기고 저장, MESSAGE_SWIPED가 나가서 Interpres가 새 글을 번역. 받는 중·그 답 고치는 중·창 연 뒤 답이 바뀌면 안 넣음.
  - `tests/conv13.cjs` (PC·폰, 가짜 AI 5006): 버튼은 마지막 답만, 코드 블록 빠진 4문단, 번역 글을 드래그해 열기, 지시가 끝에·카드와 기록은 실리태번 것·답 자체는 기록에 없음, 결과 2개 넘기기, 넣기 → 새 스와이프·나머지 그대로·원래 스와이프 남음·파일 저장·왼쪽으로 넘기면 원래 글. 전부 통과. smoke·conv3 통과. `tests/fake-ai.cjs`가 "Paragraph rewrite task"에 `<pN>`으로 답하고 `/v1/last`로 마지막 요청을 돌려줌.
- **0.1.18** (디스크립션 보기 창, 사용자: 채팅을 안 바꾸는 카드 편집은 실리태번 안쪽이 필요해서 대신 "다른 캐 디스크립션을 열 수 있게" — AU 짜느라 캐릭터를 왔다 갔다 할 때 씀):
  - `card.js`: `/api/characters/get`으로 카드 전체를 서버에서 읽고, `/api/characters/merge-attributes`로 고친 칸만 저장(위쪽 칸과 `data.*` 둘 다, 크리에이터 노트는 `creatorcomment`도, 캐릭터 노트는 `data.extensions.depth_prompt.prompt`). 저장 뒤 실리태번이 기억하는 카드(`characters[]`)도 같게 고침 — 프롬프트는 메모리 카드로 만들고, 원래 편집 칸이 나중에 옛 글로 덮어쓰지 않게.
  - 정보 화면(ⓘ)의 "디스크립션 보기" 버튼(그룹·지금 대화 중인 캐릭터에는 없음). 위쪽 고르는 칸으로 다른 캐릭터로 바로 바꿈. 지금 대화 중인 캐릭터를 고르면 원래 편집 칸(편집 화면)으로.
  - 읽기 화면으로 열리고 칸을 누르면 글 상자. "모두 고치기/모두 접기". 고친 칸은 "고침" 표시, 아래 저장 줄(되돌리기·저장, Ctrl+S). 저장 안 한 고침은 메모리에 남아서 창을 닫았다 열어도 그대로(새로고침하면 사라짐), 나갈 때 알림 한 번.
  - 카드 화면은 실리태번 신호로 다시 그리지 않음(글 상자를 지키려고).
  - `tests/conv12.cjs` (PC·폰): 버튼 보임/안 보임, 7칸, 파일에서 읽음, 대화 그대로, 고침 표시·저장 줄, 닫았다 열어도 초안, 세 칸 저장(파일·메모리), 되돌리기, 고르는 칸으로 다른 캐릭터, 지금 캐릭터는 편집 화면. 전부 통과. conv10·conv11·smoke 통과.
- **0.1.17** (캐릭터 목록 창 2부, 사용자 "2부 진행하자~"):
  - `editor.js`: 실리태번 `#rm_button_selected_ch`를 눌러 지금 채팅의 편집 칸을 채운 뒤 `#rm_ch_create_block`(그룹은 `#rm_group_chats_block`)을 창 안 `.mst-cs-host`로 옮김. 자리 표시(주석 노드)에 되돌림. 빌려 온 동안 칸이 숨겨지면(실리태번이 서랍 쪽을 바꿈) 되돌리고 뒤로.
  - 채팅을 연 채 캐릭터 버튼 → 편집 화면부터(뒤로 = 목록). 지금 채팅이 아닌 캐릭터의 '카드 편집'은 **그 대화를 먼저 연 뒤** 편집 칸을 보여 줌(breeze처럼 채팅을 안 바꾸고 엿보기는 실리태번 안쪽 `this_chid`를 바꿔야 해서 안 함 → 사용자에게 물어봄).
  - CHAT_CHANGED: 편집 화면에서 같은 캐릭터면 다시 채우고, 다른 채팅이면 목록으로(채팅을 연 직후 늦게 오는 신호 때문에 처음엔 바로 목록으로 가 버렸음).
  - `info.js` 대신 `view.js infoHtml` + `data.js details/chatCount`(`/api/characters/chats` simple: 파일 이름만), 큰 사진 `/characters/<avatar>`.
  - `tags.js`: `tags`·`tagMap`을 바로 고치고 `saveSettingsDebounced` + 실리태번 목록 다시 그리기. 태그를 폴더로 쓰기 = `#bogus_folders`에 input 신호(실리태번이 저장·다시 그림).
  - 고르기: 복제 `/api/characters/duplicate`, 삭제 `/api/characters/delete`(채팅 파일도 지울지 물어봄, 지금 대화 중인 캐릭터·그룹은 뺌 — 실리태번 원래 삭제는 지금 채팅을 닫아서), tagMap에서도 지움. 페르소나로 만들기는 실리태번이 지금 캐릭터만 받아서 빠짐(지금 캐릭터는 편집 칸의 '더 보기…'에 있음).
  - `manage.js`: 폴더 관리 HTML·손잡이 끌기(손잡이 touch-action none, 신호는 document에서).
  - `tests/conv11.cjs` (PC·폰): 정보 화면·대화 수·태그 떼기/붙이기/새 태그·Escape는 메뉴 먼저, 다른 캐릭터 카드 편집 → 대화 열림·창 안 편집 칸·써서 저장됨·뒤로 두 번·닫으면 서랍으로, 줄 태그 버튼, 고르기(즐겨찾기·태그·복제·삭제에서 지금 캐릭터 빠짐), 폴더 관리(이름·색·종류·끌기·새 폴더·지우기·스위치), 끄기. 전부 통과. conv10(편집 화면 먼저로 고침)·conv6·smoke 통과.

### 사용자 폰 확인 목록 (한꺼번에 하기로 함, 2026-12-17 / 2026-12-19 갈래별로 다시 정리)
사용자가 "나중에 한꺼번에 테스트"하기로 함. 결과를 받으면 줄마다 ✅/❌ 적고 고칠 것. 새 판을 만들면 알맞은 갈래에 더할 것(판 번호를 줄 앞에).
디자인은 다시 하므로, **모양(예쁜지)은 디자인 다시 할 때 보고, 지금은 잘 보이는지·잘 눌리는지·버벅이지 않는지만** 보면 됨.

**① 먼저 볼 것 (최근 고친 것)**
- (2026-12-22) 상태창을 **따로 확장으로도** 만듦: 저장소 `iy-0320/MyStStatus`(혼자 씀, 화면 이름은 **STATUS.exe** — 사용자가 정함). **MST의 상태창은 지우지 않음(사용자 요청)**. 상태창은 계속 여기(modules/status-board)에서 고치고, 그쪽 `tools/sync-from-mst.sh`로 복사. 저장 자리(`mst_status`)가 같아서 만든 상태창이 양쪽에서 보이고, MST 상태창이 켜지면 그쪽이 쉼(head의 `link[data-mst-module="status-board"]`를 봄 → 이 표시를 바꾸면 그쪽도 고쳐야 함). 옵션을 더하면 그쪽 core/settings.js에도 더하기.
- 0.1.138: 폰에서 앨범 표지 사진 고르기 → 뒤로가기 해도 설정 창이 남아 있는지.
- 상태창을 따로 확장으로 빼는 것(사용자 아이디어): 며칠 써 본 뒤로 추천함. 나눠 줄 거면 레퍼에서 딴 그림(img/)을 바꿔야 함. MST에서 빌려 쓰는 것은 ctx(설정·저장·정리)와 core/chat-save.js뿐.
- 상태창 '음악 재생' 넣음(0.1.135), 반응 기다리는 중. **Y2K 창은 0.1.137에서 넣음**(견본 3차 승인 + 고칠 점: 속마음 창 안쪽 흰색, 바탕 흰색+연분홍, 기분 그림 추가). 새 레퍼 원본 12장은 저장소에 안 올림(저장소 공개, 재배포 금지 문구·워터마크 있는 사진은 안 씀); 거기서 딴 작은 그림(img/y2k-*, mood.webp)만 모듈에 있음. 기분 짝 바꾸기 = moods.js의 LIST. 사용자가 정한 짝: D51(칼 든 토끼) = 살의, A11 = 장난, C22 = 나쁜 짓(가스라이팅·회유), A34 = 큰일 남, D24 = 삐짐, A13 = 간호, E11 = 걱정, E41 = 놀람·당황, B44 = 감동, E51(해골) = 아픔 + 피 반창고, E52 = 기쁨의 두 번째 그림, E54 = 언짢음, E42(집) = 휴식 중, E43(차) = 이동 중, 바나나 = 흥분(성인 남자), ♥♥♥ = NSFW, 컴퓨터 = 일, 목욕 = 씻기.
- 0.1.133 떠 있는 상태창 색이 테마를 따라감: 사용자 반응 기다리는 중.
- 0.1.132 상태창 버튼 띠·설정 창 새 모양과 내 틀 도우미(이름표·예시·미리보기): 사용자 반응 기다리는 중.
- 0.1.131: 상태창 재번역 버튼, 누구 상태의 설명(카드·월드인포·직접 쓰기)이 실제 모델 답에 반영되는지, 상태창 언어를 바꾸면 전 상태창이 다른 언어여도 고른 언어로 나오는지.
- 0.1.130: 그림이 붙은 답을 고칠 때 칸 바로 아래에 확인·취소가 뜨는지, 누른 뒤 그림이 남는지.
- 0.1.129: Memoria 연결 옵션을 다시 켜고, 답 뒤에 SceneBook 그림이 나오는지·그림이 상태창 🔄·✎ 뒤에도 남는지·Memoria에 날짜가 들어가는지(줄은 그림이 끝나고 몇 초 뒤에 붙음).
- 실리태번 업데이트 뒤: 채팅 열기·답 받기·저장, 상태창 자동, Interpres·Memoria·QuickActions(드래그 수정)·SceneBook·TCP, 플러그인(로딩 화면)이 그대로인지.
- 0.1.128: 요술봉을 누르면 실리태번 원래 메뉴가 뜨는지, 테마 단축 버튼에 넣은 요술봉 항목이 그대로 눌리는지, 시작 시간이 느려지지 않았는지.
- 0.1.127: 답을 받고 상태창이 만들어진 직후 바로 다른 채팅으로 옮겨도 두 채팅이 다 멀쩡한지, 🔄를 두 번 눌러도 LOADING이 끝까지 보이는지.
- 0.1.126: 번역된 답에서 QuickActions 드래그 수정 → '원문 전환'을 눌렀을 때 고른 번역과 같은 원문 부분이 나오는지(상태창 Memoria 칸 켠 채로).
- 0.1.125: 상태창 설정의 'Memoria가 읽게…' 켜기 → 답 몇 개 받기 → Memoria 창에서 작중 날짜·장소가 상태창대로 잡히는지, 답 화면에 이상한 줄이 안 보이는지, Interpres 번역이 다시 돌지 않는지.
- 0.1.124: 상태창 오른쪽 위 풍선이 없어졌는지, 아래 버튼(번역·다시·고치기)이 은박이랑 어울리는지, 폰에서 누르기 편한지.
- 0.1.123: 상태창 ⚙ 설정의 '누구 상태'에 다른 등장인물 이름 넣기 → ↻ 다시 → 이름 탭이 생기고 사람마다 따로 나오는지, 다른 채팅방은 그대로 {{char}}인지.
- 0.1.122: Interpres를 켠 채로 답 받기 → 상태창이 번역돼서 나오는지, 답의 지구 버튼을 누르면 상태창도 원문으로 바뀌는지, 상태창 🌐 버튼, 일본어 이야기면 일본어가 픽셀 글꼴로 보이는지.
- 0.1.121: MST 설정 편의 탭에서 '상태창'을 켜고 → 요술봉 메뉴 '상태창' 또는 떠 있는 창 ⚙에서 상태창용 연결 프로필 고르기 → 답 하나 받기 → 답 아래에 상태창이 생기는지, 스와이프하면 따로 생기는지, 떠 있는 창이 화면을 너무 가리지 않는지.
- 0.1.118: 도구 탭 '속도 측정'을 껐다 켜고 새로고침 → 꺼져 있을 때 '시작 시간 보기'가 안내만 나오는지, 다시 켜면 재는지. 요술봉 메뉴가 원래대로 잘 열리는지.
- 0.1.117: 터묵스에서 플러그인 설치 명령 다시 → 실리태번 껐다 켜기(터묵스에 'plugin 0.1.8 ready (… fast chat read on)') → 큰 채팅 두세 번 열고 닫기 → '채팅 열기 시간 보기' 결과 보내 주기(서버 준비 시간이 줄었는지, 어느 확장이 오래 걸리는지 이름이 나옴).
- 0.1.116: 큰 채팅(16.85MB)을 두세 번 열고 닫은 뒤 '채팅 열기 시간 보기' 결과 보내 주기.
- 0.1.115: '프롬프트 목록 가볍게'를 다시 켜고, 채팅을 연 상태에서 프리셋 창 토큰 숫자가 나오는지.
- 0.1.114: 터묵스에서 플러그인 설치 명령 다시 → 실리태번 껐다 켜기(터묵스에 'plugin 0.1.7 ready (… no gzip to this phone on)') → 새로고침 몇 번 → '시작 시간 보기'의 '최근 5번' 줄과 JS-Slash-Runner 시간. 웹뷰 앱 로고 그대로인지, 채팅 열고 닫기가 빨라졌는지.
- 0.1.112: 터묵스에서 플러그인 설치 명령 다시 실행 → 실리태번 껐다 켜기 → MST 속도 탭에서 '파일 보관소' 켜기 → 새로고침 두 번 → 세 번째 새로고침 직후 '시작 시간 보기'. 확장이나 실리태번 업데이트 뒤에도 잘 켜지는지.
- 0.1.111: 도구 탭 '느린 곳 찾기' → '계정 사진 작게 정하기' 누르고 다음 시작에 /api/users/me가 빨라졌는지. '설정 크기 보기' 결과 맨 아래 tavern_helper·scenebookSettingsHistory 안쪽 보내 주기.
- 0.1.110: 새로고침 직후 '시작 시간 보기' → 'MST 기능 켜기' 칸 시간이 줄었는지, 각 줄에 '파일 기다림 / 켜는 일'이 나오는지. (확장 관리에서 Image Generation을 껐다면 stable-diffusion 줄이 없어졌는지.)
- 0.1.109: 새로고침 직후 '시작 시간 보기' → TCP 시간이 줄고 '확장 다 켠 뒤 실리태번 마무리' 줄이 새로 나오는지. config.yaml에서 lazyLoadCharacters를 켰다면 캐릭터 목록 창에서 카드 글이 잘 보이는지.
- 0.1.108: 새로고침 직후 '시작 시간 보기' → 맨 위 확장 아래 '그사이 오래 걸린 요청'과 '다음 차례' 줄을 보내 주기.
- 0.1.107: 확장 업데이트 → 새로고침 직후 '시작 시간 보기'(실리태번 준비 끝 시간, TCP 몫, 'MST 기능 켜기' 줄). 편의 기능(층 관리기·캐릭터 선반 등)이 켜진 뒤 1~2초 안에 잘 나오는지.
- 0.1.106: 새로고침 직후 '시작 시간 보기' → 맨 위 확장 옆 (파일 기다림 …, 폰이 바쁨 …) 값을 알려 주기.
- 0.1.105: 새로고침 직후 '시작 시간 보기' → '확장별로 켜는 데 걸린 시간' 목록을 보고 안 쓰는 무거운 확장 끄기.
- 0.1.104: 확장 업데이트 + 플러그인 설치 명령 다시 + 실리태번 재시작 → 요청 줄이기가 켜져 있는지 확인 → 새로고침 직후 '시작 시간 보기'에서 '설정'이 1개(약 12MB)로 줄었는지. QR 세트·월드인포 목록이 그대로 나오는지.
- 0.1.103: 터묵스에서 플러그인 설치 명령 한 번 더 + 실리태번 재시작 → 도구 → 프리셋·테마 보관함에서 안 쓰는 프리셋·테마 보관 → 새로고침 → '시작 시간 보기'로 얼마나 빨라졌는지.
- 0.1.102: 도구 → 느린 곳 찾기 → '설정 크기 보기'와, 큰 채팅방에서 '채팅 크기 보기'를 다시 눌러 결과 복사해서 알려 주기.
- 0.1.100: 도구 탭 → 느린 곳 찾기 → '채팅 크기 보기'(큰 채팅방에서), 새로고침 직후 '시작 시간 보기'. 결과 복사해서 알려 주기.
- 0.1.99: 추론칸 펼치면 달밤 하늘이 다시 크게 깔리는지, 별-눈-별 구분선. 진한 색 태그 글씨가 보이는지. 층 관리기 고치기 탭 '앞 대화 몇 턴' 글씨. 처음 들어갈 때 시작 화면이 다 그려진 뒤 사라지는지.
- 0.1.98: (메인 옮기고 확장 업데이트 + 터묵스 설치 명령 다시 + 실리태번 재시작 뒤) 처음 들어갈 때 그림이 처음부터 같이 뜨는지, 깜빡임 없이 다 그려진 로비로 한 번에 부드럽게 넘어가는지, 물결 빛이 일렁이는지. 대화를 옮길 때 수영장 로딩 물결도.
- 0.1.97: 바로가기 줄 위 점선이 없어졌는지, 내 메시지 글이 봇 메시지와 같은 왼쪽에서 시작하는지, `코드` 글씨가 연보라 바탕에 잘 읽히는지, 추론 칸을 펴면 상자 선·큰 달 그림 없이 가장자리가 흐리게 퍼지는지.
- 0.1.96: 확장 서랍의 MyStTheme 띠를 누르면 따로 창이 뜨는지, 탭(편의·최적화·테마·도구)과 검색이 되는지, ×·바깥·뒤로 닫히는지, 창을 닫으면 확장 서랍이 그대로 있는지. 폰 키보드가 올라와도 검색칸이 보이는지.
- 0.1.95: 메시지 사이가 넓어지고 ⋯가 말풍선 위 여백 오른쪽에 늘 보이는지, ⋯ 메뉴의 지우기가 ×인지. MST 설정 → 드림 테마 → '메시지 ⋯ 메뉴 자리'에서 '말풍선 안'으로 바꾸면 예전처럼 되는지. '⋯ 옆에 꺼내 둘 버튼'에서 고른 버튼이 ⋯ 옆에 나오고 눌리는지.
- 0.1.94: 채팅 들어갈 때 로딩 화면에 구름이 없는지. 첫 시작 화면은 플러그인을 다시 설치한 뒤에 확인.
- 0.1.93: 파란 알림창에 달·별 누끼가 없어졌는지.
- 0.1.92: 채팅 화면(과 로비) 배경에 구름이 안 보이는지.
- 0.1.91: 키보드가 올라오고 내려갈 때 입력창이 더 매끄럽게 따라오는지(덜 끊기는지), 입력창 숨기기·마법봉 바로가기가 전처럼 되는지.
- 0.1.90: 입력창 위 바로가기 줄 아이콘이 얇은 선 아이콘(테마 잉크색)인지, 누르거나 켜진 버튼이 연보라 둥근 칸인지, 줄 위 선이 연보라 점선인지. 안 바뀐 아이콘이 있으면 캡처해서 알려 주기.
- 0.1.89: 확장 창 MyStTheme 머리가 달밤 띠(아래로 흐려짐)인지, '▶ MyStTheme v…'가 잘 읽히는지, 펼치면 ▶가 ▼로 도는지.
- 0.1.88: 확장 창의 MyStTheme 칸이 처음엔 접혀 있고 다른 확장처럼 ⌄(접힘)/⌃(펼침)인지, 제목 옆에 작은 버전이 보이는지.
- 0.1.87: 말풍선이 둥근 상자 대신 **위아래 가로줄이 화면 끝까지 그어진 띠**로 보이는지(옆줄 없음, 메시지 사이에 두 줄). 풍선·별·구름 스티커가 말풍선에서 없어졌는지. 글이 줄에 붙거나 가려지지 않는지.
- 0.1.86: 확장 창·채팅·다른 창 어디에도 스크롤 막대가 안 보이는지, 스크롤은 잘 되는지, 창을 열고 내려도 폭이 안 바뀌는지.
- 0.1.85: 이름을 눌러 나오는 '답 정보' 알림의 위아래 여백이 같은지, 낱말이 중간에서 안 끊기는지, 끝 장식이 혼자 한 줄에 있지 않은지.
- 0.1.84: 추론 띠에 '▶ DREAMING…'만 있고 펼치면 ▼로 도는지. 펼친 칸에 분홍·하늘 겹선이 없는지. **처음 펼 때 깜빡이지 않는지.** 홈 화면 갔다가 돌아왔을 때 화면이 오르락내리락하지 않는지(돌아온 직후 1초 안에 키보드를 열면 입력창이 늦게 올라올 수 있음).
- 0.1.83: 메시지를 세 번 톡 해서 고치기를 열었을 때 말풍선이 화면에 그대로 보이는지(빈 화면이 안 되는지). 입력창이 숨어 있던 상태에서 고치기를 열어도 괜찮은지. 톡 하면 입력창이 아주 살짝(0.4초) 늦게 숨는 게 거슬리지 않는지.
- 0.1.82: 접힌 추론 띠 아래에 선이 없고 스르르 사라지는지. 펼치면 위에 큰 달밤 + 그 위에 DREAMING 글과 은은한 흰 단추 3개인지(눌리는지).
- 0.1.81: 추론 칸이 접혔을 때 얇은 달밤 띠(위 진하고 아래 연함)로 보이는지, 글씨가 잘 읽히는지, 화살표가 보이는지. 펼치면 띠 오른쪽에 동그란 단추 3개(모두 접기·복사·연필)가 예쁘게 들어가 있는지, 연필로 고칠 때 ✓·휴지통·✕만 보이는지.
- 0.1.80: 입력창이 내려가고 올라올 때 **말풍선 폭·글자 줄 수가 그대로인지**(오른쪽에 긴 스크롤 막대가 새로 안 생기는지). 채팅을 누르면 숨기만 하고, 다시 나오는 건 아래 손잡이로만인지. QR 창·다이얼·프리셋을 누를 때나 열려 있을 땐 안 숨는지.
- 0.1.79: 채팅(메시지 위든 빈 곳이든)을 톡 누르면 입력창·↻·다이얼·→가 **아래로 쏙 내려가고** 얇은 무지개 손잡이만 남는지, 채팅이 그만큼 길어지는지. 손잡이나 채팅을 다시 누르면 올라오는지. 메시지 버튼(연필 등)·링크·그림을 누를 땐 안 숨는지. 설정에서 끄면 안 숨는지. **문단 터치 원문보기 스크립트와 겹치는지**(문단을 누르면 원문도 뜨고 입력창도 숨을 수 있음 — 불편하면 말해 주세요). 추론 칸: 접힌 알약에 작은 커튼 문, 펼치면 달 뜬 밤하늘 + DREAMING 글씨가 보이는지.
- 0.1.78 (0.1.79에서 되돌림, 볼 필요 없음): 채팅 화면에서 입력창과 ↻·다이얼·→ 줄이 투명하게 숨어 있는지. 그 자리를 누르면 스르르 나타나고, 그 첫 번째 누름에 ↻·→가 실행되지 않는지. 나타난 뒤에는 바로 눌리는지. 입력칸을 누르면 바로 키보드가 뜨고, 키보드를 닫으면 2~3초 뒤 다시 사라지는지. 퀵리플 판·다이얼을 연 동안은 안 사라지는지.
- 0.1.78: 사용자 요청(2026-12-19) **입력창 숨기기를 새 방식으로 바꿈** (0.1.73 '빈 곳 누르면 아래로 내리기'와 손잡이는 없앰, 사용자: "다 숨기고 새 방식으로"). `tuck.js`를 새로 씀: 입력창과 동그라미 줄(↻·다이얼·→)이 **자리는 그대로, 투명하게만**(opacity 0) 있음. 그 자리를 누르면 0.6초에 걸쳐 나타나고, 글 쓰는 동안·다이얼·퀵리플 판·프리셋 판이 열린 동안은 그대로, 마지막으로 누르고 2.5초 뒤(키보드 닫힌 뒤) 다시 사라짐. **숨어 있을 때 버튼을 누르면 나타나기만 하고 버튼은 안 눌림**(↻·→가 모르고 눌리지 않게, 사용자에게 설명함). 입력칸을 누르면 바로 쓸 수 있음. 옵션 `tapHide` 이름 그대로, 설명만 바꿈(기본 켬). 끄면 늘 보임. 시험 tests/theme18.cjs를 새 방식으로 다시 씀.
- 0.1.77: 말풍선에 겹선·이름 흔들림이 없어졌는지. 내 메시지 인용(>)은 풍선 칸, 봇 답 인용은 커튼 칸인지. 코드 칸(```)이 memo.txt 창 + 고양이로 보이고 복사 버튼이 눌리는지. 알림 네 가지(파랑·초록·주황·빨강)가 견본처럼 나오고 표정이 붙는지, 누끼가 글을 가리지 않는지, 알림이 버벅이지 않는지.
- 0.1.76: '바꾸기' → '＋ 올리기'로 폰 사진·움짤·영상 여러 개가 갤러리에 들어가는지(큰 영상은 오래 걸릴 수 있음). 그림을 꾹 누르면 체크가 생기고, 더 눌러 여러 개 골라 '지우기'로 한꺼번에 지워지는지. '취소'면 아무것도 안 지워지는지. 꾹 누를 때 폰 '이미지 저장' 메뉴가 안 뜨는지. 그냥 누르면 예전처럼 고르기만 되는지.
- 0.1.74: 반달 → 프리셋에서 다른 프리셋을 누르면 '함께 보낼 것' 토글이 바로 바뀌는지. 토글을 켜고 끈 뒤 실리태번 세부 값 창에도 똑같이 보이는지, 새로고침해도 그대로인지.
- 0.1.73: 채팅 빈 곳(말풍선 사이·옆)을 누르면 입력창이 숨고 손잡이만 남는지, 손잡이를 누르면 다시 나오는지. 메시지를 누를 때(⋯ 메뉴)·키보드가 떠 있을 때는 안 숨는지.
- 0.1.41: 반달 → 도구판(≡)에서 '확장 장바구니'를 누르면 열리는지.
- 0.1.72: 입력창 옆 QR 아이콘(⌃)을 누르면 MST QR 판이 열리는지 ✅ (2026-12-19 사용자 "이제 qr 잘 나와").

**② 속도·발열 (사용자가 렉에 예민 → 가장 중요)**
- 0.1.55·0.1.56: **발열이 줄었는지**(10분 이상 채팅). 꾸밈이 멈춰 있다가 가끔 잠깐 움직이는지, 테마 설정 '꾸밈 움직임' 세 가지.
- 0.1.42·0.1.45: 긴 채팅에서 버벅이지 않는지(무거우면 '꾸밈 움직임' 끄기 → 다 멈춤).
- 0.1.66: 답이 들어오는 동안(스트리밍) 버벅임이 줄었는지, '긴 채팅 가볍게'를 켜면 더 가벼운지, 창·마법봉·확장 서랍을 **처음** 열 때 깜빡임이 없어졌는지(0.1.57에서 물어본 깜빡임).
- 0.1.64: 답이 뜨는 순간 버벅임이 줄었는지(메시지 먼저 그리기). breeze 서버의 '메시지를 먼저 그리기'는 꺼도 됨.
- 0.1.58: '가벼운 화면'을 켜고 PO를 끈 뒤 예전 PO만큼 가벼운지, 키보드를 올렸다 내릴 때 화면이 안 흔들리는지, 버튼이 한 번에 눌리는지.
- 0.1.59: 채팅 파일 창을 두 번째 열 때 바로 뜨는지, 사용자 CSS 편집기(폰 키보드로 쓰기 편한지, 테마 바꿀 때 덜 버벅이는지), 프리셋 화면 '프리셋 설정' 접기.
- 0.1.65: MST 설정 → 문제 해결 → '무거운 CSS 규칙 세기' 결과 알려 주기(2026-12-18 한 번 받음: ST-QuickActions 1개).

**③ 입력창·다이얼·QR**
- 테마 2-1 (0.1.25~26): 키보드 위 입력칸 ✅, 말풍선 누르면 ⋯ → 메뉴 ✅, ↻ = 재생성, 스와이프 표시 끄고 켜기.
- 0.1.30: → = 글이 있거나 마지막이 내 글이면 보내기, 봇 답 뒤 빈 입력칸이면 이어 쓰기 ✅(2026-12-18 "→ 버튼이 내 글에 답을 안 붙임").
- 0.1.29: 원문 보기 스크립트 켠 채로 세 번 탭 → 고치는 칸 열림, 취소·확인 줄이 하나만 ✅(2026-12-18).
- 0.1.39: 입력창이 두 줄(위 글 칸, 아래 아이콘)인지, 재단사를 켜면 재단사 줄 수 설정대로인지, 재단사 끄고 Interpres 번역 아이콘이 안 깨지는지, 테마 설정 '입력창 모양: 한 줄'.
- 0.1.49~50: 테마 설정 '입력창 보내기 버튼 보이기'를 끄면 ↑가 사라지고 →·엔터로 보내지는지.
- 0.1.69: 입력창 안내 글이 안 보이는지(연결 끊김 글은 보임).
- 테마 3단계 (0.1.31): 다이얼 → 반달 버튼 7개가 손가락에 잘 눌리는지(양 끝이 화면 가장자리에 걸침), 도구판 스크롤, 마법봉 칸에 쓰시는 확장 버튼이 다 나오는지(작은 메뉴가 뜨는 것도), 위 막대 없이 서랍 열고 닫기, 서재 = 캐릭터 목록 창.
- 0.1.44: 꺼내기 → 마법봉 → 목록에서 누르면 그 확장이 열리는지.
- 테마 4단계 (0.1.32): 퀵리플 판이 키보드 자리에 맞는지(높이), 'QR 정리'류 컨텍스트 메뉴가 📁로 보이고 안의 퀵리플이 똑같이 도는지(이어 달기 포함), 폴더 만들기·고치기·풀기, 꾹 눌러 편집기.
- 0.1.57: ⌃ 버튼으로 퀵리플 판이 열리고 닫히는지(로비에서도, 0.1.66).

**④ 세로창·그림·NAI**
- 테마 2-2 (0.1.27): 세로창 때문에 채팅 폭이 좁지 않은지, 갤러리 그림·움짤 고르기, 캐릭터 에셋 확장 `{{img::}}` 태그로 표정 바뀜, 빠른 버튼 = 퀵리플 줄 숨기기/보이기.
- 테마 2-3 NAI (0.1.28): 이미지 생성 소스를 NovelAI로 → 답 오면 그림이 나오는지, 표정·자세가 답과 맞는지, 그림체가 씬북+와 비슷한지, 머리 프롬(prefix)이 안 겹치는지, 씬북+ 연결 프로필(Vertex AI면 실패할 수 있음) 요청이 되는지.
- 0.1.36: NAI 그림이 길쭉하게 틀에 맞는지(Anlas 안 드는지), 바꾸기 → 위치 맞추기 끌기·확대·저장 ✅(2026-12-18), 세로창 탭이 열 때·닫을 때 같은 높이인지 ✅.
- 0.1.67: NAI 그림 배경이 분위기 맞는 단색·간단한 배경인지.
- 0.1.69·0.1.66: 그릴 때 위 알림이 안 뜨고 '그리는 중…'만 나오는지, 누르면 멈추는지.
- 0.1.60·0.1.62: 로비에서 세로창 탭이 보이고 열리는지, 페르소나 사진·이름, 탭을 눌러 열 때 캐릭터 화면이 같이 안 열리는지.
- 세로창에 버튼 5개 + 꺼내기가 화면에 다 들어가는지(0.1.32).

**⑤ 프리셋·프롬프트**
- 0.1.70: 프리셋 창에서 꺼진 줄 이름이 읽히는지, 스위치가 또렷하고 누를 때 바로 바뀌는지. 프리셋 창 손가락 스크롤 ✅(2026-12-18).
- 0.1.38: 세로창 달 프리셋 → 세부 값 서랍, 반달 ☰ 프리셋 → 프리셋 창, 꺼내기에서 로어북·서식·연결·세부 값.
- 0.1.32: 프리셋 판에서 프리셋 바꾸기와 프롬프트 켜고 끄기가 실제로 저장되는지, 프리셋이 많을 때 목록 길이.
- 0.1.61: '월드북 폰 화면'에서 항목이 두 줄인지, 위치를 @D로 바꾸면 깊이 칸이 나오는지.

**⑥ 로딩·로비·플러그인**
- 0.1.63·0.1.64: 플러그인 설치 ✅(2026-12-18). 처음 켤 때 처음부터 수영장 화면인지(흰 카드·'초기화 중...' 번쩍 없음), 켤 때마다 카오모지가 바뀌는지. breeze '로딩 화면'은 꺼야 함.
- 0.1.53: 다른 채팅을 열 때 동네 로딩(빨리 열리면 안 나오는 게 맞음), 로딩을 누르면 닫히는지.
- 0.1.52·0.1.54: 대화를 닫은 로비가 채팅과 같은 배경인지, 최근 채팅 창(이름이 길 때 제목줄, 핀·연필·× 칸이 잘 눌리는지(17px로 작음), 고정한 채팅 하늘색, 누르면 열림).
- 0.1.38: 대화를 닫으면 로비 카오모지·말풍선·나(누르면 페르소나).

**⑦ 창·서랍이 잘 보이고 잘 눌리는지 (모양은 디자인 다시 할 때)**
- 0.1.35: 위 막대 서랍들(연결, AI 응답, 서식, 로어북, 페르소나, 배경, 확장, 사용자 설정)의 글·버튼·체크박스·슬라이더가 잘 보이고 눌리는지, 서랍 아래쪽이 안 잘리고 끝까지 스크롤되는지. 캐릭터 편집 화면, 실리태번 확인 창·이름 입력 창.
- 0.1.36·0.1.53: 서랍 ✕로 닫히는지 ✅, ✕가 사진 띠 위 오른쪽에서 잘 눌리는지.
- 0.1.33·0.1.34: 캐릭터 목록·채팅 파일·층 관리기·프리셋 폴더·연결 프로필 목록·문단 재생성·답 정보(도장)·'월드인포 n'·월드인포 찾아 바꾸기·MST 설정 창의 글씨가 잘 보이는지(흰 바탕에 너무 흐리지 않은지), 직접 고른 폴더·태그 색은 그대로인지, 고치기 아래 취소·확인.
- 0.1.48: 폰 화면 맨 위(시계 줄)·맨 아래가 아직 하얀지, 0.1.55: 앱 위·아래 막대가 화면 색과 같은지(안 바뀌면 앱을 껐다 켜기).
- 0.1.55: 아이콘이 가는 선으로 바뀌었는지, 모르는 아이콘이 네모·빈칸으로 나오지 않는지(있으면 캡처).
- 0.1.42: Interpres 번역문·상태창 코드블록에서 꾸밈이 괜찮은지.
- 꾸밈 모양 확인(0.1.42~0.1.51, 0.1.67, 0.1.69 알림·추론 칸)은 디자인을 다시 하므로 그때 새로 봄.

**⑧ 예전 모듈 (아래 "아직 안 한 것 / 열린 일"의 "사용자 확인" 줄)**
- 캐릭터 목록 창, 요술봉 서랍, 채팅 파일 창, 프리셋 폴더, 문단 재생성, 월드인포 찾아 바꾸기, 층 관리기, 연결 프로필 목록, 폰 입력 다듬기, 아이패드 사파리(지금은 폰만 테마).

### 아직 안 한 것 / 열린 일
- **(2026-12-19 사용자 요청 묶음, 설명 뒤 하기)** ① 프리셋을 바꾸면 토글 목록이 늦게 바뀜(재 볼 것). (②③④⑦⑨는 0.1.69, ⑥은 0.1.70, 빈 곳 누르면 숨기기는 0.1.73) 남은 차례(사용자 "1번부터 차례대로"): ~~프리셋 토글 늦음~~(0.1.74) → ~~도구판 ≡ 확장 버튼~~(0.1.41에 이미 고침, 폰 확인만) → ~~그림 바꾸기 창 갤러리 꾹 눌러 지우기~~(0.1.75). 꾸미기는 미룸("꾸미기는 답이 없으니까 미뤄두자"). ⑤ 질문: 그린 그림 지우는 법(그림은 실리태번 갤러리에 저장됨 → 캐릭터 ⋯ → 갤러리에서 지움, 우리 창에 지우기 버튼 넣을지), 움짤·영상 넣는 법(갤러리 올리기가 image/*,video/* 받음). ⑥ 배경·빈 곳을 누르면 아래 입력창·버튼 숨기고 아래쪽을 누르면 다시. ⑦ 추론(생각) 보기 칸을 테마에 맞게(지금 검은 상자 '2분 동안 생각함'). ⑧ 프리셋 화면의 꺼진 항목 글씨가 너무 흐림, 토글 스위치가 번져 보임 → 자잘한 버튼·스위치를 테마에 맞게, 사용자가 준 사진 누끼 활용. ⑨ 대사 빛 번짐 빼기(눈 아픔), 말풍선이 가끔 흔들리는 효과(mst-wc-glitch) 빼기 — 글 있는 말풍선은 가만히, 꾸밈 요소만 움직임. ⑩ 사용자가 누끼용 사진 11장 더 줌(분홍 식당과 물, 분홍 구름 동네, 풍차와 분홍 집, 분홍 사무실 창, 구름 전철, 분홍 나무 동네, 풍선과 복사기, 눈길 마네킹, 풍선 방과 흔들말, 눈 천장 백화점, 달밤 커튼 문) — `/root/.claude/uploads/<세션>/` 에만 있음(세션 지나면 사라짐).
- 0.1.77: **디자인 9차 견본을 테마에 넣음** (사용자가 견본 9-1~9-8에서 고름, 2026-12-19). 새 파일 `modules/dream-theme/deco9.css`(style.css 맨 끝 @import, deco.css를 덮음) + `toastkao.js`(알림 표정). ① **말풍선 글리치 뺌**: 테두리 분홍·하늘 겹선, 채팅 속 이름 겹침·끊김, 날짜 색 번짐 없앰(**세로창 그림 밑 이름은 예전 글리치 그대로** — 사용자 요청) → 연보라 선 + 안쪽 흰 선. motion.js의 '때때로' 순간 중 말풍선 겹선(bx)·이름 끊김(bn) 지우고, 흔들림(bq)은 메모창만. ② **내 말풍선**: 왼쪽 위 분홍 풍선 + 오른쪽 위 노란 별(::after 한 장). ③ **인용**: 내 메시지 안 = 하얀 칸 + 통째 풍선 2개(33번), 봇 답 안 = 31번 커튼 천막(위 레이스 띠는 이음새 없이 반복, 양옆 커튼 두 겹). ④ **메모창**(코드 칸): 10번 창 제목줄(라벤더로 색 바꿈)·✕ 누끼, 창 겹그림자·글씨 색 번짐·가는 줄무늬(글리치는 여기로), 창 위에 눈 많은 검은 고양이(::after에 ✕와 같이). 복사 버튼은 남김. ⑤ **알림창**: 종류마다 연한 색·점선·가운데 정렬·큰 누끼(::before) + 작은 누끼 여러 개(::after 한 장에 겹쳐 그림). 파랑 = 우체통·작은 집·구름·달·웃는 별, 초록 = 티파티(칸 안 오른쪽)·풍선 다발·구름·연두 풍선, 주황 = 구름 위 문(크게, 오른쪽 아래)·옛날 모니터·물음표 문·분홍 풍선·구름, **빨강 = 어둡고 음산하게**(지지직 결, 검은 고양이, 사다리 문, 붉게 번지는 제목). 표정: ( ˘ω˘ ) / (｡•̀ᴗ-)✧ / (°ロ°;) / ( ⊙ _ ⊙ ) — 제목 앞에 붙이고, 제목이 없으면 표정만 한 줄. style.css 6번 칸은 색 변수만 남김. 그림은 img/에 줄여 넣음(약 150KB).
- 다음: 디자인 계속 (말풍선·인용·메모·알림은 9차로 정함). 남은 곳은 design/README.md 견본 표와 사용자 말을 보고 정하기. 시작 전 design/README.md 읽기.
- **(남은 속도 일)** 확장 서랍 프레임은 대부분 실리태번 자체 그리기(0.1.68에서 MST 선택자 비용은 줄임).
- **(2026-12-18) 사용자가 사진 13장을 줌** (구름 위 EXIT 문, 분홍 집과 노란 언덕, 분홍 사무실, 풍선 사무실, 산 창문 앞 의자, 밤 꽃밭 탁자, 사다리 위 문, 분홍 하늘 전철, 무지개와 ? 문, Exit? 아치, 언덕 위 집들, 잠옷과 TV 정원, Hello 창과 눈 고양이 부엌). "누끼 마음껏 활용해서 배치", 마지막 사진의 **윈도우 창 느낌(Hello / OK·Cancel 대화창)이 좋다**. → 사용자: 저장소는 비공개로 둠(업데이트할 때만 잠깐 공개) → 사진은 img/에 넣기로. 입력창 아이콘은 답이 없어 원래 그대로. 0.1.49에서 채팅에 넣었다가 0.1.50에서 뺌(채팅 화면엔 배경 더 넣지 말 것). 0.1.51에서 고른 6장을 원래 색으로 창·로비에 넣음. 다음: 로딩 창(사용자: 처음 들어갈 때·다른 채팅으로 옮길 때, 보통 들어갈 때가 김 → 언제·어느 시안인지 설명하고 정하기) + Hello 창 느낌 확인 창.
- **위어드코어 견본 2 (2026-12-18)**: 사용자 = 구름 초록 테두리가 너무 두꺼움 → 사용자가 준 집 사진(얇은 색수차) 정도로. 구름 3장을 PIL로 다시 만듦: 모양을 흐림+문턱값으로 둥글게(구멍 메움, 옛 테두리 깎음), 몸통은 원래 명암 55% + 라벤더 흰색 45%, 뒤에 청록(-2,-1)·분홍(+2,+1)·노랑 옅게 어긋난 그림자 → 사용자: "구름 개이쁘다". 이름 = 사용자: "그라데이션 좋긴 한데 노이즈도" → 진한 홀로그램 글씨(--mst-wc-holo-ink) + 필름 그레인 SVG를 같이 글자 모양으로 자름 + 청록·분홍 1px 갈라짐.
- **위어드코어 견본 1 (2026-12-18, 사용자 확인 기다림)**: 사용자 답 = 사진 조각 써도 됨(테마 색감으로 조정해서), 분위기 = 위어드코어. `modules/dream-theme/img/`에 로딩 시안 사진을 채도↓·밝기↑·라벤더 섞어 다시 저장(cloud1~3, water, arch, house, glitter webp). deco.css를 다시 짬: 장면 = 사진 아치 문·떠다니는 홀로그램 구름 2·이상한 문구 한 줄(WC_CAPTIONS에서 무작위, 색 번짐·깜빡임)·비네트+과다노출, 말풍선 = 뿌연 유리(backdrop blur 7px)+홀로그램 테두리(::before 링 mask, 천천히 흐름)+오른쪽 위 구름 사진(::after, 둥실), 이름 = 홀로그램 글자+색 갈라짐, 시간 = 캠코더 날짜(VT323, 주황, ▶), "대사" 빛 번짐, *생각* 안개, 인용 = 홀로그램 막대+신호 번짐, 코드블록 = 옛날 시스템 창(memo.txt, _ □ ×). VT323을 FONT_URL에 더함. deco 옵션은 아직 기본 꺼짐, theme13 검사는 옛 꾸밈 기준이라 견본 확정 뒤 고칠 것. 시간 글이 길어 잘림(…) → 확정 때 손볼 것.
- **로딩 화면 시안 2장 받음 (2026-12-18, 사용자가 다른 세션에서 넘겨줌).** 같은 캔버스(slug `5eceedca-7894-48b0-836d-5041c3902ee9`, 링크 id `Ci2UZ7oHJ7LitHqmgzUzWk`)의 `project/PL-Loading.dc.html`(꿈속 수영장, #page-pool: 아치 문 안 풀밭·하늘, 떠다니는 거울 조각, 구름, 얼굴 문자, "물 아래로 내려가는 중 / 물결이 잦아들면 들어갈게", 가는 진행 막대, 아래 반은 물결 사진)과 `project/TN-Loading.dc.html`(꿈속 동네, #page-town: 구름, 얼굴 문자, "골목을 지나는 중 / 길에 무지개가 번졌어", 진행 막대, 분홍 집·나무 덤불·반짝이 길). 예전에 내보낸 HTML/CSS는 깨졌으니 쓰지 말 것. 그림은 파일 안에 webp로 들어 있음. 렌더 사진: scratchpad/design/PL-Loading.png, TN-Loading.png. 언제 띄울지·둘 중 무엇을 쓸지는 사용자에게 물어봄.
- **도구판의 ≡ 메뉴 확장 버튼이 안 열림** (2026-12-18 사용자: 확장 장바구니 KKANGG0202/ST-Batch-Manager). 원인: tools.js가 `$(el).trigger('click')`로 누르는데, jQuery는 `<a>`에서 진짜 click을 안 보내서 addEventListener로 단 다른 확장 처리기가 안 돎. → **0.1.41에서 이미 `el.click()`(진짜 클릭)으로 고쳐 둠**(노트만 안 고쳐졌었음). 2026-12-19 시험용 실리태번에 ST-Batch-Manager(b62298d)를 깔고 반달 → 도구판 → '확장 장바구니' 누르면 장바구니 창이 열리는 것 확인($S/cart.cjs). 사용자 폰(메인 0.1.72)에서 다시 확인 받기.
- 사용자 폰 확인 끝 (2026-12-18): 프리셋 창 스크롤 ✅, 세로창 탭 높이·그림 위치 맞추기·서랍 ✕ ✅, → 버튼이 내 글에 답을 안 붙임·문단 터치 스크립트와 세 번 누르기 ✅.
- **테마 시안 받음 (2026-12-17): "A 세트 · 하늘 복도" 드림코어.** 사용자 디자인 캔버스 아티팩트 slug `5eceedca-7894-48b0-836d-5041c3902ee9`, 페이지 `aset`. 읽을 파일 7장: `project/AS-Lobby|AS-Chat|AS-ChatClosed|AS-QuickReply|AS-Presets|AS-Shortcuts|AS-Tools.dc.html` + `project/canvas.json`. 예전에 내보낸 HTML/CSS는 깨졌으니 쓰지 말 것, 캔버스는 고치지 말 것(다른 세션 전달). 파일은 `<x-dc>` 형식이라 `{{t1}}` 같은 자리는 같은 파일의 DCLogic이 채움 → 그대로 보려면 `artifact-type/dc-runtime.js`를 `support.js`로 옆에 두고 크롬으로 열면 됨(390×844 폰 화면만 있음). RIDIBatang 글꼴(jsdelivr)은 이 환경에서 막힘.
  - 화면: 첫 화면(반달 위 최근 캐릭터·가운데 "이어서 대화"·서재·프리셋·새로), 채팅(왼쪽 세로창 = 캐릭터 전신 그림·이름·바꾸기·바로가기 버튼 최대 5개·‹ 손잡이로 닫기, 닫히면 작은 탭), 아래 다이얼(↻·다이얼·→ + 입력 칸), 다이얼을 펼치면 반달 버튼 7개(로비·서재·프리셋·퀵리플·다시·도구판·설정) + 위에 전체 도구판(검색, 이 답변/이 대화/마법봉/설정 묶음), 퀵리플(키보드 자리 버튼판, 세트 탭, 누르면 보내기·꾹 누르면 고치기), 프리셋(목록 + 함께 보낼 것 토글 + 로어북·서식·연결·세부 값), 꺼내 놓을 메뉴(세로창 바로가기 고르기, 5개까지).
  - 색·글꼴: 바랜 하늘색·라벤더·크림 파스텔, 필름 노이즈, 구름·무지개·체크 바닥·아치 문, 본문 Gowun Dodum, 제목 글꼴 고르기(흑백사진·기랑해랑·나눔손글씨 붓·동해 독도·연성), 얼굴 문자 Gaegu.
  - 사용자 결정 (2026-12-17):
    - **컨셉은 드림코어.** 참고 사진(사용자 제공): 분홍 수영장과 아치, 풀밭 속 아치·거울 조각, 분홍 실내 수영장 미끄럼틀(물결 빛), 색수차 번진 구름과 줄지은 집, 무지개 빛이 비친 분홍 집 골목, 반짝이 길. 색은 **지금 A 세트 색 하나만**(어두운 판 없음).
    - **글꼴은 나중에 전부 고를 수 있게.** 지금은 디자인만.
    - **첫 화면(로비) 시안은 사용자가 고칠 것** → 고친 뒤 의견 달라고 함. 그 전엔 만들지 말 것.
    - **일단 폰만.** PC·아이패드는 테마를 안 씌우고 지금 모양 그대로.
    - **테마는 켜고 끌 수 있어야 함**(다른 실리태번 테마를 쓸 수도 있어서) → 테마·꾸미기 칸의 모듈 하나, 꺼지면 안 불러옴.
    - **편의 기능(지금까지 만든 모듈들)도 테마에 맞게 전부 다시 다듬음.** 모양(둥글기·카드·간격·버튼)은 MST 테마 디자인을 따르고, **색은 켜진 테마를 따라감**: 공통 색 이름표(`--mst-*`)를 두고, MST 테마가 꺼져 있으면 실리태번 테마 색(SmartTheme 변수)을, 켜져 있으면 하늘 복도 색을 넣음.
    - **세로창 캐릭터 그림은 고를 수 있게**: 캐릭터 카드 사진 / 캐릭터 에셋(표정 그림 등) / NAI에 실시간으로 요청(그 캐릭터의 표정과 몸이 보이는 그림을 프롬프트로 짜서).
- **실기기 확인은 테마를 시작한 뒤에 한꺼번에** (2026-12-17 사용자: "자잘한 테스트들은 테마 시작하고 나서 해보자 어차피 만들다가 충돌나면 고쳐야하니까"). 원래 확장에서 MST와 겹치는 기능은 사용자가 다 끔(breeze 서버 기능·PO 6개·바이바이 켜 둘 것 목록은 그대로). 다음 할 일 = 테마 2단계, 사용자가 화면 방향을 주면 시작. → 시안 받음, 1단계(0.1.24) 끝. **다음: 2단계 채팅 화면.** → 2-1판(0.1.25) 끝. → 2-2판(0.1.27) 끝. → 2-3판 NAI(0.1.28) 끝 — 사용자 폰 확인 전. → 3단계(0.1.31) 끝. → 4단계(0.1.32) 끝. → 5단계 1부(0.1.33) 끝. → 2부(0.1.34) 끝. → 3부(0.1.35) 끝. → 폰 사진 고침(0.1.36) 끝, 예전 시험도 통과. → 0.1.38(달 프리셋·꺼내기·아이콘·로비 카오모지) 끝. **사용자: 자잘한 수정이 아주 많을 예정** → 사진 받으면 하나씩. 로비 나머지는 시안 받은 뒤. → 0.1.39 입력창 두 줄·재단사 호환 끝. **다음 = 6단계 로비(사용자가 첫 화면 다시 그린 뒤)** 또는 사용자 폰 확인 결과로 고치기. 시작 전에 자세히 설명. 프리셋 판은 지금 MST 프리셋 폴더 모듈의 폴더를 따르지 않음(평평한 목록) — 쓰다가 필요하면. 만들기 전에 자세히 설명하고 진행. 시간 표시는 실리태번 날짜 글 그대로 — 사용자가 이대로 좋다고 함.
- **바이바이에서 아직 켜 둘 것** (2026-12-17 사용자 캡처): 管理聊天文件请求加速(빈 검색 때 가벼운 채팅 파일 목록 먼저 — MST에 없음), 翻译更新事件保存优化(기본 번역 확장의 헛저장 막기 — MST에 없음, 켜 둬도 해 없음), 输入框响应优化·预设界面折叠·自定义CSS CodeMirror 编辑器·切换美化优化·世界书新布局(모두 테마 단계 A). 끌 것: 世界书查找替换, 角色搜索输入框优化. 柏宝库 탭은 서비스 未安装이라 아무 일도 안 함 → 그대로.
- (0.1.58에 `light-ui`로 옮김 → PO 지워도 됨) **PO에서 아직 켜 둘 것 6개** (2026-12-17 사용자 캡처로 물어봄 → 테마 때 같이 하기로): CSS 최적화(블러·그림자·애니메이션·텍스트 효과), 설정 자동 최적화, 스크롤 최적화, 모바일 레이아웃 안정화, 모바일 터치 최적화, 모바일 렌더링 최적화. 모두 A(테마에 흡수) 항목이라 테마 2단계에서 대신함. 그 전까지 PO는 통째로 끄면 안 됨. 사용자에게 끌 목록을 줄 때 "아직 켜 둘 것"도 같이 말할 것.
- (0.1.63부터 MST 서버 플러그인으로 옮기는 중: 1단계 첫 로딩 화면 끝, 다음 = 아래 속도 기능 하나씩 재 보면서) **breeze 서버 플러그인 기능은 MST에 없음 → breeze를 통째로 끄면 안 됨** (2026-12-17 사용자가 캡처로 물어봄, "나중에 할 게"). breeze 속도 칸의 `srv:` 기능들: CSS 규칙 가볍게 바꾸기(light_has — 무거운 CSS 규칙을 가볍게, 서버가 첫 스크립트 앞에 끼움), 메시지를 먼저 그리기(paint_first — 메시지 신호 6개에서 첫 처리기 전에 한 프레임 기다리고 처리기 사이 8ms 넘으면 쉼, 서버가 emit에 끼움), 처음 열 때 로딩 줄이기, 채팅 빨리 열기. 사용자 캡처에서 앞의 둘은 켜져 있음. 나중에 옮긴다면: paint_first는 ctx.wrap으로 eventSource.emit을 감싸 클라이언트만으로 비슷하게 가능, light_has는 확장 스타일보다 먼저 돌아야 해서 서버 없이는 효과가 덜함. breeze 코드: `server-plugin/breeze-server/` (복사 금지).
- 2026-12-18 사용자 "메인으로도 옮겨줘" → 0.1.65까지 main에 합침. 그 전: 사용자 요청("응 메인으로 옮겨줘")으로 0.1.63까지 main에 다시 합침(fast-forward). 플러그인 설치 명령이 main에서 받아서.
- 2026-12-17 사용자 요청으로 작업 브랜치를 main에 합침(fast-forward). 앞으로도 작업은 작업 브랜치에 하고, main으로 옮길 때는 사용자가 말할 때만.
- 캐릭터 목록 창 2부 사용자 확인: 창 안 편집 칸이 사용자 테마에서 잘 보이는지(고급 정의·태그 자동 완성 같은 실리태번 작은 창이 창 밖에 떠도 창이 안 닫히는지), 폰에서 폴더 손잡이 끌기. 채팅을 안 바꾸는 카드 편집은 사용자와 이야기해서 안쪽을 쓰지 않는 디스크립션 보기 창(0.1.18)으로 대신함. 여러 개 페르소나로 만들기는 안 넣음(안쪽 함수 필요). 디스크립션 보기 창 사용자 확인: 폰에서 글 상자·저장 줄, 긴 디스크립션.
- 캐릭터 목록 창 1부 사용자 확인: 폰·아이패드에서 캐릭터 버튼 → 창, 그룹 열기, 즐겨찾기 별이 실리태번 목록에도 맞게 보이는지, 사용자 테마(밝은 색)에서 글자가 읽히는지.
- 요술봉 서랍 사용자 확인: 폰에서 목록 대신 서랍이 뜨는지, breeze 순서·폴더·이름이 넘어왔는지, 누르기가 되는지(그림 생성처럼 옆 메뉴를 여는 것 포함), 폰에서 꾹 눌러 끌기.
- 채팅 파일 창 정리 사용자 확인: 안드로이드 웹뷰 앱에서 zip 내려받기가 되는지(실리태번 원래 내보내기와 같은 방식), breeze 보관함 24묶음이 보이고 되돌려지는지, 메시지 지울 때 사본이 10분에 하나만 생기는지.
- 프리셋 폴더 1·2부 사용자 확인 (사용자는 "체크는 나중에 한번에"). 실물 폰에서 꾹 눌러 끌기가 스크롤·글 고르기와 부딪히지 않는지.
- 문단 재생성 사용자 확인: 진짜 모델에서 고른 문단만 잘 오는지(큰 롤플 프리셋에서 지시를 무시하지 않는지), 연결 프로필로 보내기, Interpres가 새 스와이프를 번역하는지, 폰에서 드래그 버튼(손잡이에 안 가리는지).
- 월드인포 찾아 바꾸기 사용자 확인: 사용자 테마에서 줄이 잘 보이는지, 큰 월드인포에서 세기·바꾸기 속도.
- **층 관리기 1~3부 끝(0.1.21~0.1.23).** 다음: 편의 5차(꾸미기)는 테마 단계에서, 테마 2단계는 사용자 화면 방향을 기다림 — 사용자에게 다음 차례를 물어볼 것. 3부 사용자 확인: 柏 규칙이 넘어왔는지, 폰에서 찾아 바꾸기 상자·직접 고치기 글 상자 쓰기 편한지. 2부 사용자 확인: 진짜 모델이 `<edits>` 모양을 지키는지(안 지키면 "AI 답 그대로 보기"에 나옴), 일본어 원문 + 한국어 번역에서 쓰기 편한지, 넣은 뒤 Interpres가 다시 번역하는지. 1부 사용자 확인: 안드로이드 웹뷰 앱에서 스크린샷 내려받기, 사용자 테마·美化 정규식에서 스크린샷 모양, 폰 판 손잡이로 닫기, 떠 있는 버튼 끌기.
- 층 관리기 전체 계획 사용자 결정 (2026-12-17, "바이바이랑 똑같이~ 쓰다가 불편하면 수정"): 고친 글은 그 층 글을 바로 바꿈(바꾸기 전 글 한 번 되돌리기는 MST가 더함), 휴지통은 그 층부터 끝까지 지움(/del처럼), 스크린샷 넣음, 같이 고친 문단(关联调整)은 처음에 "버리기". 중국어라 안 썼던 거라 한국어로 만들면 쓸 수도 있음 → 기능 빼지 말 것. 화면: 요술봉 메뉴에서 열기(떠 있는 버튼 옵션 꺼짐), 폰 아래 판/PC 창, 탭 목록·고치기·설정. 목록: 전부/캐릭터/유저/숨김, 번호·낱말(초성) 찾기, 카드(#n·이름·두 줄·스크린샷·숨기기·지우기). 고치기: 표시(줄 메모 + 전체 요구·빠른 문구·문맥 턴·월드인포/캐릭터/유저 설명 체크) → 결과 화면(문단 카드: 표시한/같이 고친/지운, 원래·고친 글, 연필로 손보기, 버리기·넣기, "n문단 넣기", 다시 생성, 생성 중 취소), 여러 개 고르기, 직접 고치기(정규식 찾아 바꾸기 + 규칙 저장). 설정: 기본 연결(副API 대신 연결 프로필), 기본 턴 수, 빠른 문구(추가·고치기·지우기·고정·찾기, 柏 것 한 번 가져오기), 破限·思维链 대신 "내 추가 지시" 칸. 지시 글은 새로 영어로. 柏 코드: `src/pen/` (App.vue, api/rewrite.ts, api/prompts.ts — 복사 금지).
- 연결 프로필 목록: 사용자 실물 확인 필요 (안드로이드 웹뷰에서 프로필 칸을 눌렀을 때 기본 선택 창이 안 뜨는지, 아이패드 사파리도). breeze 버튼 자리가 "입력창 줄"이 아니었으면 추가.
- Interpres를 custom·proxy 모드로 쓸 때의 기록은 코드만 있고 시험은 current 모드만 함(가짜 AI에 CORS가 없어 브라우저 직접 호출이 안 됨).
- 사용자 폰에서 0.1.9 다시 확인: 답 끝나면 첫 줄로, 버튼 한 줄인지.
- 프리셋 스탬프·들어간 월드인포는 생성 신호를 손으로 보내 확인함. 실제 답 받기·스와이프·이어 쓰기·번역에서 확인 필요.
- 편의 3차~: 창 정리(프리셋 폴더, 채팅 파일 창, 요술봉 서랍, 캐릭터 목록 — 연결 프로필은 0.1.11에서 함) → 월드인포 찾아 바꾸기·층 관리기·문단 재생성 → 꾸미기(테마 때 사용자에게 물어봄).
- reply-focus는 시험에서 이벤트를 손으로 보내 확인 (시험 실리태번에 AI 없음). 실제 생성·스트리밍에서 확인 필요.
- 프리셋 화면 접기(잘 안 쓰는 설정 칸 접기, 柏 预设界面折叠)는 2단계 테마에서.
- 폰 꾹 눌러 끌기는 크롬 흉내(CDP 터치)로만 확인. 실물 안드로이드 웹뷰·아이패드에서 스크롤과 안 부딪히는지 확인 필요. (아이패드 사파리는 실리태번 isMobile이 false라 원래 줄 전체가 끌리는 상태 → rowDrag는 안 끼어듦.)
- 사용자가 말한 "자잘한 디자인·UI 걸리는 것" 듣고 고치기 (나중에).
- 폰 입력 다듬기는 크롬 흉내로만 확인 (헤드리스라 실제 키보드가 안 뜸). 실물 안드로이드 웹뷰 앱·아이패드에서 확인 필요.
- 최적화 1차 4개는 **크롬으로만** 점검함(이 환경에 WebKit 없음). 실물 아이패드 사파리에서 긴 채팅 스크롤 확인 필요. 사파리는 스크롤 고정(overflow-anchor)이 없어서 접힐 때 위치 보정을 직접 함.
- 번역 확장(LLM Translator, Interpres)과 같이 켰을 때 긴 메시지 접기가 맞는지 확인 필요 (번역문이 붙으면 MESSAGE_UPDATED가 오는지 모름).
- 최적화 모듈(B)은 첫 판 다 만듦. 다음은 C(편의 모듈) 또는 2단계 테마.
- 실물 아이패드 사파리·PC에서 0.1.1 확인은 아직 (폰은 확인됨).
- 2단계: 테마 기본 틀 (디자인 변수, 기기별 레이아웃, 폰 키보드·화면 높이 안정). **화면 방향은 사용자가 아직 구상 중** → 받으면 시작.
- 3단계: 아래 B·C 모듈을 하나씩 구현.
- "자주 쓰는 기능" = 아래 C(편의 모듈) 목록이 그것 (2026-12-16 사용자 확인: 편의 확장에서 켜 둔 기능을 말한 것). 따로 받을 목록 없음.
- 깃헙에서 내려가서 사용자 실리태번에만 남은 확장이 있을 수 있음 → 사용자가 확장 폴더를 zip으로 보내거나 비공개 저장소에 올리면 읽고 참고 (코드 복사 금지 규칙은 같음). 어떤 확장인지 아직 모름.
- 실물 아이패드 사파리·아이폰에서는 아직 확인 안 함 (자동 점검은 크롬으로 기기 흉내).
- 자동 세이프 모드(연달아 3번 못 켜지면)는 localStorage 값을 직접 넣어 확인했고, 진짜로 멈추는 모듈로는 확인 안 함.

### 통합 모듈 목록 (확정 초안)
출처 표기: P = PerformanceOptimizer 4.1.0, B = breeze 1.9.1, 柏 = ST-BaiBai-Tools(柏宝箱) 1.2.1

**A. 테마에 흡수 (따로 켜고 끄는 모듈 아님)**
- 폰 키보드·화면 높이 안정, 터치 반응 (P 키보드/레이아웃/입력/터치/렌더, 柏 입력창 반응). P는 dvh를 강제로 덮어쓰는데, 우리는 레이아웃을 처음부터 키보드에 안 흔들리게 짠다.
- 가벼운 효과 옵션 (P CSS 최적화, P 설정 자동 최적화). 실리태번 설정을 몰래 바꾸지 않고 테마가 대신 함.
- 사용자 CSS 편집·테마 전환 가볍게 (柏).

**B. 최적화 모듈**
| # | 모듈 | 출처 | 기본값 |
|---|---|---|---|
| 1 | 긴 채팅 가볍게 (content-visibility) | P, B, 柏 | 하단 고정 5, 위아래 여유 4, 처음 10개만 불러오기, 긴 메시지 접기 600px |
| 2 | 화면 밖 상태창(iframe) 멈추기 | B | |
| 3 | 이미지·프로필 사진 늦게 불러오기 | P, B, 柏 | |
| 4 | 배경 이미지 줄이기 (화면 크기로 줄이고 WebP) | P | |
| 5 | 폰 입력 다듬기 (키보드 자동으로 안 뜨게, 편집 중 화면 고정) | P, 柏 | |
| 6 | 채팅 파일 창 가볍게 | B, 柏 | |
| 7 | 최근 채팅 먼저 띄우기·바로 열기 | B, 柏 | |
| 8 | 채팅 날아감 방지 | 柏 | |
| 9 | 프롬프트 목록 가볍게 (스크롤, 빠른 조작, 드래그, 폰 줄 전체 드래그, 화면 접기) | P, B, 柏 | |
| 10 | 정규식 가볍게 (+ 그룹 관리 화면) | B, 柏 | |
| 11 | 월드인포 가볍게 (+ 새 레이아웃은 테마와 같이) | B, 柏 | |
| 12 | 캐릭터 검색 입력 최적화 (한글·일본어 입력기 조합 중엔 검색 안 함) | 柏 | |
| 13 | 요청 줄이기 (같은 요청 합치기, 외부 접속일 때 저장 Gzip) | P, 柏 | |

**C. 편의 모듈 (사용자가 켜 둔 것만)**
- 메시지 고치기: 세 번 눌러 수정(柏), 삭제 후 바로 수정(柏), 편집창 아래 버튼(柏), 문단 재생성(B, MST는 주점 도우미 없이 함 — 0.1.19)
- 위치: 답 끝나면 새 메시지로 이동(柏)
- 답 정보 보기: 프리셋 스탬프(B), 들어간 월드인포(B)
  - 스탬프 기본값 — 알림: 모델, 연결 프로필, 프리셋, 텍스트 완성 템플릿, 토글, 번역 모델 / 패널: 연결 프로필, 엔드포인트, 프리셋, 템플릿, 걸린 시간, 토큰 수, 추론 세기, 추론 시간, 토글, 번역 모델 / 이름 줄에 토글 바뀜 표시 켜짐
- 창 정리: 채팅 파일 창 정리, 캐릭터 목록 창, 프리셋 폴더(지난 버전 접기·폴더 아이콘·폴더 색 켜짐), 연결 프로필 목록(입력창 옆 버튼, 입력창에 프리셋 버튼, 아이콘 조절 막대), 요술봉 앱 서랍 (모두 B), 월드인포 찾아 바꾸기(柏)
- 채팅 관리: 메시지(층) 관리기 (柏 新版楼层管理器)
- 꾸미기 (PC·태블릿 기본 켜짐, 폰 꺼짐): 테마별 스크립트, 로딩 화면, 브라우저 탭 그림 (B)
  - 로딩 화면은 확장이 불러와지기 전에 지나감 → 고른 모양을 `user/files/`에 CSS로 저장하고 `css/user.css`가 읽게 하는 한 줄을 안내 (breeze 방식, 서버 플러그인 없이).

**D. 제외**
- cocktail-plus 전체: 백엔드·서비스 워커·Early Bridge 모두 설치 안 됨 → 실제로 아무것도 안 함 (업데이트 확인만).
- 柏宝库(바이바오쿠) 탭 전체: 백엔드 설치 안 됨 → 실제로 작동 안 함 (메시지 백그라운드 생성 포함).
- breeze 서버 기능: 사용자가 breeze 서버 플러그인은 설치함. 화면 확장에 못 넣으니 일단 그대로 둠.
- 번역 갱신 이벤트 저장 최적화(柏): 실리태번 기본 번역 확장용인데 사용자는 안 씀 → 제외.
- 꺼 둔 기능 (코드 편집기 3종, 알림음, 자동 재시도, 프리셋 그룹, breeze의 스크린샷에 없던 기능 전부).

### 사용자가 같이 쓰는 확장 (부딪히지 않게 주의)
- 번역: ST-Interpres-Codeblocks (GGANG197E82), llm-translator-custom (NamelessKkang). 메시지 DOM을 건드리므로 "긴 채팅 가볍게"를 만들 때 같이 시험할 것.
- breeze 서버 플러그인 (설치됨).
- 주점 도우미(Tavern Helper): 문단 재생성에 필요.

## 1. 파일
| 파일 | 내용 |
|---|---|
| `manifest.json` | 확장 정보. `index.js`와 `ui/panel.css`만 실리태번이 직접 불러옴 |
| `index.js` | 시작점. 설정 읽기 → 기기 감지 → 로더 시작. 설정 화면은 APP_READY 때 불러옴 |
| `core/registry.js` | 모듈 목록과 분류. 새 모듈은 여기 등록 |
| `core/settings.js` | `extensionSettings.MyStTheme` 읽기·고치기·내보내기·가져오기 |
| `core/device.js` | PC/태블릿/폰 감지, `<html>` 클래스 |
| `core/loader.js` | 켜진 모듈만 import, 켜기/끄기/다시 켜기 |
| `core/context.js` | 모듈이 받는 `ctx` (등록한 것은 끌 때 자동 정리) |
| `core/observer.js` | 공용 MutationObserver (같은 대상은 하나로, 프레임당 한 번) |
| `modules/dream-theme/fontwarm.js` | 글꼴 미리 받기 (창 처음 열 때 깜빡임 막기) |
| `tests/drawercost.cjs` | 확장 서랍 열기 재기 (선택자 비용, MST 몫) |
| `tests/stylesnap.cjs` | CSS를 고친 뒤 모양이 그대로인지 (전·후 비교) |
| `tools/isexpand.py` | 선택자 끝의 :is() 풀어 쓰기 (우선순위 그대로) |
| `tests/speed1.cjs` | 속도 재기 (사용자 폰 설정 vs MST 끔, 통과·실패 없음) |
| `modules/paint-first/index.js` | 메시지 먼저 그리기 (메시지 신호 6개를 한 프레임 뒤에, 느린 처리기 사이 쉼) |
| `modules/dream-theme/kaomoji.js` | 로딩 화면 카오모지 목록·무작위 고르기 (플러그인에도 같은 목록) |
| `ui/css-check.js` | 무거운 CSS 규칙 세기 (설정 → 문제 해결 버튼) |
| `core/plugin.js` | MST 서버 플러그인과 이야기 (있으면 첫 로딩 화면 켜고 끄기, 없으면 아무 일 안 함) |
| `server-plugin/mst/index.mjs` | 서버 플러그인 (실리태번 plugins/mst). user.css에 import 한 줄, /api/plugins/mst/ping·splash.css·splash·stash·settings-part·plain-local, 같은 폰 안 요청은 gzip 안 함 |
| `server-plugin/mst/splash.css` | 첫 로딩 화면 (실리태번 #preloader를 꿈속 수영장으로) |
| `server-plugin/mst/sw.js` | (0.1.114부터) 예전 파일 보관소를 지우고 스스로 해제하는 워커 |
| `server-plugin/install.sh` | 터묵스 한 줄 설치·지우기 |
| `core/patch.js` | 가로채기 장부 (함수 감싸기 기록·되돌리기) |
| `core/safe-mode.js` | 세이프 모드 |
| `core/log.js` | 오류 기록 (폰에서 볼 수 있게) |
| `ui/panel.js`, `ui/panel.css` | 설정 화면 |
| `modules/device-badge/` | 시험용 모듈: 기기 종류·너비 표시 |
| `modules/long-chat/` | 긴 채팅 가볍게 (B-1) |
| `modules/frame-pause/` | 화면 밖 상태창 멈추기 (B-2) |
| `modules/lazy-media/` | 그림 늦게 불러오기 (B-3) |
| `modules/search-ime/` | 캐릭터 검색 한글 입력 (B-12) |
| `modules/bg-shrink/` | 배경 이미지 줄이기 (B-4) |
| `modules/mobile-input/` | 폰 입력 다듬기 (B-5) |
| `modules/chat-guard/` | 채팅 날아감 방지 (B-8) |
| `modules/request-diet/` | 요청 줄이기 (B-13) |
| `modules/chat-files-lite/` | 채팅 파일 창 가볍게 (B-6) |
| `modules/recent-direct/` | 최근 채팅 바로 열기 (B-7) |
| `modules/prompt-list-lite/` | 프롬프트 목록 가볍게 (B-9, 내부 파일 씀) |
| `modules/regex-lite/` | 정규식 켜고 끄기 가볍게 (B-10) |
| `modules/worldinfo-lite/` | 월드인포 창 가볍게 (B-11, jQuery 처리기 목록 씀) |
| `core/internal.js` | 실리태번 내부 파일 불러오기 (허용된 모듈만) |
| `modules/edit-helper/` | 고치기 돕기 (C 편의 1차) |
| `modules/reply-focus/` | 답 끝나면 새 답 첫 줄로 (C 편의 1차) |
| `tests/conv1.cjs` | 편의 1차 점검 |
| `modules/preset-stamp/` | 프리셋 스탬프 (C 편의 2차, breeze와 같은 기록 형식) |
| `modules/wi-fired/` | 들어간 월드인포 (C 편의 2차) |
| `tests/conv2.cjs` | 편의 2차 점검 |
| `tests/conv3.cjs` | 진짜 생성으로 점검 (답 끝나면 새 메시지 보기, 긴 채팅 스크롤, 고치기 버튼 줄) |
| `modules/connection-list/` | 연결 프로필 목록 (C 편의 3차) |
| `ui/select-popup.js` | 공용 목록 창 (select 대신 뜨는 창, 버튼에서 여는 창) |
| `modules/preset-folders/` | 프리셋 폴더 (C 편의 3차, logic.js = 계산, model.js = 자료·바꾸기·파일(이름 바꾸기·휴지통), index.js = 목록 창·버튼, detail.js = 자세히 보기 창) |
| `tests/conv6.cjs` | 프리셋 폴더 점검 (시험 프리셋을 만들었다 지움) |
| `modules/chat-files/` | 채팅 파일 창 정리 (C 편의 3차, archive.js = 보관함, index.js = 요청 지켜보기·창 꾸미기) |
| `modules/wand-drawer/` | (0.1.118에 없앰. 요술봉 메뉴 읽기는 `modules/dream-theme/wand-menu.js`) |
| `modules/char-shelf/` | 캐릭터 목록 창 (C 편의 3차, data.js = 실리태번 자료·일, view.js = HTML, index.js = 창·화면 바꾸기, tags.js = 태그 일, editor.js = 편집 칸 빌려 오기, manage.js = 폴더 관리, card.js = 디스크립션 보기 창) |
| `tests/conv12.cjs` | 디스크립션 보기 창 점검 |
| `modules/para-regen/` | 문단 재생성 (text.js = 문단 나누기·지시·받은 글 읽기, request.js = 실리태번 프롬프트 + 보내기, index.js = 버튼·창·넣기) |
| `tests/conv13.cjs` | 문단 재생성 점검 (가짜 AI) |
| `modules/wi-replace/` | 월드인포 찾아 바꾸기 (월드인포 창 목록 위 줄) |
| `tests/conv14.cjs` | 월드인포 찾아 바꾸기 점검 |
| `modules/floor-manager/` | 층 관리기 (index.js = 창·탭·요술봉 줄·떠 있는 버튼·층 동작, list.js = 목록, settings.js = 설정·빠른 문구·柏 가져오기, shot.js = 스크린샷, vendor/snapdom.mjs = 그림 라이브러리 MIT) |
| `tests/conv15.cjs` | 층 관리기 1부 점검 |
| `modules/floor-manager/rewrite.js`, `edit.js` | 층 관리기 2부: 요청 만들기·답 읽기·넣기 / 고치기 탭 화면 |
| `tests/conv16.cjs` | 층 관리기 2부 점검 (가짜 AI) |
| `modules/floor-manager/replace.js` | 층 관리기 3부: 찾아 바꾸기·규칙·柏 규칙 가져오기 |
| `tests/conv17.cjs` | 층 관리기 3부 점검 (찾아 바꾸기·여러 개 고르기·직접 고치기) |
| `ui/tokens.css` | 공통 색 이름표 `--mst-*` (기본 = 실리태번 테마 색, MST 테마가 켜지면 그 색) |
| `modules/dream-theme/` | 드림코어 테마 (하늘 복도), 폰만 |
| `tests/theme1.cjs` | 테마 1단계 점검 (켜고 끄기·색·배경·옵션) |
| `modules/dream-theme/chat.css`, `chat.js`, `kb.js` | 테마 채팅 화면: 말풍선·아래 줄·입력 칸·메시지 메뉴 / 높이 고정·키보드 |
| `tests/theme2.cjs` | 테마 2-1판 점검 (채팅 화면, 가짜 AI) |
| `modules/dream-theme/side.js`, `side.css` | 테마 왼쪽 세로창 (그림·이름·바꾸기·바로가기) |
| `tests/theme3.cjs` | 테마 2-2판 점검 (세로창, 시험용 그림 파일을 만들었다 지움) |
| `modules/dream-theme/nai.js` | 세로창 NAI 그림 프롬 만들기(씬북+ 읽기만)·실리태번 /imagine 부르기 |
| `modules/dream-theme/dial.js` | 다이얼 반달 메뉴 + 전체 도구판 (dial.css, 위 막대 숨김 포함) |
| `tests/theme5.cjs` | 테마 3단계 점검 (반달·도구판·위 막대) |
| `modules/dream-theme/tools.js` | 도구판 항목 목록 (반달 도구판·꺼내기가 같이 씀) |
| `modules/dream-theme/qr.js` | 퀵리플 판 + 폴더 (qr.css) |
| `modules/dream-theme/preset.js` | 프리셋 판 (preset.css) |
| `modules/dream-theme/windows.css` | 테마 5단계: MST 창들을 테마 모양으로 |
| `tests/theme8.cjs` | 테마 5단계 2부 점검 (나머지 MST 창 8개) |
| `tests/theme12.cjs` | 0.1.39 점검 (입력창 두 줄·한 줄·재단사 호환·Interpres 아이콘) |
| `tests/theme13.cjs` | 0.1.42~0.1.43 점검 (위어드코어 꾸밈 말풍선·세로창·입력판, 꾸밈 옵션, 도구판의 다른 확장 ≡ 버튼) |
| `modules/dream-theme/deco.css` | 위어드코어 꾸밈 (장면 구름·문구·비네트, 말풍선, 이름, 캠코더 시간, 글 속) |
| `modules/dream-theme/img/` | 사용자 로딩 시안에서 뽑아 테마 색으로 맞춘 사진 (구름 3장은 얇은 색수차로 다시 만듦, water·arch·house·glitter) |
| `tests/theme11.cjs` | 0.1.38 점검 (달 프리셋 서랍, 꺼내기 서랍 바로가기, 고치기 버튼, 입력 아이콘, 로비 구석) |
| `modules/dream-theme/lobby.js`, `lobby.css` | 테마 6단계 1부: 로비 카오모지·말풍선·나 |
| `modules/dream-theme/icons.css`, `img/LUCIDE-LICENSE` | 0.1.55 가는 선 아이콘 (Font Awesome 이름 → Lucide 그림, 입력창·아래 줄·세로창) |
| `modules/dream-theme/loading.js`, `loading.css` | 0.1.53 로딩 화면 (처음 = 꿈속 수영장, 채팅 옮길 때 = 꿈속 동네) |
| `tests/theme17.cjs` | 0.1.57 점검 (재단사 ⌃ → 퀵리플 판, 세로창 탭 터치 칸, 그림 미리 받기) |
| `tests/theme16.cjs` | 0.1.54 점검 (로비 최근 채팅 메모 창, 기본 화면 숨김, 테마 끄면 돌아옴) |
| `tests/theme14.cjs`, `tests/theme15.cjs` | 0.1.51~0.1.53 점검 (창·서랍 사진 띠, ✕ 위치, 로비 사진 없음 / 로딩 화면) |
| `tests/theme10.cjs` | 0.1.36 폰 고침 점검 (탭 높이, NAI 크기, 위치 맞추기, 프리셋 스크롤, 서랍 ✕) |
| `modules/preset-collapse/index.js` | 프리셋 화면 접기 |
| `modules/css-editor/` | 사용자 CSS 편집기 (vendor/codemirror.js는 묶은 파일, 고치지 말고 다시 묶기: npm i codemirror @codemirror/lang-css … + esbuild --bundle --format=esm --minify) |
| `modules/wi-phone/` | 월드북 폰 화면 (CSS만) |
| `tests/bai3.cjs` | 월드북 폰 화면 점검 |
| `tests/device.cjs` | 사용자 폰(S22 울트라 + 웹뷰) 설정, 폰 시험은 모두 이것을 씀 |
| `tests/bai1.cjs`, `tests/bai2.cjs` | 바이바이 1~5 점검 |
| `modules/light-ui/index.js` | 가벼운 화면 (PO 6개 대신) |
| `tests/light1.cjs` | 가벼운 화면 점검 |
| `modules/dream-theme/drawers.js` | 테마: 실리태번 서랍에 ✕ 닫기 |
| `tests/theme9.cjs` | 테마 5단계 3부 점검 (실리태번 서랍·캐릭터 패널·팝업) |
| `modules/dream-theme/st.css` | 테마: 실리태번 자체 창 모양 (5단계 3부) |
| `tests/theme7.cjs` | 테마 5단계 1부 점검 (큰 창 4개) |
| `tests/theme6.cjs` | 테마 4단계 점검 (퀵리플 판·폴더·프리셋 판·꺼내기) |
| `tests/theme4.cjs` | 테마 2-3판 점검 (NAI 그림, /imagine·AI 요청은 가짜) |
| `tests/conv11.cjs` | 캐릭터 목록 창 2부 점검 (정보·편집·태그·고르기·폴더 관리) |
| `core/search.js` | 초성·덜 친 글자 찾기 (프리셋 폴더·캐릭터 목록 창이 같이 씀) |
| `tests/conv10.cjs` | 캐릭터 목록 창 1부 점검 (시험 캐릭터·그룹·태그를 만들었다 지움) |
| `tests/conv9.cjs` | (0.1.118에 요술봉 서랍과 함께 지움) |
| `tests/conv8.cjs` | 채팅 파일 창 정리 점검 (시험 채팅·보관 파일을 만들었다 지움, Seraphina 필요) |
| `tests/conv7.cjs` | 프리셋 폴더 자세히 보기 창 점검 (시험 프리셋·휴지통 사본을 만들었다 지움) |
| `tests/conv5.cjs` | 연결 프로필 목록 점검 (시험 프로필을 만들었다 지움) |
| `tests/conv4.cjs` | 답 정보(프리셋 스탬프·들어간 월드인포)를 진짜 생성으로 점검 + Interpres 번역 + breeze 옛 기록 |
| `tests/fake-ai.cjs` | 시험용 가짜 AI 서버 (conv3가 스스로 띄움) |
| `tests/smoke.cjs` | 자동 점검 (Playwright) |
| `tests/saves1.cjs` | 채팅 저장 횟수, 버려진 저장 다시 보내기, 보관함 |
| `tests/light2.cjs` | 상태창 누르기·커서·긴 답, 임시 채팅 |
| `tests/speed.cjs` | 최적화 모듈 점검 (긴 채팅 자동 생성) |
| `tests/speed4.cjs` | 내부 파일 쓰는 기능 점검 (최근 채팅 먼저 띄우기, 프롬프트 목록, 월드인포 자동완성) |
| `tests/speed3.cjs` | 최적화 3차 점검 (Seraphina 채팅 2개 이상 필요) |
| `tests/speed2.cjs` | 최적화 2차 점검 (speed.cjs를 먼저 돌려 채팅이 있어야 함, 큰 배경 `mst-big.png` 필요) |

## 2. 고칠 때 순서
빌드 단계 없음 (그냥 JS). 고친 뒤 `node --check`, st-maker-skill의 `validate.py`, `tests/smoke.cjs` 순서로 확인.

## 3. 구조
- **설정 모양**: `{ schema: 1, device: 'auto'|'pc'|'tablet'|'phone', modules: { [id]: { enabled, devices: {pc,tablet,phone}, options } } }`. 불러올 때마다 빠진 값은 기본값으로 채우고 잘못된 값은 고침(`normalize`). 모르는 키는 지우지 않음(버전을 내렸을 때 대비).
- **모듈 규칙** (`core/registry.js` 머리 주석에 자세히):
  - `export async function enable(ctx)` 필수.
  - `disable(ctx)` 있으면 새로고침 없이 꺼짐. 없으면 끌 때 "새로고침하면 꺼져요" 상태.
  - `onOptionChange(ctx, key)` 없으면 옵션이 바뀔 때 모듈을 껐다 켬.
  - 이벤트·DOM 리스너·타이머·스타일·감시·가로채기는 전부 `ctx.on / ctx.listen / ctx.timeout / ctx.addStyle / ctx.observe / ctx.wrap`으로. 끌 때 자동으로 거꾸로 정리됨.
- **켜질지 판단** (`shouldRun`): 세이프 모드 아님 + 켜짐 + 지금 기기 켜짐 + `requires` 모듈도 켜짐. 레지스트리 순서대로 처리하므로 `requires` 대상은 앞에 둘 것.
- **기기 감지**: 아이폰/안드로이드 Mobile → 폰, 아이패드(Mac UA + 터치 2점 이상 포함)/안드로이드 태블릿 → 태블릿, 그 밖에 터치 전용이면 화면 짧은 변 600 기준, 나머지 PC. 설정에서 직접 고를 수 있음. 레이아웃은 기기 종류가 아니라 너비 클래스(`mst-w-narrow/medium/wide`)로 고를 것.
- **세이프 모드**: `?mst-safe`, 설정 버튼(localStorage `mst:safe`), 자동(시작 카운터 `mst:boot-pending`이 3 이상 → APP_READY 후 8초 버티면 0으로).
- 모듈은 APP_READY 전에 바로 시작 (첫 채팅 그리기 전에 최적화가 걸리게). 설정 화면은 APP_READY 때.

## 4. 겪은 문제와 교훈
- (0.1.150) 채팅·설정 저장은 통째로 쓰는 일(채팅 17MB, 설정 12MB). **모듈에서 saveData()/s.save()는 정말 바뀌었을 때만.** 창 위치처럼 자주 바뀌고 잃어도 되는 것은 localStorage.
- (0.1.150) APP_READY에 async 함수를 그대로 걸면 다음 확장이 다 기다림. 안에서 부르고 돌려주지 말 것. 끝없는 CSS 애니메이션은 작은 커서 하나라도 화면을 계속 그리게 함.
- (0.1.149) `new Error().stack`으로 부른 곳을 볼 때는 `callStack()`(core/patch.js)을 써야 함. 크롬 기본은 10줄이라 감싼 함수가 많으면 잘림. **새 기능은 모듈을 다 켠 상태로도 시험할 것**(시험 데이터는 모듈 1개만 켜져 있음).
- (0.1.149) 확장 script의 load 알림은 그 확장이 준비를 마쳤다는 뜻이 아님(top-level await, jQuery(async) 뒤에 듣기 시작).

- **`.mes`를 grid로, `.mes_block`을 `display: contents`로 바꾸는 테마**가 있어요. 답 안에 새로 넣은 요소는 빈 좁은 칸으로 들어가요. `.mes_text`의 grid 칸을 읽어서 맞춰야 해요 (status-board/fit.js). flex에 `order`를 쓰는 테마는 번호 없는 요소가 맨 앞(사진 옆)으로 가니 글과 같은 `order`를 줘요.
- 상태창 시험은 같은 포트를 써서 하나씩만 됐는데, `unshare -n --pid --fork --kill-child`로 네트워크를 나누면 동시에 돌릴 수 있어요 (안에서 lo를 켜야 함).

- (0.1.138) `<input type="file">`에서 안 고르고 나오면 'cancel' 신호가 위로 올라감(bubbles). 실리태번 팝업(dialog)은 그걸 자기 취소로 알고 닫힘 → 팝업 안 파일 칸에는 꼭 `cancel`에 stopPropagation.
- (0.1.136) status2가 가끔 통째로 실패하던 이유: 새로고침 전에 '저장됐는지'를 Interpres 켬 여부만 보고 판단 → 이미 켜진 데이터에서는 상태창 켬이 저장되기 전에 새로고침함(실리태번 1.20.1은 연결을 만드는 동안 저장을 미룸). 이제 상태창 켬도 확인함.
- 계획을 바꾸면서 전에 말한 기능(상태창 언어 칸)을 빼면 꼭 사용자에게 말하고 열린 일에 적기.
- "옆에 뭔가 있으면 남의 기능"처럼 넓게 판단하지 말 것. 메시지 안에는 그림·카드가 언제든 붙음 → 비켜날 대상의 특징(여기선 확인+취소 아이콘)을 확인하기.
- 답 글(mes)을 나중에 바꾸는 기능은 같은 답을 지켜보는 다른 확장(SceneBook·Interpres·Memoria)이 일하는 중인지 먼저 보고, 글을 열쇠로 쓰는 기록이 있으면 같이 옮겨야 함.
- 시험에서 모듈을 켠 직후 바로 메시지를 보내면 안 됨. MST 모듈은 실리태번 시작 뒤 조금 늦게 켜져서(새 서버에서 특히) 상태창이 안 만들어진 것처럼 보임 → `getModuleState(id).status === 'on'`까지 기다리기.
- 새 실리태번 점검 때 시험이 실패하면 예전 버전에서도 같은 시험을 돌려 비교하기. theme3은 ST_DATA가 `<data>/default-user`까지여야 함. 새 폴더 서버는 첫 실행에 webpack으로 15초 넘게 걸리니 응답이 올 때까지 기다리기.

- (0.1.127) `setTimeout(() => saveChat())`는 위험: 그사이 채팅을 옮기면 비워진 chat이 새로 여는 파일에 저장됨 → core/chat-save.js를 쓸 것. 로더는 disable() 다음에 ctx.cleanup을 돌리므로 cleanup 안의 `s?.…`는 아무 일도 안 함.

- (0.1.126) 답 본문에 숨은 글을 넣을 땐 사용자가 쓰는 '번역↔원문 짝 맞추기' 도구들(QuickActions 원문 전환, 문단터치 원문보기)을 실제 코드로 돌려 봐야 함. 주석만 넣으면 문단 수가 달라져 짝이 밀림 → 태그 덩어리로 감싸야 QuickActions가 빼고 맞춤.

- (0.1.125) 답 본문(mes)을 확장이 바꾸면 Interpres는 번역 도장(해시)이 안 맞아 다음에 다시 번역하고, 번역 중이면 그 번역을 버림 → 번역이 끝날 때까지 기다리고 도장을 새 본문으로 옮겨야 함. 숨은 글은 HTML 주석이 좋음(화면에 안 보이고 Interpres가 봉인). 상태창 모듈을 끄면 이미 붙은 숨은 줄은 롤플레이 프롬프트에서 안 빠짐(작은 줄이라 그냥 둠). 가짜 AI의 /last는 특수 요청만 기록해서 롤플레이 프롬프트 확인엔 /lastany를 써야 함.
- (0.1.125) 사용자의 '문단터치 원문보기' 스크립트(읽기 전용)와 같이 써도 됨: 원문(mes)을 실리태번 글꼴 처리로 그려서 문단을 맞추는데 주석은 안 그려져서 짝이 그대로. 시험: 테스트 실리태번 페이지에 스크립트를 그대로 넣고(window.parent가 자기 자신) 숨은 줄 있는/없는 답에서 문단 3개를 눌러 원문이 똑같이 나오는 것 확인. 단, 그 스크립트가 길게 눌러 고친 문단 범위는 원문 해시로 기억해서, 상태창을 ✎로 고쳐 숨은 줄이 바뀌면 그 답의 고친 범위는 처음으로 돌아감.

- (0.1.123) 상태창 요청은 롤플레이 생성과 따로라, 다른 스크립트·확장이 롤플레이 프롬프트에서 매크로를 바꾸는 건 상태창에 안 닿음 → 누구 상태는 MST 설정(채팅방마다)으로 정하게 함.

- (0.1.122) updateMessageBlock(Interpres 지구 버튼 등)은 이벤트를 안 냄 → 답의 번역/원문 바뀜은 #chat을 subtree로 관찰해 .mes_text가 다시 그려질 때 잡음(상태창 칸은 .mes_text 옆이라 다시 그려도 안 지워짐). 시험 실리태번은 Interpres가 꺼져 있어서 status2.cjs가 켜고 새로고침한 뒤 끝나면 되돌림.

- (0.1.121) 모듈 cleanup은 disable()보다 늦게 돌 수 있어서 cleanup 안에서 모듈 상태(s)에 기대면 안 됨(떠 있는 창이 꺼도 남았음) → 화면 요소는 선택자로 찾아 지움. 옵션만 바꾸는 시험은 loader.notifyOptionChange로 알려야 onOptionChange가 불림(syncModules는 이미 켜진 모듈을 다시 부르지 않음).

- (0.1.118) tests/conv4.cjs가 '스와이프 1 패널' 다음 누르기에서 #loader(시작 화면 덮개, #preloader.mst-pre-held)가 눌림을 가로채 멈춤. 0.1.116에서도 똑같아서 이번 변경 탓 아님 — 시험 환경 쪽 문제로 보이며 아직 원인 모름.

- (0.1.117) 플러그인 라우트에서 res.set('Cache-Control', …)을 하면 앞서 markPlain이 단 no-transform이 지워져 다시 gzip 됨 → 덧붙여야 함. 시험 보고의 '압축해서 4KB'로 알아챔.
- (0.1.117) 실리태번 EventEmitter.emit은 처리기 목록을 맨 처음에 slice 하므로, 그 순간만 목록을 바꿔 끼우고 바로 되돌리면 처리기 하나하나 시간을 잴 수 있고 removeListener도 안 깨짐.

- (0.1.115) '보이나'를 실리태번 클래스(openDrawer)로 판단하면 다른 확장이 패널을 다르게 보여 줄 때 틀림 → 요소 자체의 checkVisibility·IntersectionObserver로 볼 것. (sideleaf를 원인으로 짐작했다가 코드를 보니 아니었음 — 짐작을 원인으로 적지 말 것.)

- (0.1.114) 서비스 워커 파일 보관소는 컴퓨터 시험에서 빨라졌지만 폰에서는 느려짐 — 폰에서 막히는 곳은 왕복이 아니라 CPU(서버와 같은 폰). 시험 서버 결과를 폰 결과로 믿지 말 것. 손으로 바꾼 파일(웹뷰 앱 로고)을 가려서 사용자 화면이 바뀜 → 파일을 보관하는 기능은 '바뀐 걸 모르는 경우'를 먼저 생각할 것. 폰 한 번 잰 값은 2초 넘게 흔들림 → 최근 여러 번의 가운데 값으로 볼 것.

- (0.1.112) 실리태번은 정적 파일을 max-age=0으로 보내서 새로고침마다 파일마다 다시 물어봄. 플러그인 라우터에서 Service-Worker-Allowed: / 를 붙여 sw.js를 주면 /api/plugins/... 에서도 scope '/' 서비스 워커를 쓸 수 있음. fs.readdirSync withFileTypes의 isDirectory()는 링크 폴더를 false로 줌(statSync로 볼 것). 시험 서버는 응답이 너무 빨라서 차이가 안 보임 → CDP 요청 지연 30ms로 폰 서버를 흉내.

- (0.1.111) 실리태번 /api/users/me는 계정 사진이 없으면 settings.json 전체를 읽고 페르소나 사진을 base64로 보냄(켤 때마다). 터묵스처럼 서버·화면이 한 폰이면 서버 일도 화면을 느리게 함.

- (0.1.110) 모듈을 하나씩 `await import()` 하면 파일 받기도 하나씩이 됨. 폰에서 서버가 바쁠 때 모듈마다 0.3~1초씩 줄줄이 기다림. 파일은 한꺼번에 요청하고 켜는 것만 차례로.

- (0.1.109) 차례로 켜는 일의 시간을 '다음 차례 시작 − 내 시작'으로 재면 맨 마지막 칸에는 다음 차례가 없어서, 그 뒤 실리태번이 하는 일이 전부 마지막 확장 탓으로 잡힘(사용자가 TCP를 의심함). 마지막 칸은 자기 파일이 끝난 때로 끊고 나머지는 따로 보여 줄 것.

- (0.1.107) MST 모듈을 실리태번이 확장을 차례로 켜는 동안 같이 켜면 폰 CPU를 나눠 써서 다른 확장들이 늦어짐. 첫 화면에 필요 없는 편의 모듈은 APP_READY 뒤로 미룸. 새 편의 모듈이 꼭 일찍 켜져야 하면 registry에 early: true.

- (0.1.106) '확장별로 켜는 데 걸린 시간'은 다음 확장이 켜질 때까지의 간격이라, 그 무렵 서버나 폰이 다른 일로 멈추면 그때 켜지던 확장 몫으로 잡힘(TCP를 끄니 3초가 옆 확장으로 옮겨 감). 원인을 탓하기 전에 끄고 다시 재 볼 것.

- (0.1.105) 확장별 시작 시간을 resource timing으로 재면 틀림: 실리태번이 기본 확장 일부(regex 등)를 script.js에서 미리 import해서 첫 파일 시간이 이르고, 메모리 캐시에서 나온 모듈은 항목이 없음. 실리태번이 붙이는 <script id="<이름>-js">가 붙은 때를 MutationObserver로 적는 게 정확.

- (0.1.104) 실리태번 기본 Quick Reply 확장은 켤 때마다 /api/settings/get 전체를 한 번 더 받음(QR 세트만 쓰려고). 설정이 크면 시작이 그만큼 느려짐. 누가 불렀는지는 fetch 안에서 new Error().stack으로 앎(다른 확장이 fetch를 감싸면 프레임이 늘어서 stackTraceLimit을 잠깐 올림).

- (0.1.103) core/plugin.js의 PLUGIN_LATEST를 플러그인 VERSION과 같이 올리지 않으면 '새 판이 있어요' 알림이 안 뜸(0.1.1에 머물러 있었음). 플러그인 VERSION을 올릴 때 같이 올릴 것.
- (0.1.103) 서버 플러그인 라우터는 실리태번 로그인 미들웨어 뒤에 붙어서 req.user.directories(root, openAI_Settings, themes …)를 쓸 수 있음.

- (0.1.102) 실리태번은 켤 때 /api/settings/get 하나로 settings.json + 모든 프리셋·템플릿·테마·QR 세트를 통째로 받음. 설정을 저장할 때는 settings.json(확장 정보 extension_settings 포함)을 통째로 다시 보냄. 사용자는 이게 36MB라 시작 21초 중 10초가 여기서 걸림 → 확장이 extension_settings에 큰 데이터를 넣으면 시작과 모든 설정 저장이 느려짐.

- (0.1.100) 채팅 파일이 큰 까닭: 실리태번은 보이는 답(mes)과 swipes[swipe_id]에 같은 글을 두 번 저장하고, 추론은 extra.reasoning과 swipe_info[i].extra.reasoning에도 들어감. 열 때 통째로 읽고 저장할 때 통째로 보냄. 일부만 불러오게 바꾸면 저장 때 나머지가 날아갈 위험이 있어서 하지 않음.
- (0.1.100) 로비로 시작하면 CHAT_CHANGED가 오지 않음 → 첫 화면 시간은 APP_READY 뒤 채팅이 안 열려 있으면 로비로 잼.

- (0.1.99) **시험은 꼭 사용자 폰 조건으로**: tests/device.cjs의 S22U(384×790, DPR 2.8125, 안드로이드 웹뷰)와 phoneCpu(CPU 4배 느리게). 빠른 PC 크기로는 시작 화면이 사라지는 도중 옆창 사진이 바뀌는 게 안 보였음. 사용자에게 지적받음.
- (0.1.99) 화면 녹화(CDP screencast)는 화면이 바뀔 때만 프레임을 보냄 → 깜빡임을 볼 때는 누르기 직전 마지막 프레임을 기준으로 넣고 비교.
- (0.1.99) 처음 들어갈 때 아주 드물게 잠깐 어두운 프레임: 서버를 막 다시 켠 직후 실리태번 index.html 안의 기본 배경색(rgb(36,36,37)) 탓. 예전 플러그인에도 있었고 실리태번 파일이라 못 고침(그림 미리 읽기로 줄이기만).
- (0.1.99) tests/boot.cjs가 'skip'만 나올 때: 다른 시험이 드림 테마를 끄면 확장이 플러그인 시작 화면도 끔. boot는 먼저 폰 크기 창으로 드림 테마를 켜고 시작(테마는 폰에서만 돌아서 PC 크기 창으로 켜면 그대로 둠).
- (0.1.99) 긴 답 접기(long-chat)는 메시지가 화면 근처에 와야 접음. 점검할 때는 먼저 그 메시지 근처로 스크롤.
- (0.1.99) 배경색을 직접 칠한 태그(style background-color)는 테마 글씨색이 안 보일 수 있음 → 흰 글씨+그림자.

- (0.1.98) **실리태번은 첫 로더를 닫을 때 #preloader도 바로 지워요(로비 그리기 전).** 시작 화면을 오래 두려면 지워지는 순간 MutationObserver로 다시 붙이면 돼요(콜백이 그림 그리기 전에 돌아서 빈 프레임이 없음). 깜빡임은 눈대중 말고 CDP Page.startScreencast로 프레임을 받아 밝기 차이를 세면 정확해요(tests/boot.cjs).

- (0.1.97) **테마가 실리태번의 어두운 반투명 색(--black70a 등)을 흰색으로 바꿔서, 그 색을 바탕으로 쓰는 인라인 코드가 흰 상자 + 흰 글씨(--white70a)가 됐어요.** 색 변수를 뒤집을 땐 그 변수를 쓰는 곳(code, kbd 등)의 글씨 색도 같이 정해 줘요.

- (0.1.96) **<body>에 붙인 MST 창 안을 누르면 실리태번이 열린 서랍을 닫아요** (html에 touchstart·mousedown, 서랍 바깥이면 닫음). 창에서 그 두 이벤트를 stopPropagation. Esc도 실리태번이 document keydown으로 서랍을 닫으니 capture에서 stopImmediatePropagation.

- (0.1.91) **자주 바뀌는 CSS 변수는 <html>에 넣지 않기.** 뿌리에서 바뀌면 상속 때문에 페이지 전체(실리태번은 노드 1만 개)를 다시 계산해요(같은 값이면 공짜). 쓰는 요소에 직접 넣고, 아래로 물려줄 필요 없으면 `@property ... inherits: false`.

- 실리태번 접는 칸(.inline-drawer-content)은 실리태번이 display를 직접 바꿔 열고 닫음. 그 칸에 display를 주면 처음부터 열린 채라 화살표가 반대가 됨 (0.1.88).
- MST 설정 칸 꾸밈: memo 막대 제목 + 위에 누끼 앉히기 시안은 '너무 별로' (0.1.88). 다음엔 먼저 방향을 물을 것.
- 폰 실리태번은 스크롤 막대를 꾸며서 막대가 자리를 차지함 → 막대가 생기는 순간 창 폭이 줄어 줄바꿈이 바뀜. 테마에선 막대를 전부 숨김 (0.1.86, 0.1.80의 #sheld 문제도 같은 뿌리).
- 펼쳐야 보이는 그림(추론 하늘 등)은 처음 펼 때 불러오느라 깜빡임 → 테마 켤 때 `new Image()` + decode로 미리 불러 둠 (0.1.84).
- 입력창 숨기기(톡)와 세 번 톡 고치기(edit-helper)가 같은 톡을 씀. 바로 숨기면 고치기 칸 + 키보드와 겹쳐 바깥 틀이 밀림 → 숨기기는 잠깐 기다렸다가, 고치는 중이면 안 함 (0.1.83). overflow hidden이어도 포커스는 그 틀을 스크롤시킬 수 있음.
- 실리태번 추론 단추(.mes_reasoning_actions)는 상황마다 `display:none`으로 숨김. 테마에서 단추에 `display:flex`를 주면 숨어야 할 편집용 ✓·휴지통·✕가 다 보임 → 크기·line-height만 주고 display는 그대로 (0.1.81).
- 입력창을 음수 margin으로 밀어 내려도 바깥 틀(#sheld, overflow auto)의 스크롤 크기엔 그대로 들어가요. 폰 실리태번은 스크롤 막대가 자리를 차지해서(::-webkit-scrollbar 스타일) 틀에 막대가 생기면 채팅 폭이 줄고 줄바꿈이 바뀜 → 숨긴 동안 #sheld overflow hidden (0.1.80). 시험 브라우저는 막대가 자리를 안 차지해서 폭 차이로는 안 잡힘, overflow 값으로 볼 것.
- 시험 파일들이 `tapHide` 같은 옵션을 끄면 그 값이 실리태번 설정에 **저장돼 남아요**. 기능을 보는 시험(theme18)은 시작할 때 옵션을 직접 켜야 함 (0.1.79에서 '안 숨음'으로 착각할 뻔).
- 실리태번 추론 칸은 `.mes.reasoning`이 없거나 `data-has-content`가 없으면 숨어요(style.css 480·496줄). 시험에서 추론 칸을 만들 땐 둘 다 붙일 것.
- 버튼을 누르면 그 버튼이 포커스를 가져가요. '입력 중'을 `form.contains(activeElement)`로 보면 다이얼 버튼을 누른 뒤 영영 안 숨음 → 글 칸(textarea·input)에 포커스가 있을 때만 '입력 중'으로 볼 것. 시험 브라우저(폰 흉내)는 채팅을 열 때 실리태번이 입력칸에 커서를 넣지만, 실제 폰은 안 넣음.
- CSS `@import`로 부른 파일은 부른 파일(style.css) **자기 규칙보다 먼저** 읽혀요. 같은 선택자면 style.css 본문이 이겨서, deco9.css의 알림창 규칙이 style.css 6번 칸에 덮였음(바탕·테두리가 안 바뀜). 새 파일로 덮으려면 style.css 본문에 같은 규칙을 남기지 말 것.
- 코드 칸 `pre code`에 붙인 ::before는 code가 가로 스크롤(overflow)이라 칸 밖이 잘림. 칸 밖으로 튀어나오는 장식은 `pre`의 가상 요소에 붙일 것.
- 실리태번 프롬프트 목록(PromptManager)은 프리셋을 바꾸면 `renderDebounced`(1초)로 그림. 숨은 목록 DOM을 읽는 화면은 1초 늦거나(lazyRender면) 영영 옛것을 봄 → 자료(`chatCompletionSettings`)를 직접 읽기. 시험에서 프롬프트 스위치를 누른 뒤 1.2초 안에 시간을 재면 quickToggle의 늦은 다시 그리기가 섞여 잘못 빨라 보임 (0.1.74).
- 실리태번 `#chat`은 `max-height: calc(100vh - (--topBarBlockSize + --bottomFormBlockSize))`라 입력창을 음수 margin으로 밀어도 안 늘어남. 채팅 높이를 바꾸려면 max-height도 풀어야 함 (0.1.73).

- QR 막대를 펼치는 다른 확장 버튼(SimpleQRBarToggle `#qr_toggle_button` 등)은 테마가 막대를 숨기니 아무 일도 안 일어남. 새 버튼이 나오면 qr.js의 가로채기 목록에 넣기 (0.1.72).
- 디자인 견본(scratchpad/mock/sample*.html, 누끼는 scratchpad/cut/final, mock/)은 레퍼 하나에 요소 하나씩 대응시키면 단조롭다는 지적. 여러 레퍼의 색·소재를 섞어 다꾸처럼.

- 사용자가 시킨 것만 빼기: 0.1.69에서 '말풍선 흔들림'을 빼라 했는데 인용·코드 상자 움직임까지 같이 뺐다가 지적받음 (0.1.71). 묶어서 더 빼지 말 것.
- 디자인을 실리태번 기본 모양에 색만 바꾸면 안 됨 (사용자 지적 0.1.71). 레퍼 사진·누끼·시안을 실제로 써서 견본 그림부터 보여 주기.

- 프롬프트 목록 스위치: 실리태번이 `li.completion_prompt_manager_prompt .prompt_manager_prompt_controls span`에 18px·flex를 줘서 우리 규칙이 짐 → 같은 `li.` 앞머리로 올리고, 줄 안 flex에서 줄어들어 27px가 됐으니 `flex:none; min-width:34px` 필요 (0.1.70).
- (0.1.68) **선택자 오른쪽 끝을 여러 개짜리 `:is(…)`나 `::selection` 같은 것으로 쓰지 말 것**: 크롬이 걸러내지 못해 모든 요소에 대 봄(서랍 열 때 MST 몫 113ms). 끝은 클래스·id·태그로. 묶고 싶으면 끝이 아닌 앞쪽에서만 `:is()`. 정리 도구 `tools/isexpand.py`(우선순위 그대로), 확인 `tests/stylesnap.cjs`(CSS 변수는 순서가 매번 달라서 뺌).
- (0.1.66) **`#chat`(또는 `.mes`)에 붙은 `:has()` 규칙 하나가 스트리밍 전체를 무겁게 함**: 크롬은 그 안에서 무엇이든 바뀔 때마다(글자 하나) 채팅 전체를 다시 계산함. 채팅·메시지 쪽에는 `:has()`를 쓰지 말고 JS로 클래스를 붙일 것. 찾는 법: 성능 추적의 invalidation 기록 / 요소 수. :has 표시는 한 번 붙으면 규칙을 지워도 남아서, 규칙을 하나씩 빼 보는 방법은 헷갈림.
- (0.1.66) 속도는 사용자 폰 설정(S22U, CPU 4배)으로 `tests/speed1.cjs`를 고치기 전·후로 잴 것. 같은 조건도 8~11초로 흔들리니 두 번 이상 재고, 큰 차이만 믿을 것. 다른 확장 CSS를 '가볍게 바꾸기'는 재 보니 더 느렸음.
- (0.1.66) 위어드코어 꾸밈이 사진·말풍선의 `::before`/`::after`를 씀 → 다른 표시를 같은 가상 요소에 붙이면 섞임(꾸밈 쪽 선택자가 더 세서 content는 지고 나머지만 남음). 따로 요소를 만들 것.
- (0.1.60) 폰 시험은 사용자 폰 크기(384폭)로 해야 함: Pixel 7(412폭)에선 안 보이던 겹침이 나옴. 새 폰 시험은 `require('./device.cjs').S22U`.
- (0.1.60) 손을 뗄 때(pointerup) 무언가를 열면, 바로 뒤에 오는 click이 새로 열린 것 위에서 일어나 그 안의 버튼을 누름(유령 터치). pointerup으로 열 땐 뒤이은 click을 막을 것.
- (0.1.59) IntersectionObserver는 `display: contents` 요소(#CustomCSS-textAreaBlock 등)를 절대 '보임'으로 알려 주지 않음 → 안의 실제 상자를 볼 것. 시험에서 실리태번 서랍은 `.drawer-toggle`을 눌러야 열림(`#user-settings-button` 자체는 아님).
- (0.1.58) `onOptionChange`의 인자는 `(ctx, key)` 순서. `(key)`로 받았다가 옵션이 안 바뀌어 시험이 잡음. 시험에서 옵션만 바꿀 땐 `syncModules()`로는 안 되고 `notifyOptionChange(id,key)`를 불러야 함.

- (0.1.56) **끝없이 도는 애니메이션은 아무리 가벼워도 폰을 계속 일하게 함** (1초에 60번 다시 그림). 위어드코어 움직임은 '평소 멈춤 + 가끔 짧게'(motion.js). 발열을 잴 때 rAF로 프레임을 세면 그 자체가 매 장면을 강제로 그리게 해서 숫자가 부풀음 → 그냥 기다리고 TaskDuration만 볼 것. 사용자 폰 = 갤럭시 S22 울트라(스냅드래곤 8 1세대, 원래 잘 뜨거워짐).

- (0.1.55) **폰 발열**: SVG 필터(feTurbulence·feDisplacementMap)는 CPU로 그려서, `<animate>`로 움직이거나 움짤에 걸면 계속 다시 계산 → 뜨거워짐. filter·blur를 키프레임으로 바꾸는 것도 매 장면 다시 그림. 움직임은 transform·opacity로만(가능하면 will-change). mix-blend-mode + blur가 화면을 지나가는 것도 무거움.
- (0.1.55) **사용자 앱 막대 색**: 웹뷰 앱이 `#top-settings-holder` 배경색을 읽음. 테마가 위 막대를 숨기면 이 요소에 화면 색을 줘야 위·아래 흰 줄이 안 생김.

- (0.1.52) **로비·창에 사진을 '배경으로 통째로' 깔면 사용자가 싫어함** — 사진은 장식(띠·조각)으로, 로비는 시안 받기 전까지 채팅 배경 그대로. 그리고 파이썬 `open(p,'w').write(f(open(p).read()))`는 읽기 전에 파일을 비움 → 먼저 읽고 나서 쓰기.
- **누끼(rembg)**: 사진 속 물건을 먼저 넉넉히 잘라서(crop) 2배로 키운 뒤 돌리면 잘 나옴. 모델마다 잘 따는 게 달라서(문틀은 birefnet, 풍선·문은 u2net) 셋 다 돌려 보고 고름. 다른 물건에 가려진 것(풍선 묶음)은 안 됨. 장면 조각 CSS에서 `background:` 줄임말을 쓰면 더 무거운 선택자가 data-piece별 그림을 지움 → position/size/repeat로 나눠 씀. (0.1.49)
- **CSS 선택자 목록에 쉼표가 두 개(,,) 있으면 그 규칙 전체가 버려진다** (오류도 안 남). 파이썬으로 목록을 이어 붙일 때 생김 → 고친 뒤 `grep -c ',,'`로 확인. (0.1.48)
- **실리태번은 테마를 적용할 때 meta theme-color를 blur tint 색으로 다시 쓴다** (power-user.js). 폰 상태 줄 색을 테마가 정하려면 MutationObserver로 지키고, 끌 때 실리태번이 마지막으로 쓴 값을 돌려준다. (0.1.48)
- **chat.css의 `:is(#leftSendForm,#rightSendForm)>:not(#send_but):not(.mes_stop)`는 아이디 2개 무게**라, 같은 버튼을 꾸밀 땐 같은 :not()들을 붙여야 이김. (0.1.48)
- **실리태번 "글자 그림자 없음"(body.noShadows)은 모든 text-shadow를 !important로 지운다** (toggle-dependent.css). 테마의 빛 번짐·색 갈라짐 text-shadow는 !important로. 견본 사진을 찍은 시험 실리태번도 이게 켜져 있어서 처음엔 빛 번짐이 안 보였음.
- **꾸밈 옵션 기본값을 꺼짐→켬으로 바꿀 때는 키 이름을 바꾼다**: settings.js가 기본값을 저장해 두므로, 같은 키면 이미 저장된 false가 남음.
- **도구판에서 다른 버튼을 대신 누를 때는 `el.click()`**: jQuery `.trigger('click')`은 `<a>`에서 진짜 click 이벤트를 안 보내서(jQuery special.click._default) addEventListener로 단 다른 확장 처리기가 안 돎. 실리태번 자기 버튼(jQuery 처리기)은 el.click()으로도 그대로 돎.
- **다른 확장·스크립트가 입력창을 꾸밀 때**: 재단사처럼 inline 스타일로 바꾸는 것과 싸우지 말고(!important 안 씀), 그쪽이 남기는 표시(data-stt-input-layout)를 보고 물러나기. 그리고 확장 아이콘이 깨지면(⊠) Font Awesome 유료판 클래스를 쓰는지 먼저 보기. (0.1.39)
- **폰에서 스크롤이 안 될 때**: 스크롤 칸 안을 자주 innerHTML로 다시 그리면, 손가락 아래 요소가 바뀌어 폰이 스크롤을 멈출 수 있음. 같은 내용이면 안 쓰고, 손가락이 닿아 있을 땐 미루기. 시험에선 CDP `Input.dispatchTouchEvent`(touchStart/Move/End)로 손가락 스크롤을 흉내 냄(synthesizeScrollGesture는 이 환경에서 믿을 수 없었음). (0.1.36)
- **실리태번 폰 서랍 규칙은 !important** (`top: var(--topBarBlockSize)`, `width: 100dvw` 등). 테마로 바꾸려면 우리도 !important. 그리고 같은 파일(style.css)에 예전 단계 규칙이 뒤에 있으면 그게 이김 — 새 css 파일을 더할 때 옛 규칙과 겹치는지 먼저 grep. (0.1.35)
- 시험용 실리태번이 APP_READY까지 안 감: 처음 실행 환영 창(`firstRun`)이 시작을 기다리게 함. 시험 환경 `data/default-user/settings.json`에서 `firstRun: false`. 기본 API가 AI Horde면 인터넷 막힌 환경에서 오류가 나서 `main_api`를 `textgenerationwebui`로 바꿈.
- 실리태번 확장 JS는 `<script type="module">`로 불러와짐 → `import.meta.url`로 확장 폴더 주소를 얻음 (폴더 이름에 기대지 않음).
- `APP_READY`, `APP_INITIALIZED`는 늦게 붙인 리스너도 바로 불림 (events.js의 autoFire 목록).

- **실리태번은 `html`에 `-webkit-transform: translateZ(0)`를 건다** (public/style.css, 크롬 깜빡임 대책. 파이어폭스는 끔). 게다가 `body`가 `position: fixed`라 **`html` 높이가 0**. transform이 있으면 `position: fixed` 요소의 기준 상자가 화면이 아니라 `html`이 됨 → **`bottom`으로 붙인 고정 요소는 화면 위쪽 바깥으로 나감**(폰·PC 모두). `top`/`left`/`right`는 괜찮음.
  - 지금 대처: `top: calc(100dvh - 여백)` + `translate: 0 -100%` 로 아래쪽에 붙임.
  - **테마 만들 때 꼭 생각할 것**: 아래에 붙는 버튼·입력창·플로팅 버튼 전부 해당. 테마에서 `html { height: 100% }`로 바로잡을지(실리태번 레이아웃 영향 확인 필요), 아니면 공용 방식(위 계산)을 쓸지 정할 것.
- `document.elementFromPoint`는 `pointer-events: none` 요소를 건너뜀 → 가려짐을 진단할 때는 잠깐 `auto`로 바꿔서 잴 것.
- 자동 점검이 "있다(count)"만 보면 화면 밖에 있어도 통과함 → 보여야 하는 것은 **화면 안에 있는지(getBoundingClientRect)** 까지 볼 것.

- **`#chat`은 세로 flex 상자다.** `content-visibility:auto`로 건너뛴 메시지는 크기 봉쇄(size containment) 때문에 flex가 줄여 버려서 높이가 패딩(10px)만 남음 → 채팅 전체 높이가 무너짐. `flex-shrink: 0` 꼭 같이 줄 것 (long-chat/style.css).
- 메시지 높이는 **건너뛰기 직전, 아직 그려져 있을 때** 재서 넣음. 한 번도 잰 적 없는 메시지는 건너뛰지 않음.
- 점검에서 스크롤 위치(`scrollTop`) 차이만 보면 접기 보정 때문에 크게 틀려 보임 → **화면에 보이는 메시지가 움직였는지**로 재야 함.
- 테스트 채팅 파일은 캐릭터 폴더 이름이 아바타 파일 이름(`default_Seraphina`)과 같아야 열림. `tests/speed.cjs`는 `/api/chats/save`로 직접 만듦.

- **jQuery `trigger('focus')` 도중(focusin 안에서) `blur()` 하면 jQuery가 곧바로 다시 초점을 줌** → `queueMicrotask`로 이벤트가 끝난 뒤에 뺄 것 (mobile-input).
- 시험용 실리태번 서버를 `nohup … &`로 띄우면 셸 호출이 끝날 때 같이 죽을 때가 있음 → Bash의 run_in_background로 띄울 것.
- 실리태번 서버는 gzip 요청 본문을 받아 줌 (`bodyParser.json`의 기본 inflate). 그래서 서버 플러그인 없이 저장 압축이 됨.
- `$('#bg1').css('background-image')`를 읽는 곳이 하나 있음: 배경에서 테마 만들기(power-user.js). bg-shrink가 켜져 있으면 blob 주소를 읽게 됨 → 그 기능을 쓸 땐 bg-shrink를 끌 것 (아직 사용자에게 안 알림, 쓸 일 드묾).

- `content-visibility: auto`는 화면 안에 있을 때도 **paint containment**가 걸려서 칸 밖으로 튀어나오는 메뉴(select2, 자동완성)가 잘림 → 초점 있는 칸·열린 메뉴가 있는 칸은 `visible`로 풀 것.
- 시험 순서 함정: 앞 단계에서 입력칸에 이미 초점이 있으면 "키보드 안 뜸" 점검이 거짓 실패함 → 점검 전에 blur. 그리고 앞선 시험이 켜 둔 모듈이 설정에 남음 → 시험 시작 때 전부 끄기.
- 실리태번 정규식 켜기/끄기 아이콘은 jQuery `.on('click')`이 아이콘에 직접 붙어 있음 → window capture에서 `stopPropagation` 하면 거기까지 안 감. (jQuery `trigger('input')`은 네이티브 리스너를 안 부름: 체크박스 input 이벤트로는 못 가로챔.)
- 홈 화면(웰컴) 다시 그리기는 내부 함수뿐: CHAT_CHANGED 때 `openWelcomeScreen`이 불리지만 `chat`에 도우미 메시지가 있으면 바로 돌아감.

- 프롬프트 이름은 `<a class="prompt-manager-inspect-action">`(누르면 보기 창). 꾹 눌러 끌기에서 `a`를 빼면 이름 위에서 시작이 안 됨 → 빼지 말 것. 대신 끌고 난 뒤 touchend를 preventDefault.
- 시험에서 프롬프트 이름을 마우스로 누르면 실리태번 자체 오류(캐릭터 없을 때 handleInspect의 `hasItemWithIdentifier`)가 남 → 시험은 토큰 칸을 눌러서 끔.
- 홈 화면 "먼저 띄우기" 점검은 다 그려진 뒤에 보면 이미 다시 그려진 뒤라 거짓 실패 → `addInitScript`로 처음부터 목록을 기록해서 첫 목록을 봄.
- CDP로 터치를 흉내 낼 때 스와이프 뒤엔 목록이 굴러가 있으니 위치를 다시 잴 것.

- **겹치는 기능 안내 문구(`replaces`)는 지어내지 말고 원래 확장 코드에서 화면 글자를 그대로 가져올 것.** PO는 `index.js`의 `<b>` 제목(이모지 포함), breeze는 `features.js`의 `name`, 바이바이는 `src/settings.html`의 `<span>`(중국어 원문 + 괄호에 한국어 뜻). 바이바이 "原版世界书优化"는 우리가 안 하는 일(무거운 칸 늦게 만들기)도 해서 끄고 느려지면 다시 켜라고 안내함. 바이바이 "管理聊天文件请求加速"는 MST에 아직 없음 → 켜 둬도 됨.
- 시험 실리태번은 AI가 연결 안 돼서 `#send_but`이 숨어 있고(`displayNone`), 보내기를 눌러도 `Generate`가 바로 돌아가서 메시지가 안 생김 → 보내기 시험은 버튼을 보이게 하고 "버튼까지 누름이 갔는지"를 셈.
- 지운 뒤 바로 고치기: 실리태번은 지우기 확인 → 저장 → MESSAGE_DELETED → `is_delete_mode=false` 순서. 저장하는 동안 누른 연필은 실리태번이 무시함 → 그걸 기억했다가 다시 누르는 게 이 기능.
- 다른 확장 기능을 옮길 때 그 확장이 메시지에 남긴 기록 형식(키 이름·모양)은 맞춰 두면 사용자가 예전 답의 정보를 잃지 않음 (코드가 아니라 데이터 형식이라 새로 써도 됨). 프리셋 스탬프·들어간 월드인포가 그렇게 함.
- 프롬프트 토글은 내부 파일 없이 `chatCompletionSettings.prompts` / `prompt_order`(character_id 100001)로 읽을 수 있음.
- **진짜 생성 시험**: `tests/fake-ai.cjs`를 띄우고 실리태번을 Chat Completion → Custom(`http://127.0.0.1:<port>/v1`, 모델 fake-model)으로 연결(`#api_button_openai`). Node 22에서는 요청 본문을 다 읽으면 `req`의 'close'가 바로 나서 스트림을 끊음 → `res.on('close')`를 쓸 것.
- 생성 신호를 손으로 보내는 시험은 순서·때가 실제와 달라서 버그를 못 잡음(reply-focus 두 번째 답 문제). 화면 위치를 다루는 기능은 가짜 AI로 진짜 생성을 돌려 볼 것.
- 크롬은 스크롤 고정(overflow-anchor)으로 위쪽 내용이 줄어도 화면을 지켜 줌. 직접 scrollTop을 고치면 두 번 고쳐짐 → `CSS.supports('overflow-anchor','auto')`면 하지 말 것.
- 두 모듈이 같은 옵션 키(`position`)를 쓰면 시험 선택자에 `data-module`을 같이 넣을 것 (smoke가 그래서 멈췄음).
- 설명 없이 고치기를 시작하면 사용자가 무엇을 바꾸는지 몰라 멈춤 ("내 확장 이름 고치지마" 오해). 먼저 설명할 것.
- select를 누를 때 기본 선택 창을 막으려면: 마우스는 mousedown에서 preventDefault, 손가락은 움직이지 않은 touchend에서 preventDefault(touchstart에서 막으면 스크롤이 안 됨). window 캡처 단계에서 받아야 실리태번보다 먼저 받음.
- 목록 창 안에서 누른 것(mousedown·touchstart·pointerdown)은 위로 안 보내야 실리태번 서랍이 안 닫힘. 반대로 목록 창의 "바깥 누르면 닫기"는 실리태번 대화창(dialog, .popup) 안 누르기는 빼야 이름 바꾸기 중에 목록이 안 닫힘.
- 시험에서 모듈을 끈 직후 페이지를 다시 불러오면 `saveSettingsDebounced`가 아직 안 써서 다시 켜진 채로 뜸 → 다시 불러온 뒤에 한 번 더 끌 것 (conv6에서 겪음).
- 파일을 나눌 때(index.js → model.js) 옛 이름(selectEl)이 하나 남아 모듈이 안 켜졌는데 `node --check`는 못 잡음 → `npx eslint@8 --no-eslintrc --env browser,es2022 --parser-options=sourceType:module,ecmaVersion:2022 --rule '{"no-undef":"error"}'`로 없는 이름을 찾을 것.
- `/api/files/upload`가 주는 path는 `/user/files/...`처럼 `/`로 시작함. 앞에 `/`를 또 붙이면 `//user/...`가 되어 다른 주소로 감(fetch 실패).
- 시험이 중간에 멈추면 시험 프리셋·모듈 자료가 남아 다음 시험이 "같은 이름이 이미 있어요"로 실패 → 시험 시작에 남은 것을 먼저 지울 것 (conv7이 그렇게 함).
- 폰 판에서 "지금 폴더만" 위쪽 줄에 두면 꾹 눌러 끈 프리셋을 놓을 폴더가 없음 → 위쪽 줄에 모든 폴더를 둠.
- 헤드리스 크롬은 한글이 든 내려받기 이름을 "download"로 바꿈 → 시험은 이름 대신 파일 안(PK, 채팅 이름)을 봄. 실리태번 원래 내보내기도 같은 방식이라 이름은 그대로 둠.
- `deleteLastMessage`(getContext)는 저장하지 않음 → 시험에서 `saveChat()`을 같이 부를 것.
- 메시지 id를 보낸 시각으로 잡으면 같은 시각 메시지가 겹침 → 개수로 셈. 스와이프는 마지막 메시지 시각을 바꾸니 마지막 것은 빼고 봄.
- 고른 탭에 `color: 바탕색` + `background: color-mix(currentColor …)`를 같이 쓰면 currentColor가 바뀐 글 색(바탕색)을 따라가서 탭이 바탕과 같아짐 → 배경은 `--SmartThemeBodyColor`처럼 이름 있는 색으로 (요술봉 서랍에서 겪음).
- 창 요소에 `data-layout`처럼 안쪽 버튼과 같은 이름의 data 속성을 달면 `closest('[data-layout]')`가 창 자체를 잡아 모든 누름이 그 처리로 감 → 창에는 다른 이름(`data-look`) (캐릭터 목록 창에서 겪음).
- `button { font: inherit }`를 아이콘 버튼(`class="fa-solid …"`)에도 주면 Font Awesome 글꼴이 덮여 네모로 보임 → `:not(.fa-solid)`.
- 여는 동안 `transform: scale()` 애니메이션이 걸린 창을 getBoundingClientRect로 재서 html transform 보정을 하면 몇 px 틀림 → 잴 때만 transform·transition을 끔.
- 테마의 `--SmartThemeBlurTintColor`는 반투명이라 떠 있는 창 바탕으로 쓰면 뒤 글이 비침 → 열 때 계산된 색의 rgb만 꺼내 불투명하게(`--cs-solid`).
- 실리태번은 캐릭터 번호(characterId)를 채팅을 다 읽기 전에 바꾸고 CHAT_CHANGED는 나중에 보냄 → '채팅이 바뀌면 편집 화면을 닫기'는 같은 캐릭터면 다시 채우기로 해야 함 (캐릭터 목록 창).
- 실리태번 프롬프트를 그대로 받으려면 `generate(type, {}, true)` dry run + `CHAT_COMPLETION_PROMPT_READY`(dryRun 표시). 'swipe'로 돌리면 마지막 메시지가 빠짐. dry run도 GENERATION_STARTED(셋째 인자 dryRun)와 WORLD_INFO_ACTIVATED를 보냄 → MST 모듈들은 dryRun이면 무시함(wi-fired는 pending만 잠깐 바뀌고 다음 진짜 생성에서 지움).
- 이미 있는 스와이프로 넘기기는 `swipe.to(null,'right',{source:'swipe_picker', forceSwipeId})` — 실리태번이 글·extra를 맞추고 MESSAGE_SWIPED를 보내고 저장함. 넘긴 직후 swipe_id는 바로 바뀌지만 화면 글은 애니메이션 뒤에 바뀜(시험은 화면 글을 기다릴 것).
- 아이콘 버튼에 `font: inherit`를 걸면 Font Awesome 글꼴이 사라져 빈 네모가 됨 → `button:not(.fa-solid)` (캐릭터 창에 이어 문단 재생성 창에서도 또 겪음).
- 채팅을 열지 않은 캐릭터 카드는 실리태번 메모리에 짧은 카드(lazy)일 수 있음 → 카드 글을 보여 줄 땐 `/api/characters/get`으로 서버에서 읽기. 저장은 `merge-attributes`가 깊게 합쳐 줘서 바꾼 칸만 보내도 됨.
- `/api/characters/duplicate`가 만든 사본 파일 이름은 원래 이름 뒤에 숫자를 붙임(mst-cs-a1.png) → 시험에서 사본을 이름 앞부분으로 거르면 안 됨.
- 이 작업 환경의 백그라운드 실행은 시간 제한이 있어서 시험 실리태번 서버가 저절로 꺼짐 → 점검 명령 안에서 서버를 켜고 끝나면 끄는 방식이 안전.
- (0.1.20) 실리태번이 `$(sel).trigger('change')`로 바꾸는 고르기 칸은 `addEventListener('change')`로 못 들음 → jQuery `.on('change.이름')`으로 듣고 끌 때 `.off('change.이름')`. 월드인포 편집기는 처음에 Priority(Order 큰 것 먼저)로 정렬하고 한 쪽에 25개 — 시험에서 "다른 쪽 항목"을 만들려면 Order를 낮게.
- (0.1.21) 떠 있는 버튼의 z-index가 창보다 낮으면 PC에서 창(오른쪽에 뜸) 밑에 깔림 → 버튼을 창보다 위로. 바깥 라이브러리는 MIT 같은 허락된 것만 `vendor/`에 라이선스 파일과 함께, 처음 쓸 때 `import(ctx.url(...))`로 불러옴(꺼진 모듈 원칙 + 처음 켜질 때 무겁지 않게). snapdom에는 eval·new Function 없음(확인함).
- (0.1.27) 폰에서 실리태번 서랍(AI 응답 설정·캐릭터)은 화면을 다 덮어서 세로창 버튼을 다시 눌러 닫을 수 없음 — 닫기는 서랍 안 실리태번 버튼. 바꾸기 창 안 `<code>`는 이 테마에서 글자가 안 보였음(실리태번 code 스타일) → span으로.
- (0.1.25) 실리태번 `<html>`은 transform + 높이 0이라 **fixed 요소에 `inset: 0`을 주면 높이가 0** → 메뉴 바깥 가림막이 안 눌림. 화면 덮개는 left/top 0 + width 100vw + height 100vh(+ fixTransform). 실리태번 ≡ 메뉴를 다른 버튼에서 `$('#options_button').trigger('click')`로 열면 클릭이 document까지 올라가 "바깥 누르면 닫기"가 바로 닫음 → `triggerHandler('click')`. 실리태번 **Regenerate는 마지막 답과 스와이프를 지우고 새로 받음**(스와이프 2→1) — 답을 남기려면 swipe.right. 메시지마다 고치기 버튼 묶음(.mes_edit_cancel 등)이 다 DOM에 있어서 시험에서 `.mes:has(#curEditTextarea)` 안의 것을 눌러야 함. 복사(.mes_copy)·프롬프트 보기는 click이 아니라 pointerup을 들음.
- (0.1.24) 실리태번 테마 색은 `<html>`의 인라인 style 변수라, 테마 모듈이 색을 바꾸려면 스타일시트에서 `!important`로 덮어야 함(인라인 일반 값보다 셈). 서랍 화면을 찍을 때 여는 애니메이션 중이면 뒤가 비쳐 보여 반투명 문제로 오해함 → 1.5초 기다린 뒤 찍을 것. 서랍은 불투명으로 둠.
- (0.1.23) 창을 통째로 다시 그리는 구조에서 "층 글이 바뀌면 상태를 새로 만든다"가 찾을 말·열린 상자·규칙 폼까지 날림 → 버튼을 눌러 바꾼 값이 다음 그리기에서 사라져 아무 일도 안 일어난 것처럼 보임. 층 글과 상관없는 화면 상태는 `keepView`로 옮겨 담을 것. 시험에서 바깥에서 층 글을 바꾸는 단계 바로 뒤를 꼭 눌러 볼 것.
- (0.1.22) 가짜 AI의 라운드 숫자는 프로세스가 살아 있는 동안 이어짐 → PC 다음 폰 경우에서 "round 2"를 기다리면 안 옴. 경우마다 가짜 AI를 새로 띄움. 화면을 통째로 다시 그리는 창에서는 포커스를 data-field뿐 아니라 메모·손보기 글 상자 속성으로도 되찾아야 글을 쓰다 끊기지 않음.
- (0.1.28) 씬북+처럼 사용자가 **남과 나누는 확장은 고치지 말 것** — MST 쪽에서 그 설정을 읽기만 해서 씀. 실리태번 `/imagine`은 `quiet=true`면 채팅에 안 붙이고 주소만 줌(갤러리엔 저장). 바꾸기 창에 칸을 더하면 체크 칸 선택자가 겹침 → 칸마다 이름 붙이기(.mst-side-tags/.mst-side-auto). 창 아래쪽 칸은 갤러리가 길면 안 보임 → 자주 쓸 것은 위에.
- (0.1.29) 다른 확장·스크립트가 같은 탭에 무거운 일을 하면 click이 늦게 옴 → 여러 번 탭 간격은 pointerdown의 event.timeStamp(손가락 닿은 때)로 재기. breeze는 꺼도 목록에 없는 기본 동작(고치는 칸 아래 취소·확인 `.etk-edit-bottom`)이 남음 — breeze를 켜 둔 동안 겹치는 건 CSS로 숨김.
- (0.1.30) 재현이 안 되는 신고는 "정확히 어느 버튼을 눌렀는지"부터 물을 것 — 테마가 버튼 모양을 바꾸면 사용자는 생긴 대로 누름. 이어 쓰기는 마지막이 내 글이면 내 글에 붙는다.
- (0.1.31) 실리태번 ≡ 메뉴 줄 중 책갈피·원래 대화로·단체로는 메뉴를 열 때만 보이기가 정해짐 → 메뉴를 안 열고 읽으면 틀림, 같은 규칙으로 직접 판단. 위 막대를 숨길 땐 #top-settings-holder를 통째로 숨기면 안 됨(서랍 내용이 그 안에 있음) — 아이콘(.drawer-toggle)만.
- (0.1.33) CSS `:is(.a, .b, #id)`는 **가장 센 것(#id)의 무게**를 통째로 가짐 → 같은 묶음에 #id를 넣으면 그 뒤의 .class 규칙(시트 모양·고른 줄)이 다 짐. #id는 따로 씀.
- (0.1.32) 꾹 누르기 뒤 "다음 click 한 번 무시" 표시는, 꾹 누른 사이 화면이 바뀌면(폼으로 바뀜) click이 안 와서 남아 있다가 **다음 진짜 누르기를 먹어 버림** → 새 pointerdown(캡처)에서 늘 지움. 실리태번 프롬프트 스위치를 대신 누르면 목록을 조금 뒤에 다시 그림 → 정해진 시간 뒤에 읽으면 옛 상태, MutationObserver로 따라감. 시험 데이터(세로창 바로가기 등)는 앞 시험이 실패하면 남으니 시험 처음에 지움.

- (0.1.63) 확장은 실리태번이 거의 다 준비된 뒤에 켜져서 **시작 화면은 확장으로 못 그림**(그리면 들어가기 직전에 번쩍). 실리태번 첫 화면 `<head>`가 부르는 `css/user.css`(= data/_css/user.css)에 @import 한 줄이면 첫 프레임부터 바꿀 수 있음 → 서버 순서를 건드릴 필요 없음. 초기화 창의 `#load-spinner`는 `fa-solid fa-gear fa-spin` 자체라 그 안에 막대를 그리면 같이 돎 → animation·transform 끄기. 플러그인은 splash.css를 켤 때 한 번 읽음 → 고친 뒤 서버 다시 켜기. 시험의 init 스크립트에서 실리태번이 준비되기 전에 `getContext()`를 부르면 'chat' 오류가 남(시험 탓) → try로 감쌀 것.

- (0.1.64) 실리태번 `eventSource.on`은 처리기를 **뒤에** 붙임(앞에 붙이는 건 makeFirst) — 시험에서 순서를 짐작하지 말고 꺼진 때와 비교. breeze가 서버로 하던 일도 확장 안에서 감쌀 수 있으면(emit은 인스턴스 속성으로 덮어씀) 서버 없이 함 → 서버 플러그인은 꼭 첫 화면 전에 돌아야 하는 것만.

## 5. 확인하는 방법
1. 실리태번 staging을 받아 `npm install`.
2. `public/scripts/extensions/third-party/MyStTheme`에 이 저장소를 연결 (심볼릭 링크 가능).
3. `data/default-user/settings.json`에서 `firstRun: false`(처음 한 번 켠 뒤), 인터넷 없는 곳이면 `main_api`를 `textgenerationwebui`로.
4. `node server.js --port 8000` 후 `ST_URL=http://127.0.0.1:8000/ SHOT_DIR=<캡처 폴더> node tests/smoke.cjs`
   - Playwright가 설치된 곳에서 돌릴 것. 네 기기 모두 `ok`면 통과.
   - 최적화 모듈: `ST_URL=http://127.0.0.1:8000/ node tests/speed.cjs` (Seraphina 캐릭터 필요).
   - 최적화 3차: `node tests/speed3.cjs` (speed.cjs 뒤에).
   - 내부 파일 기능: `node tests/speed4.cjs`.
   - 편의 1차: `node tests/conv1.cjs`. 편의 2차: `node tests/conv2.cjs`. 연결 프로필 목록: `node tests/conv5.cjs`. 프리셋 폴더: `node tests/conv6.cjs`, 자세히 보기 창: `node tests/conv7.cjs`. 채팅 파일 창 정리: `node tests/conv8.cjs`. 요술봉 서랍: `node tests/conv9.cjs`. 캐릭터 목록 창: `node tests/conv10.cjs`, 2부: `node tests/conv11.cjs`, 디스크립션 보기: `node tests/conv12.cjs`. 문단 재생성: `node tests/conv13.cjs` (가짜 AI를 5006으로 띄움). 월드인포 찾아 바꾸기: `node tests/conv14.cjs`. 층 관리기: `node tests/conv15.cjs`, 고치기: `node tests/conv16.cjs` (가짜 AI를 5006으로 띄움), 3부: `node tests/conv17.cjs`. 테마 1단계: `node tests/theme1.cjs`, 2-1판: `node tests/theme2.cjs` (가짜 AI를 5006으로 띄움), 2-2판: `node tests/theme3.cjs` (ST_DATA = 시험 실리태번 data/default-user), 2-3판 NAI: `node tests/theme4.cjs` (ST_DATA 같음), 3단계: `node tests/theme5.cjs`, 4단계: `node tests/theme6.cjs`, 5단계 1부: `node tests/theme7.cjs`, 2부: `node tests/theme8.cjs`, 3부: `node tests/theme9.cjs`, 0.1.36 고침: `node tests/theme10.cjs`, 0.1.38: `node tests/theme11.cjs`, 0.1.39: `node tests/theme12.cjs`, 0.1.42: `node tests/theme13.cjs`, 0.1.51 사진 띠: `node tests/theme14.cjs`, 0.1.53 로딩: `node tests/theme15.cjs`, 0.1.54 로비 최근 채팅: `node tests/theme16.cjs`. 진짜 생성: `node tests/conv3.cjs`, `node tests/conv4.cjs [real|interpres|breeze]` (가짜 AI를 5006 포트로 스스로 띄움. conv4의 interpres·breeze 단계는 시험 실리태번 third-party에 그 확장이 있어야 함).
   - 최적화 2차: 큰 배경 만들기 `python3 -c "from PIL import Image; Image.linear_gradient('L').resize((4000,2500)).convert('RGB').save('data/default-user/backgrounds/mst-big.png')"` 뒤 `node tests/speed2.cjs`.
5. 실물 기기: 확장 설치 → 설정 화면 → "기기 표시" 켜기 → 구석 표시가 맞는지, 끄면 사라지는지.
