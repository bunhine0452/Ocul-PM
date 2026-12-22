//! 파일마다 몇 번 바뀌었나 · 누가 다녀갔나 — 프로젝트 지도의 「자주 고치는 곳」 과 파일 판 (12-22 `project-map`).
//!
//! 경로는 프로젝트 루트 기준이다. 저장소가 프로젝트보다 아래에 있거나 위에 있어도 `nesting` 이 되맞춘다.
//! git 은 읽기만 · 네트워크 0 · 실패는 「없다」 로 접힌다.

use std::collections::HashMap;
use std::path::Path;

use super::nesting::{rebase, repo_nesting};
use super::repo::{primary_repo, repo_root_for, run_git};
use super::repo_relative;

/// 최근 `days` 일의 커밋에서 파일마다 몇 번 바뀌었는지.
pub fn changes_per_file(root: &Path, days: u32) -> HashMap<String, u32> {
    let Some(repo) = primary_repo(root) else {
        return HashMap::new();
    };
    let since = format!("--since={days}.days");
    let Ok(out) = run_git(
        &repo,
        &[
            "log",
            &since,
            "--no-show-signature",
            "--name-only",
            "--no-renames",
            "-z",
            "--format=",
        ],
    ) else {
        return HashMap::new();
    };
    let nesting = repo_nesting(root, &repo);
    let mut seen: HashMap<String, u32> = HashMap::new();
    for name in out.split('\0').map(|n| n.trim_matches('\n')) {
        if name.is_empty() {
            continue;
        }
        if let Some(path) = rebase(&nesting, name) {
            *seen.entry(path).or_default() += 1;
        }
    }
    seen
}

/// 이 파일을 바꾼 최근 커밋 — `(짧은 해시, 작성 시각 ISO, 제목)`, 새것부터.
pub fn commits_of_file(root: &Path, path: &str, limit: &str) -> Vec<(String, String, String)> {
    let abs = root.join(path);
    let Some(repo) = repo_root_for(&abs) else {
        return Vec::new();
    };
    let Some(rel) = repo_relative(&repo, &abs) else {
        return Vec::new();
    };
    // 경로를 무늬가 아니라 글자 그대로 읽게 한다 — `[id].tsx` 같은 이름이 다른 파일을 가리키지 않게.
    let literal = format!(":(literal){rel}");
    let Ok(out) = run_git(
        &repo,
        &[
            "log",
            "--no-show-signature",
            "-n",
            limit,
            "--format=%h%x1f%aI%x1f%s",
            "--",
            &literal,
        ],
    ) else {
        return Vec::new();
    };
    out.lines()
        .filter_map(|line| {
            let mut parts = line.splitn(3, '\u{1f}');
            Some((
                parts.next()?.to_string(),
                parts.next()?.to_string(),
                parts.next()?.to_string(),
            ))
        })
        .collect()
}
