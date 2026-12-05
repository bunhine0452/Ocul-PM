---
schema_version: 1
type: feature
slug: "plan-screen-phase-line"
status: done
difficulty: low
created_at: "2026-12-06T02:38:03+09:00"
session_id: "20261206-002"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/features/planner/PlanLine.tsx"
    op: create
  - path: "src/features/planner/plan-line.css"
    op: create
  - path: "src/features/planner/PlanDoc.tsx"
    op: update
  - path: "src/i18n/ko.ts"
    op: update
  - path: "src/i18n/en.ts"
    op: update
  - path: "src/__tests__/plan_line.test.ts"
    op: create
related: []
tags:
  - "계획"
  - "디자인"
  - "mcp-tool"
---
[x] 계획: 제목 아래에 단계별 선과 역을 세운다

## 추가 기능

계획 화면의 제목 아래에 단계마다 끊긴 선이 선다(사용자가 고른 시안, 오늘 화면의 계획 선과 같은 말). 닫은 항목은 채운 역, 굵은 고리가 다음에 잡을 항목, 네모가 사람 몫, 붉은 역이 막힌 항목이다. 단계 이름 옆에 「닫은 것/전체」 가 붙어서, 숫자 한 줄(3/14)보다 어느 단계에 남은 일이 있는지가 먼저 보인다.

## 동작 흐름

- `PlanLine.planLine(items)` 이 `phasesOf` · `nextLeaf` · `isUserLeaf`(계획 화면의 기존 판정)로 단계별 역을 만든다. 부모 항목 · 이월 · 폐기는 역이 아니고, 역이 없는 단계는 내지 않는다. 「다음」 역은 계획 전체에서 하나다.
- 단계의 너비는 역의 수에 비례하고(바닥 88px), 좁으면 줄을 바꾼다. 색 선은 그 단계에서 마지막으로 닫은 역까지 간다.
- 스타일은 `plan-line.css` 로 따로 두었다. 선만 프로젝트의 강조색을 쓴다.

## 검증

- `pnpm typecheck` → exit 0
- `pnpm test` → Test Files 247 passed (247) · Tests 2295 passed (2295)
- `pnpm lint` → exit 0 · `pnpm build` → exit 0
- `pnpm harness:shots --only 04-planner-light,51-exceptions-planner` → shots=2 문제 있는 장=0, 계획 화면 사진에서 네 단계의 선과 다음 역을 확인