---
schema_version: 1
type: refactor
slug: "rules-v24-only-what-leaves-no-trail"
status: done
created_at: "2026-12-22T16:56:51+09:00"
session_id: "20261222-003"
agent:
  id: "claude-code"
  version: "Opus 5.6"
  session: "d0600f65-b24e-446b-83c1-51012fa00e7b"
language: "ko"
verified_by_user: false
files_touched:
  - path: "CLAUDE.md"
    op: update
  - path: "AGENTS.md"
    op: update
  - path: "docs/scope-history.md"
    op: create
  - path: "scripts/check-rules-budget.mjs"
    op: create
  - path: "src-tauri/src/oculpm/agents/templates/master_ko.md.tpl"
    op: update
  - path: "src-tauri/src/oculpm/agents/templates/master_en.md.tpl"
    op: update
  - path: "src-tauri/src/oculpm/mcp/protocol.rs"
    op: update
  - path: "src-tauri/tests/rule_canary.rs"
    op: update
related: []
tags:
  - "규칙"
  - "템플릿"
  - "플러그인"
  - "mcp-tool"
---
[x] 규칙: 앱이 읽는 것은 적으라 하지 않는다

## 왜

- 이 저장소의 최근 30일 메인 대화 10개에서 `journal_write` 46번, `plan_update` 134번, `journal_search` 0번, `journal_read` 0번이었다. 쓰게 하는 규칙만 일하고 읽게 하는 규칙은 닿지 않았다. 같은 기간 고치기 직전 훅은 52번 닿았다.
- `CLAUDE.md` 는 7.5KB 에서 27.4KB 로 자랐고 그중 43% 가 걷어낸 기능의 이력이었다. 한 줄씩은 다 근거가 있어서 아무도 막지 않았다. 그래서 상한(`pnpm lint:rules`)을 뒀다.
- 템플릿 v24 에서 뺀 것: 일하는 법 네 줄(에이전트가 이미 안다), 「먼저 검색하라」, 커밋 트레일러 안내(`journal_write` 도구 설명이 그 순간에 말한다).

버린 대안: 규칙을 더 잘 쓰는 것. v5 → v20 에서 한 번 줄였고 v23 까지 다시 자랐다.

## 검증

- `cargo test --lib oculpm::agents` 28 passed, `--lib oculpm::mcp` 146 passed, `rule_canary` · `plugin_*` 묶음 통과, `pnpm lint` exit 0, `pnpm typecheck` exit 0
- 미확인: 짧아진 규칙이 실제 작업 결과를 낫게 하는지는 재지 않았다