//! PR-CI2 — oculpm MCP 도구 3종의 구현 (D3).
//!
//! **디스크가 SSOT** 라는 설계 그대로: 도구는 `.oculpm/` 마크다운만 읽고 쓴다.
//! SQLite/앱 상태에 일절 접근하지 않으므로 앱이 꺼져 있어도 동작하고, 앱이
//! 켜져 있으면 기존 watcher 가 파일 변경을 보고 인덱싱한다 (IPC 없음).
//!
//! 동시성: 앱/다른 에이전트가 같은 plan 파일을 만질 수 있으나, 이는 외부
//! 에이전트가 AGENTS.md 규칙대로 파일을 직접 편집하는 기존 지원 경로와 동일한
//! 위험 표면이다 (원자적 전체-파일 쓰기, 마지막-작성자 승리).

use std::path::Path;

/// 이 서버를 띄운 쪽이 알려 주는 호출자 id (앱의 ACP 커맨드가 세션마다 넘긴다).
///
/// 도구 인자의 `agent_id` 가 없을 때 쓰는 기본값을 정한다. 이게 없던 동안에는
/// 앱 안에서 도는 **모든** 에이전트의 일지가 `claude-code` 로 기록됐다 —
/// provider 가 둘이 된 순간부터 그건 그냥 틀린 기록이다.
pub const AGENT_ID_ENV: &str = "OCULPM_AGENT_ID";

/// Claude Code 가 자기 자식 프로세스에 실어 주는 **대화 id**. 우리는 그 자식
/// (stdio MCP 서버)이라 그냥 읽으면 된다.
///
/// 이게 있으면 터미널을 분할해 띄운 대화들이 각자 쓴 일지를 구분할 수 있다 —
/// 우리 `session_id`(`YYYYMMDD-NNN`)는 프로젝트의 작업 시간대라 동시에 도는
/// N개 대화가 전부 같은 값을 받기 때문이다.
pub const CLAUDE_SESSION_ENV: &str = "CLAUDE_CODE_SESSION_ID";

/// **우리가** 실어 주는 대화 id — provider 중립 이름.
///
/// [`CLAUDE_SESSION_ENV`] 하나만 쓰던 동안 앱 안 ACP 대화에는 구멍이 있었다:
/// 그 이름은 Claude Code CLI 자신도 자식 프로세스에 실어 준다. 어댑터가 우리
/// 값을 자기 대화 id 로 **덮어쓰면** 일지의 `agent.session` 이 우리 마커·원장과
/// 갈라지고, 판정 사다리의 1순위가 그 대화의 일지를 못 알아본다.
///
/// 그래서 이 이름이 먼저다. Claude 도 Codex 도 이 이름은 모르므로 아무도 덮어쓰지
/// 않고, 없으면 예전 그대로 [`CLAUDE_SESSION_ENV`] 로 내려간다 (터미널에서 직접
/// 띄운 Claude Code 가 그 길이다).
///
/// # 폴백은 왜 못 지우는가 (실측 2026-09-07 · Claude Code 2.1.263)
///
/// 이 이름을 실어 주는 자리는 **앱뿐**이다(옛 ACP 화면의 recording — 2026-10-28 에 걷었다). 터미널에서
/// 띄운 Claude Code 의 자식으로 뜬 서버에는 아무도 안 실어 준다 —
/// `plugin/oculpm/.mcp.json` 에 `env` 블록이 없기 때문이다.
///
/// 세 라운드가 "`.mcp.json` 에서 `${CLAUDE_CODE_SESSION_ID}` 로 채우면 된다"를
/// 시도하려 했다. **안 된다.** 보간이 푸는 것은 `CLAUDE_PLUGIN_ROOT` ·
/// `CLAUDE_PROJECT_DIR` 과 부모 셸의 환경뿐이고, 대화 id 는 부모 프로세스의
/// 환경에도 없다(자식마다 새로 실어 준다). 그리고 **못 푼 이름은 리터럴로 그대로
/// 나간다** — 그 매핑을 넣는 순간 [`session_id_from`] 의 1순위가 모든 대화에서
/// 같은 문자열을 집어 병렬 세션 귀속이 조용히 통째로 망가진다.
///
/// 그래서 [`CLAUDE_SESSION_ENV`] 는 "낡은 설치본 폴백"이 아니라 **터미널 경로의
/// 유일한 신원 근거**다. 실측 표와 회귀 가드는
/// `tests/plugin_manifest.rs::the_mcp_env_block_never_interpolates_an_unresolvable_variable`.
pub const OCULPM_SESSION_ENV: &str = "OCULPM_SESSION_ID";

/// 이 서버를 띄운 대화의 id. 다른 CLI(Codex·Gemini)나 손으로 띄운 자리에서는
/// 없는 것이 정상 — 그때는 `None` 이고 일지에 필드가 아예 안 실린다.
fn claude_session_id() -> Option<String> {
    session_id_from(
        std::env::var(OCULPM_SESSION_ENV).ok(),
        std::env::var(CLAUDE_SESSION_ENV).ok(),
    )
}

