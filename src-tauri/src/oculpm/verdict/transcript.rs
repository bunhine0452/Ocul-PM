//! 대화 자신의 트랜스크립트에서 **이 대화가 고친 파일**을 읽는다
//! (플랜 `v3-release` {#gate-positive-attribution}).
//!
//! # 왜 필요한가
//!
//! 판정은 여태 "누가 고쳤나"를 mtime 으로만 물었다. mtime 은 "이 창 안에 변경이
//! 있었다"까지만 말하고 **누가** 는 말하지 못한다. 그래서 살아 있는 옆 대화가
//! 하나라도 있으면 판정은 [`Undecided::LivePeers`](super::Undecided::LivePeers)
//! 로 멈춘다 — 오탐을 피하려고 고른 미탐이다.
//!
//! 문제는 이 저장소(와 이 도구를 쓰는 사람들)의 주 사용 방식이 **병렬 세션**
//! 이라는 것이다. 옆 대화가 늘 하나쯤 살아 있으니 게이트가 사실상 꺼져 있었다.
//!
//! Stop 훅 payload 의 `transcript_path` 가 그 벽을 넘는 재료다. 그 파일에는
//! **그 대화 자신이 부른 도구 호출**이 들어 있다 — `Edit`/`Write` 가 어느 파일을
//! 건드렸는지 그 대화가 자기 입으로 적어 둔 것이다. mtime 과 달리 이건 추론이
//! 아니라 1차 출처다.
//!
//! # 이 모듈이 **일부러 놓치는** 것
//!
//! 게이트는 "일지를 안 썼다"고 사람을 나무라는 장치라, 틀리는 방향이 한쪽이어야
//! 한다. 여기서 나오는 목록은 언제나 **실제 편집의 부분집합**이다.
//!
//! - **`Bash` 로 고친 파일** — `sed`·리다이렉션·스크립트는 인자를 파싱해야
//!   알 수 있고, 그 파싱은 틀리는 순간 오탐이 된다. 통째로 놓친다.
//! - **결과가 오류인 호출** — 도구가 실패했으면 파일은 안 바뀌었다. 짝지어진
//!   `tool_result` 가 오류면 버린다.
//! - **결과가 아직 없는 호출** — 턴이 잘렸거나 트랜스크립트가 쓰이는 중이다.
//!   확인되지 않은 편집은 안 센다.
//! - **[`MAX_BYTES`] 를 넘는 뒷부분** — 아주 긴 대화의 꼬리는 안 읽는다. 앞에서
//!   부터 읽으므로 **먼저 한 편집**이 남는데, 기록되지 않은 채 오래된 편집이
//!   바로 그 대화가 붙잡혀야 할 이유라서 자르는 자리로 맞다.
//!
//! 넷 다 "덜 붙잡는" 쪽이다. 반대 방향의 실수(안 고친 파일을 고쳤다고 적기)는
//! 이 파서만으로는 일어나지 않는다 — 대화가 자기 도구 호출을 지어내지 않는 한.
//!
//! 셸 명령은 종료 상태와 함께 든다(12-12, 명령 원장 · 「일지에 안 적은 행동」 의 재료). 실패는
//! `Exit code N` 이 실린 오류만 — 막힘 · 끊김 · 백그라운드는 끝을 모르는 것이라 적지 않는다.

use std::collections::{BTreeSet, HashMap};
use std::io::{BufRead, BufReader};
use std::path::Path;

use serde_json::Value;

use super::actions;
use super::claims::{self, UnseenClaim};

/// 트랜스크립트에서 읽을 최대 바이트. 게이트는 **매 턴** 도는 자리라 상한이
/// 필요하다. 64 MiB 면 이 저장소에서 가장 긴 대화도 통째로 들어간다.
const MAX_BYTES: usize = 64 * 1024 * 1024;

/// 결과를 기다리는 도구 호출의 최대 수 — 병리적인 트랜스크립트에서 표가
/// 무한히 자라지 않게. 넘으면 그 뒤의 호출은 안 센다(미탐 방향).
const MAX_PENDING_CALLS: usize = 8192;

/// 들고 있는 셸 명령의 최대 수 — 넘으면 오래된 것부터 버린다(최근 일지 쪽이 원장에 남는다).
const MAX_COMMANDS: usize = 8192;
/// 셸 명령 글을 들고 있는 최대 글자 수 — 원장은 더 짧게(300자) 자르고, 행동 판정은 앞머리면 된다.
const MAX_COMMAND_CHARS: usize = 2000;

