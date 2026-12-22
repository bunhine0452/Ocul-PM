---
schema_version: 1
type: feature
slug: "today-sky-corner-and-count-hero"
status: done
difficulty: medium
created_at: "2026-12-06T01:00:49+09:00"
session_id: "20261206-001"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/features/today/sky/skyModel.ts"
    op: create
  - path: "src/features/today/sky/skyShader.ts"
    op: create
  - path: "src/features/today/sky/TodaySky.tsx"
    op: create
  - path: "src/features/today/sky/sky.css"
    op: create
  - path: "src/features/shell/ShellV2.tsx"
    op: update
  - path: "src/features/today/TodayScreenV2.tsx"
    op: update
  - path: "src/features/today/today.css"
    op: update
  - path: "src/styles/tokens.css"
    op: update
  - path: "src/i18n/ko.ts"
    op: update
  - path: "src/i18n/en.ts"
    op: update
  - path: "src/__tests__/today_sky_model.test.ts"
    op: create
related:
  - ref: "20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md"
    kind: "superseded_by"
tags:
  - "오늘"
  - "디자인"
  - "하늘"
  - "mcp-tool"
---
[x] 오늘: 오른쪽 구석에 하늘과 볼 것 수 머리를 세운다

## 추가 기능

사용자가 시안을 보고 고른 방향(12-06)의 첫 조각이다. 「원장」 화면까지 보고도 「예쁘지 않다 · 밋밋하다」 고 했고, 시안 세 방향 가운데 「예보」 를, 이어서 「아이폰 날씨 앱처럼」 → 「부가 기능이니 부각하지 말고 오른쪽 3분의 1만」 으로 좁혔다.

- 오늘 화면의 윗줄 바로 아래 오른쪽 구석에 하늘이 선다. 왼쪽 · 아래로 갈수록 바닥색에 녹는다.
- 하늘은 프로젝트 상태다: 확인 명령 실패나 막힌 항목이 있으면 비, 그 밖에 볼 것이 있으면 구름, 없으면 맑음. 낮밤은 기기의 시계(06~18시가 낮). 윗줄 탭의 수와 같은 행 · 같은 규칙으로 센다.
- 머리에 볼 것의 수가 큰 숫자(64px, 가는 굵기)로 서고 옆에 「볼 것 · 비」 와 한 문장이 붙는다.
- 실제 날씨는 넣지 않았다. 앱은 여전히 바깥에 닿지 않는다.

## 동작 흐름

- `sky/skyModel.ts` 가 행 목록과 시각에서 날씨 · 낮밤 · 수를 정하고, 장면 여섯(날씨 셋 × 낮밤)의 색 값을 준다.
- `sky/TodaySky.tsx` 가 WebGL 캔버스 하나에 셰이더(`skyShader.ts`)로 그린다. 구름은 겹친 잡음을 빛 쪽으로 한 번 더 읽어 밝은 면과 그늘을 가르고, 비는 세 겹의 짧은 선이다. 장면이 바뀌면 0.9초에 걸쳐 넘어간다.
- 움직임은 창이 앞에 있고 보일 때만(초당 30장, 화소 비율 1.5 상한). 창이 뒤로 가거나 「동작 줄이기」 가 켜져 있으면 멈춘 그림이다. WebGL 을 못 쓰면 두 색 바탕만 선다(jsdom 에서는 `getContext` 를 부르지 않는다).
- 캔버스는 셸(`ShellV2`)이 세운다 — `.app[data-sky]` 가 콘텐츠 바탕을 걷어 하늘이 그 뒤로 비친다. 내용이 24px 넘게 스크롤되면 하늘은 물러난다.
- 수 줄(내 차례 · 닫을 계획 …)은 날짜 바로 뒤로 옮겼다. 오른쪽 끝에 두면 하늘 아랫단에 걸렸다.

처음에는 시안처럼 하늘을 윗줄 뒤까지 올렸는데, 밝은 테마의 비 오는 하늘에서 윗줄의 「영수증 복사」 가 흰 잉크로도 먹 잉크로도 읽히지 않아 윗줄 아래로 내렸다. 시안과 다른 점이다.

## 검증

- `pnpm typecheck` → exit 0
- `pnpm test` → Test Files 246 passed 중 1 failed 였다가(`design_tokens` 가 가림의 `#000` 을 색 리터럴로 잡음) `black` 으로 고친 뒤 `pnpm vitest run src/__tests__/design_tokens.test.ts` → Tests 72 passed (72). 고친 뒤 전체는 다시 돌리지 않았다 — PR CI 가 돈다.
- `pnpm lint` → exit 0 (경고 1은 기존 `check-design-discipline.mjs`)
- `pnpm build` → exit 0
- `pnpm harness:shots --only 50-exceptions-today,20-narrow-today,02-today-light` → shots=4 문제 있는 장=0. 밝은 · 어두운 테마, 볼 것 3건(비) · 0건(맑은 밤), 좁은 창을 눈으로 봤다. 낮 하늘 셋과 구름 낀 밤은 앱 안에서는 못 봤다(하네스 시계가 18:20 고정). 설치본에서는 안 봤다.