/// 우선순위만 떼어낸다 — 프로세스 환경을 건드리지 않고 시험할 수 있게
/// (`agent_id_or_default` 와 같은 이유: 병렬로 도는 다른 테스트까지 흔든다).
///
/// 빈 값은 **없는 것으로** 본다. 둘 중 하나가 빈 문자열이라고 다음 칸으로 못
/// 내려가면, 어댑터가 빈 값을 실어 주는 순간 신원이 통째로 사라진다.
fn session_id_from(ours: Option<String>, claude: Option<String>) -> Option<String> {
    claude_session_or_none(ours).or_else(|| claude_session_or_none(claude))
}

/// 환경변수 하나를 다듬는다 — 공백만 있는 값도 없는 것으로 본다.
fn claude_session_or_none(raw: Option<String>) -> Option<String> {
    raw.map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

/// 인자로 안 준 `agent_id` 의 기본값. 터미널에서 직접 띄운 CLI 처럼 환경변수가
/// 없는 자리에서는 예전 그대로 `claude-code`.
fn default_agent_id() -> String {
    agent_id_or_default(std::env::var(AGENT_ID_ENV).ok())
}

/// 환경변수를 읽는 부분만 떼어낸다 — 테스트가 프로세스 환경을 건드리면
/// 병렬로 도는 다른 테스트까지 흔든다.
fn agent_id_or_default(raw: Option<String>) -> String {
    raw.map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| "claude-code".to_string())
}
use serde_json::{json, Value};

use crate::oculpm::atomic_io::write_atomic;
use crate::oculpm::frontmatter::write_frontmatter_and_body;
use crate::oculpm::index::read_sessions_sync;
use crate::oculpm::manager::{category_subdir, create_journal_file, entry_type_filename_token};
use crate::oculpm::paths::WorkdayResolver;
use crate::oculpm::planner::parse::{parse_plan, ItemStatus};
use crate::oculpm::planner::plan_edit::{append_log_row, set_item_status_rolled, LogRow};
use crate::oculpm::planner::project::{find_plan_path, planner_dir};
use crate::oculpm::redact::{
    build_forbidden_matcher, compile_redact_patterns, is_forbidden_path, redact_text,
};
use crate::oculpm::session::resolve_session_for_timestamp;
use crate::oculpm::spec::{
    AgentRef, Difficulty, EntryStatus, EntryType, JournalFrontmatter, OculpmConfig,
};

