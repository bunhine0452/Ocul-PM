---
schema_version: 1
type: feature
slug: "claims-gate-transcript-contrast"
status: done
difficulty: medium
created_at: "2026-12-05T20:32:43+09:00"
session_id: "20261205-001"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/oculpm/verdict/claims.rs"
    op: create
  - path: "src-tauri/src/oculpm/verdict/transcript.rs"
    op: update
  - path: "src-tauri/src/oculpm/verdict/cli.rs"
    op: update
  - path: "src-tauri/src/oculpm/verdict/mod.rs"
    op: update
  - path: "src-tauri/src/oculpm/evidence.rs"
    op: update
  - path: "docs/PROMISE.md"
    op: update
related: []
tags:
  - "판정"
  - "게이트"
  - "증거"
  - "mcp-tool"
---
[x] 판정: 일지에 적은 명령을 실행 기록과 견준다

## 추가 기능

검증 칸의 증거 등급은 일지 본문만 읽었다. `cargo test 통과` 라고 적혀 있으면 증거로 셌지만 그 명령이 실제로 돌았는지는 아무도 보지 않았다. 12-05 동향 조사에서 바깥 도구(Entire · git-ai)는 기록을 에이전트의 글이 아니라 대화 원본에서 자동으로 붙이는 쪽으로 가고 있었고, Ocul 의 가장 뒤처진 자리가 여기였다.

Stop 훅의 확인 게이트에 둘째 사유를 얹었다. 이 대화가 쓴 일지(`journal_write`)의 검증 칸에 적힌 명령 묶음(`cargo test` · `pnpm lint` …)을 그 일지보다 먼저 부른 셸 명령과 견줘, 적었는데 돈 흔적이 없으면 대화당 한 번 짚는다.

## 동작 흐름

- `verdict/transcript.rs` 가 트랜스크립트를 읽으며 셸 명령(`command` 글 인자를 가진 도구 호출)을 명령 묶음 비트로 모으고, 성공한 `journal_write` 마다 검증 칸에 적힌 묶음에서 그때까지 돈 것을 뺀다. 명령 글은 들고 있지 않는다.
- `verdict/claims.rs` 가 묶음 표(검증 칸에서 찾는 말 ↔ 실행한 명령에서 찾는 말)와 이의 전문을 갖는다. 실행 쪽은 일부러 넓다(`cargo nextest` 는 `cargo test`, `pnpm build` 는 `tsc`).
- `cli::run_gate` 가 확인 이의와 같은 종료 코드(12 · 13)로 낸다. 셸 훅은 그대로라 옛 플러그인에서도 뜨고, 대화당 한 번(`.check-gate-<id>`)을 확인 게이트와 함께 쓴다.
- 침묵하는 경우: 이 대화가 편집 도구로 고친 파일이 없다 · 서브에이전트나 워크플로를 불렀다 · 검증 칸이 CI · 러너 · 다른 대화를 말한다 · 스스로 안 봤다고 적었다.
- 앱은 명령을 돌리지도 결과를 읽지도 판정을 고치지도 않는다(11-15 결정 유지). 통과 · 실패가 맞는지도 견주지 않는다.

못 잡는 것: 감싸는 스크립트(`make check`)로 돌린 명령은 이름이 안 보여 한 번 짚인다. 그때는 검증 칸에 어디서 돌았는지 적고 지나간다. 사람에게 보이는 자리(오늘 화면)는 아직 없다 — 계획 `trend-gap-20261205` #claims-today.

## 검증

- `cargo test --lib --locked verdict` → `test result: ok. 82 passed; 0 failed` (새 시험 9개 포함: claims 5 · transcript 2 · cli 2)
- `cargo clippy --locked --all-targets -- -D warnings` → 경고 0, `cargo fmt` 적용
- 이 저장소의 지난 대화 트랜스크립트 9개에 `oculpm-mcp gate --skip-journal` 을 돌려 전부 exit 0 (오탐 0건)
- 전체 `cargo test` 와 설치본 확인은 안 했다 — PR CI 가 본다