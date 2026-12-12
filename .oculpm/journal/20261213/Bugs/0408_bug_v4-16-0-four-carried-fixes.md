---
schema_version: 1
type: bug
slug: "v4-16-0-four-carried-fixes"
status: done
difficulty: medium
created_at: "2026-12-13T04:08:08+09:00"
session_id: "20261213-003"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "a9e34f17-203f-4648-9d64-f13054e4a0b1"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/git/safe.rs"
    op: update
  - path: "src-tauri/src/git/spawn_count_tests.rs"
    op: update
  - path: "src-tauri/src/oculpm/planner/log_archive.rs"
    op: update
  - path: "src-tauri/src/oculpm/mcp/tools/plan_update.rs"
    op: update
  - path: "src/features/diff/useIsGitRepo.ts"
    op: create
  - path: "src/features/today/TodayScreenV2.tsx"
    op: update
  - path: "src/features/settings/prefsUi.tsx"
    op: update
  - path: "src/features/settings/SettingsPage.tsx"
    op: update
  - path: "src/features/settings/ClaudePluginRow.tsx"
    op: update
  - path: "src/__tests__/today_receipt_nonrepo.test.tsx"
    op: create
  - path: "src/__tests__/settings_fix_covers.test.ts"
    op: create
  - path: "src/__tests__/todayFixture.ts"
    op: update
  - path: "CHANGELOG.md"
    op: update
related:
  - ref: "20261206/Bugs/0401_bug_git-config-cache-canonical-key.md"
    kind: "followup"
tags:
  - "릴리스"
  - "today"
  - "settings"
  - "planner"
  - "git"
  - "mcp-tool"
---
[x] 릴리스: 이월 결함 넷을 고쳐 4.16.0 으로

## 발생 원인

사용자가 「프로젝트를 업그레이드해 줘 … 완성도가 매우 중요해」 로 시작했다가, 조사 도중 「5시 전까지 4.16 내보내」 로 범위를 줄였다. 그래서 조사에서 이미 확인해 고친 이월 결함 넷만 싣는다(tech-backlog-20261028).

1. **git 설정 캐시의 열쇠** (`#spawn-count-unix`) — 같은 저장소를 두 철자(`/var` · `/private/var`, Windows 짧은 이름 · 긴 이름)로 부르면 `git config --list` 를 철자마다 띄웠다. main 의 Portability(Rust — windows-latest)가 11-11 부터 붉던 원인. 12-06 에 PR #192 로 고쳐 두고 머지되지 않은 것을 가져왔다.
2. **넘친 계획 로그의 쓰기 순서** (`#love-archive-order`) — `plan_update` 가 파서 경고로 물러나며 「nothing was written」 이라 답할 때도 `<plan>.log.md` 에는 행이 이미 붙어 있었다(아카이브 쓰기가 검사보다 앞).
3. **저장소 아닌 폴더의 영수증 단추** (`#love-receipt-nonrepo`) — 오늘 화면 윗줄의 「영수증 복사」 와 ⇧⌘C 가 git 저장소가 아닌 프로젝트에도 서 있었고 누르면 실패 토스트만 났다.
4. **설정 「고칠 것」 의 겹침** (`#love-fix-dup`) — 플러그인이 꺼졌으면 「플러그인 신호 없음」 도 함께 올라 원인과 결과가 둘로 섰다. 같은 줄이 둘을 올릴 때 React key(`section + label`)도 겹쳤다.

## 해결 방법

1. 캐시 열쇠를 `.git` 의 정본 경로(`fs::canonicalize`)로. 시험의 상한을 세 OS 같은 값으로 잠갔다(3ecb664b 를 cherry-pick).
2. `log_archive::plan_overflow`(디스크는 읽기만) + `PendingOverflow::commit`(아카이브 쓰기)로 나눴다. `plan_update` 는 갈라진 본문으로 파서 검사를 마친 뒤 commit → 본문 쓰기. 앱 쪽 `archive_overflow` 는 둘을 이은 그대로.
3. `useIsGitRepo(projectId)` — 변경 화면과 같은 `git_status` 답. `false` 일 때만 단추를 걷고(단추가 없으면 키도 안 걸린다), 모를 때(`null`)는 둔다.
4. `PrefsFix.covers` — 원인 쪽(`ClaudePluginRow`, 연결 안 됨)이 결과의 열쇠(`journalHooks`)를 말하고 `visibleFixes` 가 덮인 것을 뺀다. 줄의 key 는 보고한 칸의 열쇠로.

릴리스 면: 버전 6파일 · Cargo.lock · CHANGELOG `## v4.16.0`(같은 날 둘째 판인 까닭을 첫 줄에) · README ko/en · 랜딩 ko/en(버전 6곳 + 변경 이력 줄) · plugin 쪽 배지 · `node landing/wiki-src/build.mjs`.

조사에서 본 것(고치지 않음): 설치본 로그 8일치는 경고 7건뿐(비밀 가림 6 · 업데이트 확인 실패 1). `cargo update` 는 wry 0.58 · webkit2gtk 3 까지 끌어와 눈 확인 없이 올리지 않았다. 열린 PR #192 는 이 판에 담겼으니 닫으면 된다.

## 검증

- `pnpm typecheck` exit 0, `pnpm lint` exit 0 (경고 1, 기존)
- `pnpm vitest run` 릴리스 면 · 고친 화면 7파일: Test Files 7 passed · Tests 71 passed (새 시험 today_receipt_nonrepo 3 · settings_fix_covers 4)
- 기준선(고치기 전 main): Test Files 273 passed · Tests 2514 passed, `pnpm build` exit 0
- 미확인: `cargo test` 는 로컬에서 돌리지 않았다 — PR #196 의 CI 가 돌린다. 설치본에서 넷을 눈으로 보지 못했다.