//! 어느 동안에 만들어진 커밋 — 대화 기록의 `git commit` 이 돈 시각과 git 이력을 맞춘다
//! (플랜 `read-the-trail-20261222` {#ledger-v2}).
//!
//! 대화 기록은 커밋의 해시를 거의 적지 않는다(`-q` 로 조용히 했거나 여러 명령을 이어 붙였으면 없다 — 12-22 실측
//! 207건 중 10건). 명령이 돈 시각은 늘 있으므로 그 사이에 생긴 커밋을 이력에서 찾는다. rebase 로 해시가 바뀌어도
//! **작성 시각**은 그대로라 작성 · 커밋 시각 어느 쪽이든 맞으면 그 커밋이다.
//!
//! git 은 읽기만 · 네트워크 0.

use std::path::Path;

use super::repo::run_git;

/// 이력에서 훑는 커밋의 최대 수.
const SCAN: &str = "3000";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MadeCommit {
    pub sha: String,
    pub subject: String,
    /// 이 커밋이 바꾼 파일 — 프로젝트 루트 기준, 프로젝트 밖의 것은 없다.
    pub files: Vec<String>,
}

/// 오래된 것부터. `windows` 는 `(시작, 끝)` epoch 초, 양 끝을 1초씩 넓혀 본다.
pub fn commits_made_during(root: &Path, windows: &[(i64, i64)]) -> Vec<MadeCommit> {
    let Some(oldest) = windows.iter().map(|(from, _)| *from).min() else {
        return Vec::new();
    };
    // `--all` 은 stash 까지 싣는다 — 가지 · 리모트 가지 · 태그와 지금 자리만 본다. `--relative` 는 프로젝트가
    // 저장소의 하위 폴더일 때 경로를 프로젝트 기준으로 맞춘다.
    let Ok(out) = run_git(
        root,
        &[
            "log",
            "--branches",
            "--remotes",
            "--tags",
            "HEAD",
            "--no-show-signature",
            "-n",
            SCAN,
            &format!("--since=@{}", oldest - 1),
            "--name-only",
            "--no-renames",
            "--relative",
            "-z",
            "--format=%x1e%h%x1f%at%x1f%ct%x1f%s%x1f",
        ],
    ) else {
        return Vec::new();
    };
    let within = |t: i64| {
        windows
            .iter()
            .any(|(from, to)| from - 1 <= t && t <= to + 1)
    };
    let mut found: Vec<(i64, MadeCommit)> = Vec::new();
    for record in out.split('\u{1e}').skip(1) {
        let parts: Vec<&str> = record.splitn(5, '\u{1f}').collect();
        let [sha, authored, committed, subject, files] = parts[..] else {
            continue;
        };
        let (Ok(authored), Ok(committed)) = (authored.parse::<i64>(), committed.parse::<i64>())
        else {
            continue;
        };
        if !within(authored) && !within(committed) {
            continue;
        }
        // 같은 커밋이 옮겨진 것(rebase · cherry-pick 의 앞뒤)은 하나로 센다.
        if found
            .iter()
            .any(|(at, c)| *at == authored && c.subject == subject)
        {
            continue;
        }
        let files = files
            .split('\0')
            .map(|f| f.trim_start_matches('\n'))
            .filter(|f| !f.is_empty())
            .map(str::to_string)
            .collect();
        found.push((
            authored,
            MadeCommit {
                sha: sha.to_string(),
                subject: subject.to_string(),
                files,
            },
        ));
    }
    found.sort_by_key(|(at, _)| *at);
    found.into_iter().map(|(_, c)| c).collect()
}

/// 연 PR 가운데 **이 저장소의** 것 — 주소(`https://host/<주인>/<저장소>/pull/N`)의 저장소가 리모트 중 하나와 같다.
pub fn own_pull_requests(root: &Path, opened: &[(u32, String)]) -> Vec<u32> {
    if opened.is_empty() {
        return Vec::new();
    }
    let remotes = run_git(root, &["remote", "-v"]).unwrap_or_default();
    let remotes = remotes.to_lowercase().replace(".git", "");
    let ours = |url: &str| {
        let repo = url.split("/pull/").next().unwrap_or(url);
        let mut tail = repo.trim_end_matches('/').rsplitn(3, '/');
        let (Some(name), Some(owner)) = (tail.next(), tail.next()) else {
            return false;
        };
        let slug = format!("{owner}/{name}").to_lowercase();
        remotes.split_whitespace().any(|w| w.ends_with(&slug))
    };
    opened
        .iter()
        .filter(|(_, url)| ours(url))
        .map(|(n, _)| *n)
        .collect()
}
