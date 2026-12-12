---
schema_version: 1
type: feature
slug: "design-v2-numbers-keycaps-one-ground"
status: done
difficulty: high
created_at: "2026-12-13T03:11:19+09:00"
session_id: "20261213-002"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "a9e34f17-203f-4648-9d64-f13054e4a0b1"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/styles/tokens.css"
    op: update
  - path: "src/styles/primitives.css"
    op: update
  - path: "src/assets/fonts/JetBrainsMono-latin.woff2"
    op: create
  - path: "src/components/AlertBar.tsx"
    op: create
  - path: "src/components/KeyCaps.tsx"
    op: create
  - path: "src/components/KeyHints.tsx"
    op: update
  - path: "src/features/shell/ShellV2.tsx"
    op: update
  - path: "src/features/today/TodayHero.tsx"
    op: create
  - path: "src/features/today/TodayFocus.tsx"
    op: create
  - path: "src/features/oculpm/JournalVerify.tsx"
    op: create
  - path: "src/features/oculpm/JournalDetail.tsx"
    op: update
  - path: "src/features/planner/PlannerScreenV2.tsx"
    op: update
  - path: "src/features/diff/DiffFileHead.tsx"
    op: update
  - path: "src/features/settings/SettingsPage.tsx"
    op: update
  - path: "DESIGN.md"
    op: update
related: []
tags:
  - "디자인"
  - "design"
  - "sky-redesign"
  - "mcp-tool"
---
[x] 디자인: 시안 2판을 다섯 화면에 옮긴다

## 추가 기능

사용자 12-13 「시안 맘에들어 진행해」(claude.ai/artifact/VRv6Uk6qVwLbUszbwA9ngQ) — 계획 `sky-redesign-20261206` 의 결정 「시안 2판 — 숫자 말 · 키캡 · 바탕 하나」 와 남은 항목 넷. 레인 넷(바탕 체계 · 오늘 · 일지와 계획 · 변경/터미널/설정)으로 나눠 만들고 합류에서 이음새를 맞췄다. PR #194.

- **바탕 체계**: 토큰 값을 시안대로(이름 그대로, `--fs-8` 20→22), 번들 JetBrains Mono(라틴 40KB · OFL, 한글은 Pretendard), 키캡 `.kbd` · `.btn.quiet` · `.sec-head`, 특보 띠 `AlertBar`(실패 · 막힘만, 오늘 · 변경에서는 안 섬), DESIGN.md 「예보 2판」 절.
- **오늘**(#focus-one): 날씨 말 대신 큰 수 + 숫자 말 한 줄, 맨 위 볼 것 하나를 종이 위에, 지난 7일을 상자 없이, 하늘은 엷게, 계획 선 진행은 회색. 「지금 일하는 중」 묶음은 걷고 조용한 세션은 한 줄로. 「내 차례」 는 계획 묶음 머리로, 「닫을 계획」 은 계획 화면에 이미 있어 뺐다.
- **일지 · 계획**(#journal-screen): 검증 판을 제목 아래 중심으로(명령마다 한 줄), 머리 동작 둘 · 나머지는 ⌘K, 필터 한 줄, 원장 줄 목록, 바탕 하나. 계획 레일의 판정 줄은 번호 대신 결과.
- **변경 · 터미널 · 설정**(#diff-terminal-settings): 변경 머리 두 줄 · 파일 머리 단추 여섯→둘 · 한글 주석의 가짜 기울임 제거, 터미널 크롬을 같은 단으로, 설정은 카드 넷을 걷고 원장 줄 + 맨 위 길잡이.
- **합류 이음새**: 키 안내가 목록 칸 끝(320px)에서 잘려 셸 바닥의 자리로 포털(`KeyBarSlotContext`) — 다섯 화면에서 같은 한 줄, 오른쪽 끝은 ⌘E · ⌘K. 레인 둘이 따로 만든 `KeyCaps` 를 `components/KeyCaps` 하나로, 조합 키 게이트가 그 `keys` 를 `kbd()` 를 지나는 자리로 알게.

시안과 아직 다른 곳: 변경 목록의 파일별 +N −M · diff 의 옛/새 두 번호 칸(데이터 없음), 편 볼 것 판의 `FAIL` 줄(판정에 끝 줄만 남는다), 윗줄 「영수증 복사」 단추는 그대로.

## 검증

- `pnpm --dir <합류> typecheck` → 오류 없음
- `pnpm --dir <합류> test` → `Test Files 273 passed (273) · Tests 2514 passed (2514)`
- `pnpm --dir <합류> lint` → design discipline · file size clean, `✖ 1 problem (0 errors, 1 warning)`(원래 있던 경고)
- `pnpm --dir <합류> build` → `✓ built` · `✓ 창 엔트리 CSS 에 핵심 선택자 16개가 모두 있습니다`
- `pnpm harness:shots --port 1445` → `shots=44 문제 있는 장=1`(하네스의 옛 단추 이름) → 고친 뒤 `shots=20 문제 있는 장=0`, 오늘 · 일지 · 계획 · 변경 · 설정 사진을 직접 보고 시안과 견줌
- 미확인: 설치본(WKWebView)에서는 보지 않았다 — 헤드리스 Chrome 사진뿐이다. Windows · Linux 의 키캡 표기(Ctrl+E)도 눈으로 보지 않았다