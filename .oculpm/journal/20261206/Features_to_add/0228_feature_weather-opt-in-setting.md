---
schema_version: 1
type: feature
slug: "weather-opt-in-setting"
status: done
difficulty: high
created_at: "2026-12-06T02:28:55+09:00"
session_id: "20261206-002"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/weather.rs"
    op: create
  - path: "src-tauri/Cargo.toml"
    op: update
  - path: "src-tauri/Cargo.lock"
    op: update
  - path: "src-tauri/src/lib.rs"
    op: update
  - path: "src-tauri/tests/egress_inventory.rs"
    op: update
  - path: "src/lib/bindings.ts"
    op: update
  - path: "src/lib/settings.ts"
    op: update
  - path: "src/api/weather.ts"
    op: create
  - path: "src/features/settings/WeatherRow.tsx"
    op: create
  - path: "src/features/settings/egressDoors.json"
    op: update
  - path: "src/features/today/TodayWeather.tsx"
    op: create
  - path: "src/features/today/weatherModel.ts"
    op: create
  - path: "src/features/today/TodayScreenV2.tsx"
    op: update
  - path: "src/i18n/ko.ts"
    op: update
  - path: "src/i18n/en.ts"
    op: update
  - path: "docs/PROMISE.md"
    op: update
  - path: "CLAUDE.md"
    op: update
  - path: "landing/wiki-src/pages.mjs"
    op: update
  - path: "src/__tests__/weather_opt_in.test.tsx"
    op: create
  - path: "src/__tests__/egress_row.test.tsx"
    op: update
related: []
tags:
  - "날씨"
  - "오늘"
  - "설정"
  - "하늘"
  - "mcp-tool"
---
[x] 날씨: 설정에서 켠 사람에게만 바깥 날씨 한 줄

## 추가 기능

사용자 결정(12-06, 「날씨는 설정에서 끈 상태로 있고 유저가 키면 활성화 되게 해줘」). 앱이 스스로 기기 밖에 닿는 둘째 자리(첫째는 업데이트 확인)라는 것을 알리고 받은 답이다.

- 설정 → 앱에 「바깥 날씨」 줄. 기본 꺼짐. 켜면 「볼 곳」 을 앱에 든 18곳에서 고른다(OS 위치 권한 · 지명 조회 없음).
- 켠 사람의 오늘 화면 수 줄 끝에 「서울 3° · 구름 · 최고 6° 최저 -1°」 한 줄. 30분마다 다시 읽고, 못 읽으면 줄이 없다.
- 오른쪽 위 하늘은 실제 날씨를 따르지 않는다. 여전히 프로젝트의 상태다.

## 동작 흐름

- `src-tauri/src/weather.rs` 의 `weather_now` 가 설정 `weather` 가 정확히 `on` 일 때만 `api.open-meteo.com` 에 묻는다. 꺼져 있거나 곳이 없으면 네트워크를 만지지 않고 `None`. 나가는 것은 고른 곳의 위도 · 경도(소수 둘째 자리)뿐이고, 리다이렉트를 따라가지 않으며 8초 제한이다.
- 새 크레이트는 없다. 업데이터가 이미 쓰는 reqwest 0.13 · rustls(ring)를 같은 기능(`rustls-no-provider` · `json`)으로 직접 부른다. `Cargo.lock` 은 ocul-pm 의 의존 목록 두 줄만 늘었다.
- 유출 경계 원장에 자리(`weather.rs` · `reqwest::`)와 호스트(`api.open-meteo.com`)를 사유와 함께 적었고, 설정의 「기기를 떠나는 것」 에 넷째 문 「바깥 날씨 (켰을 때만)」 이 선다.
- 「기기를 떠나는 것은 둘뿐」 이라고 적은 문서를 모두 고쳤다: `docs/PROMISE.md` 7 · README ko/en · PRODUCT.md · CLAUDE.md · 랜딩 ko/en(JSON-LD · FAQ · 한 줄) · 위키 faq · data · settings · 개인정보 페이지(다시 구움).

## 검증

- `cargo test --offline` → `test result: ok. 1186 passed; 0 failed` (lib) · 실패한 묶음 0 · `--test egress_inventory` 7 passed · 새 시험 `weather::tests` 4 passed
- `pnpm typecheck` → exit 0 · `pnpm lint` → exit 0 · `pnpm build` → exit 0
- `pnpm test` → Tests 2299 passed (2299) 한 번, 그리고 `planner_focus.test.tsx` 의 한 건이 전체 실행에서만 3번 실패(그 파일만 돌리면 3 passed). 이 변경이 건드리지 않는 계획 화면의 포커스 시험이다 — 원인을 찾지 못했고 PR CI 의 결과로 판정한다.
- `pnpm harness:shots --only 08-settings-tall-light` → 문제 있는 장=0, 설정의 새 줄과 「기기를 떠나는 것」 넷째 문을 사진으로 확인
- 실제 날씨 서버 호출은 돌려 보지 못했다. 설치본에서 켜 봐야 한다.