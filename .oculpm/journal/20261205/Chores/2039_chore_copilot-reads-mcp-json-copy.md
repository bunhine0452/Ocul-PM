---
schema_version: 1
type: chore
slug: "copilot-reads-mcp-json-copy"
status: done
difficulty: low
created_at: "2026-12-05T20:39:45+09:00"
session_id: "20261205-001"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src/i18n/ko.ts"
    op: update
  - path: "src/i18n/en.ts"
    op: update
  - path: "README.md"
    op: update
  - path: "README.en.md"
    op: update
related: []
tags:
  - "설정"
  - "문구"
  - "mcp-tool"
---
[x] 설정: Copilot 도 .mcp.json 을 읽는다고 적는다

## 변경 요약

계획 `trend-gap-20261205` #copilot-mcp 는 「Copilot MCP 등록 줄」 을 새로 만드는 것이었다. 조사해 보니 줄이 필요 없었다.

- VS Code 문서(2026-12-02 판, `agents/reference/mcp-configuration`)는 Copilot 의 새 설정 자리를 작업 폴더 루트의 `.mcp.json`(최상위 `mcpServers`)과 `~/.copilot/mcp-config.json` 으로 적고, `.vscode/mcp.json`(최상위 `servers`)은 2027-02 에 걷힐 옛 방식(Local harness)의 형식이라고 적는다.
- 루트 `.mcp.json` 은 설정의 「MCP 직접 등록」 이 이미 쓰는 파일이고, 우리 항목은 그 문서의 예와 같은 모양이다(`type: stdio` · `command` · `args` — `mcp/register.rs` 의 `server_entry`).
- 그래서 `.vscode/mcp.json` 을 쓰는 새 줄을 만들지 않았다. 걷힐 형식에 새 쓰기 자리를 여는 일이고, 범위 동결의 「있는 것을 고친다」 와도 어긋난다.

고친 것은 말뿐이다: 「MCP 직접 등록」 설명에 Copilot 도 이 파일을 읽는다는 한 마디, README ko · en 의 Copilot 줄에 같은 사실과 「Ocul 에서 실측 전」.

Copilot CLI 가 작업 폴더의 `.mcp.json` 을 읽는다는 것은 GitHub 공식 문서가 아니라 2차 출처(입문 안내 저장소 · clients.dev)에서만 확인했다. 등급은 1(규칙 호환)에 그대로 뒀다.

## 검증

- `pnpm vitest run src/__tests__/i18n_platform_words.test.ts src/__tests__/settings_agent_mcp.test.tsx` → `Tests 25 passed (25)`
- `pnpm typecheck` exit 0 · `pnpm lint` 오류 0(경고 1 은 전부터 있던 것)
- 실제 Copilot 에서 oculpm 도구가 뜨는지는 확인하지 않았다 — Copilot CLI 는 PATH 에 없고(`command -v copilot` 빈 결과), `~/.copilot` 폴더는 있지만 VS Code 의 Copilot 으로 열어 보지는 않았다