/// 결과를 본 셸 명령 하나. `id` 는 도구 호출 id(원장의 열쇠), `seq` 는 부른 차례(일지와 앞뒤를
/// 가른다), `at` 은 그 줄의 `timestamp`, `command` 는 [`MAX_COMMAND_CHARS`] 에서 자른 글(원장에 쓰기 전에
/// 가리고 더 자른다), `ok` 는 종료 코드 0 이었나.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RanCommand {
    pub id: String,
    pub seq: usize,
    pub at: Option<String>,
    pub command: String,
    pub ok: bool,
}

/// 이 대화가 성공시킨 `journal_write` 하나.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JournalWrite {
    pub id: String,
    pub seq: usize,
    pub at: Option<String>,
    /// 일지 폴더 기준 자리 — 도구 결과에서 못 읽었으면 `None`.
    pub path: Option<String>,
    pub title: String,
    /// 제목 · 본문이 말한 큰 행동 ([`actions`] 표의 비트).
    pub mentions: u32,
}

/// 파일 경로를 인자로 받는 편집 도구들. 여기 없는 도구(`Bash` 등)는 안 센다.
const EDIT_TOOLS: [&str; 4] = ["Edit", "Write", "MultiEdit", "NotebookEdit"];

/// 이 대화가 **성공시킨** `plan_update` 호출 하나 (oculpm MCP 도구).
///
/// 확인 게이트([`super::check`])의 재료다 — 이 대화가 어느 계획의 항목을 닫았고, 그 계획에
/// 판정(`판정 ✓|✗ …`)을 남긴 적이 있는가. 편집과 같은 규칙으로 덜 센다: 결과가 오류이거나
/// 아직 없는 호출은 안 센다.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlanUpdateCall {
    pub plan_id: String,
    /// `done` · `in_progress` … (도구 인자 그대로).
    pub status: String,
    pub note: Option<String>,
}

/// 트랜스크립트를 **한 번** 읽어 얻은 것 — 편집 대상과 `plan_update` 호출.
///
/// 게이트는 매 턴 도는 자리라 같은 파일을 두 번 읽지 않는다. 편집 경로는 날것(도구 인자
/// 그대로)으로 들고 있다가 git 최상위를 안 뒤에 맞춘다([`Self::edited_under`]).
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Transcript {
    /// 성공한 편집 도구 호출이 건드린 경로.
    edits: Vec<String>,
    /// 성공한 `plan_update` 호출 (일어난 순서).
    pub plan_updates: Vec<PlanUpdateCall>,
    /// 성공한 `journal_write` 가운데, 검증 칸에 적힌 명령을 **그때까지의** 셸 호출에서 못 찾은 것
    /// (증거 대조 — [`super::claims`]).
    pub unseen_claims: Vec<UnseenClaim>,
    /// 서브에이전트 · 워크플로를 불렀다 — 명령이 거기서 돌았을 수 있어 증거 대조가 침묵한다.
    pub used_subagent: bool,
    /// 결과를 본 셸 명령 (부른 차례대로, 최근 [`MAX_COMMANDS`] 개).
    pub commands: Vec<RanCommand>,
    /// 성공한 `journal_write` 전부 (부른 차례대로).
    pub journals: Vec<JournalWrite>,
}

impl Transcript {
    /// 이 대화가 편집 도구로 고친 파일이 하나라도 있는가 (어느 저장소든).
    pub fn has_edits(&self) -> bool {
        !self.edits.is_empty()
    }

    /// 파일을 못 열면 빈 것 — 판정은 "모름"으로 접힌다.
    pub fn read(transcript: &Path) -> Self {
        match std::fs::File::open(transcript) {
            Ok(file) => Self::scan(BufReader::new(file)),
            Err(_) => Self::default(),
        }
    }

    /// 이 대화가 고친 파일 — `top` 기준 상대경로.
    ///
    /// `top` 은 git 최상위다. 워킹트리 목록(`git status`)이 그 기준으로 오므로,
    /// 두 쪽이 **같은 어휘**를 써야 교집합이 성립한다. `top` 밖의 편집(다른 저장소·
    /// 임시 파일)은 어차피 이 프로젝트의 더티 목록에 없으므로 버린다.
    pub fn edited_under(&self, top: &Path) -> BTreeSet<String> {
        self.edits
            .iter()
            .filter_map(|raw| relative_to(top, Path::new(raw)))
            .collect()
    }

