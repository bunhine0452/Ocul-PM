---
schema_version: 1
type: chore
slug: "release-v4-19-0"
status: done
difficulty: medium
created_at: "2026-12-22T23:36:28+09:00"
session_id: "20261222-003"
agent:
  id: "claude-code"
  version: "Opus 5.6"
  session: "d0600f65-b24e-446b-83c1-51012fa00e7b"
language: "ko"
verified_by_user: false
files_touched:
  - path: "CHANGELOG.md"
    op: update
  - path: "README.md"
    op: update
  - path: "README.en.md"
    op: update
  - path: "docs/RELEASE.md"
    op: update
  - path: "landing/index.html"
    op: update
  - path: "landing/en/index.html"
    op: update
  - path: "landing/home.css"
    op: update
  - path: "landing/wiki.css"
    op: update
  - path: "landing/demo.gif"
    op: update
  - path: "landing/banner.png"
    op: update
  - path: "landing/wiki-src/pages.mjs"
    op: update
  - path: "package.json"
    op: update
related:
  - ref: "20261222/Features_to_add/1958_feature_project-map-on-a-real-place.md"
    kind: "followup"
tags:
  - "릴리스"
  - "release"
  - "landing"
  - "mcp-tool"
---
[x] 릴리스: v4.19.0 을 공개하고 랜딩을 올렸다

## 왜

- 지도 한 장(PR #202) · 앱이 대화를 읽는 자동 영수증(PR #201) · 막 뜬 줄 클릭 고침(PR #203)을 한 판으로 냈다. 사용자가 「초록이면 합치고 릴리스까지」 라고 했다. 같은 날 v4.18.0 이 이미 나갔으니 「하루 둘째 릴리스 금지」 를 사용자 결정으로 넘긴 것이다(CHANGELOG 에 적음).
- 랜딩은 v4.18.0 때 배포되지 않아 v4.17.0 에 멈춰 있었다. 이번 배포로 두 판이 함께 올라갔다.

## 걸린 것

- **GitHub 맥 기계 부족**: main CI 의 Rust 잡과 release run 의 macOS 잡이 각각 한 번, 기계를 못 받고 15분 뒤 `cancelled` 됐다(steps 0 · runner_name 빈 값 · 「not acquired by Runner」). 코드 문제가 아니라 `gh run rerun <id> --failed` 로 풀렸다. 릴리스 run 은 전체가 끝나야 다시 돌릴 수 있어서 Windows · Linux 가 끝나기를 기다렸다. 통과한 잡은 다시 돌지 않는다.
- **데모 GIF 의 핀이 회색**: 다섯 장을 128색으로 한 번에 줄이면 드문 노랑 · 빨강이 빠진다. 진한 색만 따로 모아 44색을 떼어 주니 살았고 크기도 2.6MB → 1.8MB 가 됐다.
- **「답을 보냈어요」 띠가 반쯤 비침**: 나타나는 애니메이션이 도는 중에 화면이 숨으면 Chrome 이 중간 모습으로 굳힌다. 계산된 opacity 는 1 이라 값으로는 안 잡히고 사진으로만 보였다. 애니메이션을 뺐다.
- 위키 · 개인정보의 버전 배지는 페이지가 열릴 때 GitHub 최신 릴리스를 읽는다. 공개 전에 옛 버전으로 보이는 것은 정상이다.

## 검증

- 태그 커밋 `4b00fe29`: CI · E2E success, release run 51068476200 success(세 번째 시도)
- releases/latest = v4.19.0 · 자산 9 · latest.json 4.19.0, 플랫폼 키 5
- oculpm.com ko · en softwareVersion 4.19.0, 파일 12개가 저장소와 바이트까지 같음
- 미확인: 맥 설치본에서 지도 끌기 · 확대 · 동네 바꾸기와, 끝난 대화가 몇 초 안에 서는지
- 미확인: 4.18 에서 4.19 로 앱 안 업데이트를 실제로 눌러 보는 것