# 실리태번 창 1

- [x] 공통 모양 첫 판 (`drawers.css`): 화면 전체, 제목 줄, 선, 칸, 눈금자 막대(별 바늘), 접는 줄, 체크. 아홉 창 모두에 먹음
- [x] `drawers.js`: 창을 처음 열 때만 `drawers-<이름>.js`를 불러 꾸밈. 뒤쪽 반은 `drawers-2.js`의 `LOOKS_2`
- [ ] AI 응답 `drawers-ai.js/.css`
- [ ] 연결 `drawers-link` / 서식 `drawers-format` / 로어북 `drawers-lore` / 페르소나 `drawers-persona` / 배경 `drawers-back`
- [ ] 함께 쓰는 줄 모양 `drawers-parts.css`
- [ ] tests/sky-drawers.cjs

알아낸 것
- 제목 글은 `drawers.css`의 `--dw-title` 값. 제목 줄은 창과 똑같은 하늘 조각을 깔아서 스크롤한 내용이 그 밑으로 사라짐(그림이 500x1026이라 계산으로 맞춤).
- 아직 파일이 없는 창은 기록에 오류만 남고 공통 모양으로 그대로 쓸 수 있음.
