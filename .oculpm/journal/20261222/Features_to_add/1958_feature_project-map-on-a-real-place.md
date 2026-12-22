---
schema_version: 1
type: feature
slug: "project-map-on-a-real-place"
status: done
difficulty: superhigh
created_at: "2026-12-22T19:58:40+09:00"
session_id: "20261222-003"
agent:
  id: "claude-code"
  version: "Opus 5.6"
  session: "d0600f65-b24e-446b-83c1-51012fa00e7b"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/region/mod.rs"
    op: create
  - path: "src-tauri/src/region/build.rs"
    op: create
  - path: "src-tauri/src/project_map.rs"
    op: create
  - path: "src-tauri/src/commands/map.rs"
    op: create
  - path: "src-tauri/tests/egress_inventory.rs"
    op: update
  - path: "src/features/map/MapScreen.tsx"
    op: create
  - path: "src/features/map/MapCanvas.tsx"
    op: create
  - path: "src/features/map/PlacePicker.tsx"
    op: create
  - path: "src/features/map/FileCard.tsx"
    op: create
  - path: "src/features/map/useMapData.ts"
    op: create
  - path: "src/features/map/map.css"
    op: create
  - path: "src/features/shell/ShellV2.tsx"
    op: update
  - path: "src/lib/navRegistry.ts"
    op: update
  - path: "src/features/today/TodayScreenV2.tsx"
    op: update
  - path: "src/features/today/TodayRoute.tsx"
    op: create
  - path: "src/features/today/TodayHero.tsx"
    op: delete
  - path: "src/features/today/TodayWork.tsx"
    op: delete
  - path: "src/features/today/sky/TodaySky.tsx"
    op: delete
  - path: "src/features/oculpm/JournalScreenV2.tsx"
    op: update
  - path: "src/features/diff/DiffScreenV2.tsx"
    op: update
  - path: "src/features/start/StartWindow.tsx"
    op: update
  - path: "e2e/scenario.mjs"
    op: update
  - path: "docs/PROMISE.md"
    op: update
  - path: "DESIGN.md"
    op: update
related:
  - ref: "20261222/Features_to_add/1813_feature_receipts-read-the-trail.md"
    kind: "followup"
  - ref: "20261206/Features_to_add/0100_feature_today-sky-corner-and-count-hero.md"
    kind: "supersedes"
  - ref: "20261206/Features_to_add/0155_feature_today-week-strip-and-first-row.md"
    kind: "supersedes"
  - ref: "20261206/Features_to_add/0205_feature_today-plan-lines-and-lead-button.md"
    kind: "supersedes"
tags:
  - "지도"
  - "ui"
  - "디자인"
  - "오늘"
  - "일지"
  - "변경"
  - "mcp-tool"
---
[x] 지도: 고른 동네 위에 프로젝트를 세웠다

## 추가 기능

- 「오늘 · 작업 일지 · 변경」 이 따로 선 화면이 아니라 **지도 한 장 위의 판 셋**이 됐다. 윗줄 탭은 지도 · 계획 · 터미널.
- 지도는 지어낸 것이 아니라 **사용자가 고른 실제 동네**다(「그냥 랜덤한 지도가 아니라 사용자가 원하는 지역의 위치로」). 길 · 강 · 공원 · 건물은 OpenStreetMap 자료이고, 폴더는 구역, 파일 하나는 실제 건물 한 채다. 동네는 프로젝트마다 따로 고르고, 고르기 전에는 앱에 든 서울 성수동이 선다.
- 오늘 바뀐 건물이 칠해지고, 볼 것(실패 · 일지 없음 · 질문)은 핀으로 선다. 「자주 고치는 곳」 으로 바꾸면 최근 30일의 바뀐 횟수로 칠한다. 건물을 누르면 그 파일에 다녀간 작업과 커밋이 나오고, 일지를 고르면 손댄 파일을 점선이 잇는다.

## 동작 흐름

- 바깥에 묻는 것은 사용자가 동네를 **찾거나 고를 때뿐**이다. 나가는 것은 친 이름과 고른 곳 둘레의 타일 번호. 받은 동네는 앱 데이터 폴더에 담고 다시 묻지 않는다. 목적지 둘과 출처 링크 셋은 `egress_inventory.rs` 에 이유와 함께 적었다.
- 파일은 이름과 크기만 본다. 이 저장소의 1,619개를 성수동에 앉히는 데 40ms, 못 들어간 파일 0.

## 버린 것

- 지어낸 블록 지도 → 사용자가 실제 동네를 원했다.
- Overpass 에서 건물을 받는 길 → 502 · 504 가 잦아 OpenFreeMap 의 벡터 타일로.
- 오늘 화면의 하늘 · 이번 주 띠 · 계획 줄 · 큰 수: 지도가 그 자리를 맡아 지웠다. 날씨는 지도 구석에 남겼다.

## 만들다 고친 것

- 동네를 못 읽었을 때 「다시 시도」 가 파일만 다시 읽고 동네는 다시 묻지 않았다. 까닭도 파일을 읽는 순간 지워져 빈 지도만 남았다. 오류를 둘로 나누고, 못 읽은 동네는 다시 묻게 했다.
- 첫 기록 전 화면에 채운 단추가 둘이었다. 「첫 작업 맡기기」 하나만 채운다.

## 검증

- `pnpm typecheck` · `pnpm lint` · `pnpm build` 각각 exit 0
- `pnpm test` 2625 통과 · 1 실패. 실패한 것은 새로 쓴 시험이 포커스보다 먼저 키를 누른 것이라 시험을 고쳤고, 고친 뒤 관련 시험 넷을 나란히 여섯 번 돌려 매번 34 통과 · 0 실패
- `cargo clippy --locked --all-targets -- -D warnings` · `cargo fmt --check` exit 0, `region · project_map · heat · bindings` 21 통과, `egress_inventory` 7 · `egress_spawn_ledger` 9 · `webview_csp` 2 통과
- 화면 59장(밝게 · 어둡게 · 좁은 창 · 영어 · 빈 상태)을 찍어 자동 점검을 돌리고, 그중 15장은 눈으로 봤다. 문제로 뜬 한 장은 동네를 못 읽는 상황을 일부러 만든 것
- 미확인: 설치본에서 지도를 끌고 확대할 때의 느낌
- 미확인: 설치본에서 실제로 동네를 찾고 바꾸기
- 미확인: 건물이 성긴 시골 동네에서 파일이 많은 프로젝트가 어떻게 보이는지