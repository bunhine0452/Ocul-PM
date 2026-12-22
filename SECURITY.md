# 보안 정책

## 신고

**공개 이슈에 적지 말고** GitHub 의 비공개 취약점 신고로 보내 주세요:
<https://github.com/bunhine0452/Ocul-PM/security/advisories/new>

- 이 저장소는 **유지보수자 한 명**이 받습니다. 응답 시간을 약속하지 않습니다 — 대신 확인된
  것은 고친 릴리스의 노트(`CHANGELOG.md`)에 무엇이 열려 있었는지 그대로 적습니다.
- 고치는 대상은 **최신 릴리스**뿐입니다. 앱이 자동 업데이트로 그 버전을 받습니다.
- 재현 경로(어떤 저장소를 열었을 때 · 어떤 화면에서 · 무엇이 어디에 써졌나)가 있으면 가장
  빠릅니다.

## 무엇이 보안 문제인가

이 앱은 남이 만든 저장소를 열고, 그 안에서 에이전트를 돌리고, 기록을 씁니다. 그래서 경계는
넷입니다.

| 경계 | 깨졌다는 것 | 지키는 자리 |
|---|---|---|
| 프로젝트 경계 | 저장소에 실려 온 파일 · 심볼릭 링크 · `.oculpm/` 설정이 프로젝트 **밖**을 읽거나 쓴다 | `src-tauri/src/path_guard.rs` |
| 기기 밖 송출 | 사용자가 시작하지 않은 네트워크 송출이 있다 | `src-tauri/tests/egress_inventory.rs` (새 송출은 원장에 사유 없이 못 들어온다) · `egress_spawn_ledger.rs` (하위 프로세스 — 기동 자리마다 송출 가능/로컬 분류) |
| 비밀 | API 키 · 토큰이 일지 · diff · 로그 · DB 에 남는다 | `oculpm/redact.rs`(끌 수 없는 마스킹 바닥) |
| 코드 실행 | 저장소가 고른 프로그램이 사람이 허락하기 전에 내 권한으로 돈다 | 아래 표 |

저장소가 실행 파일을 고를 수 있는 자리와 그 문:

| 자리 | 저장소가 고르는 것 | 문 |
|---|---|---|
| 자동 git 호출 (Today · 변경 화면) | `.git/config` 의 fsmonitor · 필터 · 외부 diff · `.git/hooks` · 부분 클론의 지연 fetch(`uploadpack` 등, git 2.44+) | 신뢰 없이 늘 끈다 (`src-tauri/src/git/safe.rs` — git 을 띄우는 유일한 자리) |
| 계획의 확인 명령 (「셸에서 돌리기」) | 계획 파일에 적힌 확인 명령 한 줄 | 줄 전체와 폴더를 보여 주는 확인 창에서 사람이 누른 뒤에만 (`src-tauri/src/terminal_env.rs`) |

프로젝트 밖에서 읽는 자리는 하나입니다 — `~/.claude/projects/` 의 **이 프로젝트** 대화 기록입니다
(`src-tauri/src/oculpm/receipts.rs`). 거기서 제목 · 바꾼 파일의 경로 · 확인 명령과 통과 여부 ·
커밋을 읽어 `.oculpm/index/` 에 두고, 프롬프트 · 답 · 명령의 출력은 옮기지 않습니다. 명령은 가린
(`oculpm/redact.rs`) 뒤에 저장합니다. 아무것도 기기를 떠나지 않습니다.

네트워크에서 듣는 자리는 없습니다 — 마지막 하나였던 모바일 브리지(Tailscale 인터페이스에만
바인드하던 폰 웹앱 서버)는 2026-10-24 에 걷었고, Notion 연결의 OAuth 콜백 리스너는
2026-10-14 에 연동과 함께 걷었습니다. 업데이트는 서명을 검증한 뒤에만 설치됩니다.

예전 표에 있던 자리 가운데 언어 서버 · 앱 안 에이전트(Claude Code · Codex)는 2026-10-28 에,
플러그인 번들 설치 · 배경 AI 작업과 그 기기 동의 · 앱이 OS 키체인에 맡아 두던 API 키는
4.0(2026-10-29)에 기능과 함께 걷었습니다. 그 자리들의 문이던 프로젝트 신뢰(`trust.rs`)도
지킬 것이 없어져 지금 코드에 없습니다.

## 외부 리뷰 이력

이 저장소의 코드는 거의 전부 AI 코딩 에이전트와 함께 썼고, 외부 리뷰어가 적습니다. 그래서
바깥의 눈이 들어온 때와 그것이 무엇을 바꿨는지를 여기 남깁니다. 실제로 아래 리뷰들이 내부
감사가 놓친 결함을 찾았습니다.

**주기:** 마지막으로 리뷰가 반영된 릴리스에서 **마이너 5개째**가 되면 다음 리뷰를 청합니다.
`scripts/bump-version.mjs` 가 버전을 올릴 때 이 표의 「반영」 열을 읽고 알립니다 —
릴리스를 막지는 않습니다(`docs/RELEASE.md` §0-1).

| 날짜 | 리뷰 | 반영 |
|---|---|---|
| 2026-09-15 | 외부 리뷰 「10점 마스터보고서」 48건 — 코드로 대조해 확인된 결함만 수용 | v3.2.0 |
| 2026-10-07 | 외부 보안 리뷰 1차 — 남의 저장소를 열 때의 위험(배경 AI 동의 · 마스킹 바닥 · 링크를 따라간 쓰기) | v3.8.0 |
| 2026-10-07 | 외부 보안 리뷰 2차 — v3.8.0 이 막지 못한 링크 자리를 프로젝트 전체에서 | v3.9.0 |
| 2026-10-08 | 외부 보안 리뷰 3차 — 경로 3건 · 상위 폴더 · 자동화 동의 범위 (PR #74) | v3.10.0 |
| 2026-10-08 | 외부 코드 리뷰 — 범위 · 리뷰어 부족 · 버스 팩터 · 생성물 diff | 범위 동결(`CLAUDE.md`) · 이 문서 |
| 2026-10-09 | 보완점 리포트 (v3.10.1 기준 19건) — 코드 실행 경로 · 공급망 · 이벤트 경합 | v3.11.0 |

---

## Security policy (English)

Please report vulnerabilities **privately** through GitHub:
<https://github.com/bunhine0452/Ocul-PM/security/advisories/new> — not in a public issue.

This project has a single maintainer, so there is no response-time promise; confirmed issues are
fixed in the **latest release only** (the app auto-updates) and described plainly in
`CHANGELOG.md`. In scope: anything a cloned repository can use to read or write outside the
project (files, symlinks, `.oculpm/` settings), any outbound traffic the user did not start, secrets
persisting into journals/diffs/logs/the DB, and any program a repository picks (git
fsmonitor/filters/hooks, a plan's check command) running before you allow it. The one place the app reads outside the
project is this project's own Claude Code transcripts in `~/.claude/projects/`: it takes titles, file
paths, check commands with their result, and commits, masks commands before storing them, and never copies
prompts, replies or command output. The external review history above is kept so that outside reviews happen on a cadence.
