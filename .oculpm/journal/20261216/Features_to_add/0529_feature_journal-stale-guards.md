---
schema_version: 1
type: feature
slug: "journal-stale-guards"
status: done
difficulty: medium
created_at: "2026-12-16T05:29:42+09:00"
session_id: "20261216-001"
agent:
  id: "claude-code"
  version: "Fable 5.2"
  session: "c1c304de-df62-4d10-8467-a4b2f40599b2"
language: "ko"
verified_by_user: false
files_touched:
  - path: "src-tauri/src/oculpm/supersede.rs"
    op: create
  - path: "src-tauri/migrations/047_oculpm_journal_superseded_by.sql"
    op: create
  - path: "src-tauri/src/oculpm/mcp/tools/tests/supersede.rs"
    op: create
  - path: "src-tauri/src/db/registry.rs"
    op: update
  - path: "src-tauri/src/oculpm/cache/mod.rs"
    op: update
  - path: "src-tauri/src/oculpm/cache/write.rs"
    op: update
  - path: "src-tauri/src/oculpm/journal_search/alive.rs"
    op: update
  - path: "src-tauri/src/oculpm/journal_search/cache.rs"
    op: update
  - path: "src-tauri/src/oculpm/journal_search/mod.rs"
    op: update
  - path: "src-tauri/src/oculpm/journal_search/tests.rs"
    op: update
  - path: "src-tauri/src/oculpm/mcp/tools/mod.rs"
    op: update
  - path: "src-tauri/src/oculpm/mcp/tools/related.rs"
    op: update
  - path: "src-tauri/src/oculpm/mcp/tools/search.rs"
    op: update
  - path: "src-tauri/src/oculpm/mcp/tools/tests/mod.rs"
    op: update
  - path: "src-tauri/src/oculpm/mod.rs"
    op: update
  - path: "src-tauri/src/oculpm/readme.rs"
    op: update
  - path: "src-tauri/src/oculpm/agents/templates/master_ko.md.tpl"
    op: update
  - path: "src-tauri/src/oculpm/agents/templates/master_en.md.tpl"
    op: update
  - path: "src-tauri/src/oculpm/agents/templates/journal_spec_ko.md.tpl"
    op: update
  - path: "src-tauri/src/oculpm/agents/templates/journal_spec_en.md.tpl"
    op: update
  - path: "src-tauri/src/oculpm/agents/tests.rs"
    op: update
  - path: "AGENTS.md"
    op: update
  - path: ".oculpm/agents/_template.md"
    op: update
  - path: ".oculpm/agents/journal-spec.md"
    op: update
  - path: ".oculpm/.ignore"
    op: create
  - path: "src/features/oculpm/JournalRelated.tsx"
    op: update
  - path: "src/i18n/ko.ts"
    op: update
  - path: "src/i18n/en.ts"
    op: update
related: []
tags:
  - "일지"
  - "journal"
  - "mcp"
  - "template"
  - "mcp-tool"
---
[x] 일지: 옛 기록이 지금 사실로 읽히지 않게 한다

## 추가 기능

사용자 질문 「일지가 쌓이면 에이전트가 헷갈리지 않나」에서 나온 구멍 셋을 막았다. 일지는 세션에 자동으로 실리지 않고 검색은 「남은 파일」로 죽은 일지를 뒤로 보내지만, 아래 셋은 비어 있었다.

1. **코드 검색에 일지가 섞인다** → `.oculpm/.ignore`(내용 `journal/`)를 앱 초기화 · `project_init` · `journal_write` 가 없을 때만 만든다. ripgrep 계열(rg · fd · 편집기 검색)이 루트에서 찾을 때 일지를 건너뛰고, 경로를 직접 주면(`rg … .oculpm/journal`) 그대로 찾는다. 계획 폴더는 빼지 않는다. 한 번 만든 뒤에는 사용자 것이라 비워 두면 꺼진다.
2. **뒤집힌 결정에 표시가 없다** → 기존 `related` 칸에 짝 `supersedes` ↔ `superseded_by` 를 더했다(새 키 · 새 schema_version 없음). 새 일지가 `kind: supersedes` 로 옛 일지를 가리키면 `journal_write` 가 옛 일지 frontmatter 에 `superseded_by` 한 건을 글자 단위로 끼워 넣는다(나머지 바이트 그대로, 다시 읽어 확인한 뒤에만 쓴다). `journal_search` 는 그런 일지를 뒤로 보내고 `st` 칸을 `superseded` 로, 응답 `superseded: [{path, by}]` 와 안내 문장으로 말한다. `journal_read` 는 `superseded_by` 와 `note` 를 따로 싣는다. 캐시 경로는 마이그레이션 047 의 `oculpm_journal.superseded_by` 칸을 읽고, 그 칸이 없는 옛 DB 면 디스크로 내려간다. 일지 화면 바닥의 연결 줄은 뒤집은 일지를 맨 앞에 둔다.
3. **규칙이 과거를 믿으라고만 한다** → 템플릿 v23 §0 에 한 문단(일지는 그날의 기록, 코드와 다르면 코드가 맞다, 0/N · superseded 는 경위, 뒤집었으면 supersedes). 일지 규격 v6 에 도구 없이 쓸 때의 짝 표시 방법.

## 동작 흐름

`journal_write(related:[{ref: 옛, kind: supersedes}])` → 새 일지 생성 → `related::mark_superseded` 가 옛 일지에 문서 잠금을 잡고 `supersede::insert_superseded_by` → 응답 `superseded: [옛 경로]`. 이후 검색은 `alive::gone_last` 한 함수가 「파일 없음」과 「뒤집힘」을 함께 뒤로 보낸다(화면 검색과 에이전트 검색이 같은 순서).

## 결정

- 에이전트가 `superseded_by` 를 직접 주면 받지 않고 followup 으로 적는다 — 남의 일지를 뒤집혔다고 적는 길을 열지 않는다.
- 마스터 템플릿 글자 상한을 ko 3,050 → 3,250 · en 5,100 → 5,450 으로 올렸다(실측 3,211 · 5,401). 근거는 `agents/tests.rs` 이력에.
- 편집기(VS Code) 전체 검색에서도 일지가 빠진다 — 일지는 앱의 일지 검색으로 찾는 것이 본래 길이고, `.ignore` 를 비우면 되돌아간다.

## 검증

- `cargo test --lib` → `test result: ok. 1267 passed; 0 failed; 2 ignored`
- `cargo test --locked --test mcp_write_to_cache --test rule_canary --test plugin_manifest --test other_agents_docs --test oculpm_agents_compare --test egress_inventory --test delivery_gate` → 일곱 묶음 모두 `0 failed`
- `cargo clippy --all-targets --locked -- -D warnings` → 경고 0, `cargo fmt` 적용
- `pnpm typecheck` exit 0 · `pnpm lint` exit 0 · `pnpm test` → `Test Files 286 passed (286) · Tests 2579 passed (2579)` · `pnpm build` exit 0
- 이 저장소 실측: `rg --hidden -l WorkspaceContext .` 가 262개 → 187개 파일(일지 75개가 빠짐), `rg --hidden -l gone_last .oculpm/journal` 은 그대로 1개
- 미확인: 나머지 통합 시험 묶음과 Windows · Linux 는 PR CI 에서 본다. 설치본에서 일지 화면의 연결 줄을 눈으로 보지는 않았다.