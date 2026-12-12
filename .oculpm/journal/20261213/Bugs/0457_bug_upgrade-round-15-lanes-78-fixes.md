---
schema_version: 1
type: bug
slug: "upgrade-round-15-lanes-78-fixes"
status: done
difficulty: high
created_at: "2026-12-13T04:57:51+09:00"
session_id: "20261213-003"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "a9e34f17-203f-4648-9d64-f13054e4a0b1"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/oculpm/lock.rs"
    op: update
  - path: "src-tauri/src/oculpm/cache/reindex.rs"
    op: update
  - path: "src-tauri/src/git/race_include.rs"
    op: update
  - path: "src-tauri/src/git/changes.rs"
    op: update
  - path: "src-tauri/src/git/head.rs"
    op: update
  - path: "src-tauri/src/vscode_color.rs"
    op: update
  - path: "src-tauri/src/weather.rs"
    op: update
  - path: "src-tauri/src/deeplink.rs"
    op: update
  - path: "src-tauri/src/terminal_env.rs"
    op: update
  - path: "src-tauri/src/terminal.rs"
    op: update
  - path: "src-tauri/src/commands/term_image.rs"
    op: update
  - path: "src-tauri/src/oculpm/mcp/tools/search.rs"
    op: update
  - path: "src-tauri/src/oculpm/mcp/tools/plan_ops.rs"
    op: update
  - path: "src-tauri/src/oculpm/planner/parse.rs"
    op: update
  - path: "src-tauri/src/oculpm/mcp/agent_json.rs"
    op: update
  - path: "plugin/oculpm/hooks/plan-context.sh"
    op: update
  - path: "plugin/oculpm/README.md"
    op: update
  - path: "extension/src/model/journal.ts"
    op: update
  - path: "action/src/core.ts"
    op: update
  - path: "src/lib/externalLinks.ts"
    op: update
  - path: "src/lib/updater.ts"
    op: update
  - path: "src/features/terminal/termStore.ts"
    op: update
  - path: "src/features/terminal/fileRefs.ts"
    op: update
  - path: "src/features/today/sky/TodaySky.tsx"
    op: update
  - path: "src/features/oculpm/verification.ts"
    op: update
  - path: "src/features/planner/usePlanDocument.ts"
    op: update
  - path: "src/features/diff/receipt.ts"
    op: update
  - path: "src/contexts/SettingsContext.tsx"
    op: update
  - path: "src/styles/primitives.css"
    op: update
  - path: "scripts/harness/report.mjs"
    op: create
  - path: "package.json"
    op: update
  - path: "pnpm-lock.yaml"
    op: update
related:
  - ref: "20261213/Bugs/0408_bug_v4-16-0-four-carried-fixes.md"
    kind: "followup"
tags:
  - "업그레이드"
  - "terminal"
  - "planner"
  - "settings"
  - "git"
  - "mcp"
  - "plugin"
  - "mcp-tool"
---
[x] 업그레이드: 레인 15개가 확인한 결함 78건 고침

## 발생 원인

사용자 요청: 「프로젝트를 업그레이드해 줘. 다방면으로 조사하고 할 수 있는 건 다 해. 완성도가 매우 중요해」 → 「병렬세션으로 해」 → 「5시 전까지 토큰 팍팍 써서 업그레이드해」 → 「배포까지 해」. 4.16.0 을 먼저 낸 뒤(앞 일지), main `3be41d22` 에서 영역별 레인 15개를 띄웠다. 레인마다 맡은 코드를 읽어 **직접 확인한 결함만** 고치고 수정마다 시험을 붙였다. 새 화면 · 통합 · 프로세스 · 네트워크 호출 없음, Tauri 명령 시그니처 · DB · `.oculpm` 규격 변경 없음.

## 해결 방법

합류 가지 `port/upgrade-lanes-20261213` 에 cherry-pick 78개(131 파일, 충돌 0), PR #197.

