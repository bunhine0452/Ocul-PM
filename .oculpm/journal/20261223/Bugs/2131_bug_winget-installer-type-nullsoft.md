---
schema_version: 1
type: bug
slug: "winget-installer-type-nullsoft"
status: done
difficulty: low
created_at: "2026-12-23T21:31:36+09:00"
session_id: "20261223-001"
agent:
  id: "claude-code"
  version: "Opus 5.6"
  session: "d0600f65-b24e-446b-83c1-51012fa00e7b"
language: "ko"
verified_by_user: false
files_touched:
  - path: "packaging/winget/KimHyunbin.Ocul.installer.yaml"
    op: update
  - path: "packaging/winget/KimHyunbin.Ocul.yaml"
    op: update
  - path: "packaging/winget/KimHyunbin.Ocul.locale.en-US.yaml"
    op: update
  - path: "packaging/homebrew/ocul-pm.rb"
    op: update
  - path: "src/__tests__/packaging_manifests.test.ts"
    op: update
  - path: "docs/RELEASE.md"
    op: update
related:
  - ref: "20261007/Errors/2318_error_release-draft-403-workflow-diff.md"
    kind: "followup"
tags:
  - "배포"
  - "릴리스"
  - "winget"
  - "homebrew"
  - "mcp-tool"
---
[x] 배포: winget 설치 형식 이름을 규격대로 고쳤다

## 발생 원인

winget 첫 등록 PR(microsoft/winget-pkgs#487242)이 한 달째 멈춰 있었다. 매니페스트가 `InstallerType: nsis` 라고 적었는데 1.28 규격의 이름은 `nullsoft` 라 검증이 실패했다. 우리 시험도 `nsis` 를 정답으로 지키고 있어 저장소 안에서는 걸리지 않았다. 약관(CLA) 서명도 아직 없다.

## 해결 방법

- 원본과 시험을 `nullsoft` 로 바꿨다.
- 네 매니페스트를 공개된 v4.20.0 파일의 버전 · sha256 으로 채웠다.
- Homebrew: tap 의 cask 를 4.20.0 으로 올렸다.
- winget: 같은 앱의 등록 PR 이 열려 있어 새 PR 대신 그 PR 을 4.20.0 으로 바꿨다. 첫 PR 이 합쳐지기 전에는 이렇게 한다고 `docs/RELEASE.md` 에 적었다.

## 검증

- 세 winget 파일을 마이크로소프트가 공개한 1.28.0 JSON 규격으로 검사해 오류 0(고치기 전에는 설치 형식 하나).
- sha256 둘이 GitHub 릴리스가 말하는 값과 같다.
- `packaging_manifests` 시험 14개 통과.

미확인: Windows 에서 `winget validate` · `winget install`, 맥에서 `brew install --cask ocul-pm` 을 실제로 돌리지 않았다. winget 은 사용자의 약관 서명이 있어야 합쳐진다.