# 남은 화면 만들기: 진행 기록 (여기부터 이어받기)

2단계(그림)는 아스트라가 0.1.153에서 먼저 끝냈어요. 지금은 **남은 화면 전부**를 만드는 중이고, 다 되면 한 버전으로 올려요.

작업이 끊겨도 이어받을 수 있게, 덩어리마다 파일 하나에 **된 것 / 남은 것 / 알아낸 것**을 적어요. 이어받는 쪽은 `[ ]`가 남은 파일부터 보면 돼요.

공통 안내: `../code/builder-brief.md` (틀, 규칙, 시험하는 법). 고른 그림: 비공개 저장소 `좋아요/`.

| 파일 | 맡은 곳 | 만드는 파일 (`modules/dream-theme/sky/`) |
|---|---|---|
| `1-quick-preset.md` | 퀵리플 3가지, 프리셋 2가지 | quick, preset |
| `2-shelf-tools-lobby.md` | 도구판 2가지, 서재 4가지, 로비 2가지 | tools, library, lobby |
| `3-message-notice-ask.md` | 답 메뉴, 알림, 확인창 2가지, 나비, 들꽃, 유리 메뉴 | message, toasts, ask, wait, flowers, menu |
| `4-st-windows-1.md` | 실리태번 창 공통, AI 응답 2가지, 연결, 서식, 로어북, 페르소나, 배경 | drawers, drawers-* |
| `5-st-windows-2.md` | 확장, 사용자 설정, 캐릭터, 지난 대화, 첫 인사, 그룹 | drawers-2 |
| `6-settings.md` | MST 설정 화면, 자판이 올라온 화면, 다른 확장 창, MST 창들 | settings, mst-windows |

로딩 10장은 어떤 그림을 쓸지 사용자와 정한 뒤에 해요(레퍼 사진은 공개 저장소에 못 넣음).

- 아직 안 만든 파일은 예전 창을 그대로 여는 임시 파일이에요. 그래서 어느 때 멈춰도 쓸 수 있어요.
- 새 창이 다 되면 `sky/style.css`에서 `../dial.css` `../qr.css` `../preset.css`를 빼고, `drawers.css`가 `../st.css`를, `mst-windows.css`가 `../windows.css`를 부르는 줄도 정리해요.
- 다 끝난 뒤: 견본과 나란히 비교 → 시험 전부 → `PLAN.md` 표와 노트 → 버전 0.1.154 → 작업 브랜치. 메인은 사용자에게 물어보고.
