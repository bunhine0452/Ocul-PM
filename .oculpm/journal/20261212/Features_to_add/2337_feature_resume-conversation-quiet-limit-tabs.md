---
schema_version: 1
type: feature
slug: "resume-conversation-quiet-limit-tabs"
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
  - path: "src-tauri/src/terminal_env.rs"
    op: update
  - path: "src-tauri/src/terminal_memory.rs"
    op: create
  - path: "src-tauri/src/git/race_size.rs"
    op: create
  - path: "src/features/terminal/conversation.ts"
    op: create
  - path: "src/features/terminal/usageLimit.ts"
    op: create
  - path: "src/features/terminal/SessionTabs.tsx"
    op: update
  - path: "src/features/terminal/RacePanel.tsx"
    op: update
  - path: "src/features/terminal/laneCleanup.ts"
    op: create
  - path: "CLAUDE.md"
    op: update
related: []
tags:
  - "터미널"
  - "dev-bench"
  - "terminal"
  - "mcp-tool"
---
[x] 터미널: 일지에서 그 대화를 이어 간다

## 추가 기능

계획 `dev-bench-20261212` 의 「이어 가기」 묶음(Orca 세션 기록 Resume · workmux · Conductor 0.99 · 0.105 · Orca Workspace Cleanup 에서). 레인 D.

- **일지에서 「이 대화 이어서」** — 일지 머리의 `agent.session`(Claude 대화 UUID)으로 터미널의 새 세션이 그 프로젝트 폴더에서 `claude --resume "$OCULPM_RESUME"` 를 연다. 단추는 `agent.id` 가 claude-code 이고 UUID 꼴일 때만. 번호 검증은 웹뷰 `conversation.ts` 와 Rust `terminal_env::is_conversation_id`(셸을 띄우기 전 마지막 문)가 같은 사례표 `terminal_resume_cases.json` 을 읽는다. CLAUDE.md 의 「앱이 터미널에 넣는 것」 목록에 적었다.
- **조용함 · 한도 걸림 표시** — 일하는 세션이 10분 넘게 조용하면 탭에 「조용함 12분」, Claude 의 한도 문구(판마다 다른 문구 표 `usageLimit.ts`)가 보이면 「한도 걸림 · 15:00 풀림」. 표시만 — 앱이 혼자 입력하지 않는다(자동 재개는 「나중」).
- **다시 켠 뒤 「일하다 끊긴 세션 n개 · 모두 이어가기」** — 기억은 `app_data_dir()/terminal-resume.json`(프로젝트 · 레인 · 시각만, 하루 넘으면 버림, 원자 쓰기). 누를 때만 폴더마다 `claude --continue`. 업데이트 경로와 겹치지 않게 그쪽이 맡은 자리는 뺀다.
- **레인 정리 미리보기** — 「모두 정리」 전에 레인마다 크기 · 마지막 수정을 재서(`git/race_size.rs`, 새 프로세스 없이 · 링크 안 따라감 · 20만 항목 상한) 확인 창에 보인다.
- **탭 호버 카드** — 전체 제목 · 폴더 · 상태 · 일지 수. 첫 표시만 300ms, 옆 탭으로는 곧장. 전환 + `@starting-style` 만.

## 검증

- 레인: `pnpm typecheck` exit 0 · `pnpm lint` exit 0 · vitest terminal_ 41 파일 `Tests 261 passed (261)` · `rustfmt --check` 차이 0
- 합류: 터미널 · 팔레트 · 일지 상세 56 파일 `Tests 492 passed (492)` · 레인 정리 단추의 `disabled` 를 진행 중 이름으로(`blocked.test` 래칫) · CI 재생성 bindings 의 `LaneSize.bytes: number | null` 을 받게 고침 · PR #193 CI(ea810ff2) cargo test 시험 묶음 40 개 ok(launch · memory · race_size 시험 포함)
- 미확인: 실제 앱에서 `claude --resume` 이 그 대화를 여는 것, 실제 한도 문구, nushell 의 `$OCULPM_RESUME` 은 보지 않았다