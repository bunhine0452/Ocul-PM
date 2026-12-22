//! 자동 영수증 — 일지가 없어도 「이 대화가 무엇을 했나」 가 선다
//! (플랜 `read-the-trail-20261222` {#backfill}).
//!
//! # 어디서 읽나
//!
//! Claude Code 는 대화마다 `~/.claude/projects/<프로젝트 경로>/<대화 id>.jsonl` 을 남긴다. 앱은 **이 프로젝트의**
//! 폴더만 읽어([`refresh`]) 사실([`super::verdict::facts`])을 명령 원장에 옮긴다. 플러그인 훅이 없어도, 앱을 나중에
//! 깔았어도 최근 것은 채워진다. Claude Code 가 30일쯤 뒤 기록을 지워도 옮긴 사실은 남는다.
//!
//! 읽기만 한다. 프롬프트 · 응답 · 명령의 출력은 옮기지 않는다. 네트워크 0.
//!
//! # 못 읽을 때
//!
//! 형식은 Claude Code 의 것이라 언제든 바뀔 수 있다. 가장 새 기록에서 아무것도 못 알아보면 [`TrailReading::Unreadable`]
//! 이라고 **말한다** — 빈 화면을 「한 일이 없다」 로 보이게 두지 않는다. 그동안 종료 훅은 예전처럼 일지를 부탁한다
//! (`verdict::VerdictInput::receipt`).

use std::collections::{BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use serde::Serialize;

use super::model_names::canonical_model;
use super::paths::WorkdayResolver;
use super::redact;
use super::spec::OculpmConfig;
use super::verdict::command_ledger::{self, Event, Ledger};
use super::verdict::facts::{real_root, CheckRun, CommitRef, Facts, Stamp, FACTS_VERSION};
use super::verdict::Transcript;
use crate::git::made_during;

/// 한 번에 옮기는 기록의 최대 수 (새것부터). 남은 것은 다음 번에 옮긴다.
const MAX_READ: usize = 60;
/// 이보다 작은 기록은 형식을 가늠하는 데 쓰지 않는다 — 막 시작한 대화일 수 있다.
const TELLING_BYTES: u64 = 20 * 1024;
const DAY_SECS: i64 = 24 * 3600;

/// 대화 하나의 영수증 — 화면에 넘기는 모양.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct ConversationReceipt {
    pub conversation: String,
    pub title: Option<String>,
    pub model: Option<String>,
    pub branch: Option<String>,
    pub started_at: Option<String>,
    pub ended_at: Option<String>,
    /// 이 영수증이 서는 날 — 대화가 끝난(마지막으로 무언가 한) 작업일.
    pub workday: Option<String>,
    pub files: Vec<String>,
    pub files_more: u32,
    pub checks: Vec<CheckRun>,
    pub commits: Vec<CommitRef>,
    pub prs: Vec<u32>,
    pub actions: Vec<String>,
    /// 이 대화가 쓴 일지 (일지 폴더 기준 경로).
    pub journals: Vec<String>,
}