/// MCP `tools/list` 응답의 도구 정의. 스키마는 에이전트가 읽는 계약서다 —
/// AGENTS.md §2~§4 의 규칙을 여기 옮겨 담아 "규칙 문서를 안 읽은 에이전트"도
/// 규격 기록을 남기게 한다.
pub fn tool_definitions() -> Value {
    json!([
        {
            "name": "journal_write",
            "description": "ocul-pm 작업 일지 1건을 기록한다. 하나의 논리적 작업 단위(버그 수정/기능/리팩토링/에러 사이클/잡일)를 끝냈을 때 호출. 경로·파일명·frontmatter 규격은 서버가 보장하므로 파일을 직접 만들지 말 것. 응답의 `path` 는 커밋을 맡았을 때 커밋 문구 트레일러 `Ocul-Journal: <path>` 에 그대로 쓴다.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "type": { "type": "string", "enum": ["bug", "feature", "error", "refactor", "chore"], "description": "작업 단위의 종류" },
                    "slug": { "type": "string", "description": "권장 — ASCII kebab-case, 40자 이내 (예: fix-cache-invalidation). 생략하면 서버가 건드린 첫 파일 이름으로 짓고 응답 received 로 알린다" },
                    "title": { "type": "string", "description": "**`영역: 무엇을 했다`** 한 문장, 영역 포함 **40자 안** (예: `터미널: Claude 상태를 안다`, `CI: 리눅스 스모크 창 이름 고침`). 줄표(— –)로 두 문장을 잇지 말 것 — 자세한 것은 본문에. 영역은 이 프로젝트가 이미 쓰는 말을 다시 쓴다. 규격에 안 맞으면 기록하지 않고 고칠 말을 돌려준다. 언어는 프로젝트 AGENTS.md 를 따른다" },
                    "area": { "type": "string", "description": "선택 — 제목 앞에 `영역: ` 을 쓰지 않았다면 여기에(1~12자). 둘 다 주면 같아야 한다. 영역은 태그로도 남는다" },
                    "body_markdown": { "type": "string", "description": "본문. 타입별 권장 헤더 — bug/error: 발생 원인·해결 방법, feature: 추가 기능·동작 흐름, refactor: 동기·변경 요약. 마지막에 검증 섹션 1~3줄 필수 — 확인 못 한 것은 문장 속에 숨기지 말고 그 안의 `미확인: <확인 못 한 것>` 줄로(영어 프로젝트는 `Unverified:`). **정확한 헤더 이름과 언어는 프로젝트 AGENTS.md 를 따른다** (영어 프로젝트는 Root cause / Fix / Verification). 시크릿 금지." },
                    "status": { "type": "string", "enum": ["planned", "in_progress", "done", "abandoned"], "description": "기본 done" },
                    "difficulty": { "type": "string", "enum": ["verylow", "low", "medium", "high", "superhigh"] },
                    "files_touched": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "path": { "type": "string" },
                                "op": { "type": "string", "enum": ["create", "update", "delete", "rename", "correct"] }
                            },
                            "required": ["path"]
                        }
                    },
                    "tags": { "type": "array", "items": { "type": "string" }, "description": "**이 프로젝트가 이미 쓰는 태그를 먼저 쓸 것** (journal_search 결과의 태그가 그 목록이다) — 매번 새 말을 지으면 태그 필터가 죽는다. 표기(대소문자·공백·밑줄)는 서버가 정규화하고, 기존 태그와 닮았으면 응답 `tag_hints` 로 알려주니 **다음 호출에 반영할 것**." },
                    "related": {
                        "type": "array",
                        "description": "이어지는 과거 일지 링크 (journal_search 결과의 path 를 그대로). kind 는 blocks|blocked_by|followup|duplicate|supersedes, 기본 followup. **과거 일지의 결정을 뒤집었으면 supersedes** — 서버가 그 옛 일지에 superseded_by 를 적어, 다음 검색이 옛 결정을 뒤로 보내고 「뒤집혔다」고 말한다",
                        "items": {
                            "type": "object",
                            "properties": {
                                "ref": { "type": "string", "description": ".oculpm/journal/ 기준 상대경로 (예: 20260522/Bugs/2050_bug_x.md). 앞의 `.oculpm/journal/` 은 붙여도 된다" },
                                "kind": { "type": "string", "enum": ["blocks", "blocked_by", "followup", "duplicate", "supersedes"] }
                            },
                            "required": ["ref"]
                        }
                    },
                    "session_id": { "type": "string", "description": "훅이 준 세션 id 가 있으면 그대로. 없으면 서버가 실행 중인 세션에 귀속시킨다" },
                    "agent_id": { "type": "string", "description": "호출한 에이전트 id (생략 시 이 세션을 띄운 에이전트)" },
                    "agent_version": { "type": "string", "description": "모델명 (예: Opus 4.8)" }
                },
                "required": ["type", "title", "body_markdown"]
            }
        },
        {
            "name": "journal_search",
            "description": "이 프로젝트의 과거 작업 일지를 검색한다. **작업을 시작하기 전에 부르라** — 같은 파일이나 같은 증상을 전에 건드린 기록이 있으면 그때의 원인·결정·실패한 접근을 그대로 물려받을 수 있고, 이미 해결된 문제를 다시 푸는 일을 막는다. 본문 전문이 아니라 압축된 히트 목록을 돌려주니, 읽을 것을 고른 뒤 journal_read 로 펼칠 것. 필터 중 file(이 경로를 건드린 일지)이 가장 정확하다. 결과의 files 칸은 그 일지가 건드린 파일 중 지금 남은 수다 — 0/N 이면 그 일지가 다룬 코드는 지금 없고, 그런 일지는 뒤에 실린다.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "query": { "type": "string", "description": "제목·태그·슬러그·경로·본문에서 찾을 문자열 (대소문자 무시, 부분 일치). 공백으로 나눈 토큰이 **전부** 걸린 일지만 남고, 제목>태그>슬러그>경로>본문 가중치에 최신성을 조금 더해 관련도순으로 싣는다 — 오래된 일지도 강하게 걸리면 위로 온다. 생략하면 필터에 맞는 것을 최신순으로." },
                    "file": { "type": "string", "description": "이 경로를 건드린 일지만 (frontmatter files_touched 부분 일치). 전체 경로도 파일명만도 된다 — 예: \"src/oculpm/watcher.rs\" 또는 \"watcher.rs\"" },
                    "types": { "type": "array", "items": { "type": "string", "enum": ["bug", "feature", "error", "refactor", "chore"] }, "description": "이 종류만. 생략 = 전부" },
                    "status": { "type": "array", "items": { "type": "string", "enum": ["planned", "in_progress", "done", "abandoned"] }, "description": "이 상태만. 생략 = 전부" },
                    "tags": { "type": "array", "items": { "type": "string" }, "description": "이 태그를 **전부** 가진 일지만 (AND)" },
                    "since": { "type": "string", "description": "YYYYMMDD — 이 workday 이후(포함)" },
                    "until": { "type": "string", "description": "YYYYMMDD — 이 workday 이전(포함)" },
                    "limit": { "type": "integer", "description": "히트 수 상한 (기본 20, 최대 50). 넘치면 total_matched 로 알려준다" }
                }
            },
            "annotations": { "readOnlyHint": true }
        },
        {
            "name": "journal_read",
            "description": "일지 1건의 본문 전체를 읽는다. journal_search 가 고른 path 를 그대로 넘길 것 — 목록을 훑을 때 쓰지 말고, 읽을 가치가 있다고 판단한 뒤에만 부른다.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "journal_search 응답의 path (예: \"20260821/Bugs/1842_bug_live-refresh.md\"). \".oculpm/\" 접두사가 붙어 있어도 된다" }
                },
                "required": ["path"]
            },
            "annotations": { "readOnlyHint": true }
        },
        plan_status_definition(),
        plan_update_definition(),
        {
            "name": "plan_create",
            "description": "새 플랜 파일(.oculpm/planner/<plan_id>.md)을 규격대로 생성한다. 사용자가 새 계획 수립을 승인/요청했고 기존 활성 플랜에 넣을 자리가 없을 때 호출. 제목이나 id 가 겹치는 **활성** 플랜이 이미 있으면 만들지 않고 그 후보(id·제목·hash)를 돌려준다 — 그 플랜에 plan_update 의 add 로 항목을 더하는 쪽을 먼저 검토할 것(같은 일을 다루는 플랜이 라운드마다 새로 생기면 미완이 흩어진다). 정말 별개 계획이면 allow_similar: true. frontmatter·phase 헤딩·항목 {#id}·plan-log 블록은 서버가 보장 — 파일을 직접 만들지 말 것. 응답의 hash 는 곧바로 이어지는 plan_update 의 base_hash 로 쓸 수 있다.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "plan_id": { "type": "string", "description": "영문 kebab-case ≤40자 — 파일명이자 frontmatter id" },
                    "title": { "type": "string", "description": "사람이 읽는 제목, 40자 안 (한국어 권장)" },
                    "description": { "type": "string", "description": "선택 — 제목 아래 소개 1~2문장" },
                    "done_when": { "type": "string", "description": "**완료 조건** 한 줄 — 무엇이 되면 이 플랜이 끝인가 (할 일 목록이 아니라 그 너머의 결과). 세션 시작 훅·이어하기·plan_status 가 항목과 함께 싣는다. 거의 필수 — 없으면 에이전트가 왜 하는지 모른 채 항목만 받는다" },
                    "check": { "type": "string", "description": "**확인 명령** 한 줄 — 완료 조건을 통과/실패로 판정하는 명령(`pnpm test && cargo test`, `curl -f localhost:3000/health` …). 훅이 완료 조건 다음에 싣고, 마지막 항목을 닫을 때 이 명령을 돌려 결과를 로그에 적도록 안내한다. 에이전트에게 통과/실패를 내는 것을 주면 「됐다」는 주장이 아니라 결과로 끝낸다" },
                    "phases": {
                        "type": "array",
                        "description": "1개 이상 — 각각 '## 제목 {#id}' 헤딩이 된다. phase 진척은 하위 항목 롤업으로 자동 계산",
                        "items": {
                            "type": "object",
                            "properties": {
                                "title": { "type": "string" },
                                "id": { "type": "string", "description": "kebab id (생략 시 p1, p2…)" },
                                "items": {
                                    "type": "array",
                                    "items": {
                                        "type": "object",
                                        "properties": {
                                            "text": { "type": "string", "description": "항목 한 줄, 40자 안 — 계획 화면 한 줄에 들어가게 (줄바꿈 금지 — 전부 [ ] 할일로 생성됨)" },
                                            "id": { "type": "string", "description": "안정적 kebab id (생략 시 텍스트에서 유도, 한글뿐이면 p<n>-<m>)" },
                                            "children": {
                                                "type": "array",
                                                "description": "선택 — 하위 작업 (최대 1단계 중첩). 부모 상태는 하위 롤업으로 자동 계산되므로 부모를 직접 갱신하지 말 것",
                                                "items": {
                                                    "type": "object",
                                                    "properties": {
                                                        "text": { "type": "string" },
                                                        "id": { "type": "string" }
                                                    },
                                                    "required": ["text"]
                                                }
                                            }
                                        },
                                        "required": ["text"]
                                    }
                                }
                            },
                            "required": ["title"]
                        }
                    },
                    "agent_id": { "type": "string", "description": "생략 시 이 세션을 띄운 에이전트 — frontmatter owner" },
                    "allow_similar": { "type": "boolean", "description": "기본 false — 제목/id 가 겹치는 활성 플랜이 있으면 거부하고 후보를 돌려준다. 그 플랜과 정말 별개일 때만 true" }
                },
                "required": ["plan_id", "title", "phases"]
            }
        },
        {
            "name": "project_init",
            "description": "이 프로젝트를 ocul-pm 추적 대상으로 초기화한다 (.oculpm/ 스캐폴드 + 에이전트 규칙 파일 생성). 반드시 사용자가 추적 시작을 명시적으로 요청하고 확인한 뒤에만 호출할 것 — 조용히/선제적으로 호출 금지. 이미 추적 중인 프로젝트에서는 아무것도 바꾸지 않는다.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "confirm": { "type": "boolean", "description": "사용자가 ocul-pm 추적 시작을 명시적으로 확인했으면 true. false/누락이면 도구가 거부한다 — 먼저 사용자에게 물어볼 것." }
                },
                "required": ["confirm"]
            }
        }
    ])
}

