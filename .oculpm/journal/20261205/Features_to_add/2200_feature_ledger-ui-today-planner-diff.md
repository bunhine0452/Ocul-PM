---
schema_version: 1
type: feature
slug: "ledger-ui-today-planner-diff"
status: done
difficulty: medium
created_at: "2026-12-05T22:00:26+09:00"
session_id: "20261205-001"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/features/today/today.css"
    op: update
  - path: "src/features/today/TodayWork.tsx"
    op: update
  - path: "src/features/today/TodayScreenV2.tsx"
    op: update
  - path: "src/features/planner/planner.css"
    op: update
  - path: "src/features/diff/PatchView.tsx"
    op: update
  - path: "src/features/diff/ChangeFileList.tsx"
    op: update
  - path: "src/features/diff/changes.css"
    op: update
  - path: "src/components/KeyHints.tsx"
    op: create
  - path: "src/styles/tokens.css"
    op: update
  - path: "src/styles/screens.css"
    op: update
  - path: "src/styles/primitives.css"
    op: update
  - path: "src/styles/screens-overflow.css"
    op: update
  - path: "src/i18n/ko.ts"
    op: update
  - path: "src/i18n/en.ts"
    op: update
  - path: "DESIGN.md"
    op: update
  - path: "src/__tests__/key_hints.test.ts"
    op: create
  - path: "src/__tests__/design_ratchets.test.ts"
    op: update
  - path: "src/__tests__/today_receipt_rules.test.ts"
    op: update
related: []
tags:
  - "화면"
  - "오늘"
  - "계획"
  - "변경"
  - "디자인"
  - "mcp-tool"
---
[x] 화면: 카드를 걷고 원장 문법으로 바꾼다

## 추가 기능

사용자 12-05 「UI나 디자인부분도」 → 하네스 44장으로 화면을 비평했다(Nielsen 32/40). 기본기(색은 예외에만 · 칩 넷 · 채운 단추 하나)는 지켜지고 있었고, 뒤처진 것은 화면의 문법이었다: 「영수증」 철학은 문서에 있는데 화면은 둥근 카드 + 제목 띠였다. 사용자가 세 가지를 직접 골랐다 — 카드를 걷고 원장으로 · 우선 문제 다섯 전부 · 큰 글자는 내용에만 하나(계획 `trend-gap-20261205` 결정 `ledger-not-cards`).

## 동작 흐름

- **오늘 — 원장.** 묶음의 상자(바탕 · 테두리 · 둥근 모서리 · 그림자)를 걷고 이름 한 줄 + 굵은 선 + 머리카락 선으로 갈린 줄로 바꿨다. **면은 예외에만 선다**: 사람이 볼 줄이 든 묶음과 첫 기록 전의 걸음만 종이 한 장 위로 올라온다(`:has(.tdy-row[data-kind]:not([data-kind="next"]))`). 볼 것이 없는 날은 화면에 상자가 없다. 종이는 바깥으로 넓어져 안의 글이 다른 묶음과 같은 세로선에 선다.
- **오늘 한 일의 합계 줄.** 줄과 같은 칸에 `명령을 돌렸거나 사람이 확인한 일지 / 검증이 필요한 일지` 와 파일 수의 합(`WorkTotal`).
- **계획 — 개요.** 두 칸 상자 격자(머리 띠 · 테두리)를 한 칸으로: 단계 이름 · `n/m` · 굵은 선, 항목은 머리카락 선. 글과 선이 문서 제목 · 판정 상자와 같은 세로선에 서고, 가리킨 줄의 면만 그림자로 양옆에 한 단 넓다.
- **변경 — 옅은 줄 바탕.** `--diff-add-bg` · `--diff-del-bg` 를 낮추고(밝게 #f0f9f3 · #fdf1f0, 어둡게 0.16 → 0.10) 번호 칸이 한 단 진한 `--diff-*-word` 로 종류를 말한다. 통째로 새 파일 · 지운 파일은 줄 바탕을 깔지 않는다(`PatchView` 의 `isWhole` → `.is-whole`).
- **내용의 닻 하나.** 오늘의 날짜를 `--fs-6` 굵게. 윗줄 · 단추 크기는 그대로.
- **키 안내 · 표적.** `components/KeyHints` 가 사전의 한 줄에서 키만 `.kbd` 로 세운다(오늘 · 변경). 오늘은 창 아래에 붙는다. 걸러 보기 칸 · 글자 링크 · 계획 상자 단추의 눌리는 자리를 24px 로.
- DESIGN.md 「App UI — 영수증」 에 「원장」 절을 더했다(여섯 규칙은 그대로).

옛 값을 고정한 검사 둘을 새 값으로 고쳤다: `.tdy-col` 간격(`--space-5` → `--space-6`, 상자가 없어 한 단 넓다) · `--card-pad-x`(14px → `--space-4`).

## 검증

- `pnpm test` → `Test Files 244 passed · Tests 2279 passed`, 새 파일 `key_hints.test.ts` 는 따로 `Tests 4 passed`
- `pnpm lint` exit 0 · `pnpm typecheck` exit 0 · `pnpm build` → `✓ built in 431ms`
- `pnpm harness:shots` 44장 전후 비교: 24px 미만 표적 168 → 40, 대비 미달 0 → 0, 가로 넘침 0 → 0, 채운 단추 둘 이상 0 → 0, 예외 · 콘솔 오류 0
- `impeccable detect` (바꾼 파일) → 0건
- 하네스 사진으로 오늘(밝게 · 어둡게 · 예외 · 좁은 창 · 영어) · 계획 · 변경을 봤다. 설치본에서 눈으로 보지는 않았다. `71-today-expanded-light` 장의 「단추 못 찾음」 은 이 변경 전부터 있던 것