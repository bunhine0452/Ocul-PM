---
schema_version: 1
type: bug
slug: "journal-first-pick-keeps-the-press"
status: done
difficulty: medium
created_at: "2026-12-22T21:55:32+09:00"
session_id: "20261222-003"
agent:
  id: "claude-code"
  version: "Opus 5.6"
  session: "d0600f65-b24e-446b-83c1-51012fa00e7b"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/features/oculpm/JournalScreenV2.tsx"
    op: update
  - path: "src/features/oculpm/JournalDetail.tsx"
    op: update
  - path: "src/features/oculpm/ReceiptDetail.tsx"
    op: update
  - path: "src/__tests__/journal_sheet.test.tsx"
    op: update
  - path: "src/__tests__/journal_unverified_key.test.tsx"
    op: update
related:
  - ref: "20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md"
    kind: "followup"
tags:
  - "일지"
  - "ui"
  - "ci"
  - "mcp-tool"
---
[x] 일지: 막 뜬 줄을 눌러도 고른 줄이 열린다

## 발생 원인

PR #202 를 합친 뒤 main 의 Windows 프런트 검사가 `journal_receipts` 시험 하나로 빨갰다. 합치기 전과 코드가 같아서 흔들리는 시험으로 보였지만, 실패한 순간의 화면에 누른 줄이 아닌 다른 일지가 펴져 있었다. 앱의 결함이었다.

- 목록이 막 선 순간에 줄을 누르면, 첫 줄을 저절로 고르는 effect 가 누름보다 늦게 와서 고른 줄을 덮어썼다. 그래서 누른 것과 다른 일지가 열렸다.
- 같은 부류로, 다음 일지의 상세가 선 직후에는 `v`(읽음)가 아직 이어지지 않아 먹지 않았다. 키 연결이 `useEffect` 라 화면에 보인 뒤에 됐다.

## 해결 방법

- 저절로 고르기는 그새 고른 줄이 바뀌었으면 물러선다(`setSelectedPath` 를 함수로 불러 지금 값을 본다).
- 상세의 키 연결을 `useLayoutEffect` 로 옮겨 화면에 서는 순간 이어지게 했다. 일지 상세와 자동 영수증 상세 둘 다.

## 검증

- 줄이나 상세가 DOM 에 선 바로 그때 누르는 시험 둘을 더했다. 고치기 전 둘 다 빨강(「Bravo」 대신 「Alpha」 가 열림 · 두 번째 `v` 가 사라짐), 고친 뒤 통과
- 일지 시험 넷을 나란히 여섯 번 돌려 매번 23 통과 · 0 실패
- 미확인: 설치본에서 사람 손으로 이 틈을 맞춰 누르는 것(수 밀리초라 재현하기 어렵다)