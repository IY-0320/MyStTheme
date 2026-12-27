# MST (MyStTheme)

이 저장소에서 작업을 이어갈 때는 먼저 `notes/MYSTTHEME.md`를 읽으세요. 지금 상태, 사용자 규칙, 통합할 모듈 목록과 기본값, 구조, 시험 방법이 다 들어 있어요.

- 사용자와는 **항상 한국어로**, 쉬운 말로 이야기해요. 작업 끝 보고·계획 설명·질문까지 전부 한국어 (영어로 답했다가 여러 번 지적받음). 코드 주석은 영어, 설정 화면 글은 한국어.
- 참고 확장(breeze, PerformanceOptimizer, 柏宝箱, cocktail-plus)의 코드는 복사하지 않고 새로 써요. 막힐 때 동작만 참고해요 (breeze는 AGPL, 나머지는 라이선스 없음).
- 실리태번 내부 파일을 직접 import 하지 말고 `SillyTavern.getContext()`와 이벤트를 먼저 써요 (예외는 맨 아래 줄). 함수 가로채기는 꼭 `ctx.wrap`(core/patch.js)으로.
- 모듈은 `modules/<id>/` + `core/registry.js` 등록. 꺼진 모듈은 불러오지 않는 구조를 지켜요.
- 바꾼 뒤에는 `tests/smoke.cjs`로 PC·아이폰·아이패드 점검을 돌려요.
- **작업한 내용은 다음 세션을 위해 `notes/MYSTTHEME.md`에 꼼꼼히 남겨요** (사용자 요청). 같은 커밋에서 0번 칸(상태·한 일·열린 일)과 4번 칸(겪은 문제)을 고쳐요.
- 화면 아래에 붙는 고정 요소는 `bottom`을 쓰면 화면 밖으로 나가요 (실리태번 `html` transform). 노트 4번 칸 참고.
- 푸시는 사용자가 정해 준 작업 브랜치에만 해요.
- 버전은 뒷자리만 올려요 (0.1.2 → 0.1.3).
- 실리태번 내부 파일은 사용자가 허용한 기능만(`core/internal.js`의 `internal()`을 거쳐서, 레지스트리에 `internal: true`). 나머지는 계속 getContext로.
- 무엇을 고칠지 먼저 자세히 설명하고 진행해요 (사용자 요청).
- 디자인 작업 전에는 `design/README.md`를 읽어요 (레퍼 사진·누끼·시안 목록, 사용자가 정한 디자인 규칙, 견본 기록). 새 레퍼·누끼를 받으면 그 파일에 정리해요.
- 하늘복도 새 디자인(`modules/dream-theme/sky/`)을 이어서 만들 때는 `design/sky-redesign/PLAN.md`를 읽고, 끝낸 단계를 그 표에 표시해요.
