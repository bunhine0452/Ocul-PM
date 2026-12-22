---
schema_version: 1
type: feature
slug: "today-week-strip-and-first-row"
status: done
difficulty: low
created_at: "2026-12-06T01:55:46+09:00"
session_id: "20261206-002"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/features/today/TodayWeek.tsx"
    op: create
  - path: "src/features/today/sky/weekModel.ts"
    op: create
  - path: "src/features/today/TodayScreenV2.tsx"
    op: update
  - path: "src/features/today/today.css"
    op: update
  - path: "src/components/Icons.tsx"
    op: update
  - path: "src/i18n/ko.ts"
    op: update
  - path: "src/i18n/en.ts"
    op: update
  - path: "src/__tests__/today_sky_model.test.ts"
    op: update
related:
  - ref: "20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md"
    kind: "superseded_by"
  - ref: "20261206/Features_to_add/0100_feature_today-sky-corner-and-count-hero.md"
    kind: "followup"
tags:
  - "오늘"
  - "디자인"
  - "하늘"
  - "mcp-tool"
---
[x] 오늘: 지난 7일 칸을 세우고 첫 볼 것을 키운다

## 추가 기능

- 머리의 수 옆에 지난 7일이 날짜 칸으로 선다. 칸마다 요일 · 날씨 그림 · 「확인된 일지 / 확인이 필요한 일지」. 누르면 일지 화면으로 간다.
- 지난 날의 날씨는 그 수에서만 나온다: 확인이 빠진 일지가 있으면 구름, 없으면 맑음, 일지가 없는 날은 그림이 없다. 그날 확인 명령이 실패했는지는 남아 있지 않아 지난 날에는 비가 없다. 오늘 칸은 하늘과 같은 판정이다.
- 「먼저 볼 것」 의 맨 위 행은 제목이 한 단 크고 위아래가 넓다.

## 동작 흐름

- `TodayWeek` 가 `oculpm_workday_brief` 로 7일치 일지 요약을 한 번 읽고(오늘 일지 수가 바뀌면 다시), `weekModel.weekDays` 가 `evidenceStateOf`(일지 화면과 한 정의)로 센다. 못 읽으면 칸을 세우지 않는다.
- 요일은 `Intl.DateTimeFormat(lang, { weekday: "short" })`.

시안에 있던 「오늘 화면의 계획 선」 은 만들었다가 뺐다. `today_v4` · `today_one_column` · `today_receipt_rules` 가 「오늘에 계획 카드는 없다(계획 탭 몫)」 · 「오른쪽 칸은 오늘 한 일 하나」 · 「today.css 는 강조색을 쓰지 않는다」 를 지키고 있고, 이것은 지난 사용자 결정이다. 뒤집으려면 따로 묻는다. 「볼 것 하나를 크게 펴고 채운 단추를 옮기기」 도 같은 까닭(`today_question` 의 채운 단추 하나)으로 제목 크기만 바꿨다.

## 검증

```
pnpm typecheck → exit 0
pnpm test → Test Files 246 passed (246) · Tests 2291 passed (2291)
pnpm lint → exit 0
pnpm build → exit 0
pnpm harness:shots --only 50-exceptions-today-light,02-today-dark → shots=2 문제 있는 장=0
```

하네스 사진으로 밝은 테마 · 좁은 창을 봤다. 하네스 픽스처는 지난 날 일지를 이틀치만 돌려줘 일곱 칸이 다 찬 모습은 못 봤다. 설치본에서는 안 봤다.