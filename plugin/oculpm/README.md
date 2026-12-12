# oculpm — Claude Code 플러그인

Ocul 의 Claude Code 연동(훅 · MCP 도구)을 **한 번에** 구성합니다:

| 구성 | 앱 쪽 대응 | 동작 |
|---|---|---|
| 훅 브리지 (CI0) | 없음 — 앱 설정의 훅 연동 토글과 설치기는 2026-11-01 에 걷었고, 훅은 이 플러그인의 `hooks/hooks.json` 만 싣습니다 | SessionStart · Stop · StopFailure · Notification · PermissionDenied · UserPromptSubmit · SessionEnd 이벤트를 프로젝트의 `.oculpm/hooks/claude-events.jsonl` 에 append — 앱 watcher 가 소비해 세션을 실측 신호로 기록 |
| oculpm-mcp (CI2) | 설정 → 에이전트의 「MCP 직접 등록」 (프로젝트 `.mcp.json` — 플러그인 없이 쓸 때만) | `journal_search` / `journal_read` / `journal_write` / `plan_status` / `plan_update` / `plan_create` / `project_init` / `ask_user`(사람의 결정을 앱 오늘 화면에 묻고 기다림) 구조화 도구 — `--root "${CLAUDE_PROJECT_DIR}"` 라 어느 프로젝트에서든 그 프로젝트의 `.oculpm/` 에 기록 |
| 재개 컨텍스트 주입 | (앱에 없는 플러그인 전용) | 세션 시작 시 활성 플랜(에이전트 몫이 남은 최근 갱신 3개)의 완료 조건·확인 명령·**마지막 확인 결과**·미완 항목 요약(≤1,600자 — 사람 몫 `[사용자…]`·`[user…]` 과 그 하위는 빼고 수만, 사람 몫만 남은 계획은 한 줄, 직전 대화가 일지 없이 끝났으면 한 줄. 서브에이전트에는 활성 계획 이름 한 줄만. 저장소의 하위 폴더에서 띄워도 위로 올라가 `.oculpm` 을 찾는다)과 **마지막 작업 일지 3건**(경로·제목만 — 원문은 `journal_read`)을 컨텍스트로 주입 — 에이전트가 "현재 계획"과 "직전에 한 일"을 알고 시작. **플랜·일지가 없는 프로젝트**에는 「플랜·일지 없음 → `plan_create`(done_when·check)로 완료 조건·확인 명령부터」 한 줄을, 확인 명령 없는 플랜(또는 플랜 없는 프로젝트)에는 매니페스트(package.json·Cargo.toml·pyproject·go.mod·Makefile)에서 감지한 **확인 명령 후보**를 싣는다 — 어떤 프로젝트여도 첫 세션부터 완료 조건·확인 명령을 받는다. 「마지막 확인 결과」는 plan-log 메모가 `판정 ✓`/`판정 ✗`(en `verdict ✓`/`verdict ✗`)로 시작하는 가장 최근 행 하나다 — 에이전트가 「어디까지 왔나」가 아니라 「심판이 뭐라 했나」를 받는다(그 줄을 실으면 항목을 하나 덜 실어 예산은 그대로). 무엇을 실었는지는 `.oculpm/hooks/resume-delivered.jsonl` 에 한 줄(SessionStart 만) — 이 원장은 **"시작 컨텍스트에 포함됐다"까지만** 뜻하며, 읽었는지·도움이 됐는지는 말하지 않는다 |
| 미기록 세션 신호 | (앱에 없는 플러그인 전용) | 세션이 일지 없이 끝나면 stderr 경고 + `.oculpm/hooks/journal-missing.jsonl` 신호 — 근거: 헤드리스 단발 세션 준수 0/12 실측(benchmarks/agentic) |
| statusline 배지 | (앱에 없는 플러그인 전용) | 앱의 「터미널에서 실행」 으로 넘긴 플랜 항목을 Claude Code 상태줄에 `⏵ OCULPM: <항목> · <모델>` 로 — 아래 "statusline 설정" 참조 |

**안전 가드**: 훅과 MCP 도구 모두 `.oculpm/` 폴더가 있는(= Ocul 이 추적하는)
프로젝트에서만 동작합니다. 비추적 저장소에는 어떤 파일/디렉터리도 만들지 않고,
심볼릭 링크 `.oculpm` 은 거부합니다. 훅은 로컬 append 한 줄 — 네트워크·외부 실행이
없습니다. **유일한 예외는 `project_init`**: 사용자가 추적 시작을 명시적으로
요청·확인(`confirm=true`)했을 때만 `.oculpm/` 스캐폴드를 만듭니다 — 선제·자동
호출은 도구 설명과 서버 instructions 가 금지합니다.

