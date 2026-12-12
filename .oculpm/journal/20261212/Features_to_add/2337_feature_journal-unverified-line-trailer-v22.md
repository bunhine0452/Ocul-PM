---
schema_version: 1
type: feature
slug: "journal-unverified-line-trailer-v22"
status: done
difficulty: high
created_at: "2026-12-12T23:37:30+09:00"
session_id: "20261212-001"
agent:
  id: "claude-code"
  version: "Opus 5.5"
  session: "a9e34f17-203f-4648-9d64-f13054e4a0b1"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/oculpm/agents/templates/master_ko.md.tpl"
    op: update
  - path: "src-tauri/src/oculpm/agents/templates/master_en.md.tpl"
    op: update
  - path: "src-tauri/src/oculpm/evidence.rs"
    op: update
  - path: "src-tauri/src/git/receipt_cases.json"
    op: update
  - path: "src-tauri/migrations/046_journal_evidence_gap.sql"
    op: create
  - path: "extension/src/model/receipt.ts"
    op: update
  - path: "action/src/core.ts"
    op: update
  - path: "src/features/oculpm/JournalDetail.tsx"
    op: update
  - path: "AGENTS.md"
    op: update
related: []
tags:
  - "일지"
  - "dev-bench"
  - "journal"
  - "template"
  - "mcp-tool"
---
[x] 일지: 미확인 줄과 커밋 트레일러를 쓴다

## 추가 기능

계획 `dev-bench-20261212` #no-command-wording · #unverified-line · #journal-trailer. 레인 J.

- **「명령 없음」 을 두 이유로** — 화면 진단에서 일지 검증 칸에 「명령 없음」 칩이 섰는데 바로 아래 `pnpm vitest run … Tests 25 passed` 가 보였다. 등급 1 이 「명령 없음」 과 「스스로 안 봤다고 적음」(11-23 잣대)을 한 문구로 묶어서다. `evidence::Gap { NoCommand, SelfReportedUnverified }` 로 가르고 칩을 「명령 없음」 · 「안 봤다고 적음」 으로. 캐시 열 `evidence_gap`(마이그레이션 046 + ADDITIVE_COLUMNS). 공유 사례표로 앱 · 확장 · PR 영수증이 같은 답. 변경 목록의 같은 말은 합류에서 맞췄다.
- **`미확인:` 줄** — 템플릿 v22 · journal-spec v5: 확인 못 한 것은 문장 속에 숨기지 말고 `## 검증` 안의 `미확인: …`(영어 `Unverified:`) 줄로. 파서는 이 줄을 「안 봤다」 의 첫 근거로 쓰고 문장 추정은 나머지에만. 일지 상세는 이 줄을 검증 상자 아래 중립으로 세우고, PR 영수증은 「사람이 볼 것」 한 묶음으로 모은다.
- **커밋 트레일러** — 커밋을 맡았을 때 `Ocul-Journal: <일지 경로>` 한 줄. 앱은 커밋하지 않는다. PR 영수증이 `git log --format=%(trailers:key=Ocul-Journal,valueonly)` 로 읽어 커밋과 일지를 잇는다(`.oculpm/journal/…md` 만, 200개 상한).
- 거울: `oculpm-journal` · `next` 스킬, codex 판, `landing/plugin.html` ko/en, journal_write 도구 설명, `agent-report-card.py`, 이 저장소의 AGENTS.md · `.oculpm/agents/*`.

## 검증

- 레인: 확장 `pnpm test` `Tests 115 passed` · 확장 `check-types` · `package` 오류 없음 · `pnpm typecheck` exit 0 · `pnpm lint` exit 0 · vitest 새 2 파일 + 관련 18 파일 통과
- 합류: Action 충돌을 풀고 `pnpm --dir extension run package` 로 다시 묶음 · 확장 `Tests 152 passed (152)` · 일지 · 변경 · 오늘 · evidence 81 파일 `Tests 718 passed (718)` · PR #193 CI(ea810ff2) cargo test 시험 묶음 40 개 ok(마이그레이션 · 템플릿 · 공유 사례표 · plugin_manifest 포함)
- 미확인: 설치본에서 v21 → v22 업그레이드가 실제 추적 프로젝트의 AGENTS.md 를 고쳐 쓰는 것은 릴리스 뒤에 본다