---
schema_version: 1
type: chore
slug: "dev-bench-research-and-mockups"
status: done
difficulty: medium
created_at: "2026-12-12T23:37:52+09:00"
session_id: "20261212-001"
agent:
  id: "claude-code"
  version: "Opus 5.5"
  session: "a9e34f17-203f-4648-9d64-f13054e4a0b1"
language: "ko"
verified_by_user: false
files_touched:
  - path: "AGENTS.md"
    op: update
related: []
tags:
  - "조사"
  - "dev-bench"
  - "design"
  - "research"
  - "mcp-tool"
  - "files-inferred"
---
[x] 조사: 개발자 도구를 훑고 시안을 그렸다

## 변경 요약

사용자 12-12: 「개발자들이 쓰기 좋은 디자인과 Orca 또는 비슷한 프로젝트를 살펴보고 가져올 수 있는 기능을 가져와, 디자인도 공부해봐, 병렬 세션으로」.

- 병렬 조사 다섯: Orca 10-30 이후(릴리스 58개 — 중심이 봇 · 모바일 · 채팅으로 갔다) · 비슷한 앱 13곳(Conductor · Superset · cmux · workmux · Claude 에이전트 보기 · Codex · Cursor …) · 기록 · 검증 도구(Entire · git-ai · CodeRabbit · GitHub 블로그 · Halluci-action …) · 개발자 도구 디자인(Linear · Raycast · Zed · Vercel · Primer …) · 하네스 44장 진단(그려진 글자 93% 가 13px 이하, 브랜치 표시 없음, 다섯 화면 문법 갈림, 「명령 없음」 모순).
- 보고 claude.ai/artifact/NgNqfamKzhrtxVXJC3d67U — 바로 만들 것 16 · 결정 거리 6 · 안 가져올 것. 사용자가 네 묶음 전부 + 명령 원장 · 트레일러를 열었다(계획 `dev-bench-20261212` 결정 #pick-20261212).
- 디자인은 「예보 구조 + 키캡 둘 + 날씨 말 대신 숫자 말」 로 오늘 · 일지 · 변경 1280 밝게/어둡게 + 760 시안 claude.ai/artifact/VRv6Uk6qVwLbUszbwA9ngQ. 다음 예외 키는 레인이 고른 ⌘E 로 맞췄다. mono 추천은 JetBrains Mono. 시안은 아직 앱에 안 옮겼다 — 사용자가 보고 고를 차례.

## 검증

- 조사 노트 다섯과 하네스 사진은 scratchpad 의 research/ 에, 시안은 헤드리스 Chrome 2배로 화면마다 찍어 직접 봤다(`shoot.sh` 다시 돌려 7장 2560×1600 · 760 1520×1600)
- 미확인: 조사 세션이 인용한 논문 · 블로그 수치는 다시 확인하지 않았다(보고서에 그렇게 적었다)