pub fn call_tool(root: &Path, name: &str, args: &Value) -> Result<Value, String> {
    // project_init 는 **유일하게** 비추적 프로젝트에서 동작하는 도구다 — A0b
    // 가드(아래)의 명시적 예외. 조용한 생성 금지 원칙은 유지된다: 사용자
    // 확인(confirm=true)을 요구하고, 심볼릭 링크 .oculpm 은 여기서도 거부하며,
    // 이미 추적 중이면 아무것도 바꾸지 않는다. 계약 문서(06-plugin-contract)의
    // 예외 조항과 함께 움직인다.
    if name == "project_init" {
        return project_init(root, args);
    }
    // A0b — 비추적 프로젝트 가드. user 스코프 플러그인 배포에서는 이 서버가
    // 모든 프로젝트에 노출되므로, `.oculpm/` 이 없는 곳에서는 어떤 도구도
    // 동작하지 않는다 — 특히 사용자 동의 없는 조용한 디렉터리 생성 금지.
    // symlink_metadata: 링크를 따라가지 않는다 — 악의적 저장소가 `.oculpm` 을
    // 외부 경로로 심볼릭 링크해 두면 가드를 통과한 쓰기가 프로젝트 밖으로
    // 탈출하므로, 실디렉터리만 인정한다.
    let oculpm_meta = std::fs::symlink_metadata(root.join(".oculpm"));
    let is_real_dir = oculpm_meta
        .as_ref()
        .map(|m| m.file_type().is_dir())
        .unwrap_or(false);
    if !is_real_dir {
        let is_symlink = oculpm_meta
            .map(|m| m.file_type().is_symlink())
            .unwrap_or(false);
        return Err(if is_symlink {
            format!(
                "{} 의 .oculpm 이 심볼릭 링크(symlink)입니다 — 안전을 위해 링크된 \
                 .oculpm 에는 기록하지 않습니다 (실제 디렉터리만 지원).",
                root.display()
            )
        } else {
            format!(
                "이 프로젝트는 ocul-pm 추적 대상이 아닙니다 — {} 에 .oculpm/ 이 없습니다. \
                 ocul-pm 앱에서 이 폴더를 프로젝트로 추가한 뒤 다시 시도하세요 \
                 (이 도구는 .oculpm/ 을 임의로 생성하지 않습니다).",
                root.display()
            )
        });
    }
    // `.oculpm` 이 실디렉터리여도 그 **안**의 링크(`journal → 밖`)가 같은 탈출을
    // 연다. 앱은 이 폴더에 링크를 만들지 않으므로 하나라도 있으면 저장소에 실려 온
    // 것이다. `index/` 는 이 서버가 만지지 않고 가장 크므로 안을 걷지 않는다.
    if let Some(link) = crate::oculpm::paths::first_symlink_under(&root.join(".oculpm"), &["index"])
    {
        return Err(format!(
            "{} 의 .oculpm/{} 이 심볼릭 링크(symlink)입니다 — 안전을 위해 링크가 있는 \
             .oculpm 에는 기록하지 않습니다. 링크를 지운 뒤 다시 시도하세요.",
            root.display(),
            link.display()
        ));
    }
    match name {
        "journal_write" => journal_write(root, args),
        "journal_search" => journal_search(root, args),
        "journal_read" => journal_read(root, args),
        "plan_status" => plan_status(root, args),
        "plan_update" => plan_update(root, args),
        "plan_create" => plan_create(root, args),
        other => Err(format!("unknown tool: {other}")),
    }
}