    /// 읽는 자리를 떼어낸다 — 테스트가 파일 없이 문자열로 물을 수 있게.
    pub(super) fn scan(reader: impl BufRead) -> Self {
        // 도구 호출 id → 그 호출이 한 일. 결과를 볼 때까지 여기 머문다.
        let mut pending: HashMap<String, Pending> = HashMap::new();
        let mut out = Self::default();
        let mut read = 0usize;
        // 이 대화가 지금까지 돌린 명령 묶음 (`claims::ran_mask` 의 비트).
        let mut ran = 0u32;
        // 도구 호출의 차례 — 셸 명령과 일지의 앞뒤를 가른다.
        let mut seq = 0usize;

        for line in reader.lines().map_while(Result::ok) {
            read += line.len() + 1;
            if read > MAX_BYTES {
                break;
            }
            // 도구 호출 · 결과가 없는 줄(긴 본문 · 생각 · 첨부)은 JSON 으로 뜯지 않는다 —
            // 긴 대화에서 바이트의 대부분이 이쪽이고, 게이트는 매 턴 이 파일을 읽는다.
            if !line.contains("tool_use") && !line.contains("tool_result") {
                continue;
            }
            let Ok(entry) = serde_json::from_str::<Value>(&line) else {
                continue;
            };
            let Some(blocks) = entry
                .get("message")
                .and_then(|m| m.get("content"))
                .and_then(Value::as_array)
            else {
                continue;
            };
            let at = entry
                .get("timestamp")
                .and_then(Value::as_str)
                .map(str::to_string);
            for block in blocks {
                match block.get("type").and_then(Value::as_str) {
                    Some("tool_use") => {
                        seq += 1;
                        // 셸 명령과 서브에이전트는 **부른 것**만으로 센다 — 결과를 기다리지 않는다.
                        // 증거 대조에서는 많이 셀수록 덜 붙잡는다.
                        let name = block.get("name").and_then(Value::as_str).unwrap_or("");
                        if SUBAGENT_TOOLS.contains(&name) {
                            out.used_subagent = true;
                        }
                        let shell = shell_command(block);
                        if let Some(command) = shell {
                            ran |= claims::ran_mask(command);
                        }
                        if pending.len() >= MAX_PENDING_CALLS {
                            continue;
                        }
                        let Some(id) = block.get("id").and_then(Value::as_str) else {
                            continue;
                        };
                        // 셸 명령은 종료 상태를 보려고 결과까지 기다린다 (백그라운드는 끝을 모른다).
                        let call = match shell {
                            Some(_) if in_background(block) => continue,
                            Some(command) => Call::Shell(clip(command, MAX_COMMAND_CHARS)),
                            None => match call_of(block, ran) {
                                Some(call) => call,
                                None => continue,
                            },
                        };
                        let at = at.clone();
                        pending.insert(id.to_string(), Pending { seq, at, call });
                    }
                    Some("tool_result") => {
                        let Some(id) = block.get("tool_use_id").and_then(Value::as_str) else {
                            continue;
                        };
                        let Some(Pending { seq, at, call }) = pending.remove(id) else {
                            continue;
                        };
                        let id = id.to_string();
                        match call {
                            // 셸 명령은 실패도 적는다 — 종료 상태가 원장의 재료다.
                            Call::Shell(command) => {
                                if let Some(ok) = shell_outcome(block) {
                                    out.push_command(RanCommand {
                                        id,
                                        seq,
                                        at,
                                        command,
                                        ok,
                                    });
                                }
                            }
                            // 오류로 끝난 호출은 아무것도 안 바꿨다. `is_error` 는 없을
                            // 수도 있고(성공), 구현에 따라 문자열로 오기도 한다.
                            _ if is_error(block) => {}
                            Call::Edit(path) => out.edits.push(path),
                            Call::PlanUpdate(update) => out.plan_updates.push(update),
                            Call::Journal {
                                claim,
                                title,
                                mentions,
                            } => {
                                let path = journal_path(block);
                                if let Some(mut claim) = claim {
                                    claim.journal = path.clone();
                                    out.unseen_claims.push(claim);
                                }
                                out.journals.push(JournalWrite {
                                    id,
                                    seq,
                                    at,
                                    path,
                                    title,
                                    mentions,
                                });
                            }
                        }
                    }
                    _ => {}
                }
            }
        }
        // `pending` 에 남은 것은 **결과를 못 본 호출**이다 — 안 센다.
        if out.commands.len() > MAX_COMMANDS {
            let extra = out.commands.len() - MAX_COMMANDS;
            out.commands.drain(..extra);
        }
        out
    }

