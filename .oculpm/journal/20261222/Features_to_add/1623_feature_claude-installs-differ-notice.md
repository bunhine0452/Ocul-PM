---
schema_version: 1
type: feature
slug: "claude-installs-differ-notice"
status: done
difficulty: medium
created_at: "2026-12-22T16:23:03+09:00"
session_id: "20261222-001"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "58a6f650-48e3-4908-8c42-9df16415f449"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/oculpm/claude_installs.rs"
    op: create
  - path: "src-tauri/src/oculpm/claude_installs_tests.rs"
    op: create
  - path: "src-tauri/src/oculpm/agent_link.rs"
    op: update
  - path: "src-tauri/src/oculpm/mod.rs"
    op: update
  - path: "src-tauri/src/commands/claude_hooks.rs"
    op: update
  - path: "src-tauri/src/lib.rs"
    op: update
  - path: "src-tauri/src/terminal_env.rs"
    op: update
  - path: "src-tauri/src/terminal_launch_tests.rs"
    op: update
  - path: "src/lib/bindings.ts"
    op: update
  - path: "src/api/claudeSurface.ts"
    op: update
  - path: "src/features/terminal/claudeInstalls.ts"
    op: create
  - path: "src/features/terminal/launchCheck.ts"
    op: update
  - path: "src/features/terminal/termStore.ts"
    op: update
  - path: "src/i18n/ko.ts"
    op: update
  - path: "src/i18n/en.ts"
    op: update
  - path: "src/__tests__/terminal_claude_installs.test.ts"
    op: create
  - path: "scripts/harness/handlers.ts"
    op: update
  - path: "CLAUDE.md"
    op: update
related: []
tags:
  - "터미널"
  - "claude-code"
  - "mcp-tool"
---
[x] 터미널: claude 설치본이 둘이면 알린다

## 추가 기능

사용자가 겪은 일에서 나왔다(2026-12-22). `~/.local/bin/claude`(2.1.330, `~/.local` 을 위치로 준 npm 설치본)와 fnm 의 npm 전역(2.1.355)이 함께 있었고, `claude update` 는 fnm 쪽만 올렸다. 올린 줄 알았는데 구버전이 떴고 새 모델은 「이 버전에서는 지원하지 않는다」 로 막혀 있었다. 사용자 요청: 「이런 일이 oculpm 을 사용하면서 생기지 않게」, 알릴 자리는 터미널 탭(사용자 선택).

터미널이 claude 를 띄울 때, 그 셸의 PATH 에 claude 가 둘 이상이고 버전이 다르면 한 번 알린다: 어느 경로의 몇 버전이 뜨고, 다른 설치본은 어디 몇 버전인지.

## 동작 흐름

1. `-l -i -c` 스크립트가 claude 줄 **앞에서** 셸의 PATH 를 화면에 안 그려지는 표지(OSC 6973 `ocul-path=`)로 찍는다 — POSIX 셸과 fish. 앱 프로세스의 PATH 가 아니라 그 셸의 PATH 여야 한다(Finder 로 뜬 앱에는 fnm · nvm 칸이 없다).
2. 웹뷰가 세션 첫머리에서 표지를 꺼내(`claudeInstalls.ts` 의 `takePathMark`) 새 명령 `claude_installs` 에 묻는다. 표지는 첫머리에서 지운다 — 긴 PATH 가 「claude 없음」 을 보는 4096자를 다 쓰지 않게. 조각으로 오는 긴 표지는 32KB 까지 기다린다.
3. 백엔드(`oculpm/claude_installs.rs`)는 **파일만 본다**: PATH 칸마다 실행 파일을 찾고, 링크를 따라간 자리로 중복을 걷고, 버전은 `package.json`(npm) → 그 칸의 `node_modules`(Windows shim) → 파일 · 폴더 이름(네이티브 · Homebrew) 순으로 읽는다. 자식 프로세스도 네트워크도 없다.
4. 첫 설치본(셸이 띄우는 것)과 **읽힌** 버전이 다른 설치본이 있을 때만 경고 토스트. 못 읽은 버전은 다르다고 세지 않는다. 같은 꼴은 앱이 떠 있는 동안 한 번만.

네트워크가 없으니 「새 버전이 나왔다」 는 알 수 없다. 표지를 못 찍는 셸(nushell · csh · PowerShell)은 조용하다.

`termStore.ts` 의 첫머리 보기 열 줄은 `launchCheck.ts` 의 `watchLaunchHead` 로 옮겼다(파일 크기 한도). CLAUDE.md 의 터미널 스크립트 설명에 표지 하나를 더 적었다.

## 검증

- `cargo test --locked --lib -- claude_installs export_bindings a_missing_claude launch_lines_go a_conversation_resumes` → `test result: ok. 11 passed; 0 failed` (실제 zsh · bash pty 에서 PATH 표지가 찍히는 것 포함)
- `pnpm typecheck` 오류 없음 · `pnpm test` → `Test Files 287 passed (287) · Tests 2587 passed (2587)` · `pnpm lint` exit 0 · `pnpm build` → `✓ built`
- 미확인: 전체 `cargo test` 와 clippy 는 돌리지 않았다(PR CI 몫). 설치본에서 실제 토스트를 눈으로 보지 않았다. fish 에서의 표지는 문자열 시험만 있고 실제 fish 로 돌려 보지 않았다. 커밋하지 않았다.