## statusline 설정 (선택)

앱의 오늘 · 계획 · 터미널 화면에서 다음 할 일의 **「터미널에서 실행」** 을 누르면, 앱은 그 항목의 프롬프트를 지어 앱 안 터미널의 새 세션에서 `claude "<프롬프트>"` 를 띄우고, 같은 때 `.oculpm/index/dispatch/current.json` 에 그 항목(제목 · 계획 파일 · 항목 id · 시각 · 유효 시간 24시간)을 적습니다. (예전 문서가 「▶실행」 이라 부르던 단추가 지금의 이 단추입니다. 계획 화면의 「끝까지 (/goal)」 는 완료 조건 · 확인 명령이 있는 계획에서는 `/goal` 한 줄만 넘기므로 이 파일을 적지 않습니다.)

Claude Code 의 `/statusline` 에서 이 플러그인의 `hooks/oculpm-statusline.sh` 를 지정하면 상태줄에 그 항목이 `⏵ OCULPM: <항목> · <모델>` 로 표시됩니다(제목은 28자에서 줄임). 항목이 계획 파일에서 더는 미완(`[ ]` · `[~]` · `[!]`)이 아니거나 24시간이 지나면 자동으로 기본 상태줄(모델 · 폴더)로 돌아갑니다. 스크립트는 그 파일과 계획 파일을 읽기만 합니다. 설치 경로 예: `~/.claude/plugins/marketplaces/oculpm/plugin/oculpm/hooks/oculpm-statusline.sh` (설치 방식에 따라 다를 수 있음 — `/plugin` UI 에서 플러그인 경로 확인).

## 요구 사항

- **macOS** · **Linux** · **Windows** (Linux·Windows 는 베타). 훅과 `bin/oculpm-mcp` 는 POSIX sh 입니다.
  - **Windows 는 Git for Windows(Git Bash)가 필요합니다** — Claude Code 는 셸 형 훅을
    Git Bash 로 돌리고, 없으면 PowerShell 로 돌려 이 훅들이 동작하지 않습니다.
  - **4.12 부터 Windows 에서도 이 플러그인의 MCP 서버가 뜹니다.** Claude Code 는 stdio
    MCP 서버를 셸 없이 직접 실행해서 sh 셔틀을 프로그램으로 열지 못했는데(4.11 까지
    `/mcp` 에 늘 실패로 보였습니다), 이제 `.mcp.json` 이 `bin/${OS:-posix}/oculpm-mcp`
    를 가리켜 Windows 는 `bin/Windows_NT/oculpm-mcp.cmd` 로 갑니다. 예전에 우회로로
    앱의 **설정 → 에이전트 → 「MCP 직접 등록」**(프로젝트 `.mcp.json`)을 켜 두었다면
    같은 도구가 두 벌 보이니 그 등록을 해제하세요.
- **Ocul 앱 설치** (oculpm-mcp 바이너리가 앱에 동봉됨) 또는 `OCULPM_MCP_BIN` 지정
- Claude Code **2.1.220 이상에서 검증** (`claude plugin validate` + `--plugin-dir` 실로드)

## 설치

개발/검증 (로컬 디렉터리):

```bash
claude --plugin-dir /path/to/ai-pm/plugin/oculpm
```

마켓플레이스 (권장, 터미널에서 — Claude Code 안에서는 같은 줄을 `/plugin …` 으로):

```bash
claude plugin marketplace add bunhine0452/Ocul-PM
claude plugin install oculpm@oculpm
```

올리기는 `claude plugin update oculpm@oculpm`, 그다음 열려 있는 Claude 를 다시 시작하세요. 도구(MCP)는 앱에 실려 있으니 **앱도 같은 버전으로** 올리세요 — 플러그인만 새 판이면 스킬이 가르치는 `plan_update` 의 `add` · `decision` · `verdict` 를 옛 앱이 모릅니다(`add` · `decision` 만 보내면 거절하지만, 상태와 함께 보낸 `verdict` 는 조용히 빠지고 응답에 `verdict` 줄이 없습니다).

