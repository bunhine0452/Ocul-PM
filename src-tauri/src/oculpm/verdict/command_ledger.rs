//! 명령 원장 — 대화마다 「그 대화에서 돌린 명령 · 종료 상태 · 시각」 만 남긴다
//! (플랜 `dev-bench-20261212` {#command-ledger}).
//!
//! # 왜
//!
//! 증거 대조([`super::claims`]) · 안 적은 행동([`super::actions`]) · 빨강 → 초록은 대화 기록(트랜스크립트)이
//! 1차 출처다. 그런데 Claude Code 는 30일쯤 지나면 그 기록을 지운다. 대화가 정리된 뒤에도 일지가 가리키는
//! 사실이 남게, 대조가 이미 트랜스크립트를 읽는 그 자리(Stop 훅의 `gate` · SessionEnd 의 `verdict`)에서
//! 명령만 떼어 `.oculpm/index/commands/<대화 id>.json` 에 남긴다. 앱 바이너리가 쓰고 앱이 읽는 자리다.
//!
//! # 남기는 것 · 남기지 않는 것 (12-05 「대화 전체를 저장하지 않는다」)
//!
//! v2 (12-22) 부터 그 대화의 사실([`super::facts`] — 제목 · 바꾼 파일 · 확인 결과 · 커밋 · 모델)도 여기 산다.
//!
//! 남기는 것: 셸 명령 글(프로젝트의 마스킹 패턴으로 시크릿을 가린 뒤 [`CMD_MAX_CHARS`] 자에서 자른 것) ·
//! 성공 여부 · 시각 · 도구 호출 id · 대화 id, 그리고 그 대화가 쓴 일지의 자리 · 시각(일지마다 명령의 창을
//! 가르는 표지). 남기지 않는 것: 프롬프트 · 명령의 출력 · 대화 본문 · 일지 본문.
//!
//! # 상한
//!
//! 파일 하나 [`FILE_MAX_BYTES`] — 넘으면 오래된 명령부터 뺀다. 폴더 [`MAX_FILES`] 개 — 새 대화의 파일을
//! 만들 때 넘으면 가장 오래 안 바뀐 파일부터 지운다.
//!
//! # 원장이 먼저
//!
//! 게이트는 트랜스크립트와 합치기 전에 원장을 읽는다. 원장에 있는데 지금 트랜스크립트에 없는 명령(앞선
//! 기록이 사라졌거나 잘렸다)도 이 대화가 돌린 것으로 증거 대조에 보탠다([`credit_prior`]) — 덜 붙잡는 방향이다.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use regex::Regex;
use serde::{Deserialize, Serialize};

use super::claims;
use super::facts::Facts;
use super::red_green;
use super::transcript::{clip, Transcript};
use crate::oculpm::redact;

/// 원장 폴더 (프로젝트 루트 기준). `.oculpm/index/` 는 앱이 관리하고 git 이 무시한다.
pub const LEDGER_DIR: &str = ".oculpm/index/commands";
/// 명령 글을 남기는 최대 글자 수.
pub const CMD_MAX_CHARS: usize = 300;
/// 파일 하나의 최대 바이트 — 넘으면 오래된 명령부터 뺀다.
const FILE_MAX_BYTES: usize = 64 * 1024;
/// 폴더의 최대 파일 수 (대화 수).
const MAX_FILES: usize = 500;
const VERSION: u32 = 2;

/// 원장의 한 칸 — 명령 하나 또는 일지 표지 하나. 차례는 시각 순(같으면 대화 기록의 차례).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "k", rename_all = "snake_case")]
pub enum Event {
    /// 셸 명령 하나 — 가리고 자른 글 · 종료 코드 0 이었나.
    Cmd {
        id: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        at: Option<String>,
        cmd: String,
        ok: bool,
    },
    /// 이 대화가 쓴 일지 하나 — 일지 폴더 기준 자리. 앞 표지와 이 표지 사이의 명령이 이 일지의 몫이다.
    Journal {
        id: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        at: Option<String>,
        path: String,
    },
}

