---
schema_version: 1
type: bug
slug: "git-config-cache-canonical-key"
status: done
difficulty: medium
created_at: "2026-12-06T04:01:12+09:00"
session_id: "20261206-002"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/git/safe.rs"
    op: update
  - path: "src-tauri/src/git/spawn_count_tests.rs"
    op: update
related:
  - ref: "20261011/Bugs/0000_bug_git-partial-clone-lazy-fetch-exec.md"
    kind: "followup"
tags:
  - "git"
  - "ci"
  - "windows"
  - "mcp-tool"
---
[x] git: 같은 저장소의 설정을 경로 철자마다 다시 묻던 것

## 발생 원인

main 의 Portability 워크플로에서 「Rust — windows-latest」 가 2026-11-11 부터 계속 붉었다(4.13.x · 4.14.0 릴리스 커밋 포함). 실패한 것은 `git::spawn_count_tests` 의 둘 — 일지 캡처 한 번에 git 을 5 · 10번 이하로 띄운다는 상한인데 Windows 러너에서 6 · 11번이었다.

11-11 에 이 시험을 넣을 때 「유닉스에서만 하나 더 뜬다, 원인은 못 봤다」 로 유닉스 상한만 하나 풀어 두었다(tech-backlog `#spawn-count-unix`). 하나 더 뜨던 것은 OS 가 아니라 **경로의 철자**였다. 저장소 설정을 묻는 캐시(`safe::neutralizers`)의 열쇠가 받은 경로 그대로의 `.git` 이라, 같은 저장소를 `/var/…/repo/src`(임시 폴더가 준 경로)와 `/private/var/…/repo`(`git rev-parse --show-toplevel` 이 답한 정본 경로)로 부르면 `git config --list` 가 두 번 떴다. Windows 러너의 임시 폴더도 짧은 이름(`RUNNER~1`)이라 같았다. 처음 잰 Windows 기기에서는 두 철자가 같았을 뿐이다.

각 git 호출의 인자를 임시로 찍어 확인했다 — 여섯 번 가운데 `config --list --show-scope -z` 가 두 번이고 `-C` 폴더만 달랐다.

## 해결 방법

- 캐시 열쇠를 그 `.git` 의 정본 경로(`fs::canonicalize`)로 바꿨다. 못 구하면 예전 경로 그대로.
- 시험의 `UNIX_EXTRA` 를 걷고 상한을 세 OS 에서 같은 값(10 · 5)으로 잠갔다.
- 심볼릭 링크를 지나는 경로나 Windows 의 짧은 이름으로 프로젝트를 연 사람은 저장소마다 git 을 한 번 덜 띄운다.

## 검증

- `cargo test --offline --lib spawn_count_tests -- --nocapture` → `capture 6 files committed together: 5` · `capture 6 committed files: 10` · `diff screen load: cold 6 · warm 1` · `baseline save: first 3`(고치기 전 6 · 11 · 7 · 4) · test result: ok. 4 passed
- `cargo test --offline` → 묶음 전체 passed=1377 failed=0
- `cargo fmt --check` → exit 0 · `cargo clippy --all-targets -- -D warnings` → 경고 0
- Windows 러너에서의 결과는 `port/` 브랜치의 Portability run 으로 판정한다(이 일지를 쓰는 때에는 아직 돌지 않았다).