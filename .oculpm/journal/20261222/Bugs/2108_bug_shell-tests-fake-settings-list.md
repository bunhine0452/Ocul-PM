---
schema_version: 1
type: bug
slug: "shell-tests-fake-settings-list"
status: done
difficulty: low
created_at: "2026-12-22T21:08:43+09:00"
session_id: "20261222-003"
agent:
  id: "claude-code"
  version: "Opus 5.6"
  session: "d0600f65-b24e-446b-83c1-51012fa00e7b"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/__tests__/next_exception_key.test.tsx"
    op: update
  - path: "src/__tests__/shell_jump.test.tsx"
    op: update
  - path: "src/__tests__/shell_v4.test.tsx"
    op: update
related:
  - ref: "20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md"
    kind: "followup"
tags:
  - "시험"
  - "ci"
  - "ui"
  - "mcp-tool"
---
[x] 시험: 셸 시험의 가짜 설정이 목록을 준다

## 발생 원인

- 지도 구석의 날씨가 설정을 읽어서 셸 시험 셋을 `SettingsProvider` 로 감쌌다. 그런데 가짜 명령이 `settingsGetAll` 에도 `null` 을 돌려줘, 설정을 목록으로 읽는 자리에서 처리되지 않은 오류가 18건 났다. 시험은 모두 통과했지만 vitest 는 이런 오류가 있으면 종료 코드 1 로 끝난다. PR 의 프런트 검사와 Windows 프런트 검사가 이것으로 빨갰다.
- 내 컴퓨터에서 놓친 까닭: 시험을 네 조각으로 돌리는 임시 스크립트가 통과 · 실패 수만 세고 종료 코드를 보지 않았다. 앞 일지의 「2625 통과 · 1 실패」 에는 이 오류가 빠져 있다.

## 해결 방법

- 세 시험의 가짜 `settingsGetAll` 이 빈 목록을 돌려준다. 앱 코드는 바뀌지 않았다.
- 임시 스크립트는 조각마다 종료 코드와 처리되지 않은 오류를 함께 보인다.

## 검증

- `vitest run` 네 조각 모두 종료 코드 0, 2626 통과 · 0 실패, 처리되지 않은 오류 0
- `tsc --noEmit` 오류 0, 고친 파일 eslint exit 0
- 미확인: PR 의 Rust 검사(macOS). 앞 실행은 기계를 배정받지 못해 15분 뒤 취소됐다