impl Event {
    fn id(&self) -> &str {
        match self {
            Event::Cmd { id, .. } | Event::Journal { id, .. } => id.as_str(),
        }
    }

    fn at(&self) -> Option<&str> {
        match self {
            Event::Cmd { at, .. } | Event::Journal { at, .. } => at.as_deref(),
        }
    }
}

/// 대화 하나의 원장.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Ledger {
    #[serde(default)]
    pub v: u32,
    #[serde(default)]
    pub conversation: String,
    #[serde(default)]
    pub events: Vec<Event>,
    /// 이 대화의 사실 — 제목 · 바꾼 파일 · 확인 결과 · 커밋 ([`super::facts`]). v1 원장에는 없다.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub facts: Option<Facts>,
}

/// 파일 이름이 될 수 있는 대화 id — 훅이 거르는 글자(`A-Za-z0-9._-`)와 같고, 점으로 시작하지 않는다.
fn safe_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 128
        && !id.starts_with('.')
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

fn path_for(root: &Path, conversation: &str) -> Option<PathBuf> {
    safe_id(conversation).then(|| root.join(LEDGER_DIR).join(format!("{conversation}.json")))
}

/// 대화 하나의 원장. 없거나 못 읽으면 `None`.
pub fn load(root: &Path, conversation: &str) -> Option<Ledger> {
    let path = path_for(root, conversation)?;
    if path.is_symlink() {
        return None;
    }
    serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()
}

/// 이 프로젝트에 남은 원장 전부 (차례 없음). 폴더의 파일 수는 [`MAX_FILES`] 로 묶여 있다.
pub fn all(root: &Path) -> Vec<Ledger> {
    let dir = root.join(LEDGER_DIR);
    if dir.is_symlink() {
        return Vec::new();
    }
    let Ok(rd) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    rd.flatten()
        .filter_map(|e| load(root, e.path().file_stem()?.to_str()?))
        .collect()
}

/// 트랜스크립트에서 읽은 명령 · 일지를 원장에 합쳐 쓰고, 합친 원장을 돌려준다.
///
/// 원장에만 있는 칸(지금 트랜스크립트에 없는 앞선 기록)은 그대로 두고, 같은 도구 호출은 두 번 적지 않는다.
/// 바뀐 것이 없으면 쓰지 않는다. 대화 id 가 파일 이름이 될 수 없으면 `None` — 모든 실패는 무해하다.
///
/// 도구 호출을 하나도 못 알아본 기록(다른 에이전트의 형식 · 바뀐 형식)에서는 사실을 적지 않는다.
pub fn record(root: &Path, conversation: &str, read: &Transcript) -> Option<Ledger> {
    record_with(root, conversation, read, |facts| facts)
}

/// [`record`] 와 같되 사실을 쓰기 전에 `complete` 가 채운다 — 앱이 커밋의 제목과 기록의 지문을 얹는 자리.
pub fn record_with(
    root: &Path,
    conversation: &str,
    read: &Transcript,
    complete: impl FnOnce(Facts) -> Facts,
) -> Option<Ledger> {
    let path = path_for(root, conversation)?;
    let existing = load(root, conversation);
    let patterns = redact::patterns_for_project(root);
    let fresh = events_of(read, &patterns);
    let known = existing.as_ref().and_then(|l| l.facts.as_ref());
    let facts = if read.calls > 0 {
        let plan_checks = red_green::plan_checks(root);
        let facts = complete(Facts::of(root, read, &patterns, &plan_checks));
        Some(facts.merged_with(known))
    } else {
        known.cloned()
    };
    let mut events: Vec<Event> = {
        let fresh_ids: HashSet<&str> = fresh.iter().map(Event::id).collect();
        existing
            .iter()
            .flat_map(|l| l.events.iter())
            .filter(|e| !fresh_ids.contains(e.id()))
            .cloned()
            .collect()
    };
    events.extend(fresh);
    // 시각 순 — 원장에만 있는 앞선 기록이 앞에 선다. 같은 시각은 들어온 차례 그대로(안정 정렬).
    events.sort_by(|a, b| a.at().cmp(&b.at()));
    // 사실은 상한이 따로 있고(파일 · 커밋 수) 먼저 자리를 갖는다 — 명령이 남은 자리를 쓴다.
    let taken = facts
        .as_ref()
        .and_then(|f| serde_json::to_string(f).ok())
        .map_or(0, |s| s.len());
    fit(&mut events, FILE_MAX_BYTES.saturating_sub(taken));
    let ledger = Ledger {
        v: VERSION,
        conversation: conversation.to_string(),
        events,
        facts,
    };
    if existing.as_ref() != Some(&ledger) {
        write(root, &path, &ledger, existing.is_none());
    }
    Some(ledger)
}

