---
schema_version: 1
type: feature
slug: "weakened-checks-rules-today-receipt"
status: done
difficulty: high
created_at: "2026-12-12T23:37:30+09:00"
session_id: "20261212-001"
agent:
  id: "claude-code"
  version: "Opus 5.5"
  session: "a9e34f17-203f-4648-9d64-f13054e4a0b1"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/git/weakened.rs"
    op: create
  - path: "src-tauri/src/git/weakened_rules.json"
    op: create
  - path: "src-tauri/src/git/weakened_cases.json"
    op: create
  - path: "src-tauri/src/commands/today.rs"
    op: update
  - path: "extension/src/model/weakened.ts"
    op: create
  - path: "action/src/weakened.ts"
    op: create
  - path: "src/features/today/TodayExceptions.tsx"
    op: update
  - path: "src/features/today/todayModel.ts"
    op: update
related: []
tags:
  - "판정"
  - "dev-bench"
  - "verdict"
  - "receipt"
  - "mcp-tool"
---
[x] 판정: 검증을 약하게 만든 변경을 짚는다

## 추가 기능

계획 `dev-bench-20261212` #weakened-checks. 근거는 GitHub 블로그 「에이전트 PR 검토법」(2026-03) — 에이전트 PR 은 시험이 늘어도 검증이 약해질 수 있고, 사람이 먼저 볼 것은 시험 · CI 를 약하게 만든 변경이다. 레인 A1.

- **규칙표 하나** `src-tauri/src/git/weakened_rules.json` 을 Rust `git/weakened.rs` 와 TS `extension/src/model/weakened.ts` 가 함께 읽고, 사례표 `weakened_cases.json` 을 양쪽 시험이 같이 문다. 종류 다섯: 건너뛰기(`.skip` · `.only` · `xit` · `#[ignore]` · `pytest.mark.skip` · `t.Skip(` …) · 시험 줄 순감소(10줄 이상) · 시험 파일 삭제 · 실패 삼키기(CI · 스크립트의 `|| true` · `continue-on-error: true` · `set +e` · `--passWithNoTests` …) · 커버리지 문턱 낮춤.
- 오탐을 줄인다: 문자열 · 주석 안은 안 본다, 같은 패턴을 지운 만큼은 「새로 넣음」 에서 뺀다(옮긴 줄), `*.md` · `.oculpm/` · 규칙표 자체는 건너뛴다.
- **오늘 화면** 「약화」 warn 줄 — 판정 바로 다음. 범위는 그날 첫 커밋의 부모부터 작업 트리까지 + git 이 모르는 새 파일(오늘의 「일지 없는 변경」 은 워처로 세서 재사용할 git 범위가 없었다 — 레인의 판단을 받았다). 판정은 바꾸지 않는다.
- **PR 영수증** 머리 줄 아래 「검증을 약하게 만든 변경 N곳」 칸(있을 때만), `action/src/weakened.ts`.
- 변경 화면의 점검 줄 · 검토 순서 연결은 변경 화면 일지에.

## 검증

- 레인: `pnpm typecheck` exit 0 · `pnpm lint` exit 0 · vitest `today_weakened` 5 passed · 오늘 · i18n 9 파일 165 passed · 확장 `weakened.spec` 33 passed · 묶은 Action 을 이 가지에 돌려 약화 칸 없음
- 합류: 확장 `pnpm test` `Tests 152 passed (152)` · `pnpm test` 전체 `Tests 2482 passed (2482)` · PR #193 CI(ea810ff2) cargo test 시험 묶음 40 개 ok(`weakened_tests` · `weakened_cases_tests` 포함) · PR 영수증 잡 success
- 미확인: 규칙이 실제 다른 저장소의 PR 에서 오탐하는지는 이 PR 하나로만 봤다