    /// 셸 명령 하나를 더한다 — 상한의 두 배가 차면 오래된 절반을 한 번에 버린다.
    fn push_command(&mut self, command: RanCommand) {
        self.commands.push(command);
        if self.commands.len() >= 2 * MAX_COMMANDS {
            self.commands.drain(..MAX_COMMANDS);
        }
    }
}

/// 결과를 기다리는 도구 호출 — 부른 차례 · 시각과 함께.
struct Pending {
    seq: usize,
    at: Option<String>,
    call: Call,
}

/// 결과를 기다리는 도구 호출 — 우리가 세는 네 가지뿐이다.
enum Call {
    Edit(String),
    PlanUpdate(PlanUpdateCall),
    /// 성공한 `journal_write` — 검증 칸의 명령을 다 찾았으면 `claim` 이 없다.
    Journal {
        claim: Option<UnseenClaim>,
        title: String,
        mentions: u32,
    },
    /// 셸 명령 (글은 [`MAX_COMMAND_CHARS`] 에서 자른 것).
    Shell(String),
}

/// 글자 수로 자른다 (바이트가 아니라 — 한글 경계에서 끊기지 않게).
pub(super) fn clip(text: &str, max_chars: usize) -> String {
    match text.char_indices().nth(max_chars) {
        Some((at, _)) => text[..at].to_string(),
        None => text.to_string(),
    }
}

/// 백그라운드로 띄운 셸 명령인가 — 그 결과는 띄웠다는 사실이지 종료 상태가 아니다.
fn in_background(block: &Value) -> bool {
    block
        .get("input")
        .and_then(|i| i.get("run_in_background"))
        .and_then(Value::as_bool)
        .unwrap_or(false)
}

/// 셸 명령 결과의 종료 상태 — 오류가 아니면 성공, `Exit code N` 이 실린 오류면 실패.
/// 그 밖의 오류(권한으로 막힘 · 사람이 끊음 · 훅이 막음)는 돌았는지 모르니 `None`.
fn shell_outcome(result: &Value) -> Option<bool> {
    if !is_error(result) {
        return Some(true);
    }
    result_texts(result)
        .iter()
        .any(|t| t.contains("Exit code "))
        .then_some(false)
}

/// 도구 결과의 글 — 글 하나이거나 글 블록의 배열이다.
fn result_texts(result: &Value) -> Vec<&str> {
    match result.get("content") {
        Some(Value::String(s)) => vec![s.as_str()],
        Some(Value::Array(blocks)) => blocks
            .iter()
            .filter_map(|b| b.get("text").and_then(Value::as_str))
            .collect(),
        _ => Vec::new(),
    }
}

/// 다른 기록 파일에서 명령을 돌리는 도구 — 서브에이전트의 트랜스크립트는 이 파일이 아니다.
const SUBAGENT_TOOLS: [&str; 3] = ["Agent", "Task", "Workflow"];

/// 성공한 `journal_write` 결과에서 그 일지의 자리 — 일지 폴더 기준 (`20261205/Bugs/1000_bug_x.md`).
/// 결과는 글 하나이거나 글 블록의 배열이고, 그 글이 서버가 낸 JSON 이다. 못 읽으면 `None`.
fn journal_path(result: &Value) -> Option<String> {
    result_texts(result).into_iter().find_map(|text| {
        let v: Value = serde_json::from_str(text.trim()).ok()?;
        let path = v.get("path")?.as_str()?.replace('\\', "/");
        let rel = path.strip_prefix(".oculpm/journal/")?;
        let plain = !rel.is_empty()
            && rel.ends_with(".md")
            && rel
                .split('/')
                .all(|part| !part.is_empty() && part != "." && part != "..");
        plain.then(|| rel.to_string())
    })
}