/// 원장이 먼저 — 원장에 있는데 지금 트랜스크립트에 없는 명령도 이 대화가 돌린 것으로 증거 대조에 보탠다.
pub fn credit_prior(read: &mut Transcript, ledger: &Ledger) {
    let seen: HashSet<&str> = read.commands.iter().map(|c| c.id.as_str()).collect();
    let prior = ledger.events.iter().fold(0u32, |mask, e| match e {
        Event::Cmd { id, cmd, .. } if !seen.contains(id.as_str()) => mask | claims::ran_mask(cmd),
        _ => mask,
    });
    claims::credit_prior(&mut read.unseen_claims, prior);
}

/// 트랜스크립트의 명령 · 일지를 원장 칸으로 — 명령은 가린 뒤에 자른다(자른 자리가 시크릿을 반만 남기지 않게).
/// 자리를 모르는 일지는 표지가 될 수 없어 뺀다.
fn events_of(read: &Transcript, patterns: &[Regex]) -> Vec<Event> {
    let mut out: Vec<(usize, Event)> = read
        .commands
        .iter()
        .map(|c| {
            let (masked, _) = redact::redact_text(&c.command, patterns);
            let event = Event::Cmd {
                id: c.id.clone(),
                at: c.at.clone(),
                cmd: clip(&masked, CMD_MAX_CHARS),
                ok: c.ok,
            };
            (c.seq, event)
        })
        .collect();
    out.extend(read.journals.iter().filter_map(|j| {
        let event = Event::Journal {
            id: j.id.clone(),
            at: j.at.clone(),
            path: j.path.clone()?,
        };
        Some((j.seq, event))
    }));
    out.sort_by_key(|(seq, _)| *seq);
    out.into_iter().map(|(_, e)| e).collect()
}

/// 직렬화한 크기가 `cap` 안에 들게 오래된 명령부터 뺀다. 그래도 넘치면 일지 표지도 오래된 것부터.
fn fit(events: &mut Vec<Event>, cap: usize) {
    let sizes: Vec<usize> = events
        .iter()
        .map(|e| serde_json::to_string(e).map_or(0, |s| s.len() + 1))
        .collect();
    let mut total: usize = sizes.iter().sum();
    let mut keep = vec![true; events.len()];
    for commands_only in [true, false] {
        for (i, e) in events.iter().enumerate() {
            if total <= cap {
                break;
            }
            if keep[i] && (!commands_only || matches!(e, Event::Cmd { .. })) {
                keep[i] = false;
                total -= sizes[i];
            }
        }
    }
    let mut flags = keep.into_iter();
    events.retain(|_| flags.next().unwrap_or(true));
}

/// 원자적으로 쓴다. 링크를 따라 쓰지 않는다 — `.oculpm` 은 저장소에 실려 오고, 그 안의 링크는 쓰기를
/// 프로젝트 밖으로 돌린다. 새 대화의 파일이면 폴더를 상한 안으로 줄인다.
fn write(root: &Path, path: &Path, ledger: &Ledger, new_file: bool) {
    let Some(dir) = path.parent() else { return };
    let index = root.join(".oculpm").join("index");
    if index.is_symlink() || dir.is_symlink() || path.is_symlink() {
        return;
    }
    if std::fs::create_dir_all(dir).is_err() {
        return;
    }
    let Ok(bytes) = serde_json::to_vec(ledger) else {
        return;
    };
    if crate::oculpm::atomic_io::write_atomic(path, &bytes).is_err() {
        return;
    }
    if new_file {
        prune(dir, path, MAX_FILES);
    }
}

