//! 대화 하나의 **사실** — 자동 영수증의 재료 (플랜 `read-the-trail-20261222` {#ledger-v2}).
//!
//! 일지는 에이전트가 적어야 생긴다. 여기 있는 것은 적지 않아도 남는다: 제목 · 바꾼 파일 · 확인 명령에서 돌아온
//! 것 · 커밋 · 모델. 명령 원장([`super::command_ledger`])의 파일에 함께 산다 — 대화 기록은 30일쯤 지나면 지워지지만
//! 원장은 남는다.
//!
//! 남기지 않는 것은 원장과 같다: 프롬프트 · 응답 · 명령의 출력. 제목은 Claude Code 가 지은 한 줄이고, 글은 전부
//! 프로젝트의 마스킹 패턴으로 가린 뒤에 자른다.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use regex::Regex;
use serde::{Deserialize, Serialize};

use super::transcript::{clip, Transcript};
use super::{actions, checks};
use crate::oculpm::redact;

/// 이 모양의 판 — 뽑는 법을 바꾸면 올린다. 앱이 옛 판의 사실을 대화 기록에서 다시 읽는다.
pub const FACTS_VERSION: u32 = 1;
const MAX_FILES: usize = 300;
const MAX_COMMITS: usize = 50;
const TITLE_CHARS: usize = 120;
const COMMAND_CHARS: usize = 200;
/// 계획의 확인 명령 — [`checks::KINDS`] 밖의 명령(`make verify` …)도 계획이 확인이라 적었으면 확인이다.
pub const PLAN_CHECK: &str = "check";

/// 확인 명령 하나의 마지막 실행.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
pub struct CheckRun {
    /// 이 실행이 마지막인 확인의 종류 (`test` · `types` · `lint` · `build` · `check`).
    pub kinds: Vec<String>,
    pub command: String,
    pub at: Option<String>,
    /// 돌아온 것 — `null` 이면 모른다(종료 코드가 가려졌거나 끝을 못 봤다).
    pub ok: Option<bool>,
}

/// 이 대화가 만든 커밋 하나.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
pub struct CommitRef {
    pub sha: String,
    pub subject: String,
}

/// 대화 기록 파일의 지문 — 같으면 다시 읽지 않는다.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Stamp {
    pub size: u64,
    pub mtime: i64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Facts {
    pub v: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    /// 대화 기록에 적힌 그대로 (`claude-opus-5-6`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    /// Claude Code 판.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub client: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub branch: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub started_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ended_at: Option<String>,
    /// 프로젝트 루트 기준, 정렬됨.
    pub files: Vec<String>,
    /// [`MAX_FILES`] 를 넘어 뺀 수.
    pub files_more: u32,
    pub checks: Vec<CheckRun>,
    pub commits: Vec<CommitRef>,
    pub prs: Vec<u32>,
    /// 결과가 큰 행동의 이름 (`git push --force` · `deploy` …).
    pub actions: Vec<String>,
    /// 앱이 읽은 대화 기록의 지문. 훅이 쓴 원장에는 없다 — 그때는 앱이 한 번 더 읽는다.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stamp: Option<Stamp>,
}

impl Facts {
    /// 대화 기록에서 읽은 것을 사실로. 커밋과 PR 은 git 에 물어야 이 저장소의 것인지 알므로 여기서는 비운다(앱이 채운다).
    pub fn of(root: &Path, read: &Transcript, patterns: &[Regex], plan_checks: &[String]) -> Self {
        let mask = |text: &str, max: usize| {
            let folded = text.split_whitespace().collect::<Vec<_>>().join(" ");
            clip(&redact::redact_text(&folded, patterns).0, max)
        };
        let real = real_root(root);
        let mut files: Vec<String> = read
            .changed_paths()
            .filter_map(|raw| in_project(root, raw).or_else(|| in_project(real.as_deref()?, raw)))
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        let files_more = files.len().saturating_sub(MAX_FILES) as u32;
        files.truncate(MAX_FILES);
        let done = read
            .commands
            .iter()
            .filter(|c| c.ok)
            .fold(0, |m, c| m | actions::kinds_of(&c.command));
        let trail = &read.trail;
        Self {
            v: FACTS_VERSION,
            title: trail.title.as_deref().map(|t| mask(t, TITLE_CHARS)),
            model: trail.model.clone(),
            client: trail.client.clone(),
            branch: trail.branch.clone(),
            started_at: trail.started_at.clone(),
            ended_at: trail.ended_at.clone(),
            files,
            files_more,
            checks: last_checks(read, plan_checks)
                .into_iter()
                .map(|c| CheckRun {
                    command: mask(&c.command, COMMAND_CHARS),
                    ..c
                })
                .collect(),
            commits: Vec::new(),
            prs: Vec::new(),
            actions: actions::names_of(done)
                .iter()
                .map(|s| s.to_string())
                .collect(),
            stamp: None,
        }
    }

    /// 프로젝트 기준 경로를 더한다 (정렬 · 중복 없음 · 상한).
    pub fn with_files(mut self, more: impl IntoIterator<Item = String>) -> Self {
        let mut files: BTreeSet<String> = std::mem::take(&mut self.files).into_iter().collect();
        files.extend(more.into_iter().filter(|f| !is_ours(f)));
        self.files_more += files.len().saturating_sub(MAX_FILES) as u32;
        self.files = files.into_iter().take(MAX_FILES).collect();
        self
    }

