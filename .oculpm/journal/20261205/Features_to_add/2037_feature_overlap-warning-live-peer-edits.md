---
schema_version: 1
type: feature
slug: "overlap-warning-live-peer-edits"
status: done
difficulty: medium
created_at: "2026-12-05T20:37:07+09:00"
session_id: "20261205-001"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/oculpm/overlap.rs"
    op: create
  - path: "src-tauri/src/oculpm/mod.rs"
    op: update
  - path: "src-tauri/src/oculpm/refix.rs"
    op: update
  - path: "src-tauri/src/oculpm/mcp/hook.rs"
    op: update
  - path: "src-tauri/src/oculpm/mcp/hook_tests.rs"
    op: update
  - path: "extension/src/model/action.spec.ts"
    op: rename
  - path: "extension/vitest.config.mjs"
    op: update
  - path: "action/README.md"
    op: update
related: []
tags:
  - "훅"
  - "병렬-세션"
  - "mcp-tool"
---
[x] 훅: 옆 대화가 고친 파일이면 먼저 짚는다

## 추가 기능

같은 작업 폴더에서 지금 일하는 다른 대화가 고친 파일을 고치기 직전, 에이전트에게 「겹침 경고」 를 한 번 들려준다. 병렬 세션이 이 저장소의 주 사용 방식인데 한 폴더의 두 대화는 서로의 편집을 모른다 — 옛 내용으로 덮어쓰기, `git add -A` · `reset` 으로 남의 변경을 쓸어 가는 사고가 거기서 났다. 바깥 병렬 도구들이 worktree 사이에 두는 충돌 감시를, worktree 를 가르지 않은 대화들 사이에 뒀다.

## 동작 흐름

- PreToolUse 훅(`oculpm-mcp hook pre-tool-use`)이 편집 도구를 부르기 직전마다 그 대화의 이름으로 파일 경로를 적는다 — `.oculpm/hooks/.edits-<대화>` (git 이 무시하는 폴더, 한 줄에 경로 하나, 상한 4000줄).
- 다른 대화의 목록에 같은 경로가 있고 그 대화가 살아 있으면(생존 흔적이나 마지막 편집이 2시간 안) 전문을 낸다: 파일을 다시 읽어라 · 그 대화의 변경을 덮지 마라 · `git add -A` 류를 쓰지 마라. 한 대화에서 같은 파일은 한 번(`.overlap-<대화>`).
- 재수정 경고와 같은 훅 · 같은 계약이다 — 디스크만 읽고, 막지 않으며, 모든 실패는 침묵. 두 경고가 함께 나면 한 JSON 에 빈 줄로 잇는다(`refix::warning_text` 를 갈라 냈다).
- 7일 넘은 목록 파일은 훑는 김에 지운다.

한계: 다른 worktree 의 대화는 안 보인다(훅 폴더가 worktree 마다 따로다). 사람에게 보이는 자리(오늘 화면)는 아직 없다.

같은 커밋 묶음에서 Action 시험 파일을 `extension/src/model/action.spec.ts` 로 옮겼다 — 러너의 tsc 가 `action/` 에서 vitest 타입을 못 찾아 PR #181 의 패키징 잡이 붉었다(로컬은 루트 node_modules 가 가렸다).

## 검증

- `cargo test --lib --locked -- overlap hook refix` → `test result: ok. 34 passed; 0 failed` (새 시험 4개: overlap 3 · hook 1)
- `cargo clippy --locked --all-targets -- -D warnings` → 경고 0
- PR #181 의 패키징 잡이 c8fed948 에서 pass (앞 커밋은 `TS2307: Cannot find module 'vitest'` 로 fail)
- 실제 병렬 대화 둘로 겪어 보지는 않았다 — 새 바이너리가 설치된 뒤에야 돈다