/// 폴더의 원장을 `max` 개 안으로 — 가장 오래 안 바뀐 것부터 지운다. 방금 쓴 파일은 남긴다.
fn prune(dir: &Path, keep: &Path, max: usize) {
    let Ok(rd) = std::fs::read_dir(dir) else {
        return;
    };
    let mut files: Vec<(std::time::SystemTime, PathBuf)> = rd
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "json") && p.as_path() != keep)
        .filter_map(|p| Some((std::fs::metadata(&p).ok()?.modified().ok()?, p)))
        .collect();
    if files.len() < max {
        return;
    }
    files.sort_by_key(|(t, _)| *t);
    let extra = files.len() + 1 - max;
    for (_, p) in files.into_iter().take(extra) {
        let _ = std::fs::remove_file(p);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn call(id: &str, name: &str, input: serde_json::Value) -> String {
        serde_json::json!({"type":"assistant","message":{"content":[
            {"type":"tool_use","id":id,"name":name,"input":input}
        ]}})
        .to_string()
    }

    fn result(id: &str, error: bool, content: &str) -> String {
        serde_json::json!({"type":"user","message":{"content":[
            {"type":"tool_result","tool_use_id":id,"is_error":error,"content":content}
        ]}})
        .to_string()
    }

    fn bash(id: &str, command: &str, ok: bool) -> [String; 2] {
        let out = if ok { "" } else { "Exit code 1" };
        [
            call(id, "Bash", serde_json::json!({ "command": command })),
            result(id, !ok, out),
        ]
    }

    fn journal(id: &str, body: &str) -> [String; 2] {
        [
            call(
                id,
                "mcp__plugin_oculpm_oculpm__journal_write",
                serde_json::json!({"type":"bug","title":"판정: 고친다","body_markdown":body}),
            ),
            result(
                id,
                false,
                &format!(r#"{{"path":".oculpm/journal/20261212/Bugs/{id}.md"}}"#),
            ),
        ]
    }

    fn scan(parts: &[[String; 2]]) -> Transcript {
        Transcript::scan(parts.concat().join("\n").as_bytes())
    }

    fn project() -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join(".oculpm")).unwrap();
        dir
    }

    fn commands(ledger: &Ledger) -> Vec<(&str, bool)> {
        ledger
            .events
            .iter()
            .filter_map(|e| match e {
                Event::Cmd { cmd, ok, .. } => Some((cmd.as_str(), *ok)),
                Event::Journal { .. } => None,
            })
            .collect()
    }

    /// 명령은 시크릿을 가리고 300자에서 잘려 종료 상태와 함께 남고, 일지는 표지로 남는다. 출력은 남지 않는다.
    #[test]
    fn commands_are_masked_clipped_and_kept_with_their_outcome() {
        let dir = project();
        let secret = format!("sk-{}", "x".repeat(24));
        let long = format!("echo {}", "가".repeat(400));
        let read = scan(&[
            bash(
                "b1",
                &format!("curl -H 'Authorization: Bearer {secret}' x"),
                true,
            ),
            bash("b2", "cargo test", false),
            bash("b3", &long, true),
            journal("j1", "## 검증\n`cargo test` 1 failed\n"),
        ]);
        let ledger = record(dir.path(), "c-1", &read).expect("ledger");
        let on_disk =
            std::fs::read_to_string(dir.path().join(LEDGER_DIR).join("c-1.json")).unwrap();
        assert!(!on_disk.contains(&secret), "{on_disk}");
        assert!(!on_disk.contains("Exit code"), "출력은 남기지 않는다");
        assert_eq!(load(dir.path(), "c-1"), Some(ledger.clone()));
        let got = commands(&ledger);
        assert!(got[0].0.contains("[REDACTED]") && got[0].1);
        assert_eq!(got[1], ("cargo test", false));
        assert_eq!(got[2].0.chars().count(), CMD_MAX_CHARS);
        assert!(matches!(
            ledger.events.last(),
            Some(Event::Journal { path, .. }) if path == "20261212/Bugs/j1.md"
        ));
    }

    /// 원장이 먼저 — 앞선 기록이 사라진 트랜스크립트로 다시 적어도 앞의 명령이 남고, 증거 대조가 그것을 돈 것으로 센다.
    #[test]
    fn the_ledger_keeps_what_the_transcript_lost_and_credits_it() {
        let dir = project();
        let first = scan(&[bash("b1", "cd src-tauri && cargo test --lib", true)]);
        record(dir.path(), "c-2", &first).expect("ledger");

        let mut later = scan(&[
            [
                call("e1", "Edit", serde_json::json!({"file_path":"/repo/a.rs"})),
                result("e1", false, ""),
            ],
            bash("b2", "pnpm lint", true),
            journal(
                "j1",
                "## 검증\n`cargo test` 12 passed · `pnpm lint` exit 0\n",
            ),
        ]);
        assert_eq!(
            later.unseen_claims.len(),
            1,
            "트랜스크립트만 보면 cargo test 가 없다"
        );
        let ledger = record(dir.path(), "c-2", &later).expect("ledger");
        assert_eq!(
            commands(&ledger),
            [
                ("cd src-tauri && cargo test --lib", true),
                ("pnpm lint", true)
            ]
        );
        credit_prior(&mut later, &ledger);
        assert!(later.unseen_claims.is_empty(), "{:?}", later.unseen_claims);

        // 같은 트랜스크립트로 또 적어도 같은 칸이 두 번 서지 않는다.
        let again = record(dir.path(), "c-2", &later).expect("ledger");
        assert_eq!(again, ledger);
    }

    /// 크기 상한 — 오래된 명령부터 빠지고 일지 표지는 남는다. 파일 이름이 될 수 없는 대화 id 는 적지 않는다.
    #[test]
    fn the_file_stays_under_its_cap_and_odd_ids_are_refused() {
        let dir = project();
        let mut parts: Vec<[String; 2]> = (0..400)
            .map(|i| {
                bash(
                    &format!("b{i}"),
                    &format!("echo {i} {}", "x".repeat(280)),
                    true,
                )
            })
            .collect();
        parts.push(journal("j1", "## 검증\n봤다\n"));
        let ledger = record(dir.path(), "c-3", &scan(&parts)).expect("ledger");
        let size = std::fs::metadata(dir.path().join(LEDGER_DIR).join("c-3.json"))
            .unwrap()
            .len();
        assert!(size as usize <= FILE_MAX_BYTES + 64, "{size}");
        let kept = commands(&ledger);
        assert!(kept.len() < 400 && kept.last().unwrap().0.starts_with("echo 399 "));
        assert!(matches!(ledger.events.last(), Some(Event::Journal { .. })));

        for odd in ["", "../c", ".hidden", "a/b"] {
            assert_eq!(record(dir.path(), odd, &scan(&parts)), None, "{odd:?}");
        }
    }

    /// 폴더 상한 — 가장 오래 안 바뀐 원장부터 지우고, 방금 쓴 파일은 남긴다.
    #[test]
    fn the_folder_is_pruned_oldest_first() {
        let dir = tempfile::tempdir().unwrap();
        let old = std::time::SystemTime::now() - std::time::Duration::from_secs(3600);
        for (i, name) in ["a.json", "b.json", "c.json", "d.json"].iter().enumerate() {
            let p = dir.path().join(name);
            std::fs::write(&p, "{}").unwrap();
            let f = std::fs::OpenOptions::new().append(true).open(&p).unwrap();
            f.set_modified(old + std::time::Duration::from_secs(i as u64))
                .unwrap();
        }
        prune(dir.path(), &dir.path().join("a.json"), 3);
        let mut left: Vec<String> = std::fs::read_dir(dir.path())
            .unwrap()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        left.sort();
        assert_eq!(left, ["a.json", "c.json", "d.json"]);
    }
}
