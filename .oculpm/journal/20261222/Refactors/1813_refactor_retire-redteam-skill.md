---
schema_version: 1
type: refactor
slug: "retire-redteam-skill"
status: done
difficulty: low
created_at: "2026-12-22T18:13:47+09:00"
session_id: "20261222-003"
agent:
  id: "claude-code"
  version: "Opus 5.6"
  session: "d0600f65-b24e-446b-83c1-51012fa00e7b"
language: "ko"
verified_by_user: false
files_touched:
  - path: "plugin/oculpm/skills/redteam/SKILL.md"
    op: delete
  - path: "plugin/oculpm-codex/skills/redteam/SKILL.md"
    op: delete
  - path: "plugin/oculpm/skills/help/SKILL.md"
    op: update
  - path: "docs/PROMISE.md"
    op: update
  - path: "SECURITY.md"
    op: update
  - path: "README.md"
    op: update
  - path: "README.en.md"
    op: update
  - path: "landing/plugin.html"
    op: update
  - path: "landing/en/plugin.html"
    op: update
  - path: "src-tauri/src/oculpm/mcp/tools/plan_ops.rs"
    op: update
related: []
tags:
  - "플러그인"
  - "문서"
  - "mcp-tool"
---
[x] 플러그인: redteam 스킬을 걷었다

## 왜

`docs/PROMISE.md` 에 「버그 재수정률을 못 내리면 이 스킬은 걷는다」 고 적어 두었다. 47%(10-27)에서 55%(12-22)로 올랐다. Claude Code 도 스스로 검토하는 기능을 갖췄다. 대신 거는 것은 고치기 직전에 건네는 기억이고, 이것도 같은 숫자로 잰다.

약속 문서는 11문장이 됐다. 1번이 「에이전트가 일지를 남긴다」 에서 「적지 않아도 대화가 한 줄로 선다」 로 바뀌었고, 11번 「에이전트가 나아질수록 앱의 당부는 줄어든다」 가 더해졌다. 프로젝트 밖에서 읽는 자리(`~/.claude/projects/`)를 SECURITY 와 약속 7번에 적었다.

## 검증

- `cargo test --locked --no-fail-fast`(플러그인 매니페스트 · Codex 스킬 렌더 · 스킬 문구 시험 포함): exit 0
- 미확인: 랜딩은 소스만 고쳤다. 배포는 하지 않았다