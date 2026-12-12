---
schema_version: 1
type: feature
slug: "unreported-actions-command-ledger"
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
  - path: "src-tauri/src/oculpm/verdict/actions.rs"
    op: create
  - path: "src-tauri/src/oculpm/verdict/command_ledger.rs"
    op: create
  - path: "src-tauri/src/oculpm/verdict/red_green.rs"
    op: create
  - path: "src-tauri/src/oculpm/verdict/transcript.rs"
    op: update
  - path: "src-tauri/src/oculpm/verdict/claims.rs"
    op: update
  - path: "src-tauri/src/redact.rs"
    op: update
  - path: "src/features/oculpm/RedGreenChip.tsx"
    op: create
  - path: "src/features/today/TodayExceptions.tsx"
    op: update
related: []
tags:
  - "판정"
  - "dev-bench"
  - "verdict"
  - "transcript"
  - "mcp-tool"
---
[x] 판정: 하고서 안 적은 행동과 명령 원장

## 추가 기능

계획 `dev-bench-20261212` #unreported-actions · #command-ledger · #red-green. 12-05 증거 대조(적었는데 안 돈 명령)의 반대 방향과, 대조가 대화 정리 뒤에도 돌게 하는 원장. 근거: Halluci-action(NeurIPS 2026) — 사실성 검사를 통과한 궤적의 절반 넘게 미공개 행동이 있었다. 레인 T.

- **안 적은 행동** — 대화 기록의 성공한 Bash 중 결과가 큰 것(`git push`(강제 포함) · `git reset --hard` · `rm -rf` · 마이그레이션 · 배포 · `gh pr merge` · `gh release create` · `npm/cargo publish` · 바깥 `curl -X POST/PUT/DELETE`)이 그 대화의 일지 어디에도 없으면, 확인 게이트가 대화당 한 번 짚고 오늘 화면에 「안 적음」 warn 줄. 행동 표는 `verdict/actions.rs` 하나. `--dry-run` · localhost · 임시 폴더 `rm -rf` · 실패한 행동 · 마지막 일지 뒤의 행동 · 서브에이전트가 있던 대화는 침묵(덜 붙잡는 쪽).
- **명령 원장** — `.oculpm/index/commands/<대화 id>.json` 에 명령(시크릿을 가린 **뒤** 300자) · 성공 여부 · 시각과 일지 표지만. 프롬프트 · 출력 · 대화 본문은 남기지 않는다(12-05 「대화 저장 안 함」 결정 유지). 파일 64KiB · 폴더 500개 상한, 링크를 따라 쓰지 않고 대화 id 는 `A-Za-z0-9._-` 만. 원장에만 남은 명령도 증거 대조에서 「돈 것」 으로 친다.
- **실패 뒤 통과** — 일지의 몫 안에서 같은 확인 명령이 실패한 뒤 통과했으면 일지 상세에 중립 칩. 판정 줄은 건드리지 않는다(11-15 결정 유지).

## 검증

- 레인: `pnpm typecheck` exit 0 · `pnpm lint` exit 0 · vitest 새 두 파일과 오늘 · 일지 상세 · i18n 통과 · `rustfmt` 적용
- 합류: 오늘 · 일지 · i18n 39 파일 `Tests 354 passed (354)` · `pnpm test` 전체 `Tests 2482 passed (2482)` · PR #193 CI(ea810ff2) cargo test 시험 묶음 40 개 ok(`actions` · `command_ledger` · `red_green` 시험 포함 — clippy `manual_pattern_char_comparison` 둘 · 시험의 바깥 주소 `example.invalid` 는 합류에서 고침)
- 미확인: 실제 대화에서 게이트 문구가 뜨는 것, 원장 상한에 닿았을 때의 정리는 시험으로만 봤다