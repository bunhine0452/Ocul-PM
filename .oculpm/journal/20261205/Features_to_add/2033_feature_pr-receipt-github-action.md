---
schema_version: 1
type: feature
slug: "pr-receipt-github-action"
status: done
difficulty: medium
created_at: "2026-12-05T20:33:29+09:00"
session_id: "20261205-001"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "action/action.yml"
    op: create
  - path: "action/src/core.ts"
    op: create
  - path: "action/src/main.ts"
    op: create
  - path: "action/src/core.spec.ts"
    op: create
  - path: "action/index.cjs"
    op: create
  - path: "action/README.md"
    op: create
  - path: ".github/workflows/receipt.yml"
    op: create
  - path: ".github/workflows/extension-release.yml"
    op: update
  - path: "extension/esbuild.mjs"
    op: update
  - path: "extension/tsconfig.json"
    op: update
  - path: "extension/vitest.config.mjs"
    op: update
related: []
tags:
  - "영수증"
  - "ci"
  - "확장"
  - "mcp-tool"
---
[x] 영수증: PR 에 영수증을 다는 Action 을 낸다

## 추가 기능

영수증은 앱이나 확장이 깔린 기기에서만 보였다. 클라우드 세션이 올린 PR, 동료, 리뷰어에게는 닿지 않았다. 저장소 워크플로에서 도는 GitHub Action(`action/`)을 냈다 — PR 마다 댓글 하나(고쳐 쓴다)와 잡 요약에 영수증을 적는다: 어느 일지에도 없는 변경 · 검증 칸에 명령을 돌린 일지와 그 끝 줄 · 계획의 마지막 확인 명령 결과.

사용자 결정 12-05(계획 `trend-gap-20261205` 의 결정 블록): 앱 밖 배포 채널로 낸다. 앱의 네트워크 · 프로세스는 늘지 않는다.

## 동작 흐름

- `action/src/core.ts` — 순수한 몸통. 확장의 파서(`extension/src/model/` 의 일지 · 계획 · 증거 · 영수증)를 그대로 쓴다. 앱 · 확장 · Action 이 같은 사례표(`receipt_cases.json`)에 묶인다. 셋째 규칙 사본을 만들지 않았다.
- `action/src/main.ts` — 러너의 진입점. `git merge-base` · `diff --name-only` · `rev-list --count` 로 가지의 변경을 읽고, 잡 요약 · 출력(`journals` · `proven` · `unrecorded` · `failing`) · 댓글을 쓴다. 댓글은 표식(`<!-- ocul-receipt -->`)으로 찾아 하나만 고쳐 쓴다.
- 기본은 아무것도 막지 않는다. `fail-on: unrecorded,failed-check,no-journal` 을 준 저장소만 실패로 끝난다.
- 저장소에서 온 글(일지 제목 · 결과 줄 · 계획 제목)은 댓글이 되기 전에 멘션 · HTML 이 살지 않게 바꾼다. 포크 PR 은 토큰이 읽기 전용이라 댓글을 건너뛰고 경고만 남긴다.
- 번들 `action/index.cjs` 는 커밋한다(러너가 저장소에서 바로 읽는다). 확장의 `pnpm package` 가 함께 만들고, CI(`extension-release.yml`)가 커밋된 것과 방금 만든 것이 같은지 본다.
- `.github/workflows/receipt.yml` — 이 저장소의 PR 에 `./action` 을 건다. 그 실행이 Action 의 실제 사용 시험이다.

## 검증

- `pnpm test`(extension) → `Test Files 8 passed (8) · Tests 99 passed (99)` (Action 시험 4개 포함)
- `pnpm package`(extension) → `tsc --noEmit` exit 0, `action/index.cjs` 476줄 생성
- 이 가지에서 `node action/index.cjs` → exit 0, 「커밋 1개 · 바뀐 파일 6개 · 어느 일지에도 없는 변경 6개」(일지 커밋 전이라 맞는 숫자), `fail-on` 을 주면 `::error::` 두 줄
- 루트 `pnpm lint` 여섯 게이트 exit 0
- 댓글 쓰기는 로컬에서 못 돌렸다 — 이 PR 에서 처음 돈다