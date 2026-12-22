---
oculpm_plan: v1
id: project-map-20261222
title: "프로젝트를 지도 한 장으로"
status: active
created: 2026-12-22
updated: 2026-12-22
owner: claude-code
---

오늘 · 작업 일지 · 변경 세 화면을 지도 하나로 합친다. 폴더는 블록, 파일은 건물이고, 에이전트가 지나간 자리와 사람이 볼 곳이 그 위에 선다.

**완료 조건:** 창을 열면 프로젝트가 지도로 서고, 볼 것 · 오늘 지나간 길 · 지난 작업 · 바뀐 곳을 모두 지도 위에서 보며, 어떤 프로젝트를 열어도 지도가 그려진다.
**확인 명령:** pnpm typecheck && pnpm test && pnpm lint && pnpm build && cd src-tauri && cargo test --locked

## 지도 바탕 {#base}
- [x] 엔진: 파일 크기 · 바뀐 횟수 · 다녀간 작업을 준다 {#map-data}
- [x] 배치: 어떤 저장소든 블록과 건물로 놓는다 {#map-layout}
- [x] 지도: 끌기 · 확대 · 핀 · 지나간 길을 그린다 {#map-view}
- [x] 실제 동네를 찾고 받아 기기에 담는다 {#region-engine}
- [x] 지도 구석에서 동네를 바꾼다 {#region-pick}

## 지도 위의 판 {#sheets}
- [x] 오늘 판: 볼 것과 오늘 지나간 길 {#sheet-home}
- [x] 작업 판: 지난 작업 목록과 상세 {#sheet-visit}
- [x] 변경 판: 바뀐 파일과 줄 {#sheet-changes}
- [x] 파일 판: 건물을 누르면 다녀간 작업 {#sheet-place}

## 나머지 화면과 마무리 {#finish}
- [x] 윗줄 탭을 지도 · 계획 · 터미널로 {#tabs}
- [x] 계획 · 터미널 · 설정의 색과 면을 맞춘다 {#other-screens}
- [x] 옛 화면 틀과 하늘을 지운다 {#delete-old}
- [x] 좁은 창 · 어둡게 · 영어 · 빈 폴더를 눈으로 본다 {#look}
- [x] 문서: DESIGN · PRODUCT · CLAUDE · PROMISE {#docs}
- [x] 합치기: PR 과 CI 초록 {#merge}

## 결정

### Decision 1 — 지도는 사용자가 고른 실제 동네다 {#real-place}

잠금 2026-12-22 · claude-code

사용자 결정 둘(12-22). (1) 시안 셋 가운데 지도 — 오늘 · 작업 일지 · 변경 세 탭을 지도 하나로 합친다. (2) 「랜덤한 지도가 아니라 사용자가 원하는 지역의 위치로」 — 지어낸 배치를 버리고 실제 길 · 강 · 공원 · 건물 위에 폴더를 구역으로, 파일을 건물로 앉힌다. 자료는 OpenStreetMap: 찾기는 Nominatim, 지도는 OpenFreeMap 타일. 고를 때만 바깥에 묻고 받은 것은 기기에 담는다. 처음 서는 동네(서울 성수동)는 앱에 든다. 버린 것: Overpass(시험 때 502 · 504 가 이어졌다), 웹뷰 지도 라이브러리(웹뷰가 바깥에 닿아야 한다).

영향: #map-layout #map-view #docs

### Decision 2 — 지도는 지어내지 않고 고른 실제 동네로 {#real-place-2}

잠금 2026-12-22 · claude-code

사용자 결정(12-22): 「지도로 가자 지도 진짜 최고다」 · 「그냥 랜덤한 지도가 아니라 사용자가 원하는 지역의 위치로」. OpenStreetMap 자료를 OpenFreeMap 타일로 한 번 받아 기기에 담는다. 버린 것: 지어낸 블록 지도, Overpass(502 · 504), OS 위치 권한. 바깥에 묻는 것은 찾기 · 고르기를 누를 때만.

영향: #region-engine #region-pick #map-layout


## 설치본 눈 확인과 릴리스 때
- [ ] [사용자] 설치본에서 지도 끌기 · 확대 · 동네 바꾸기 {#eyes-installed}
- [ ] [사용자] 건물이 성긴 동네에 큰 프로젝트 세워 보기 {#eyes-sparse}
- [x] README ko/en: 다섯 화면 → 지도, 나가는 것에 동네 {#release-readme}
- [x] 랜딩 · 위키 · 개인정보 쪽도 지도로, 사진 다시 {#release-landing}

<!-- oculpm:plan-log begin v1 -->
| 시각 | 항목 | 에이전트 | 변화 | 일지 | 메모 |
|---|---|---|---|---|---|
| 2026-12-22T19:13:41+09:00 | #map-data | claude-code | ☐→~ |  |  |
| 2026-12-22T19:13:41+09:00 | #region-engine | claude-code | →☐ |  | 추가 |
| 2026-12-22T19:13:41+09:00 | #region-pick | claude-code | →☐ |  | 추가 |
| 2026-12-22T19:13:41+09:00 | #real-place | claude-code |  |  | 결정: 지도는 사용자가 고른 실제 동네다 |
| 2026-12-22T19:59:32+09:00 | #map-data | claude-code | ~→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md | 판정 ✓ vitest 2625 passed(고친 1건은 따로 다시) · lint · build · clippy exit 0 · mac |
| 2026-12-22T19:59:32+09:00 | #eyes-installed | claude-code | →☐ |  | 추가 |
| 2026-12-22T19:59:32+09:00 | #eyes-sparse | claude-code | →☐ |  | 추가 |
| 2026-12-22T19:59:32+09:00 | #release-readme | claude-code | →☐ |  | 추가 |
| 2026-12-22T19:59:32+09:00 | #release-landing | claude-code | →☐ |  | 추가 |
| 2026-12-22T19:59:32+09:00 | #real-place-2 | claude-code |  |  | 결정: 지도는 지어내지 않고 고른 실제 동네로 |
| 2026-12-22T19:59:51+09:00 | #map-layout | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md | 1,619개 파일을 40ms 에, 못 들어간 파일 0 |
| 2026-12-22T19:59:54+09:00 | #map-view | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T19:59:57+09:00 | #region-engine | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T19:59:59+09:00 | #region-pick | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T20:00:02+09:00 | #sheet-home | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T20:00:06+09:00 | #sheet-visit | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T20:00:08+09:00 | #sheet-changes | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T20:00:11+09:00 | #sheet-place | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T20:00:13+09:00 | #tabs | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T20:00:16+09:00 | #other-screens | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T20:00:20+09:00 | #delete-old | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T20:00:25+09:00 | #look | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md | 하네스 59장, 설치본은 #eyes-installed 로 |
| 2026-12-22T20:00:28+09:00 | #docs | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md |  |
| 2026-12-22T21:45:31+09:00 | #merge | claude-code | ☐→x | .oculpm/journal/20261222/Bugs/2108_bug_shell-tests-fake-settings-list.md | 판정 ✓ vitest 2626 passed · cargo test 1513 passed · PR CI success — PR #202 rebase 머지, PR 검사 넷 모두 success · mac |
| 2026-12-22T23:36:34+09:00 | #release-readme | claude-code | ☐→x | .oculpm/journal/20261222/Chores/2336_chore_release-v4-19-0.md | v4.19.0 릴리스 커밋 4b00fe29 |
| 2026-12-22T23:36:44+09:00 | #release-landing | claude-code | ☐→x | .oculpm/journal/20261222/Chores/2336_chore_release-v4-19-0.md | 판정 ✓ main 4b00fe29 CI · E2E · Portability success · release run success — oculpm.com 배포 · 라이브 4.19.0 확인 · mac |
<!-- oculpm:plan-log end -->
