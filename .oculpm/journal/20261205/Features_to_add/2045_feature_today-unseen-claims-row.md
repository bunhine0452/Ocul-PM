---
schema_version: 1
type: feature
slug: "today-unseen-claims-row"
status: done
difficulty: medium
created_at: "2026-12-05T20:45:25+09:00"
session_id: "20261205-001"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/oculpm/verdict/claims.rs"
    op: update
  - path: "src-tauri/src/oculpm/verdict/transcript.rs"
    op: update
  - path: "src-tauri/src/oculpm/verdict/cli.rs"
    op: update
  - path: "src-tauri/src/commands/claude_hooks.rs"
    op: update
  - path: "src-tauri/src/lib.rs"
    op: update
  - path: "src/lib/bindings.ts"
    op: update
  - path: "src/api/claudeSurface.ts"
    op: update
  - path: "src/features/today/todayModel.ts"
    op: update
  - path: "src/features/today/useTodayExceptions.ts"
    op: update
  - path: "src/features/today/TodayExceptions.tsx"
    op: update
  - path: "src/i18n/ko.ts"
    op: update
  - path: "src/i18n/en.ts"
    op: update
  - path: "scripts/harness/handlers.ts"
    op: update
  - path: "src/__tests__/today_unseen_claims.test.ts"
    op: create
related:
  - ref: "20261205/Features_to_add/2032_feature_claims-gate-transcript-contrast.md"
    kind: "followup"
tags:
  - "오늘"
  - "판정"
  - "증거"
  - "mcp-tool"
---
[x] 오늘: 적힌 명령이 실행 기록에 없는 일지를 편다

## 추가 기능

증거 대조 게이트는 에이전트에게만 말했다. 에이전트가 그 한 번을 흘려보내면 사람은 「cargo test 통과」 라고 적힌 일지가 실은 그 명령을 돌린 적이 없다는 것을 알 길이 없었다. 이제 그런 일지는 오늘 화면의 「증거 없는 일지」 줄로 펴지고, 까닭이 한 줄로 붙는다: 「적힌 명령이 그 대화의 실행 기록에 없어요 · cargo test」.

새 줄 종류는 만들지 않았다. 명령이 적혀 있어 접히던 일지가 기존 evidence 줄로 펴질 뿐이다 — 칩 · 단축키 · 「확인함」 이 그대로 쓰인다.

## 동작 흐름

- `transcript.rs` 가 성공한 `journal_write` 의 결과에서 일지 자리를 읽는다(일지 폴더 기준 경로, 밖을 가리키면 버린다).
- 게이트가 이의를 낼 때 `claims::append_unseen` 이 `.oculpm/hooks/claims-unseen.jsonl` 에 한 줄씩 적는다(잠금 · 200줄에서 절반으로 · 원자적 쓰기). 자리를 모르는 일지는 적지 않는다.
- `claims::unseen_signals` 가 최근 N일의 줄을 일지마다 하나로 접고, 해소된 것을 내린다 — 짚인 뒤에 그 일지가 고쳐졌거나(mtime) 지워졌으면 없다. 고쳐 적은 내용이 맞는지는 보지 않는다.
- 새 읽기 커맨드 `claims_unseen(project_id, days)` → `hooksApi.claimsUnseen`(실패는 빈 목록) → 오늘 저장소의 `unseen` 칸(일지 사건 · 세션 종료 · 창 복귀에 다시 읽는다) → `buildExceptions` 가 그 일지를 evidence 줄로 편다. 사람이 「확인함」 을 누른 일지는 내려간다.

## 검증

- `cargo test --lib --locked verdict` → `test result: ok. 85 passed; 0 failed` (새 시험 3개: 원장 2 · 결과에서 경로 읽기 1)
- `cargo clippy --locked --all-targets -- -D warnings` → 경고 0 · `export_bindings` 로 `bindings.ts` 다시 만듦(+18줄)
- `pnpm test` → `Test Files 244 passed (244) · Tests 2279 passed (2279)` (새 파일 `today_unseen_claims.test.ts` 3개 포함)
- `pnpm typecheck` exit 0 · `pnpm lint` 오류 0
- 화면에서 그 줄을 눈으로 보지는 않았다 — 하네스 픽스처에 짚인 일지가 없고, 실제 줄은 새 바이너리가 설치된 뒤에 선다