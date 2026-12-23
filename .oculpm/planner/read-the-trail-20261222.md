---
oculpm_plan: v1
id: read-the-trail-20261222
title: "에이전트는 일하고 Ocul 이 읽는다"
status: active
created: 2026-12-22
updated: 2026-12-22
owner: claude-code
---

기록을 에이전트에게 시키지 않고 앱이 대화 기록과 git 에서 뽑는다. 규칙은 줄이고, 새 모델이 오면 규칙을 다시 보게 한다. 근거(2026-12-22 실측): 이 저장소 30일 일지 쓰기 46 · 검색 0 · 읽기 0, CLAUDE.md 7.5KB → 27KB.

**완료 조건:** 일지를 한 편도 안 쓴 대화도 오늘·작업 일지 화면에 제목·바뀐 파일·확인 명령 결과로 서고, 매 대화에 싣는 규칙이 절반 아래로 줄고, 새 모델로 바뀌면 앱이 규칙을 다시 보라고 말한다
**확인 명령:** pnpm typecheck && pnpm test && pnpm lint && pnpm build && cd src-tauri && cargo test --locked

## 규칙 덜어내기 {#rules}
- [x] CLAUDE.md 이력을 docs 로, 크기 상한 관문 {#claude-md}
- [x] 템플릿 v24 — 열 줄 남짓, 일지는 선택 {#template-v24}
- [x] MCP 안내문과 일지 규격을 같은 말로 {#mcp-instructions}

## 자동 영수증 {#receipts}
- [x] 원장 v2 — 제목·파일·커밋·모델·결과 {#ledger-v2}
- [x] 영수증이 있으면 일지를 재촉하지 않는다 {#judge-receipt}
- [x] 앱이 대화 기록을 직접 읽어 채운다 {#backfill}
- [x] 오늘·작업 일지 화면에 영수증이 선다 {#receipt-ui}
- [x] 실패한 채 끝난 확인 명령을 짚는다 {#red-end}

## 낡지 않게 {#fresh}
- [x] 규칙 점검 — 크기·없는 경로·새 모델 {#rule-health}
- [x] 기록 형식이 바뀌면 앱이 말한다 {#format-drift}
- [x] 고치기 직전에 결정과 막다른 길도 건넨다 {#push-memory}

## 마무리 {#wrap}
- [x] 약속 문서·README 를 바뀐 대로 {#promise}
- [x] 안 쓰는 스킬 걷기 {#skills}
- [x] PR CI 초록 뒤 머지 {#merge}


## 눈으로 볼 것
- [ ] 설치본에서 끝난 대화가 몇 초 안에 서는지 본다 {#eyes-receipt-live}
- [ ] Windows 에서 대화 기록 폴더를 찾는지 본다 {#eyes-receipt-windows}
- [ ] 한 달 뒤 재수정률을 다시 잰다 (55% → 30%) {#measure-refix}
- [x] 옛 프로젝트의 규칙과 플러그인을 한 번에 맞춘다 {#catch-up-all}
- [ ] [사용자] 새 판에서 「모두 맞추기」 를 눌러 본다 {#eyes-catch-up}

<!-- oculpm:plan-log begin v1 -->
| 시각 | 항목 | 에이전트 | 변화 | 일지 | 메모 |
|---|---|---|---|---|---|
| 2026-12-22T18:14:16+09:00 | #claude-md | claude-code | ☐→x | .oculpm/journal/20261222/Refactors/1656_refactor_rules-v24-only-what-leaves-no-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #template-v24 | claude-code | ☐→x | .oculpm/journal/20261222/Refactors/1656_refactor_rules-v24-only-what-leaves-no-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #mcp-instructions | claude-code | ☐→x | .oculpm/journal/20261222/Refactors/1656_refactor_rules-v24-only-what-leaves-no-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #ledger-v2 | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1813_feature_receipts-read-the-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #judge-receipt | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1813_feature_receipts-read-the-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #backfill | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1813_feature_receipts-read-the-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #receipt-ui | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1813_feature_receipts-read-the-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #red-end | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1813_feature_receipts-read-the-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #rule-health | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1813_feature_receipts-read-the-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #format-drift | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1813_feature_receipts-read-the-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #push-memory | claude-code | ☐→x | .oculpm/journal/20261222/Features_to_add/1813_feature_receipts-read-the-trail.md |  |
| 2026-12-22T18:14:33+09:00 | #promise | claude-code | ☐→x | .oculpm/journal/20261222/Refactors/1813_refactor_retire-redteam-skill.md |  |
| 2026-12-22T18:14:33+09:00 | #skills | claude-code | ☐→x | .oculpm/journal/20261222/Refactors/1813_refactor_retire-redteam-skill.md |  |
| 2026-12-22T18:14:33+09:00 | #merge | claude-code | ☐→~ |  |  |
| 2026-12-22T18:24:16+09:00 | #merge | claude-code | ~→x | .oculpm/journal/20261222/Features_to_add/1813_feature_receipts-read-the-trail.md | 판정 ✓ typecheck · test 2611 passed · lint · build · cargo test 전부 exit 0 — PR #201 rebase 머지 · mac |
| 2026-12-22T18:24:16+09:00 | #eyes-receipt-live | claude-code | →☐ |  | 추가 |
| 2026-12-22T18:24:16+09:00 | #eyes-receipt-windows | claude-code | →☐ |  | 추가 |
| 2026-12-22T18:24:16+09:00 | #measure-refix | claude-code | →☐ |  | 추가 |
| 2026-12-23T19:37:51+09:00 | #catch-up-all | claude-code | →☐ |  | 추가 |
| 2026-12-23T19:37:51+09:00 | #eyes-catch-up | claude-code | →☐ |  | 추가 |
| 2026-12-23T19:37:55+09:00 | #catch-up-all | claude-code | ☐→x | journal/20261223/Features_to_add/1937_feature_catch-up-all-projects.md | pnpm 게이트 넷 · clippy exit 0, test 2635 passed. cargo test 전체는 PR CI |
| 2026-12-23T21:21:18+09:00 | #eyes-catch-up | claude-code |  | journal/20261223/Bugs/2121_bug_two-time-bound-tests.md | v4.20.0 공개(12-23) — 이 판을 깔면 볼 수 있다 |
<!-- oculpm:plan-log end -->
