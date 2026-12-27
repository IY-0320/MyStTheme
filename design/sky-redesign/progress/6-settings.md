# MST 설정, 자판, 다른 확장

- [x] MST 설정 화면: 큰 글씨 탭, 얇은 선 목록, 이름을 누르면 한 기능 화면, 찾기, 도구 탭 (`settings.js` / `settings.css`, 시험 `tests/sky-settings.cjs`)
- [x] 모양 탭: 색 3벌, 낮/밤, 모양 고르기 화면, 장면 선 고르기
- [x] 모양 고르기의 **미리 보기 그림**: `sky/img/preview/<옵션>-<값>.webp`. 화면 배치만 따로 그린 투명 선 그림 24개. CSS로 색을 입히고 이름과 사진을 넣지 않았어요.
- [x] 자판이 올라온 화면: 고치는 중 버튼 줄이 자판 바로 위 (`editbar.js`, 시험 `tests/sky-edit.cjs`). 입력칸은 1단계 때부터 자판 위
- [x] 다른 확장 창 칸들: 규칙은 `drawers.css`(실리태번 창 공통)에 같이 있음. 이미지 생성, 빠른 답장, 채팅 번역, STATUS.exe 0.1.1을 열고 낮밤을 확인했어요.
- [x] MST 창들(층 관리기, 프리셋 정리함, 연결 목록, 문단 다시 쓰기 등) 새 모양 (`mst-windows.css`에서 직접 꾸밈, 시험 `tests/sky-mstwin.cjs`)
- [x] 캐릭터 창(`.mst-cs`)과 지난 대화 창은 `5-st-windows-2.md`에서

알아낸 것
- 예전 디자인(`deco9.css`, `windows.css`)과 `ui/panel.css`가 `#mst-settings`로 규칙을 걸어서, 새 규칙은 `html.mst-sky #mst-settings.mst-sk-set …`로 써야 이김.
- 설정 화면은 `ui/panel.js`의 것을 그대로 쓰고 겉만 바꿈. 모양을 고르면 원래 있던 고르기 칸의 값을 바꾸고 `change`를 보냄 → 저장은 예전 길 그대로.
- 기능마다 한 줄 설명은 `core/registry.js`의 `short`.
- 캐릭터 태그와 지금 쓰는 프리셋 글자의 대비를 높였어요.
- STATUS.exe는 별도 실리태번에 설치하고 360·430에서 항목 설정 창을 열었어요. 떠 있는 제목이 한 줄에 들어가게 하고, 버전 단추와 설정을 여는 자리를 나눴어요. 실제 상태 생성과 사용자 카드 내용은 시험하지 않았어요.