/// 대화 기록을 읽을 수 있는가.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "snake_case")]
pub enum TrailReading {
    /// 이 프로젝트의 기록이 없다 — Claude Code 를 여기서 안 썼거나 지워졌다.
    None,
    Ok,
    /// 가장 새 기록에서 아무것도 못 알아봤다 — 형식이 바뀐 것이다.
    Unreadable,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct ConversationReceipts {
    /// 무언가를 한 대화만, 새것이 위.
    pub rows: Vec<ConversationReceipt>,
    pub reading: TrailReading,
    /// 가장 최근 대화의 모델 (표준형) — 읽기만 한 대화도 센다.
    pub latest_model: Option<String>,
}

/// 대화 기록을 옮기고 최근 `days` 일의 영수증을 낸다. 모든 실패는 「없다」 로 접힌다.
pub fn recent(root: &Path, home: Option<&Path>, days: u32, now: i64) -> ConversationReceipts {
    let reading = home
        .map(|h| refresh(root, &existing_dir(h, root), now))
        .unwrap_or(TrailReading::None);
    let resolver = resolver_for(root);
    let since = now - i64::from(days) * DAY_SECS;
    let mut rows: Vec<(i64, ConversationReceipt)> = Vec::new();
    let mut latest: Option<(i64, String)> = None;
    for ledger in command_ledger::all(root) {
        let Some(facts) = &ledger.facts else { continue };
        let Some(ended) = facts.ended_at.as_deref().and_then(epoch) else {
            continue;
        };
        if let Some(model) = &facts.model {
            if latest.as_ref().is_none_or(|(at, _)| ended > *at) {
                latest = Some((ended, model_name(model)));
            }
        }
        if ended < since || !facts.did_something() {
            continue;
        }
        rows.push((ended, receipt(&ledger, facts, resolver.as_ref())));
    }
    rows.sort_by_key(|(ended, _)| std::cmp::Reverse(*ended));
    ConversationReceipts {
        rows: rows.into_iter().map(|(_, r)| r).collect(),
        reading,
        latest_model: latest.map(|(_, m)| m),
    }
}

/// 그 작업일에 걸친 대화들이 바꾼 파일 — 「일지에 안 적힌 변경」 에서 뺀다. 앱이 이미 아는 파일이다.
pub fn files_on(root: &Path, workday: &str) -> BTreeSet<String> {
    let Some(resolver) = resolver_for(root) else {
        return BTreeSet::new();
    };
    let day = |at: &Option<String>| workday_of(&resolver, at.as_deref()?);
    command_ledger::all(root)
        .into_iter()
        .filter_map(|l| l.facts)
        .filter(|f| {
            let (from, to) = (day(&f.started_at), day(&f.ended_at));
            from.is_some_and(|d| d.as_str() <= workday) && to.is_some_and(|d| d.as_str() >= workday)
        })
        .flat_map(|f| f.files)
        .collect()
}

fn receipt(
    ledger: &Ledger,
    facts: &Facts,
    resolver: Option<&WorkdayResolver>,
) -> ConversationReceipt {
    let f = facts.clone();
    ConversationReceipt {
        conversation: ledger.conversation.clone(),
        workday: resolver
            .zip(f.ended_at.as_deref())
            .and_then(|(r, at)| workday_of(r, at)),
        title: f.title,
        model: f.model.as_deref().map(model_name),
        branch: f.branch,
        started_at: f.started_at,
        ended_at: f.ended_at,
        files: f.files,
        files_more: f.files_more,
        checks: f.checks,
        commits: f.commits,
        prs: f.prs,
        actions: f.actions,
        journals: ledger
            .events
            .iter()
            .filter_map(|e| match e {
                Event::Journal { path, .. } => Some(path.clone()),
                Event::Cmd { .. } => None,
            })
            .collect(),
    }
}

/// 이 프로젝트의 대화 기록 폴더 — Claude Code 는 작업 폴더 경로의 영숫자 아닌 글자를 전부 `-` 로 바꿔 쓴다.
pub fn transcripts_dir(claude_home: &Path, root: &Path) -> PathBuf {
    let slug: String = root
        .to_string_lossy()
        .encode_utf16()
        .map(|u| match u8::try_from(u) {
            Ok(b) if b.is_ascii_alphanumeric() => b as char,
            _ => '-',
        })
        .collect();
    claude_home.join("projects").join(slug)
}

/// 있는 쪽의 폴더 — Claude Code 는 링크를 푼 진짜 경로로 폴더를 짓는데, 앱은 사람이 고른 경로를 든다. 링크로 연
/// 프로젝트가 「기록 없음」 으로 조용히 비지 않게 둘 다 본다.
fn existing_dir(claude_home: &Path, root: &Path) -> PathBuf {
    let chosen = transcripts_dir(claude_home, root);
    if chosen.is_dir() {
        return chosen;
    }
    real_root(root)
        .map(|real| transcripts_dir(claude_home, &real))
        .filter(|dir| dir.is_dir())
        .unwrap_or(chosen)
}

/// 바뀐 기록만 다시 읽어 원장에 옮긴다. 한 번에 하나만 — 오늘 화면과 일지 화면이 함께 물어도 같은 기록을 두 번
/// 읽지 않는다(뒤에 온 쪽은 앞이 옮겨 둔 것을 본다).
fn refresh(root: &Path, dir: &Path, now: i64) -> TrailReading {
    static ONE: Mutex<()> = Mutex::new(());
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let Ok(rd) = std::fs::read_dir(dir) else {
        return TrailReading::None;
    };
    let mut files: Vec<(Stamp, PathBuf)> = rd
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "jsonl"))
        .filter_map(|p| Some((stamp_of(&p)?, p)))
        .collect();
    files.sort_by_key(|(s, _)| std::cmp::Reverse(s.mtime));
    let mut reading = TrailReading::None;
    let mut read = 0usize;
    for (stamp, path) in &files {
        let Some(conversation) = path.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        let done = command_ledger::load(root, conversation)
            .and_then(|l| l.facts)
            .is_some_and(|f| f.v == FACTS_VERSION && f.stamp == Some(*stamp));
        let understood = match (done, blank_cache(path, stamp)) {
            (true, _) => true,
            (false, Some(understood)) => understood,
            (false, None) if read >= MAX_READ => break,
            (false, None) => {
                read += 1;
                carry(root, conversation, path, *stamp)
            }
        };
        // 가늠은 가장 새 기록 하나로 한다 — 형식은 어느 날부터 바뀌고, 옛 기록은 여전히 읽힌다.
        if reading == TrailReading::None
            && stamp.size >= TELLING_BYTES
            && stamp.mtime <= now + DAY_SECS
        {
            reading = if understood {
                TrailReading::Ok
            } else {
                TrailReading::Unreadable
            };
        }
    }
    reading
}

