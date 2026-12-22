//! 대화 기록의 **도구 호출 밖** 사실 — 제목 · 모델 · 가지 · 시각 · 커밋 · 셸이 바꾼 파일
//! (플랜 `read-the-trail-20261222` {#ledger-v2}).
//!
//! [`super::transcript`] 가 한 번 훑는 그 자리에서 함께 모은다. 여기 있는 것은 전부 Claude Code 가 이미 적어 둔
//! 칸이다: `ai-title` · `message.model` · `version` · `gitBranch` · `timestamp` · `toolUseResult.gitOperation` ·
//! `toolUseResult.bashEditDiff`. 어느 칸이 없어져도 그 사실만 비고 나머지는 선다.

use std::sync::OnceLock;

use regex::Regex;
use serde_json::Value;

use super::actions::{GIT, HEAD};

/// 제목 줄을 뜯어 볼 최대 길이 — 제목 줄은 짧다. 긴 줄에 우연히 든 낱말은 보지 않는다.
const TITLE_LINE_MAX: usize = 4096;

/// 대화 하나에서 모은 사실 (날것 — 경로는 절대 경로, 글은 가리기 전).
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Trail {
    pub title: Option<String>,
    /// 사람이 붙인 제목이면 자동 제목이 덮지 않는다.
    titled_by_hand: bool,
    pub model: Option<String>,
    pub client: Option<String>,
    pub branch: Option<String>,
    pub started_at: Option<String>,
    pub ended_at: Option<String>,
    /// 셸 명령이 바꿨다고 기록이 말하는 파일.
    pub shell_files: Vec<String>,
    /// `git commit` 이 돈 동안 (부른 시각, 끝난 시각) — git 이력과 맞춘다. 기록의 해시 칸은 스무 번에 한 번만
    /// 차 있고 rebase 뒤에는 틀려서 쓰지 않는다.
    pub commit_windows: Vec<(String, String)>,
    /// 이 대화가 연 PR (번호, 주소) — 다른 저장소에 연 것도 섞여 있다.
    pub prs: Vec<(u32, String)>,
    /// 끝을 못 본 확인 명령 (백그라운드 · 끊김) — (부른 시각, 명령). 앞선 결과를 마지막 결과로 읽지 않게 한다.
    pub unseen_ends: Vec<(Option<String>, String)>,
    /// 에이전트가 말한 줄 수 — 0 이면 이 파일의 형식을 못 알아본 것이다.
    pub turns: usize,
}

impl Trail {
    /// 도구 호출이 없는 줄 — 제목과 말한 줄 수만 본다. 매 줄 도는 자리라 뜯지 않고 낱말로 먼저 거른다.
    pub(super) fn glance(&mut self, line: &str) {
        if line.contains(r#""type":"assistant""#) {
            self.turns += 1;
            return;
        }
        if line.len() > TITLE_LINE_MAX || !line.contains("-title\"") {
            return;
        }
        let Ok(entry) = serde_json::from_str::<Value>(line) else {
            return;
        };
        let text = |key: &str| {
            entry
                .get(key)
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
        };
        match entry.get("type").and_then(Value::as_str) {
            Some("custom-title") => {
                if let Some(title) = text("customTitle") {
                    self.title = Some(title);
                    self.titled_by_hand = true;
                }
            }
            Some("ai-title") if !self.titled_by_hand => {
                self.title = text("aiTitle").or(self.title.take());
            }
            _ => {}
        }
    }

    /// 도구 호출이나 결과가 든 줄 — 겉의 칸들.
    pub(super) fn entry(&mut self, entry: &Value) {
        let kind = entry.get("type").and_then(Value::as_str);
        if !matches!(kind, Some("assistant" | "user")) {
            return;
        }
        let text = |v: Option<&Value>| {
            v.and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
        };
        if let Some(at) = text(entry.get("timestamp")) {
            if self.started_at.as_ref().is_none_or(|s| at < *s) {
                self.started_at = Some(at.clone());
            }
            if self.ended_at.as_ref().is_none_or(|s| at > *s) {
                self.ended_at = Some(at);
            }
        }
        self.client = text(entry.get("version")).or(self.client.take());
        self.branch = text(entry.get("gitBranch"))
            .filter(|b| b != "HEAD")
            .or(self.branch.take());
        if kind == Some("assistant") {
            self.turns += 1;
            // `<synthetic>` 은 하네스가 끼운 줄이다.
            self.model = text(entry.get("message").and_then(|m| m.get("model")))
                .filter(|m| !m.starts_with('<'))
                .or(self.model.take());
        }
    }

    /// 성공한 셸 명령 하나의 결과 칸 — 바꾼 파일 · 커밋 · PR.
    pub(super) fn shell(&mut self, command: &str, called_at: Option<&str>, entry: &Value) {
        let Some(result) = entry.get("toolUseResult") else {
            return;
        };
        if !moves_the_tree(command) {
            let changed = result
                .get("bashEditDiff")
                .and_then(|d| d.get("changedFiles"))
                .and_then(Value::as_array);
            self.shell_files.extend(
                changed
                    .into_iter()
                    .flatten()
                    .filter_map(Value::as_str)
                    .map(str::to_string),
            );
        }
        let ended_at = entry.get("timestamp").and_then(Value::as_str);
        if let (Some(from), Some(to), true) = (called_at, ended_at, commits(command)) {
            self.commit_windows.push((from.to_string(), to.to_string()));
        }
        let pr = result
            .get("gitOperation")
            .and_then(|o| o.get("pr"))
            .filter(|p| p.get("action").and_then(Value::as_str) == Some("created"))
            .and_then(|p| Some((p.get("number")?.as_u64()?, p.get("url")?.as_str()?)))
            .and_then(|(n, url)| Some((u32::try_from(n).ok()?, url.to_string())));
        self.prs.extend(pr.filter(|p| !self.prs.contains(p)));
    }

    /// 서브에이전트의 기록을 합친다 — 바꾼 것과 시각만. 제목 · 모델은 본 대화의 것이다.
    pub(super) fn absorb(&mut self, sub: Self) {
        self.shell_files.extend(sub.shell_files);
        self.commit_windows.extend(sub.commit_windows);
        self.prs.extend(sub.prs);
        self.unseen_ends.extend(sub.unseen_ends);
        self.ended_at = self.ended_at.take().max(sub.ended_at);
    }
}

/// 작업 트리를 통째로 옮기는 git 명령인가 — 그때 바뀐 파일은 이 대화가 고친 것이 아니라 이력에서 온 것이다.
fn moves_the_tree(command: &str) -> bool {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| {
        Regex::new(&format!(
            r"{HEAD}{GIT}(?:checkout|switch|pull|merge|rebase|reset|stash|cherry-pick|revert|restore|am|apply|worktree|clone)\b"
        ))
        .expect("regex")
    })
    .is_match(command)
}

fn commits(command: &str) -> bool {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(&format!(r"{HEAD}{GIT}(?:commit|cherry-pick)\b")).expect("regex"))
        .is_match(command)
}
