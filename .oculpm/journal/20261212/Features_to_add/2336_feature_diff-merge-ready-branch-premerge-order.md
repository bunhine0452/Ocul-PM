---
schema_version: 1
type: feature
slug: "diff-merge-ready-branch-premerge-order"
status: done
difficulty: high
created_at: "2026-12-12T23:36:39+09:00"
session_id: "20261212-001"
agent:
  id: "claude-code"
  version: "Opus 5.5"
  session: "a9e34f17-203f-4648-9d64-f13054e4a0b1"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/features/diff/BranchHead.tsx"
    op: create
  - path: "src/features/diff/PremergeLine.tsx"
    op: create
  - path: "src/features/diff/premerge.ts"
    op: create
  - path: "src/features/diff/reviewOrder.ts"
    op: create
  - path: "src/features/diff/usePlanDigest.ts"
    op: create
  - path: "src/features/diff/useWeakened.ts"
    op: create
  - path: "src/features/diff/contextFold.ts"
    op: create
  - path: "src/features/diff/UnrecordedBanner.tsx"
    op: delete
  - path: "src/features/diff/DiffScreenV2.tsx"
    op: update
  - path: "src/features/diff/PatchView.tsx"
    op: update
  - path: "src/features/diff/useDiffKeys.ts"
    op: update
  - path: "src-tauri/src/commands/diff.rs"
    op: update
  - path: "src-tauri/src/git/diff.rs"
    op: update
related: []
tags:
  - "변경"
  - "dev-bench"
  - "diff"
  - "mcp-tool"
---
[x] 변경: 합쳐도 되나에 한 줄로 답한다

## 추가 기능

계획 `dev-bench-20261212` 의 「합쳐도 되나」 묶음(Conductor Checks · Copilot Mission Control · CodeRabbit · Orca 변경 보기에서). 레인 C(브랜치 · 점검 · 순서) · 레인 F(맥락 펼치기) · 합류 고침(약화 연결 · n/p).

- **브랜치 · HEAD · 기준 한 줄** — `ShellV2` 가 `branch={null}` 을 넘기고 `useDiffChanges` 가 `git_status` 의 `head_branch` 를 버리고 있었다. 이제 변경 화면 머리에 `main · 3ecb664 · 커밋 전 9`, 최근 커밋 보기 · 작업 트리 깨끗함 · HEAD 분리도 말한다. 해시는 7자, 누르면 전체 복사.
- **합치기 전 점검 한 줄** — 확인 명령 실패 · 통과 뒤 바뀜 · **약화** · 일지 없음 · 검증 없음 · 내 차례 · 막힘. 걸린 것만 칩, 다 괜찮으면 접힌 회색 ✓, 모르는 것이 있으면 ✓ 라고 하지 않는다. 옛 「일지 없음」 띠(`UnrecordedBanner.tsx`)를 흡수해 띠가 하나, 채운 단추도 하나.
- **검토 순서** — 시험 · CI 설정과 검증을 약하게 만든 파일 → 일지 없음 → 확인 명령이 실패한 계획의 일지 → 검증 없음 → 검증 선 일지(끝에 접힘). j k [ ] 가 같은 차례. 키 안내의 `[ ]` 는 「묶음」.
- **맥락 펼치기(`c`)** — `compute_diff` 에 `context` 를 더해(`--unified=N` · `context_radius`) 파일마다 전체 맥락으로 다시 묻고, 바뀐 줄에서 먼 안 바뀐 줄 8줄 넘는 묶음은 「안 바뀐 줄 N개」 로 접는다. 메모가 든 묶음은 접지 않는다. 펼친 보기는 덩이가 하나라 n · p 가 바뀐 줄 묶음의 첫 줄로 간다(`changeStarts`).

## 동작 흐름

점검의 계획 쪽은 오늘 화면과 같은 `today_digest`(`usePlanDigest`), 약화는 `today_weakened(since=0)` 를 커밋 전 보기에서만(`useWeakened`). 밖(GitHub CI)은 보지 않는다.

## 검증

- 레인: `pnpm typecheck` exit 0 · `pnpm lint` exit 0 · vitest 31 파일 `Tests 347 passed` · 하네스 diff 760/1280 · 빈 화면 문제 0 / 레인 F vitest 39 파일 통과 · `rustfmt` 적용
- 합류: `pnpm exec vitest run` 변경 화면 32 파일 `Tests 286 passed (286)` · `diff_premerge_weakened` 4 passed · `diff_wide_change_starts` 5 passed · `pnpm test` 전체 `Tests 2482 passed (2482)`
- PR #193 CI(ea810ff2): cargo test 시험 묶음 40 개 ok(`compute_diff` · `diff_patch_capped` 의 새 인자 포함)
- 미확인: 실제 앱에서 맥락 펼치기 · 큰 파일의 64KB 자르기를 눈으로 보지 않았다