/// 기록 하나를 원장으로 옮긴다. 무엇이든 알아봤으면 `true`.
fn carry(root: &Path, conversation: &str, path: &Path, stamp: Stamp) -> bool {
    let read = Transcript::read_whole(path);
    if read.calls == 0 {
        // 도구를 한 번도 안 쓴 대화이거나 못 알아본 형식이다. 원장에 적을 사실이 없어 메모리에만 기억한다.
        let understood = read.trail.turns > 0;
        remember_blank(path, stamp, understood);
        return understood;
    }
    let windows: Vec<(i64, i64)> = read
        .trail
        .commit_windows
        .iter()
        .filter_map(|(from, to)| Some((epoch(from)?, epoch(to)?)))
        .collect();
    let patterns = redact::patterns_for_project(root);
    let made = made_during::commits_made_during(root, &windows);
    // 커밋이 바꾼 파일도 이 대화의 것이다 — 임시 worktree 에서만 고치고 여기서 합친 대화는 편집이 전부 프로젝트
    // 밖에 있다.
    let committed: Vec<String> = made.iter().flat_map(|c| c.files.clone()).collect();
    let commits = made
        .into_iter()
        .map(|c| CommitRef {
            sha: c.sha,
            subject: redact::redact_text(&c.subject, &patterns).0,
        })
        .collect();
    let prs = made_during::own_pull_requests(root, &read.trail.prs);
    command_ledger::record_with(root, conversation, &read, |facts| {
        Facts {
            commits,
            prs,
            stamp: Some(stamp),
            ..facts
        }
        .with_files(committed)
    });
    true
}

type Blanks = Mutex<HashMap<PathBuf, (Stamp, bool)>>;

fn blanks() -> &'static Blanks {
    static B: OnceLock<Blanks> = OnceLock::new();
    B.get_or_init(Default::default)
}

fn blank_cache(path: &Path, stamp: &Stamp) -> Option<bool> {
    let map = blanks().lock().ok()?;
    map.get(path).filter(|(s, _)| s == stamp).map(|(_, u)| *u)
}

fn remember_blank(path: &Path, stamp: Stamp, understood: bool) {
    if let Ok(mut map) = blanks().lock() {
        map.insert(path.to_path_buf(), (stamp, understood));
    }
}

fn stamp_of(path: &Path) -> Option<Stamp> {
    let meta = std::fs::symlink_metadata(path).ok()?;
    let mtime = meta
        .modified()
        .ok()?
        .duration_since(std::time::UNIX_EPOCH)
        .ok()?;
    meta.is_file().then_some(Stamp {
        size: meta.len(),
        mtime: mtime.as_secs() as i64,
    })
}

/// 표준형 이름 — 모르는 표기는 적힌 그대로.
fn model_name(raw: &str) -> String {
    canonical_model(raw).unwrap_or_else(|| raw.to_string())
}

fn epoch(at: &str) -> Option<i64> {
    crate::clock::parse_rfc3339(at).map(|t| t.as_second())
}

fn workday_of(resolver: &WorkdayResolver, at: &str) -> Option<String> {
    crate::clock::parse_rfc3339(at).map(|t| resolver.workday_of(t))
}

fn resolver_for(root: &Path) -> Option<WorkdayResolver> {
    let cfg = OculpmConfig::load(&root.join(".oculpm").join("config.toml"))
        .unwrap_or_else(|_| OculpmConfig::default_for_new_project());
    WorkdayResolver::new(&cfg.workday.timezone, &cfg.workday.day_starts_at).ok()
}

#[cfg(test)]
#[path = "receipts_tests.rs"]
mod tests;
