---
oculpm_plan: v1
id: sky-redesign-20261206
title: "화면을 시안대로 다시 그린다"
status: active
created: 2026-12-06
updated: 2026-12-06
owner: claude-code
---

12-06 사용자가 고른 시안(「예보」 + 오른쪽 구석의 하늘)을 앱에 옮긴다. 시안: claude.ai/artifact/7czVfCEKBbjhPJwnHYQSbf · 전 화면 3ezsnYCQWabaGZhk48ffHB

**완료 조건:** 오늘 화면이 시안과 같은 구성(하늘 · 볼 것 수 · 편 볼 것 하나 · 지난 7일 · 계획 선)으로 서고, 나머지 네 화면과 설정이 같은 글자 · 색 · 간격을 쓰며, 사용자가 설치본에서 보고 좋다고 한다
**확인 명령:** pnpm typecheck && pnpm test && pnpm lint && pnpm build

## 오늘 화면 {#today}
- [x] 오른쪽 구석 하늘과 볼 것 수 머리 {#sky-hero}
- [ ] 볼 것 하나를 근거와 함께 크게 편다 {#focus-one}
- [x] 지난 7일을 날짜 칸으로 세운다 {#week-strip}
- [x] 오늘 화면에 계획을 역이 있는 선으로 {#plan-lines}

## 글자 · 색 · 간격 {#system}
- [x] 바탕 · 글자색 · 본문 15px 을 시안 값으로 {#tokens}
- [ ] 기계 글씨 글꼴을 앱에 싣는다 {#mono-face}
- [x] 실제 날씨: 설정에서 켤 때만 (기본 꺼짐) {#weather-opt-in}

## 나머지 화면 {#screens}
- [x] 계획: 단계별로 끊긴 선과 색 {#plan-screen}
- [ ] 일지: 검증 칸을 화면의 중심으로 {#journal-screen}
- [ ] 변경 · 터미널 · 설정을 시안대로 {#diff-terminal-settings}

## 사람 몫 {#human}
- [ ] 설치본에서 하늘과 머리 눈 확인 {#eyes-sky}
- [x] 실제 날씨를 넣을지 결정 (첫 인터넷 예외) {#decide-weather}
- [x] 오늘에 계획 선을 둘지 결정 (11-15 「계획 카드 없음」 뒤집기) {#decide-plan-lines-on-today}
- [x] 채운 단추를 편 볼 것으로 옮길지 결정 {#decide-filled-button}
- [ ] 설치본에서 날씨를 켜고 한 줄 확인 {#eyes-weather}

## 결정

### Decision 1 — 하늘은 프로젝트 상태를 따르고 오른쪽 구석에만 선다 {#sky-is-project-state}

잠금 2026-12-06 · claude-code

사용자 말(12-06): 「아이폰의 날씨 앱처럼」 → 「너무 뒤덮혀다, 상단에만」 → 「부가기능이니까 너무 부각하지 않고 3분의1만 그라데이션」 → 「상단 그라데이션 말고 오른쪽」 → 「이 시연대로 만들어보자」. 이 결정으로 9~10월의 「움직이는 상태 장식 금지」 는 하늘 한 구석에 한해 풀렸다(내 해석 — 사용자가 그 규칙을 집어 말하지는 않았다). 유리 효과는 쓰지 않는다. 실제 날씨는 앱의 첫 인터넷 예외라 묻고 답을 받지 못했다 — 만들지 않았고 #decide-weather 로 남긴다. 버린 대안: 창 전체 하늘(사용자 거부), 윗줄 뒤까지 하늘(밝은 테마에서 윗줄 단추가 안 읽혀 내가 내림).

영향: #sky-hero #decide-weather

### Decision 2 — 옛 결정 둘을 시안대로 뒤집고, 실제 날씨는 꺼진 설정으로 넣는다 {#reverse-two-and-weather-opt-in}

잠금 2026-12-06 · claude-code

사용자 말(12-06): 「1번 넣고 날씨는 설정에서 끈 상태로 있고 유저가 키면 활성화 되게 해줘.」 1번 = 「오늘 화면에 계획 카드 없음」(11-15)과 「채운 단추는 터미널에서 실행 하나」(11-15 TD-04)를 시안대로 뒤집는 것. 채운 단추는 여전히 화면에 하나다 — 볼 것이 있으면 맨 위 볼 것의 첫 동작, 없으면 「터미널에서 실행」. 실제 날씨는 앱이 인터넷에 닿는 첫 예외라는 것을 알리고 받은 답이다: 기본 꺼짐, 켜야 나간다. 범위 동결의 예외로 적는다.

영향: #decide-plan-lines-on-today #decide-filled-button #decide-weather #plan-lines #focus-one

<!-- oculpm:plan-log begin v1 -->
| 시각 | 항목 | 에이전트 | 변화 | 일지 | 메모 |
|---|---|---|---|---|---|
| 2026-12-06T01:01:14+09:00 | #sky-hero | claude-code | ☐→x | .oculpm/journal/20261206/Features_to_add/0100_feature_today-sky-corner-and-count-hero.md | typecheck · lint · build exit 0, 하네스 4장 문제 0 — 전체 판정은 PR CI 에서 |
| 2026-12-06T01:01:14+09:00 | #sky-is-project-state | claude-code |  |  | 결정: 하늘은 프로젝트 상태를 따르고 오른쪽 구석에만 선다 |
| 2026-12-06T01:03:05+09:00 | — | claude-code |  |  | 판정 ✓ Test Files 246 passed (246) · Tests 2288 passed (2288) · typecheck · lint · build exit 0 · mac |
| 2026-12-06T01:56:02+09:00 | #week-strip | claude-code | ☐→x | .oculpm/journal/20261206/Features_to_add/0155_feature_today-week-strip-and-first-row.md | 판정 ✓ Test Files 246 passed (246) · Tests 2291 passed (2291) · typecheck · lint · build exit 0 — focus-one 은 제목 크기만 — 채운 단추 옮기기 · 계획 선은 지난 결정과 부딪혀 사람 몫으로 남김 · mac |
| 2026-12-06T01:56:02+09:00 | #decide-plan-lines-on-today | claude-code | →☐ |  | 추가 |
| 2026-12-06T01:56:02+09:00 | #decide-filled-button | claude-code | →☐ |  | 추가 |
| 2026-12-06T02:01:00+09:00 | #weather-opt-in | claude-code | →☐ |  | 추가 |
| 2026-12-06T02:01:00+09:00 | #reverse-two-and-weather-opt-in | claude-code |  |  | 결정: 옛 결정 둘을 시안대로 뒤집고, 실제 날씨는 꺼진 설정으로 넣는다 |
| 2026-12-06T02:05:27+09:00 | #plan-lines | claude-code | ☐→x | .oculpm/journal/20261206/Features_to_add/0205_feature_today-plan-lines-and-lead-button.md | 판정 ✓ Test Files 246 passed (246) · Tests 2293 passed (2293) · typecheck · lint · build exit 0 · mac |
| 2026-12-06T02:29:11+09:00 | #weather-opt-in | claude-code | ☐→x | .oculpm/journal/20261206/Features_to_add/0228_feature_weather-opt-in-setting.md | cargo test 1186 passed · typecheck · lint · build exit 0 · pnpm test 는 planner_focus 한 건이 전체 실행에서만 흔들림 — PR CI 로 판정. 같은 주소를 curl 로 한 번 불러 응답 모양이 읽는 것과 같음을 확인 |
| 2026-12-06T02:29:11+09:00 | #eyes-weather | claude-code | →☐ |  | 추가 |
| 2026-12-06T02:50:24+09:00 | #plan-screen | claude-code | ☐→x | .oculpm/journal/20261206/Features_to_add/0238_feature_plan-screen-phase-line.md | PR #189 머지 |
| 2026-12-06T02:50:30+09:00 | #tokens | claude-code | ☐→x | .oculpm/journal/20261206/Features_to_add/0233_feature_light-palette-forest-mist.md | PR #188 · #190 — 색은 시안 값, 글자는 15 가 아니라 줄 제목 · 일지 본문 14px(윗줄 · 단추는 그대로) |
| 2026-12-06T02:50:34+09:00 | #decide-weather | claude-code | ☐→x |  | 사용자 12-06: 설정에서 꺼진 채로 두고 켜면 활성화 — 결정 #reverse-two-and-weather-opt-in |
| 2026-12-06T02:50:40+09:00 | #decide-plan-lines-on-today | claude-code | ☐→x |  | 사용자 12-06 「1번 넣고」 — 뒤집음 |
| 2026-12-06T02:50:47+09:00 | #decide-filled-button | claude-code | ☐→x |  | 판정 ✓ Test Files 248 passed (248) · Tests 2301 passed (2301) · typecheck · lint · build exit 0 · cargo test plugin_manifest 11 passed — 사용자 12-06 「1번 넣고」 — 뒤집음 (PR #186). 남은 것: 편 볼 것의 근거 칸 · 일지 화면 · 변경 · 터미널 · 설정 · 기계 글씨 글꼴 · mac |
<!-- oculpm:plan-log end -->