    /// 앞서 남긴 사실에 새로 읽은 것을 얹는다. 대화 기록이 잘리거나 정리돼도 이미 안 것은 잃지 않는다.
    pub fn merged_with(self, old: Option<&Facts>) -> Self {
        let Some(old) = old else { return self };
        let mut files: BTreeSet<String> = self.files.into_iter().collect();
        files.extend(old.files.iter().cloned());
        let over = files.len().saturating_sub(MAX_FILES) as u32;
        let mut commits = old.commits.clone();
        for c in self.commits {
            if !commits.iter().any(|o| o.sha == c.sha) {
                commits.push(c);
            }
        }
        let extra = commits.len().saturating_sub(MAX_COMMITS);
        commits.drain(..extra);
        let union = |mut a: Vec<String>, b: &[String]| {
            a.extend(
                b.iter()
                    .filter(|x| !a.contains(x))
                    .cloned()
                    .collect::<Vec<_>>(),
            );
            a
        };
        let mut prs = old.prs.clone();
        prs.extend(self.prs.iter().filter(|n| !old.prs.contains(n)));
        Self {
            v: self.v,
            title: self.title.or_else(|| old.title.clone()),
            model: self.model.or_else(|| old.model.clone()),
            client: self.client.or_else(|| old.client.clone()),
            branch: self.branch.or_else(|| old.branch.clone()),
            started_at: [self.started_at, old.started_at.clone()]
                .into_iter()
                .flatten()
                .min(),
            ended_at: [self.ended_at, old.ended_at.clone()]
                .into_iter()
                .flatten()
                .max(),
            files: files.into_iter().take(MAX_FILES).collect(),
            files_more: self.files_more.max(old.files_more).max(over),
            checks: if self.checks.is_empty() {
                old.checks.clone()
            } else {
                self.checks
            },
            commits,
            prs,
            actions: union(self.actions, &old.actions),
            stamp: self.stamp.or(old.stamp),
        }
    }

    /// 사람에게 세울 것이 있는가 — 읽기만 한 대화는 영수증이 없다.
    pub fn did_something(&self) -> bool {
        !self.files.is_empty() || !self.commits.is_empty() || !self.actions.is_empty()
    }
}

/// 종류마다 **마지막** 실행 하나. 한 실행이 여러 종류의 마지막이면 한 줄로 선다. 시각 순.
fn last_checks(read: &Transcript, plan_checks: &[String]) -> Vec<CheckRun> {
    let kinds = |command: &str, mut found: Vec<&'static str>| {
        let folded = command.split_whitespace().collect::<Vec<_>>().join(" ");
        if found.is_empty() && plan_checks.iter().any(|c| folded.contains(c.as_str())) {
            found.push(PLAN_CHECK);
        }
        found
    };
    let mut runs: Vec<(Option<&str>, &str, Vec<&'static str>, Option<bool>)> = read
        .commands
        .iter()
        .map(|c| {
            (
                c.at.as_deref(),
                c.command.as_str(),
                kinds(&c.command, c.checks.clone()),
                c.outcome,
            )
        })
        .chain(read.trail.unseen_ends.iter().map(|(at, command)| {
            (
                at.as_deref(),
                command.as_str(),
                checks::kinds_of(command),
                None,
            )
        }))
        .filter(|(_, _, kinds, _)| !kinds.is_empty())
        .collect();
    runs.sort_by_key(|(at, ..)| *at);
    let mut seen: Vec<&str> = Vec::new();
    let mut out: Vec<CheckRun> = Vec::new();
    for (at, command, kinds, ok) in runs.into_iter().rev() {
        let ran = kinds.len();
        let last: Vec<&str> = kinds.into_iter().filter(|k| !seen.contains(k)).collect();
        if last.is_empty() {
            continue;
        }
        seen.extend(&last);
        // 여럿을 묶어 돌려 실패했고 그중 몇은 뒤에 따로 돌았으면, 남은 것이 실패했던 것인지는 모른다.
        let ok = ok.filter(|passed| *passed || last.len() == ran);
        let shown = checks::segments_of(command);
        out.push(CheckRun {
            kinds: last.into_iter().map(str::to_string).collect(),
            command: if shown.is_empty() {
                command.to_string()
            } else {
                shown
            },
            at: at.map(str::to_string),
            ok,
        });
    }
    out.reverse();
    out
}

/// 날것 경로를 프로젝트 기준으로. 밖의 파일과 앱의 기록 폴더 · git 폴더는 뺀다. 이 저장소 안의 worktree
/// (`.claude/worktrees/<이름>/`)에서 고친 파일은 같은 파일로 센다.
pub fn in_project(root: &Path, raw: &str) -> Option<String> {
    let rel = Path::new(raw).strip_prefix(root).ok()?;
    let text = rel.to_str()?.replace('\\', "/");
    let text = match text.strip_prefix(".claude/worktrees/") {
        Some(inside) => inside.split_once('/')?.1.to_string(),
        None => text,
    };
    (!text.is_empty() && !is_ours(&text)).then_some(text)
}

/// 링크를 푼 진짜 경로 — 고른 경로와 같으면 `None`. 링크로 연 프로젝트의 대화 기록은 폴더 이름도 파일 경로도 이
/// 경로로 적힌다. Windows 의 `\\?\` 접두는 뗀다(기록에는 없다).
pub fn real_root(root: &Path) -> Option<PathBuf> {
    let real = std::fs::canonicalize(root).ok()?;
    let text = real.to_str()?;
    let real = PathBuf::from(text.strip_prefix(r"\\?\").unwrap_or(text));
    (real != root).then_some(real)
}

/// 앱의 기록 폴더와 git 폴더 — 「바꾼 파일」 로 세지 않는다.
fn is_ours(path: &str) -> bool {
    [".oculpm", ".git"]
        .iter()
        .any(|dir| path == *dir || path.strip_prefix(dir).is_some_and(|r| r.starts_with('/')))
}

#[cfg(test)]
#[path = "facts_tests.rs"]
mod tests;
