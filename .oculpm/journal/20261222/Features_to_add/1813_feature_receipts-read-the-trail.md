---
schema_version: 1
type: feature
slug: "receipts-read-the-trail"
status: done
difficulty: superhigh
created_at: "2026-12-22T18:13:47+09:00"
session_id: "20261222-003"
agent:
  id: "claude-code"
  version: "Opus 5.6"
  session: "d0600f65-b24e-446b-83c1-51012fa00e7b"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/oculpm/receipts.rs"
    op: create
  - path: "src-tauri/src/oculpm/rules_health.rs"
    op: create
  - path: "src-tauri/src/oculpm/recall.rs"
    op: create
  - path: "src-tauri/src/oculpm/refix.rs"
    op: update
  - path: "src-tauri/src/git/made_during.rs"
    op: create
  - path: "src-tauri/src/oculpm/verdict/facts.rs"
    op: create
  - path: "src-tauri/src/oculpm/verdict/checks.rs"
    op: create
  - path: "src-tauri/src/oculpm/verdict/trail.rs"
    op: create
  - path: "src-tauri/src/oculpm/verdict/transcript.rs"
    op: update
  - path: "src-tauri/src/commands/receipts.rs"
    op: create
  - path: "src/features/oculpm/receiptModel.ts"
    op: create
  - path: "src/features/oculpm/ReceiptDetail.tsx"
    op: create
  - path: "src/features/oculpm/ReceiptFacts.tsx"
    op: create
  - path: "src/features/oculpm/JournalScreenV2.tsx"
    op: update
  - path: "src/features/today/todayTrail.ts"
    op: create
  - path: "src/features/today/useTodayExceptions.ts"
    op: update
  - path: "src/features/today/todayModel.ts"
    op: update
  - path: "src/features/settings/RulesWeightRow.tsx"
    op: create
  - path: "src/features/settings/JournalHealth.tsx"
    op: update
related:
  - ref: "20261222/Refactors/1656_refactor_rules-v24-only-what-leaves-no-trail.md"
    kind: "followup"
tags:
  - "일지"
  - "오늘"
  - "플러그인"
  - "mcp-tool"
---
[x] 일지: 안 적은 대화도 앱이 읽어 세운다

## 왜

- 사용자가 「oculpm 을 쓸수록 AI 를 활용하지 못하는 느낌」 이라고 했다. 재 보니 에이전트는 기록하느라 바쁘고(30일에 `journal_write` 46 · `plan_update` 134) 되찾는 일은 0번이었다. 그래서 방향을 뒤집었다: 에이전트는 일하고, 한 일은 앱이 Claude Code 의 대화 기록과 git 에서 읽는다.
- 대화 하나는 목록에 한 번만 선다. 일지가 있으면 일지가 그 대화를 대신하고, 영수증의 사실은 일지 상세에 붙는다. 같은 일을 두 줄로 보이면 사람이 볼 것이 늘어난다.
- 확인 명령의 결과를 못 읽으면(종료 코드가 가려짐 · 묶음 명령) 「결과 모름」 이다. 통과로 추측하지 않는다.
- 영수증은 거르기 · 검색에는 안 선다. 거르기의 칸(검증 · 읽음 · 종류)이 전부 일지의 것이라서다.
- 고치기 직전 훅에 「왜」 와 「안 된 것」 을 얹었다. 이 훅만 에이전트에게 실제로 닿고 있었다(30일 52번).
- 규칙 점검은 앱이 규칙을 고치지 않고 다시 볼 때만 말한다(크다 · 자랐다 · 없는 파일 · 처음 보는 모델). 「이대로 둘게요」 뒤에는 같은 까닭으로 다시 말하지 않는다.

## 안 된 것

- 기록의 모든 줄을 읽으면 같은 도구 호출이 두 번 잡힌다. `type` 이 assistant · user 가 아닌 줄에도 `timestamp` 없이 다시 실린다. 대화 줄만 읽는다.
- 커밋을 명령 출력에서 뽑으려 했으나 `-q` 나 묶음 명령에서 0건이었다. 커밋 명령이 돈 시간대를 git 이력과 맞춘다.
- 대화에 나온 PR 번호를 그대로 믿으면 남의 저장소 PR(winget)이 섞인다. 리모트와 같은 저장소만 센다.
- 훅의 첫 판은 `## 왜` · `## 결정` 만 봤다. 이 저장소의 일지 252건에 돌려 보니 거의 다 입을 다물었다. 23판까지의 규격이 이유를 「발생 원인」 · 「동기」 에 쓰게 했기 때문이다.
- 영수증 상세에 「이유를 일지로 받기」 단추를 뒀다가 뺐다. 새 세션은 그 대화의 이유를 모른다. 「이 대화 이어서」 하나면 된다.

## 검증

- `cargo test --locked --no-fail-fast`: 40묶음 전부 ok · exit 0. 그 뒤 고친 `recall.rs` 는 `--lib -- oculpm::recall oculpm::refix oculpm::mcp::hook` 13 passed
- `cargo clippy --locked --all-targets -- -D warnings`: exit 0
- `pnpm test`: 2611 passed · `pnpm typecheck` · `pnpm lint` · `pnpm build`: 각각 exit 0
- 이 저장소의 실제 대화 기록 사본 95개: 첫 읽기 3.1초, 다시 읽기 5ms, 대화 8개가 제목 · 파일 · 확인 결과 · 커밋으로 섰다
- 하네스 화면 8장(`harness:shots`)을 눈으로 봤다. 문제 있는 장 0
- 미확인: 설치본에서 실제 대화가 끝난 뒤 몇 초 안에 영수증이 서는지
- 미확인: Windows 에서 대화 기록 폴더 이름의 규칙(드라이브 글자 · 역슬래시)