pub(super) fn arg_str<'a>(args: &'a Value, key: &str) -> Option<&'a str> {
    args.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
}

/// 문자열 배열 인수를 꺼낸다. 없거나 배열이 아니면 빈 벡터 — 호출자는
/// "비었으면 제약 없음" 으로 읽는다.
fn str_array<'a>(args: &'a Value, key: &str) -> Vec<&'a str> {
    args.get(key)
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

pub(super) fn load_config(root: &Path) -> OculpmConfig {
    OculpmConfig::load(&root.join(".oculpm").join("config.toml"))
        .unwrap_or_else(|_| OculpmConfig::default_for_new_project())
}

fn resolver_of(cfg: &OculpmConfig) -> WorkdayResolver {
    WorkdayResolver::new(&cfg.workday.timezone, &cfg.workday.day_starts_at)
        .unwrap_or_else(|_| WorkdayResolver::new("UTC", "00:00").expect("UTC resolver"))
}

// ─── journal_write ───────────────────────────────────────────────────────────

fn parse_entry_type(s: &str) -> Result<EntryType, String> {
    Ok(match s {
        "bug" => EntryType::Bug,
        "feature" => EntryType::Feature,
        "error" => EntryType::Error,
        "refactor" => EntryType::Refactor,
        "chore" => EntryType::Chore,
        other => {
            return Err(format!(
                "invalid type '{other}' (bug|feature|error|refactor|chore)"
            ))
        }
    })
}

fn parse_entry_status(s: &str) -> Result<EntryStatus, String> {
    Ok(match s {
        "planned" => EntryStatus::Planned,
        "in_progress" => EntryStatus::InProgress,
        "done" => EntryStatus::Done,
        "abandoned" => EntryStatus::Abandoned,
        other => return Err(format!("invalid status '{other}'")),
    })
}

