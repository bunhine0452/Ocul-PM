---
schema_version: 1
type: feature
slug: "next-exception-key-palette-sessions"
status: done
difficulty: medium
created_at: "2026-12-12T23:36:24+09:00"
session_id: "20261212-001"
agent:
  id: "claude-code"
  version: "Opus 5.5"
  session: "a9e34f17-203f-4648-9d64-f13054e4a0b1"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/features/shell/nextException.ts"
    op: create
  - path: "src/features/today/rowRequest.ts"
    op: create
  - path: "src/lib/navRegistry.ts"
    op: update
  - path: "src/lib/shortcutRegistry.ts"
    op: update
  - path: "src/hooks/useGlobalShortcuts.ts"
    op: update
  - path: "src/windows/ProjectWindow.tsx"
    op: update
  - path: "src/features/shell/CommandPalette.tsx"
    op: update
  - path: "src/features/oculpm/JournalScreenV2.tsx"
    op: update
  - path: "src/features/planner/PlannerScreenV2.tsx"
    op: update
  - path: "src/features/planner/PlanRail.tsx"
    op: update
related: []
tags:
  - "단축키"
  - "dev-bench"
  - "keyboard"
  - "palette"
  - "mcp-tool"
---
[x] 단축키: ⌘E 로 다음 볼 것에 간다

## 추가 기능

계획 `dev-bench-20261212` 의 「키보드로 예외 비우기」 묶음. 비슷한 앱(cmux ⌘⇧U · Conductor 「다음 안 읽음」 · Orca ⌘J · Claude 에이전트 보기)이 공통으로 가진 것을 다섯 화면 안에 옮겼다. 레인 B 가 만들고 합류에서 검수했다.

- **⌘E 다음 볼 것** — 어느 화면에서든 오늘 화면의 「먼저 볼 것」 차례(`splitExceptions`)로 다음 대상에 간다: 기다리는 세션 → 그 세션, 판정 실패 · 막힘 → 그 계획, 검증 없는 일지 → 그 일지, 일지 없는 변경 → 변경 화면, 나머지 → 오늘 화면의 그 줄에 포커스(`features/today/rowRequest.ts`). 끝에 닿으면 처음으로. 볼 것이 없으면 조용히. ⌘K 동작 맨 앞과 단축키 표에도 한 줄.
- 키를 ⌘⇧U(cmux) 대신 ⌘E 로 고른 까닭: Linux 에서 Ctrl+Shift+U 는 IBus 유니코드 입력이 먼저 먹는다. 앱 메뉴 · 전역 키 · 화면 키 어디에도 E 가 없다. 터미널 안에서는 Ctrl+Shift+E(⌘J 와 같은 가족 규칙). `e.code` 로 읽어 두벌식 ㄷ 도 받는다.
- 문구는 「다음 예외」 가 아니라 「다음 볼 것」 — 앱이 쓰는 말이 「먼저 볼 것」 이다.
- **⌘K 빈 입력에 터미널 세션** — 기다림 → 끝남 → 일하는 중 순, 터미널 탭의 `SessionDot` · `SessionWord` 를 그대로.
- **일지 · 계획에도 키 안내** — 오늘 · 변경에만 있던 `KeyHints` 를 같은 자리 · 모양으로. 글은 그 화면이 실제로 듣는 키(일지 `j k / v u [ ]`, 계획 `j k [ ] r`).

## 동작 흐름

`src/features/shell/nextException.ts` 가 오늘 모델의 예외 목록에서 다음 대상을 고르고 `ProjectWindow` 의 전역 키가 부른다. 팔레트는 `terminalApi.overview` 로 다른 창의 세션까지 본다.

## 검증

- 레인: `pnpm typecheck` exit 0 · `pnpm lint` exit 0 · vitest 52 파일 `Tests 603 passed` · 하네스 4장 문제 0
- 합류 브랜치(feat/dev-bench-20261212): `pnpm exec vitest run` 새 시험 11 파일 `Tests 114 passed (114)` · `pnpm test` 전체 `Test Files 271 passed (271) · Tests 2482 passed (2482)` · PR #193 CI 프런트 잡 success(ea810ff2)
- 미확인: 실제 앱(Tauri)에서 xterm 포커스 중 ⌘E, Windows WebView2 의 Ctrl+E, Linux IBus 의 Ctrl+Shift+E 는 보지 않았다