> git-source 로 add 하세요 — marketplace.json 을 직접 URL 로 add 하면 서브디렉터리
> 상대경로(source)를 해석하지 못합니다. 이 플러그인이 읽고 쓰는 것의 전체 계약은
> [docs/claude-integration/06-plugin-contract.md](../../docs/claude-integration/06-plugin-contract.md) 참조.

## 바이너리 탐색 (bin/oculpm-mcp 셔틀)

`.mcp.json` 은 머신 종속 절대경로 대신 `${CLAUDE_PLUGIN_ROOT}/bin/${OS:-posix}/oculpm-mcp`
를 실행합니다. `OS` 는 Windows 에만 늘 있는 환경변수(`Windows_NT`)라 Windows 는
`bin/Windows_NT/oculpm-mcp.cmd` 로, 그 밖은 기본값으로 `bin/posix/oculpm-mcp` 로 가고,
후자는 셔틀(`bin/oculpm-mcp`)로 넘기기만 합니다. 훅은 세 OS 모두 셔틀을 바로 부릅니다
(Windows 는 Git Bash 가 돌립니다). 셔틀과 `.cmd` 실행기는 같은 순서로 탐색합니다:

1. `OCULPM_MCP_BIN` 환경변수
2. `/Applications/Ocul-PM.app` · `~/Applications/Ocul-PM.app` 번들 (macOS)
3. Linux — `/usr/bin/oculpm-mcp`(deb), `${XDG_DATA_HOME:-~/.local/share}/ocul-pm/bin/oculpm-mcp`
   (AppImage — 앱이 기동 때 마운트 밖으로 복사해 둔 사본)
4. `~/.local/bin/oculpm-mcp` (수동 설치)
5. Windows — `%LOCALAPPDATA%\Ocul-PM\oculpm-mcp.exe`(사용자 설치),
   `%LOCALAPPDATA%\Programs\Ocul-PM\`, `%ProgramFiles%\Ocul-PM\`(시스템 설치)
6. 리포 개발 빌드 (`--plugin-dir` 로 리포에서 직접 로드할 때만)

이 순서는 앱 설정 화면이 보여 주는 탐색 목록(`oculpm/mcp/register.rs` 의 `locate_binary`)과 같다 —
`src-tauri/tests/plugin_xplat.rs` 가 세 OS 에서 둘을 대조한다.

못 찾으면 stderr 로 설치 안내를 내고 종료합니다.

## 캐비앗

- 앱의 「MCP 직접 등록」(설정 → 에이전트, 프로젝트 `.mcp.json`)과 이 플러그인을 **동시에
  켜면** 도구가 2벌 노출됩니다 — 하나만 쓰세요. 훅은 겹칠 자리가 없습니다(앱은 훅을
  깔지 않습니다). 예전 판의 앱이 `.claude/settings.local.json` 에 깔아 둔 훅이 남아
  있다면 같은 이벤트가 인박스에 두 번 쌓이니(동작은 안전하지만 낭비) 그 항목을 지우세요.
- 훅이 설치됐는지는 `/plugin` UI 에서 확인합니다. 앱은 훅을 관리하지 않고, 마지막 훅
  신호가 언제 왔는지만 설정의 「일지가 안 와요」 진단에서 보여 줍니다.
- `plugin.json` 의 `version` 은 앱 버전과 자동 동기됩니다 (`scripts/build-sidecar.mjs`
  가 스탬프, `src-tauri/tests/plugin_manifest.rs` 가 강제). `hooks`/`mcpServers` 를
  `plugin.json` 에 선언하지 마세요 — 자동발견(`hooks/hooks.json`·`.mcp.json`)에
  위임하는 것이 신·구 CLI 모두 안전합니다 (같은 테스트가 잠급니다).

## Codex 를 쓴다면

같은 훅 묶음(`hooks/` + `bin/oculpm-mcp`)이 `plugin/oculpm-codex` 에도 **그대로**
들어 있습니다 (`src-tauri/tests/plugin_manifest.rs` 가 바이트 동일성을 강제).
Codex 는 마켓플레이스 매니페스트의 `hooks` **필드**는 거부하지만 플러그인 루트의
`hooks/hooks.json` 은 관례로 읽습니다 — 실측(Codex 0.153.4)으로 설치·실행 양쪽을
확인했습니다. Claude 판을 대신 깔 필요가 없습니다.

주의: Codex 는 플러그인 훅에 **신뢰**를 한 번 묻습니다. 거절하면 스킬만 동작하고
세션 마커·배달 게이트는 조용히 멈춥니다 (아무도 그 사실을 보고하지 않습니다).