/// `parse_entry_status` 의 역방향 — 응답에 실을 상태 토큰.
fn entry_status_token(s: EntryStatus) -> &'static str {
    match s {
        EntryStatus::Planned => "planned",
        EntryStatus::InProgress => "in_progress",
        EntryStatus::Done => "done",
        EntryStatus::Abandoned => "abandoned",
    }
}

/// slug 를 ASCII kebab 으로 강제 (journal_draft::sanitize_slug 와 동일 규칙을
/// 여기서 재사용하기엔 의존 방향이 어색해 로컬 구현 — 규칙은 스키마에 명시).
fn sanitize_slug(raw: &str) -> Result<String, String> {
    let mut out = String::new();
    let mut prev_dash = true;
    for ch in raw.trim().to_lowercase().chars() {
        let mapped = if ch.is_ascii_alphanumeric() {
            Some(ch)
        } else if ch == '-' || ch == '_' || ch.is_whitespace() {
            Some('-')
        } else {
            None
        };
        match mapped {
            Some('-') if prev_dash => {}
            Some('-') => {
                out.push('-');
                prev_dash = true;
            }
            Some(c) => {
                out.push(c);
                prev_dash = false;
            }
            None => {}
        }
        if out.len() >= 60 {
            break;
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        Err("slug must contain ASCII letters/digits (kebab-case)".into())
    } else {
        Ok(trimmed)
    }
}

/// slug 를 안 준 일지의 파일 이름 꼬리 — 건드린 첫 파일 이름, 없으면 제목의 ASCII 낱말, 그것도 없으면
/// `entry`. 파일 이름 앞에는 이미 `HHMM_type_` 이 붙으므로 겹쳐도 배타적 생성이 `-2` 를 단다.
fn derived_slug(files: &[crate::oculpm::spec::FileTouched], title: &str) -> String {
    let from_file = files.first().and_then(|f| {
        let stem = std::path::Path::new(&f.path).file_stem()?.to_str()?;
        sanitize_slug(stem).ok()
    });
    from_file
        .or_else(|| sanitize_slug(title).ok().filter(|s| s.len() >= 3))
        .map(|s| {
            s.chars()
                .take(40)
                .collect::<String>()
                .trim_end_matches('-')
                .to_string()
        })
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "entry".to_string())
}

/// `journal_write` 가 받아 주는 동의어 — 실측 실패 호출의 키가 전부 `body` 였다 (`args.rs`).
const JOURNAL_ALIASES: &[(&str, &str)] = &[
    ("body", "body_markdown"),
    ("content", "body_markdown"),
    ("markdown", "body_markdown"),
    ("entry_type", "type"),
    ("files", "files_touched"),
    ("model", "agent_version"),
];