/// 이 `tool_use` 가 셸 명령이면 그 명령 글. 도구 이름을 가리지 않고 `command` 글 인자를 본다 —
/// `Bash` · `PowerShell` · 셸을 내주는 MCP 도구까지 넓게 세는 쪽이 덜 붙잡는다.
fn shell_command(block: &Value) -> Option<&str> {
    block.get("input")?.get("command")?.as_str()
}

/// 이 대화가 고친 파일 — `top` 기준 상대경로 ([`Transcript::edited_under`]).
#[cfg(test)]
fn edited_paths(transcript: &Path, top: &Path) -> BTreeSet<String> {
    Transcript::read(transcript).edited_under(top)
}

/// 편집만 묻는 옛 모양 — 아래 테스트들이 쓴다.
#[cfg(test)]
fn scan(reader: impl BufRead, top: &Path) -> BTreeSet<String> {
    Transcript::scan(reader).edited_under(top)
}

/// 이 `tool_use` 블록이 우리가 세는 호출이면 그것 (편집 도구 · oculpm 의 `plan_update` ·
/// `journal_write` — 검증 칸의 명령을 `ran`(그때까지 돌린 묶음)에서 못 찾았으면 그 이의까지).
/// 셸 명령은 여기 오지 않는다 (`scan` 이 먼저 가른다).
fn call_of(block: &Value, ran: u32) -> Option<Call> {
    let name = block.get("name").and_then(Value::as_str)?;
    let input = block.get("input")?;
    if is_oculpm_tool(name, "journal_write") {
        let body = input.get("body_markdown").and_then(Value::as_str)?;
        let title = input
            .get("title")
            .and_then(Value::as_str)
            .unwrap_or("")
            .trim()
            .to_string();
        let commands = claims::unseen(body, ran);
        let claim = (!commands.is_empty()).then(|| UnseenClaim {
            title: title.clone(),
            commands,
            journal: None,
        });
        let mentions = actions::mentioned(&title, body);
        return Some(Call::Journal {
            claim,
            title,
            mentions,
        });
    }
    if EDIT_TOOLS.contains(&name) {
        let raw = ["file_path", "notebook_path"]
            .iter()
            .find_map(|key| input.get(key).and_then(Value::as_str))?;
        return Some(Call::Edit(raw.to_string()));
    }
    if is_oculpm_tool(name, "plan_update") {
        let text = |key: &str| {
            input
                .get(key)
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
        };
        // 판정은 `verdict` 인자로도 온다 (love-round-20261123) — 서버가 `판정 ✓|✗` 줄로 적으므로 같은
        // 모양으로 읽는다. 판정만 남긴 호출은 `status` 가 없다(빈 상태 = 닫지 않음).
        return Some(Call::PlanUpdate(PlanUpdateCall {
            plan_id: text("plan_id")?,
            status: text("status").unwrap_or_default(),
            note: verdict_note(input.get("verdict")).or_else(|| text("note")),
        }));
    }
    None
}

/// `plan_update` 의 `verdict` 인자를 판정 메모 모양(`판정 ✓|✗`)으로 — 객체 `{ok}` 또는 `✓ …` 글.
fn verdict_note(v: Option<&Value>) -> Option<String> {
    let ok = match v? {
        Value::Object(o) => ["ok", "passed", "pass", "success"]
            .iter()
            .find_map(|k| o.get(*k).and_then(Value::as_bool))?,
        Value::String(s) => {
            let s = s.trim();
            if crate::oculpm::planner::judge::parse_note(s).is_some() {
                return Some(s.to_string());
            }
            match s.chars().next()? {
                '✓' => true,
                '✗' => false,
                _ => return None,
            }
        }
        _ => return None,
    };
    Some(format!("판정 {}", if ok { '✓' } else { '✗' }))
}

/// oculpm MCP 의 그 도구인가 — 플러그인(`mcp__plugin_oculpm_oculpm__plan_update`)과
/// 직접 등록(`mcp__oculpm__plan_update`) 양쪽. 다른 서버의 같은 이름 도구는 세지 않는다.
fn is_oculpm_tool(name: &str, tool: &str) -> bool {
    name.strip_suffix(tool)
        .and_then(|rest| rest.strip_suffix("__"))
        .is_some_and(|server| server.starts_with("mcp__") && server.contains("oculpm"))
}

