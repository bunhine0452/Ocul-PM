---
schema_version: 1
type: bug
slug: "two-time-bound-tests"
status: done
difficulty: low
created_at: "2026-12-23T21:21:07+09:00"
session_id: "20261223-001"
agent:
  id: "claude-code"
  version: "Opus 5.6"
  session: "d0600f65-b24e-446b-83c1-51012fa00e7b"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/oculpm/receipts_tests.rs"
    op: update
  - path: ".github/scripts/updater-smoke-windows.ps1"
    op: update
  - path: ".github/scripts/updater-smoke-linux.sh"
    op: update
related:
  - ref: "20261223/Features_to_add/1937_feature_catch-up-all-projects.md"
    kind: "followup"
tags:
  - "ci"
  - "릴리스"
  - "테스트"
  - "mcp-tool"
---
[x] CI: 날짜와 타이밍에 흔들리던 시험 둘을 고쳤다

## 발생 원인

- **하루가 지나면 붉어지는 시험.** 자동 영수증 시험이 「지금」 을 2026-12-22 로 박아 두고 대화 기록 파일은 진짜 오늘 날짜로 만들었다. 앱은 하루 넘게 미래인 기록을 형식 가늠에서 빼므로, 다음 날부터 세 플랫폼에서 모두 붉었다. 그대로였다면 어떤 커밋도 릴리스 관문을 못 넘었다.
- **Windows 업데이터 스모크의 헛빨강.** 로컬 서버는 응답이 닫힌 뒤에 접근 로그를 적는데, 시험은 앱의 거절 줄이 서자마자 그 로그를 읽었다. 앱이 약 0.2초 만에 거절한 실행에서 「새 판 0 B」 로 붉었다. 업데이터는 다 받은 뒤에만 서명을 보므로(`tauri-plugin-updater` 2.14.1 `updater.rs`) 앱 결함이 아니다.

## 해결 방법

- 시험 파일의 날짜도 같은 「지금」 으로 맞췄다. 앱 코드는 그대로다.
- 스모크 둘(Windows · Linux)이 접근 로그의 줄을 10초까지 기다린다. 끝내 안 서면 예전처럼 붉다.

## 함께 겪은 것

GitHub 맥 기계를 못 잡아 CI 의 Rust 잡이 세 번 취소됐다(실행한 단계 0개). 네 번째에 돌았다. 취소와 실패는 `steps` 의 수로 가른다.

## 검증

- 두 수정이 든 `main`(77c40a2c)에서 CI · E2E · Portability 의 conclusion 이 모두 success. Windows 업데이터 스모크도 통과.
- v4.20.0 공개: `releases/latest` 가 v4.20.0, `latest.json` 5키의 주소가 모두 200, `.dmg` 해시 일치, 안의 앱은 `Notarized Developer ID`.

미확인: 설치본에서 「모두 맞추기」 를 실제로 누른 결과와 앱 안 업데이트로 4.20.0 이 깔리는 모습.