fn journal_write(root: &Path, raw_args: &Value) -> Result<Value, String> {
    let en = self::args::project_en(root);
    let def = self::args::definition_of("journal_write");
    let norm = self::args::normalize(raw_args, JOURNAL_ALIASES, en);
    let args = &norm.args;
    let mut received = norm.received;
    let missing = self::args::missing(args, &["type", "title", "body_markdown"]);
    if !missing.is_empty() {
        return Err(self::args::missing_error(
            "journal_write",
            &missing,
            &def,
            en,
        ));
    }
    let entry_type = parse_entry_type(arg_str(args, "type").unwrap_or_default())?;
    let body = arg_str(args, "body_markdown").unwrap_or_default();
    let status = match arg_str(args, "status") {
        Some(s) => parse_entry_status(s)?,
        None => EntryStatus::Done,
    };
    let difficulty = arg_str(args, "difficulty").and_then(|s| match s {
        "verylow" => Some(Difficulty::Verylow),
        "low" => Some(Difficulty::Low),
        "medium" => Some(Difficulty::Medium),
        "high" => Some(Difficulty::High),
        "superhigh" => Some(Difficulty::Superhigh),
        _ => None,
    });

    let cfg = load_config(root);
    let checked = self::title::checked_title(root, args, cfg.agents.template_language == "en")?;
    let resolver = resolver_of(&cfg);
    let now = crate::clock::now();
    let workday = resolver.workday_of(now);
    let local = now.to_zoned(resolver.tz.clone());

    // files_touched(저장 모양 `/` 로 — #fs-files-touched-norm) + forbidden 검사 (manager 의 create 경로와 동일 계약).
    // 못 읽은 원소는 조용히 버리지 않고 warnings 로 알린다 (files_touched.rs).
    let mut warnings: Vec<String> = Vec::new();
    let mut files = self::files_touched::parse_files_touched(root, args, &mut warnings);
    let files_inferred = if files.is_empty() && args.get("files_touched").is_none() {
        files = self::files_touched::infer_from_git(root, &mut warnings);
        !files.is_empty()
    } else {
        false
    };
    if !cfg.git.forbid_journal_for_paths.is_empty() && !files.is_empty() {
        let matcher = build_forbidden_matcher(root, &cfg.git.forbid_journal_for_paths);
        let hits: Vec<String> = files
            .iter()
            .filter(|f| is_forbidden_path(&matcher, &f.path))
            .map(|f| f.path.clone())
            .collect();
        if !hits.is_empty() {
            return Err(format!(
                "files_touched contains forbidden paths (git.forbid_journal_for_paths): {}",
                hits.join(", ")
            ));
        }
    }
    // slug 는 파일 이름의 꼬리일 뿐이다 — 없거나 ASCII 가 없으면 거절하는 대신 짓고 알린다.
    let slug = match arg_str(args, "slug").map(sanitize_slug) {
        Some(Ok(s)) => s,
        given => {
            let made = derived_slug(&files, &checked.title);
            received.push(match (given.is_some(), en) {
                (true, true) => format!("`slug` had no ASCII letters — named the file `{made}`"),
                (true, false) => {
                    format!("`slug` 에 ASCII 글자가 없어 파일 이름을 `{made}` 로 지었어요")
                }
                (false, true) => format!("no `slug` — named the file `{made}`"),
                (false, false) => format!("`slug` 가 없어 파일 이름을 `{made}` 로 지었어요"),
            });
            made
        }
    };
    if let Some(w) = self::args::unknown_warning(
        &self::args::unknown_keys(args, &def, &["agent_session"]),
        en,
    ) {
        warnings.push(w);
    }

    // redact — MCP 로 들어온 본문에도 프로젝트 시크릿 패턴을 적용. 마스킹이
    // 일어났으면 응답에 알린다 — AGENTS.md 는 "감지 시 거부" 라 적혀 있었지만
    // 실제론 조용히 마스킹만 했고, 에이전트는 자기가 무엇을 흘렸는지 몰랐다.
    let patterns = compile_redact_patterns(&cfg.git.auto_redact_patterns);
    let (title, title_hits) = redact_text(&checked.title, &patterns);
    let (body, body_hits) = redact_text(body, &patterns);
    let redacted = title_hits.len() + body_hits.len();

    // 정규화(적용)와 유사 태그 힌트(제안만)는 `tags.rs` 가 소유한다
    // ({#tag-normalize}). 출처 표식도 거기서 붙는다.
    let (mut tags, tag_hints) = self::tags::normalize_and_hint(root, args);
    self::title::lead_with_area_tag(&mut tags, &checked.area);
    if files_inferred && !tags.iter().any(|t| t == "files-inferred") {
        tags.push("files-inferred".to_string());
    }

    // related — 인자 파싱도 자동 연결도 `related.rs` 가 소유한다. 자동 연결은
    // related 를 **안 준** bug/error 일지에만 붙고, 붙었으면 응답이 말한다
    // ({#related-auto}).
    let mut related = self::related::parse_related_arg(root, args, &mut warnings);
    let auto_related = self::related::auto_relate(root, entry_type, &files, &mut related);
    if redacted > 0 {
        warnings.push(format!(
            "시크릿 패턴 {redacted}건이 마스킹됐다 — 일지에 비밀을 적지 말 것 (git.auto_redact_patterns)"
        ));
    }

    let fm = JournalFrontmatter {
        schema_version: 1,
        entry_type,
        slug: slug.clone(),
        status,
        difficulty,
        created_at: crate::clock::zoned_rfc3339_secs(&local),
        updated_at: None,
        // Session id, best first: an explicit argument, then the watcher's own
        // live session read off `sessions.json`, then a synthetic fallback.
        //
        // The middle arm is the point (dogfooding 2026-08-20): a synthetic id
        // can never join against a real session, so entries stamped `mcp-…`
        // left `matched` / `jaccard_index` dead and made the honesty audit
        // report every changed file as unrecorded. We run out-of-process and
        // can't ask the SessionActor, but `sessions.json` is on disk — so read
        // it and attribute by write time. Empty (app not running / no activity
        // yet) falls through to the synthetic id as before.
        session_id: arg_str(args, "session_id")
            .map(str::to_string)
            .or_else(|| {
                let sessions = read_sessions_sync(root, &resolver, &workday);
                resolve_session_for_timestamp(&sessions, &crate::clock::zoned_rfc3339_secs(&local))
            })
            .unwrap_or_else(|| {
                crate::oculpm::session_id::SessionId::mcp(&workday, local.time()).into_string()
            }),
        agent: AgentRef {
            id: arg_str(args, "agent_id")
                .map(str::to_string)
                .unwrap_or_else(default_agent_id),
            version: arg_str(args, "agent_version").map(str::to_string),
            // 인자로 준 값이 이기고, 없으면 우리를 띄운 대화를 적는다. 에이전트에게
            // 물어보지 않는 이유는 자기 대화 id 를 모르기 때문이다 — 환경변수는 안다.
            session: arg_str(args, "agent_session")
                .map(str::to_string)
                .or_else(claude_session_id),
        },
        // 프로젝트의 AI 작성 언어 — 영문 프로젝트도 "ko" 로 색인되던 것을 바로잡는다.
        language: cfg.agents.template_language.clone(),
        verified_by_user: false,
        verified_hash: None,
        files_touched: files,
        related,
        tags,
    };

    // 첫 줄 체크박스 제목 (AGENTS.md §4) — 본문이 이미 체크박스로 시작하면 존중.
    let marker = if matches!(fm.status, EntryStatus::Done) {
        "[x]"
    } else {
        "[ ]"
    };
    let full_body = if body.trim_start().starts_with("[x]") || body.trim_start().starts_with("[ ]")
    {
        body.trim().to_string()
    } else {
        format!("{marker} {title}\n\n{}", body.trim())
    };

    // 깊이 — 바깥 심판. 검증 칸에 테스트·린트·빌드·실측의 흔적이 없으면 알린다
    // (`evidence.rs`: 실측 83% 는 있었다). 막지 않는다 — 못 돌린 사실도 기록이다.
    // 명령은 있는데 확인 못 한 것을 솔직히 적은 칸(`Gap::SelfReportedUnverified`)은 꾸짖지 않는다 —
    // 「증거가 없다」 고 하면 다음엔 그 줄을 지우는 쪽으로 배운다 (12-12 #no-command-wording).
    if matches!(
        entry_type,
        EntryType::Bug | EntryType::Feature | EntryType::Refactor
    ) && crate::oculpm::evidence::evidence_level(&full_body) < crate::oculpm::evidence::COMMAND
        && crate::oculpm::evidence::evidence_gap(&full_body)
            != Some(crate::oculpm::evidence::Gap::SelfReportedUnverified)
    {
        warnings.push(
            "검증 칸에 바깥 심판(테스트·린트·빌드·실측)의 증거가 없다 — 네 판단은 증거가 아니다. 돌린 명령과 결과를 적을 것, 못 돌렸으면 그렇게 적을 것".to_string(),
        );
    } else if crate::oculpm::evidence::command_without_result(&full_body) {
        // 명령 이름만 있는 칸 — 「돌렸다」는 주장이지 결과가 아니다 (2026-10-28).
        warnings.push(
            "검증 칸에 명령만 있고 결과가 없다 — 그 명령의 끝 줄(N passed · exit 0 · 실측 수치)을 함께 적을 것. 명령 이름은 증거가 아니다".to_string(),
        );
    }

    let dir = root
        .join(".oculpm")
        .join("journal")
        .join(&workday)
        .join(category_subdir(entry_type));
    std::fs::create_dir_all(&dir).map_err(|e| format!("mkdir failed: {e}"))?;
    let base = format!(
        "{:02}{:02}_{}_{}",
        local.hour(),
        local.minute(),
        entry_type_filename_token(entry_type),
        slug
    );
    let markdown = write_frontmatter_and_body(&fm, &full_body);
    // 배타적 생성 — 병렬 세션의 MCP 서버 둘이 같은 이름을 골라도 뒤가 앞을
    // 덮지 않는다 (`manager::create_journal_file` 주석).
    let (_, file_name) =
        create_journal_file(&dir, &base, markdown.as_bytes()).map_err(|e| e.to_string())?;

    let rel = format!(
        ".oculpm/journal/{workday}/{}/{file_name}",
        category_subdir(entry_type)
    );
    // A2 활성화 배선 — 앱 없이 플러그인만으로 기록이 시작된 저장소에도
    // `.oculpm/` 정체를 설명하는 README 가 생기게 한다 (있으면 불변, 실패 무해).
    crate::oculpm::readme::ensure_oculpm_readme(root);
    // 뒤집은 옛 일지에 표시를 남긴다 — `warnings` 를 응답에 싣기 전에.
    let superseded = self::related::mark_superseded(
        root,
        &format!("{workday}/{}/{file_name}", category_subdir(entry_type)),
        &fm.related,
        &mut warnings,
    );
    let mut out = json!({
        "path": rel,
        "slug": slug,
        "session_id": fm.session_id,
        "language": fm.language,
        "related": fm.related.len(),
        "auto_related": auto_related,
        "tag_hints": tag_hints,
        "redacted": redacted,
        "warnings": warnings,
    });
    if !received.is_empty() {
        out["received"] = json!(received);
    }
    if !superseded.is_empty() {
        out["superseded"] = json!(superseded);
    }
    Ok(out)
}

// ─── journal_search · journal_read → search.rs ──────────────────────────────

pub mod ask;
mod search;
pub(crate) use search::*;

// ─── journal_write 의 files_touched → files_touched.rs ───────────────────────

mod files_touched;

// ─── journal_write 의 related → related.rs ──────────────────────────────────

mod related;

// ─── journal_write 의 tags → tags.rs · 제목 규격 → title.rs ──────────────────

mod tags;
pub mod title;

// ─── plan_status · plan_update → plan_ops.rs ─────────────────────────────────

mod plan_ops;
pub(crate) use plan_ops::*;
mod plan_update;
pub(crate) use plan_update::*;

// ─── plan_create → plan_create.rs ───────────────────────────────────────────

mod plan_create;
pub(crate) use plan_create::*;

// ─── 인자 받기(동의어 · 빠진 것 전부 · 모르는 키) → args.rs ─────────────────

mod args;

// ─── `[~]` 잡기의 주인 · 나이 → claims.rs ───────────────────────────────────

mod claims;

// ─── project_init → project_init.rs ─────────────────────────────────────────

mod project_init;
use project_init::project_init;

#[cfg(test)]
mod tests;
