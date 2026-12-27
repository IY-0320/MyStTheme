# 도구판, 서재, 로비

- [x] 도구판 (tools.js, tools.css). 별 궤도와 책 차례, 찾기, 자주 쓰는 것. 견본과 비교함
- [x] 서재 (library.js 그리기, library-data.js 읽고 하는 일, library.css). 보기 넷. 보이는 사진부터 읽음
- [x] 로비 (lobby.js, lobby-window.js 창문 그림, lobby.css). 좁은 폭의 이름표와 왼쪽 여백을 고침
- [x] 시험 tests/sky-shelf.cjs
- [x] 견본과 나란히 비교하고 다듬음 (낮밤, 색 셋, 360과 430 폭, 300명, 그룹)

알아 둘 것
- 도구판의 "꿈 앨범"은 `album.js`가 `mst:album-open` 이벤트에 `detail.handled = true`로 답할 때만 보여요 (`detail.ask`가 true면 열지 말고 대답만). 앨범이 물음에 답하고 실제로 열리는 것까지 확인했어요.
- 실리태번에 id가 `option_close_chat`인 것이 둘이고 앞의 것이 숨겨져 있어서 "대화 닫기"는 tools.js가 따로 넣어요.
- 서재: 이름을 꾹 누르거나 ⓘ를 누르면 작은 칸(즐겨찾기, 정보와 고치기). ⋯은 보는 순서, 가져오기, 그룹 만들기, 폴더와 태그.
- 작은 사진이 96px이라 창문과 네 컷에서는 화면에 보이는 것만 큰 사진을 줄여서 써요 (`sharpPictures`, 한 번에 하나).
- 로비: 실리태번의 최근 대화 줄은 숨겨 두고 우리 단추가 그 줄을 대신 눌러요.