/// `top` 아래의 경로만 `top` 기준 상대경로로. 밖이면 `None`.
///
/// 심링크는 풀지 않는다. 풀어서 맞추는 쪽이 더 많이 붙잡겠지만, 게이트가 도는
/// 매 턴 `canonicalize` 를 부르면 없는 파일에서 실패하고 비용도 는다 — 못 맞추면
/// 그 파일만 빠지는 미탐이라 감수한다.
fn relative_to(top: &Path, path: &Path) -> Option<String> {
    let rel = path.strip_prefix(top).ok()?;
    let text = rel.to_str()?;
    (!text.is_empty()).then(|| text.replace('\\', "/"))
}

/// `is_error` 를 관용적으로 읽는다 — 없으면 성공, 불리언·문자열 양쪽 허용.
fn is_error(block: &Value) -> bool {
    match block.get("is_error") {
        Some(Value::Bool(b)) => *b,
        Some(Value::String(s)) => s.eq_ignore_ascii_case("true"),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TOP: &str = "/repo";

    fn scan_lines(lines: &[&str]) -> BTreeSet<String> {
        scan(lines.join("\n").as_bytes(), Path::new(TOP))
    }

    fn tool_use(id: &str, name: &str, path: &str) -> String {
        format!(
            r#"{{"type":"assistant","message":{{"content":[{{"type":"tool_use","id":"{id}","name":"{name}","input":{{"file_path":"{path}"}}}}]}}}}"#
        )
    }

    fn tool_result(id: &str, is_error: &str) -> String {
        format!(
            r#"{{"type":"user","message":{{"content":[{{"type":"tool_result","tool_use_id":"{id}","is_error":{is_error}}}]}}}}"#
        )
    }

    /// 골자 — 성공한 편집 하나가 `top` 기준 상대경로로 나온다.
    #[test]
    fn a_successful_edit_is_reported_relative_to_the_repo_top() {
        let got = scan_lines(&[
            &tool_use("t1", "Edit", "/repo/src/lib.rs"),
            &tool_result("t1", "false"),
        ]);
        assert_eq!(got, BTreeSet::from(["src/lib.rs".to_string()]));
    }

    /// **결과가 오류면 안 센다.** 실패한 편집은 파일을 안 바꿨는데, 그것으로
    /// 사람을 붙잡으면 게이트가 거짓말을 한다.
    #[test]
    fn an_errored_edit_is_not_counted() {
        assert!(scan_lines(&[
            &tool_use("t1", "Edit", "/repo/src/lib.rs"),
            &tool_result("t1", "true"),
        ])
        .is_empty());
    }

    /// **결과를 못 본 호출도 안 센다** — 턴이 잘렸거나 아직 쓰이는 중이다.
    #[test]
    fn an_unfinished_call_is_not_counted() {
        assert!(scan_lines(&[&tool_use("t1", "Write", "/repo/a.rs")]).is_empty());
    }

    /// `Bash` 로 고친 것은 통째로 놓친다 — 인자 파싱은 틀리는 순간 오탐이다.
    #[test]
    fn a_bash_edit_is_deliberately_missed() {
        let line = r#"{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"sed -i s/a/b/ /repo/a.rs"}}]}}"#;
        assert!(scan_lines(&[line, &tool_result("t1", "false")]).is_empty());
    }

    /// 저장소 밖의 편집은 버린다 — 이 프로젝트의 더티 목록에 있을 수가 없다.
    #[test]
    fn an_edit_outside_the_repo_is_dropped() {
        assert!(scan_lines(&[
            &tool_use("t1", "Write", "/tmp/scratch.md"),
            &tool_result("t1", "false"),
        ])
        .is_empty());
    }

    /// 노트북은 `notebook_path` 로 온다.
    #[test]
    fn a_notebook_edit_is_read_from_its_own_key() {
        let use_line = r#"{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"NotebookEdit","input":{"notebook_path":"/repo/nb.ipynb"}}]}}"#;
        let got = scan(
            format!("{use_line}\n{}", tool_result("t1", "false")).as_bytes(),
            Path::new(TOP),
        );
        assert_eq!(got, BTreeSet::from(["nb.ipynb".to_string()]));
    }

    /// 깨진 줄 하나가 나머지를 막지 않는다 — 트랜스크립트는 우리 파일이 아니다.
    #[test]
    fn a_broken_line_does_not_stop_the_scan() {
        let got = scan_lines(&[
            "{ this is not json",
            &tool_use("t1", "Edit", "/repo/a.rs"),
            &tool_result("t1", "false"),
        ]);
        assert_eq!(got, BTreeSet::from(["a.rs".to_string()]));
    }

    /// `is_error` 가 문자열로 와도 오류는 오류다 (직렬화 구현에 안 기댄다).
    #[test]
    fn a_stringly_typed_error_flag_is_still_an_error() {
        assert!(scan_lines(&[
            &tool_use("t1", "Edit", "/repo/a.rs"),
            &tool_result("t1", "\"true\""),
        ])
        .is_empty());
    }

    /// 파일이 없으면 빈 집합 — 판정은 "모름"으로 접힌다.
    #[test]
    fn a_missing_transcript_yields_nothing() {
        assert!(edited_paths(Path::new("/nope/none.jsonl"), Path::new(TOP)).is_empty());
    }

    // ─── plan_update 호출 (확인 게이트의 재료) ──────────────────────────────

    const PLUGIN_TOOL: &str = "mcp__plugin_oculpm_oculpm__plan_update";

    fn plan_update(id: &str, tool: &str, plan: &str, status: &str, note: Option<&str>) -> String {
        let note = note
            .map(|n| format!(r#","note":"{n}""#))
            .unwrap_or_default();
        format!(
            r#"{{"type":"assistant","message":{{"content":[{{"type":"tool_use","id":"{id}","name":"{tool}","input":{{"plan_id":"{plan}","item_id":"a","status":"{status}"{note}}}}}]}}}}"#
        )
    }

    /// 성공한 `plan_update` 만, 일어난 순서로 — 플러그인 · 직접 등록 양쪽 이름.
    #[test]
    fn successful_plan_updates_are_collected_in_order() {
        let lines = [
            plan_update("p1", PLUGIN_TOOL, "round", "in_progress", None),
            tool_result("p1", "false"),
            plan_update(
                "p2",
                "mcp__oculpm__plan_update",
                "round",
                "done",
                Some("판정 ✓ 12 passed"),
            ),
            tool_result("p2", "false"),
        ];
        let got = Transcript::scan(lines.join("\n").as_bytes());
        assert_eq!(
            got.plan_updates,
            vec![
                PlanUpdateCall {
                    plan_id: "round".into(),
                    status: "in_progress".into(),
                    note: None,
                },
                PlanUpdateCall {
                    plan_id: "round".into(),
                    status: "done".into(),
                    note: Some("판정 ✓ 12 passed".into()),
                },
            ]
        );
        assert!(got.edited_under(Path::new(TOP)).is_empty());
    }

    /// 오류로 끝났거나 결과가 없는 호출, 다른 서버의 같은 이름 도구는 안 센다.
    #[test]
    fn failed_unfinished_and_foreign_plan_updates_are_not_counted() {
        let lines = [
            plan_update("p1", PLUGIN_TOOL, "round", "done", None),
            tool_result("p1", "true"),
            plan_update("p2", PLUGIN_TOOL, "round", "done", None),
            plan_update("p3", "mcp__linear__plan_update", "round", "done", None),
            tool_result("p3", "false"),
            plan_update("p4", "plan_update", "round", "done", None),
            tool_result("p4", "false"),
        ];
        assert!(Transcript::scan(lines.join("\n").as_bytes())
            .plan_updates
            .is_empty());
    }

    /// `verdict` 인자로 남긴 판정도 판정이다 — 상태 없이 판정만 준 호출까지 센다.
    #[test]
    fn a_verdict_argument_counts_as_a_verdict_note() {
        let verdict_only = r#"{"type":"assistant","message":{"content":[{"type":"tool_use","id":"v1","name":"mcp__plugin_oculpm_oculpm__plan_update","input":{"plan_id":"round","base_hash":"h","verdict":{"ok":false,"last_line":"2 failed"}}}]}}"#;
        let lines = [
            plan_update("p1", PLUGIN_TOOL, "round", "done", None),
            tool_result("p1", "false"),
            verdict_only.to_string(),
            tool_result("v1", "false"),
        ];
        let got = Transcript::scan(lines.join("\n").as_bytes());
        assert_eq!(got.plan_updates.len(), 2, "{:?}", got.plan_updates);
        assert_eq!(got.plan_updates[1].status, "");
        assert_eq!(got.plan_updates[1].note.as_deref(), Some("판정 ✗"));
        assert!(super::super::check::closed_without_verdict(&got.plan_updates).is_empty());
    }

    // ─── 증거 대조 (검증 칸의 명령 ↔ 이 대화의 셸 호출) ─────────────────────

    fn call(id: &str, name: &str, input: serde_json::Value) -> String {
        serde_json::json!({"type":"assistant","message":{"content":[
            {"type":"tool_use","id":id,"name":name,"input":input}
        ]}})
        .to_string()
    }

    fn journal(id: &str, title: &str, body: &str) -> String {
        call(
            id,
            "mcp__plugin_oculpm_oculpm__journal_write",
            serde_json::json!({"type":"bug","title":title,"body_markdown":body}),
        )
    }

    /// 적은 명령을 그 일지보다 **먼저** 돌렸으면 조용하고, 안 돌렸거나 뒤에 돌렸으면 그 일지가 남는다.
    #[test]
    fn a_journal_is_compared_with_the_shell_calls_before_it() {
        let body = "## 검증\n`cargo test` 12 passed · `pnpm lint` exit 0\n";
        let lines = [
            call(
                "b1",
                "Bash",
                serde_json::json!({"command":"cargo test --lib"}),
            ),
            journal("j1", "판정: 하나를 고친다", body),
            tool_result("j1", "false"),
            call("b2", "Bash", serde_json::json!({"command":"pnpm lint"})),
            journal("j2", "판정: 둘을 고친다", body),
            tool_result("j2", "false"),
        ];
        let got = Transcript::scan(lines.join("\n").as_bytes());
        assert_eq!(
            got.unseen_claims,
            [UnseenClaim {
                title: "판정: 하나를 고친다".into(),
                commands: vec!["pnpm lint"],
                journal: None,
            }]
        );
        assert!(!got.used_subagent);
    }

    /// 결과에 실린 일지 자리를 일지 폴더 기준으로 읽는다 — 글 하나든 글 블록이든, 밖을 가리키면 버린다.
    #[test]
    fn the_journal_path_is_read_from_the_tool_result() {
        let result = |content: serde_json::Value| {
            serde_json::json!({"type":"user","message":{"content":[
                {"type":"tool_result","tool_use_id":"j1","content":content}
            ]}})
            .to_string()
        };
        let read = |content: serde_json::Value| {
            let lines = [
                journal("j1", "판정: 고친다", "## 검증\ncargo test 통과\n"),
                result(content),
            ];
            Transcript::scan(lines.join("\n").as_bytes()).unseen_claims[0]
                .journal
                .clone()
        };
        let ok = r#"{"path":".oculpm/journal/20261205/Bugs/1000_bug_x.md","slug":"x"}"#;
        let want = Some("20261205/Bugs/1000_bug_x.md".to_string());
        assert_eq!(read(serde_json::json!(ok)), want);
        assert_eq!(read(serde_json::json!([{"type":"text","text":ok}])), want);
        assert_eq!(read(serde_json::json!("기록했습니다")), None);
        assert_eq!(
            read(serde_json::json!(
                r#"{"path":".oculpm/journal/../../etc/x.md"}"#
            )),
            None
        );
    }

    /// 실패한 `journal_write` 는 일지가 아니고, 서브에이전트를 부른 대화는 표시가 남는다.
    #[test]
    fn a_failed_journal_is_not_compared_and_a_subagent_is_noted() {
        let lines = [
            journal("j1", "판정: 고친다", "## 검증\ncargo test 통과\n"),
            tool_result("j1", "true"),
            call(
                "a1",
                "Agent",
                serde_json::json!({"prompt":"cargo test 를 돌려라"}),
            ),
        ];
        let got = Transcript::scan(lines.join("\n").as_bytes());
        assert!(got.unseen_claims.is_empty());
        assert!(got.used_subagent);
    }

    /// 도구 호출이 없는 긴 줄은 건너뛰어도 그 앞뒤의 호출은 그대로 읽힌다.
    #[test]
    fn lines_without_tool_blocks_are_skipped_without_losing_calls() {
        let prose = format!(
            r#"{{"type":"assistant","message":{{"content":[{{"type":"text","text":"{}"}}]}}}}"#,
            "가".repeat(5000)
        );
        let got = scan_lines(&[
            &prose,
            &tool_use("t1", "Edit", "/repo/a.rs"),
            &prose,
            &tool_result("t1", "false"),
        ]);
        assert_eq!(got, BTreeSet::from(["a.rs".to_string()]));
    }
}
