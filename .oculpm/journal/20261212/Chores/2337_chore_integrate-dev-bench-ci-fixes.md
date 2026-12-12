---
schema_version: 1
type: chore
slug: "integrate-dev-bench-ci-fixes"
status: done
difficulty: medium
created_at: "2026-12-12T23:37:52+09:00"
session_id: "20261212-001"
agent:
  id: "claude-code"
  version: "Opus 5.5"
  session: "a9e34f17-203f-4648-9d64-f13054e4a0b1"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/Cargo.lock"
    op: update
  - path: "src-tauri/src/oculpm/verdict/mod.rs"
    op: update
  - path: "src-tauri/src/oculpm/verdict/actions.rs"
    op: update
  - path: "src/features/terminal/RacePanel.tsx"
    op: update
  - path: "src/lib/bindings.ts"
    op: update
  - path: "src/features/planner/PlanItems.tsx"
    op: update
  - path: "src/__tests__/planner_focus_slow_fold.test.tsx"
    op: create
  - path: "src/__tests__/plannerHarness.ts"
    op: update
related: []
tags:
  - "합류"
  - "dev-bench"
  - "ci"
  - "mcp-tool"
---
[x] 합류: 빌드 없이 쓴 Rust 를 CI 로 맞췄다

## 변경 요약

디스크 여유가 5GB 라 사용자가 12-12 「로컬 빌드 없이」 를 골랐다 — 레인 넷(검증 약화 · 대화 기록 · 일지 규칙 · 이어 가기)과 맥락 펼치기는 cargo 를 한 번도 돌리지 않고 Rust 를 썼다. 합류 브랜치 `feat/dev-bench-20261212`(PR #193)의 CI 가 처음 컴파일했고, 걸린 것과 고친 것:

- `cargo fmt --check` — `verdict/mod.rs` 의 mod 선언 차례 → `cargo fmt`
- cargo-deny — 12-12 에 뜬 RUSTSEC-2026-0649 · 0650 · 0659(serde_json 1.0.154) → `cargo update -p serde_json`(1.0.157, Cargo.lock 만). 이 PR 의 변경과는 무관
- clippy `manual_pattern_char_comparison` 둘(`actions.rs`) → 문자 배열로
- `blocked.test.ts` 래칫 — 레인 정리 단추의 `disabled={measuring}`: 진행 중 낱말이 아니다 → `scanningSizes`
- `egress_inventory` 원장 — 시험의 `api.example.com` · `example.com` → 원장이 픽스처용으로 둔 `example.invalid`
- bindings 신선도 — 손으로 맞춘 자리 셋을 CI 재생성 diff 로(`journalRedGreen` 반환 모양, `LaneSize.bytes: number | null`, 문서 주석 한 줄) + 레인 정리가 null 을 받게
- `planner_focus.test.tsx` 의 한 건이 CI 전체 실행에서 세 번 중 두 번 실패(포커스가 body) — `refocusItem` 이 단계가 접힌 뒤 body 로 떨어진 포커스를 같은 자리 상자로 한 번 더 옮기게 했다. 재현은 못 했다(응답을 늦추는 새 시험 · 로컬 전체 실행은 고침 없이도 통과)
- `terminal::tests::titles_go_out_once_a_second…` 가 한 번 흔들리고 다시 돌리니 통과(시계 기대 시험, 이 PR 이 건드리지 않는 경로)

타입 검사까지 한 번에 지나간 것은 브리프의 「주변 관용구 · 모든 호출처 grep · rustfmt · bindings 는 specta 모양으로」 덕이다.

## 검증

- `cargo fmt --manifest-path src-tauri/Cargo.toml --check` exit 0 · `pnpm lint` exit 0 · `pnpm typecheck` 오류 없음
- `pnpm test` 전체 `Test Files 271 passed (271) · Tests 2482 passed (2482)`(고침 있음 · 없음 둘 다)
- PR #193 CI ea810ff2: cargo test 시험 묶음 40 개 `test result: ok` · 프런트 잡 success · bindings 신선도만 실패 → c4e1e532 로 고침
- 미확인: planner_focus 고침이 흔들림을 없앴는지는 CI 몇 번을 더 봐야 안다