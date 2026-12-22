---
schema_version: 1
type: feature
slug: "today-plan-lines-and-lead-button"
status: done
difficulty: medium
created_at: "2026-12-06T02:05:21+09:00"
session_id: "20261206-002"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/features/today/TodayPlans.tsx"
    op: create
  - path: "src/features/today/today-plans.css"
    op: create
  - path: "src/features/today/TodayExceptions.tsx"
    op: update
  - path: "src/features/today/TodayScreenV2.tsx"
    op: update
  - path: "src/features/today/sky/weekModel.ts"
    op: update
  - path: "src/i18n/ko.ts"
    op: update
  - path: "src/i18n/en.ts"
    op: update
  - path: "src/__tests__/today_question.test.tsx"
    op: update
  - path: "src/__tests__/today_v4.test.tsx"
    op: update
  - path: "src/__tests__/today_one_column.test.tsx"
    op: update
  - path: "src/__tests__/today_sky_model.test.ts"
    op: update
related:
  - ref: "20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md"
    kind: "superseded_by"
  - ref: "20261206/Features_to_add/0155_feature_today-week-strip-and-first-row.md"
    kind: "followup"
tags:
  - "오늘"
  - "디자인"
  - "하늘"
  - "mcp-tool"
---
[x] 오늘: 계획 선을 세우고 채운 단추를 맨 위 볼 것으로

## 추가 기능

사용자 결정(12-06, 「1번 넣고」)으로 지난 결정 둘을 시안대로 뒤집었다.

- 오늘 화면 오른쪽 칸, 「오늘 한 일」 아래에 계획이 선으로 선다. 닫은 항목은 지나온 역, 굵은 고리가 다음 할 일. 마지막 확인 명령이 실패한 계획은 수 앞에 「실패」. 맨 위 셋만 세우고 「모두 보기」 는 계획 화면으로 간다. 계획마다 색이 다르다(첫 계획은 프로젝트 색, 다음은 파랑 · 보라 · 주황).
- 채운 단추는 여전히 화면에 하나지만 자리가 옮겨졌다. 볼 것이 있으면 맨 위 볼 것의 첫 동작(질문이면 첫 고를 답)이 채워지고, 「터미널에서 실행」 은 볼 것이 하나도 없을 때만 채워진다.

## 동작 흐름

- `TodayPlans` 는 오늘 digest 의 계획 목록(`done_count` · `item_count` · `next` · `last_verdict`)만 읽는다. 항목이 24개를 넘으면 `planStops` 가 24칸으로 줄이되 시작한 계획은 0칸이 되지 않고 덜 끝난 계획은 다 찬 칸이 되지 않는다.
- 계획 선의 스타일은 `today-plans.css` 로 따로 두었다. `today.css` 는 「강조색을 쓰지 않는다」 는 검사를 그대로 지킨다.
- 옛 결정을 지키던 시험 셋을 새 결정으로 고쳤다: `today_question`(채운 단추는 많아야 하나, 볼 것이 있으면 「터미널에서 실행」 이 아니다) · `today_v4`(통과한 계획은 「먼저 볼 것」 에는 없고 계획 선에 있다) · `today_one_column`(오른쪽 칸은 오늘 한 일 다음 계획).

## 검증

- `pnpm typecheck` → exit 0
- `pnpm test` → Test Files 246 passed (246) · Tests 2293 passed (2293)
- `pnpm lint` → exit 0
- `pnpm build` → exit 0
- `pnpm harness:shots --only 50-exceptions-today,02-today-light` → shots=3 문제 있는 장=0, 어두운 테마 사진에서 계획 선 셋과 첫 고를 답의 채운 단추를 확인