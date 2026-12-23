---
schema_version: 1
type: feature
slug: "catch-up-all-projects"
status: done
difficulty: medium
created_at: "2026-12-23T19:37:51+09:00"
session_id: "20261223-001"
agent:
  id: "claude-code"
  version: "Opus 5.6"
  session: "d0600f65-b24e-446b-83c1-51012fa00e7b"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/oculpm/catch_up.rs"
    op: create
  - path: "src-tauri/src/oculpm/catch_up_tests.rs"
    op: create
  - path: "src-tauri/src/commands/catch_up.rs"
    op: create
  - path: "src-tauri/src/oculpm/agents/templates/shipped_masters.txt"
    op: create
  - path: "src-tauri/src/oculpm/agents/fixtures/master_ko_v20.md"
    op: create
  - path: "src-tauri/src/oculpm/agents/mod.rs"
    op: update
  - path: "src-tauri/src/oculpm/agents/tests.rs"
    op: update
  - path: "src-tauri/src/commands/claude_plugin/mod.rs"
    op: update
  - path: "src-tauri/src/commands/claude_plugin/registry.rs"
    op: update
  - path: "src-tauri/src/commands/claude_plugin/tests.rs"
    op: update
  - path: "src/lib/catchUp.ts"
    op: create
  - path: "src/lib/catchUpText.ts"
    op: create
  - path: "src/features/shell/catchUpAll.ts"
    op: create
  - path: "src/features/settings/CatchUpRow.tsx"
    op: create
  - path: "src/features/today/TodayScreenV2.tsx"
    op: update
  - path: "src/features/today/todayModel.ts"
    op: update
  - path: "src/features/today/useTodayExceptions.ts"
    op: update
  - path: "src/windows/ProjectWindow.tsx"
    op: update
  - path: "src/__tests__/catch_up.test.tsx"
    op: create
  - path: "docs/PROMISE.md"
    op: update
  - path: "docs/scope-history.md"
    op: update
related:
  - ref: "20261222/Refactors/1656_refactor_rules-v24-only-what-leaves-no-trail.md"
    kind: "followup"
tags:
  - "규칙"
  - "플러그인"
  - "오늘"
  - "mcp-tool"
---
[x] 규칙: 옛 프로젝트를 한 번에 새 판으로 맞춘다

## 추가 기능

사용자가 「기존 프로젝트들도 원클릭으로 우리가 만든 변경사항(덜어내기)이 적용되게」 를 요청했다. 앱을 올려도 규칙과 프로젝트별 플러그인은 그대로라, 이 맥에서 추적하는 열 곳 가운데 아홉이 뒤처져 있었다(규칙 v14 ~ v23, 플러그인 4.3 ~ 4.13).

- 「오늘」 에 중립 줄 하나, 설정 · 에이전트에 「모든 프로젝트」 줄 하나. 단추는 둘 다 「모두 맞추기」.
- 규칙은 앱이 바로 올린다(AGENTS.md 까지). 플러그인은 앱 안 터미널의 새 세션에서 `claude plugin update` 가 프로젝트 폴더마다 돈다. 시작 창에는 터미널이 없어 명령을 복사하게 한다.
- 앱이 흘린 잠금 임시 파일(`.oculpm/.lock.<uuid>.tmp`, 세 곳에 520개씩)도 한 시간 넘은 것만 함께 걷는다.

## 왜 이렇게 했나

- **사람이 고친 규칙은 덮지 않는다.** 배포한 원본 55가지의 지문을 표로 싣고, 표에 없으면 고친 것으로 본다. 규칙 판을 올릴 때 표에 새 원본을 안 더하면 시험이 붉어진다 — 빠뜨리면 다음 판에서 모든 프로젝트가 「고친 규칙」 이 된다.
- **원본을 올릴 때는 `.bak` 을 쓰지 않는다.** 한 프로젝트는 지금 규칙이 원본인데 `.bak` 에만 사람이 고친 옛 판이 남아 있었다. 예전처럼 늘 백업했다면 그것을 원본으로 덮었다.
- **플러그인을 앱이 직접 띄우지 않는다.** 사람이 누른 때 보이는 셸에서만 돈다는 규칙을 지키고, 새 자식 프로세스도 늘지 않는다.
- 걷은 것: 「플러그인 업데이트 명령 복사」 줄, 창을 열 때 뜨던 규칙 업데이트 토스트, 설정의 「다른 프로젝트 N곳」 줄.

## 검증

- `pnpm typecheck` · `pnpm lint` · `pnpm build` · `cargo clippy --all-targets -D warnings` exit 0, `pnpm test` 2635 passed, 관련 `cargo test --lib` 통과(전체는 CI).
- 플러그인 한 줄은 따로 둔 설정 폴더(`CLAUDE_CONFIG_DIR`)에서 실제 `claude` 2.1.355 로 돌려 두 폴더(한글 이름 포함)가 1.0.0 → 1.1.0 이 되는 것을 봤다. 지문 표는 실제 열 곳을 읽기만으로 대조해 모두 원본으로 알아봤다.
- 화면은 하네스 사진 네 장(오늘 · 설정 밝게/어둡게 영어 · 시작 창)으로 봤다.
- 미확인: 설치본에서 실제 프로젝트들에 「모두 맞추기」 를 누른 결과, Windows PowerShell 에서 이 한 줄이 도는지.