# MST 설정, 자판, 다른 확장

- [x] MST 설정 화면: 큰 글씨 탭, 얇은 선 목록, 이름을 누르면 한 기능 화면, 찾기, 도구 탭 (`settings.js` / `settings.css`, 시험 `tests/sky-settings.cjs`)
- [x] 모양 탭: 색 3벌, 낮/밤, 모양 고르기 화면, 장면 선 고르기
- [ ] 모양 고르기의 **미리 보기 그림**: `sky/img/preview/<옵션>-<값>.webp`. 지금은 파일이 없어서 빈 폰만 보임. 다른 창이 다 만들어진 뒤 실제 화면을 찍어서 선만 남긴 투명 그림으로 만들기(이름은 지어낸 것만, 색은 CSS가 칠함)
- [x] 자판이 올라온 화면: 고치는 중 버튼 줄이 자판 바로 위 (`editbar.js`, 시험 `tests/sky-edit.cjs`). 입력칸은 1단계 때부터 자판 위
- [ ] 다른 확장 창 칸들: 규칙은 `drawers.css`(실리태번 창 공통)에 같이 있음. 실제 확장 몇 개로 눈으로 보고 고치기만 남음
- [x] MST 창들(층 관리기, 프리셋 정리함, 연결 목록, 문단 다시 쓰기 등) 새 모양 (`mst-windows.css`가 예전 `../windows.css`를 먼저 부르고 모양만 덮음, 시험 `tests/sky-mstwin.cjs`)
- [ ] 캐릭터 창(`.mst-cs`)과 지난 대화 창은 `5-st-windows-2.md`에서

알아낸 것
- 예전 디자인(`deco9.css`, `windows.css`)과 `ui/panel.css`가 `#mst-settings`로 규칙을 걸어서, 새 규칙은 `html.mst-sky #mst-settings.mst-sk-set …`로 써야 이김.
- 설정 화면은 `ui/panel.js`의 것을 그대로 쓰고 겉만 바꿈. 모양을 고르면 원래 있던 고르기 칸의 값을 바꾸고 `change`를 보냄 → 저장은 예전 길 그대로.
- 기능마다 한 줄 설명은 `core/registry.js`의 `short`.