- **락 · 캐시(6)** — 깨진 · 비 UTF-8 락 파일을 오류 대신 회수(전에는 손으로 지울 때까지 그 프로젝트를 못 열었다), `release` 의 신호 유실(`notify_one` + 타임아웃 abort), 5분 넘게 미래인 하트비트, 감독관 인계 신호, 재색인이 읽기 실패를 세지 않던 것.
- **git · 명령(7)** — `.worktreeinclude` 복사의 TOCTOU(연 손잡이로 재확인 · 1000 파일 상한, 이월 `#love-include-toctou`), `.vscode/settings.json` 원자적 쓰기, 작업 트리 이름 바꾸기(` R`)의 원래 경로를 없는 파일로 읽던 것(실제 git 으로 재확인: ` R a한글.txt|a.txt|`), 못 읽은 HEAD 트리를 「커밋 없음」 으로 기억, 날씨 `daily: null` · 본문 64KB 상한, 편집기 명령 좀비, 거절한 딥링크 로그 200자.
- **MCP · 계획 파서(7)** — `journal_search` 의 줄표 날짜 · 영어 안내, `plan_status` 이어보기가 같은 항목 id 에서 되돌아가던 것, BOM 붙은 계획 머리말, CRLF 일지의 영역, 콜론으로 끝나는 agent_id, MCP 해제의 `swap_remove`.
- **터미널(12)** — nushell(`$env.`) · csh(`:q`)에 쳐 넣는 프롬프트가 Claude 에 닿지 않던 것, UNC 경로 거절, 스레드 실패 시 세션 거두기, 한글 파일 경로 링크, 닫은 세션의 늦은 사건, 창 닫기 · 세션 닫기 확인의 거짓 음성, `file:///C:/` 붙여넣기, tsc 꼴 줄 번호, 찾기 칠.
- **화면(24)** — 오늘(하늘 GL 컨텍스트 반납 · 동작 줄이기 · 수 규칙 · 접근성 이름), 일지(남은 태그 · 검증 줄 파싱 셋 · 좁은 창 목록), 계획(상태 실패 되돌리기 · 받은함 · 머리줄 잘림), 변경(오류 카드 · 권한만 바뀐 파일 · 영수증의 `<`), 셸(상대 링크가 웹뷰를 끌고 나가던 것 · 딥링크 둘 · 링크 실패 · Windows 업데이트 덮개), 설정(읽기 차례 · 읽기 전 고르기 칸 · 편집기 줄 · 표적 24px · 머리 단추 잘림 · 호출자 없는 resetAll), 좁은 창 키 안내.
- **플러그인 · 확장 · Action(8)** — 시작 훅 꼬리 예산(`#love-hook-tail`) · 24줄 컷 표식, README(`#love-plugin-readme`), 확장의 틀 파일 · 다시 읽기 겹침, Action 댓글의 멘션 · HTML, `index.cjs` 다시 묶음.
- **하네스 · 문서 · 의존성(14)** — 하네스 보고서를 값으로 · 겹친 장 정리, 문서의 없는 파일과 틀린 수, 프런트 의존성 패치 · 마이너 15개, eslint 경고 한도 0, `import.meta.dirname`.

오케스트레이션에서 틀린 것 둘: 하네스 보고서의 `ipcMissing` 을 「2개」 로 읽은 것은 문자열 `"{}"` 의 길이였다(레인이 바로잡고 보고서 모양을 고쳤다). 랜딩 배포에서 링크 복사가 거절된 명령에 묶여 있어 `vercel --yes` 가 새 프로젝트 `landing` 을 만들었다 — 올바른 `ocul-pm-landing` 으로 다시 배포하고 새 프로젝트는 지웠다.

안 고친 것(결정 · 측정 · 범위)은 tech-backlog-20261028 에 항목으로 옮겼다.

## 검증

- 합류 가지 로컬: `pnpm typecheck` exit 0 · `pnpm lint` exit 0(경고 한도 0) · `pnpm test` Test Files 286 passed · Tests 2579 passed · `pnpm build` exit 0
- `cargo fmt -- --check` exit 0
- 레인별: 고친 파일의 vitest + typecheck + lint exit 0(의존성 레인은 전체 게이트)
- 미확인: Rust 는 레인에서 컴파일하지 않았다 — PR #197 의 CI 가 처음 컴파일 · 시험한다. nushell · PowerShell · Windows 실동작, 설치본 눈 확인은 하지 못했다.