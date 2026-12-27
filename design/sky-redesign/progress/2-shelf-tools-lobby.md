# 도구판, 서재, 로비

- [x] 도구판 첫 판 (tools.js, tools.css). 별 궤도와 책 차례, 찾기, 자주 쓰는 것. 아직 견본과 비교 전
- [ ] 서재 (library.js, library.css)
- [ ] 로비 (lobby.js, lobby.css)
- [ ] 시험 tests/sky-shelf.cjs

알아 둘 것
- 도구판의 "꿈 앨범"은 `album.js`가 `mst:album-open` 이벤트에 `detail.handled = true`로 답할 때만 보여요 (`detail.ask`가 true면 열지 말고 대답만). album.js 쪽 한 줄이 필요해요.
