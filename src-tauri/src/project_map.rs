//! 프로젝트 지도의 재료 (계획 `project-map-20261222` #map-data) — 파일과 크기, 최근에 바뀐 횟수, 다녀간 커밋.
//!
//! 지도에서 폴더는 구역이고 파일은 건물이다. 배치는 화면이 한다 — 여기는 세는 일만 한다.
//!
//! - 파일은 `.gitignore` 를 지키며 폴더를 훑어 얻는다. git 저장소가 아니어도 같은 길이다. 사람이 쓴 글이 아닌 것
//!   (잠금 파일 · 그림 · 묶음)은 뺀다: 큰 그림 한 장이 코드보다 큰 건물이 된다.
//! - 바뀐 횟수는 최근 [`HEAT_DAYS`] 일의 커밋에서 센다. git 이 없으면 0 이다.
//!
//! git 은 읽기만 · 네트워크 0.

use std::path::Path;

use serde::Serialize;

use crate::git;

/// 「자주 고치는 곳」 이 보는 기간.
pub const HEAT_DAYS: u32 = 30;
/// 화면에 넘기는 파일의 상한 — 넘으면 최근에 바뀐 것과 큰 것부터 남긴다.
const MAX_FILES: usize = 12_000;
/// 이보다 많이 훑지 않는다 — 무시 규칙이 없는 거대한 폴더에서 화면이 멈추지 않게.
const MAX_WALK: usize = 200_000;
/// 파일 판에 세우는 커밋 수.
const STORY_COMMITS: &str = "6";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct MapFile {
    /// 프로젝트 루트 기준, `/` 구분.
    pub path: String,
    pub bytes: u32,
    /// 최근 30일에 이 파일을 바꾼 커밋 수.
    pub changes: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct ProjectMap {
    pub files: Vec<MapFile>,
    /// 거르기 전의 전체 파일 수 — `files` 보다 크면 일부만 실은 것이다.
    pub total: u32,
}

/// 이 파일에 다녀간 커밋 하나.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct FileCommit {
    pub sha: String,
    pub subject: String,
    /// 작성 시각 (ISO 8601).
    pub at: String,
}

/// 사람이 읽고 고치는 글이 아닌 것 — 크기가 코드의 크기를 뜻하지 않는다.
const NOT_TEXT: &[&str] = &[
    "png", "jpg", "jpeg", "gif", "webp", "avif", "ico", "icns", "bmp", "tiff", "psd", "pdf",
    "woff", "woff2", "ttf", "otf", "eot", "mp3", "mp4", "mov", "webm", "wav", "ogg", "zip", "gz",
    "tar", "tgz", "7z", "jar", "wasm", "so", "dylib", "dll", "exe", "bin", "onnx", "sqlite", "db",
    "parquet", "pyc", "class", "o", "a",
];

fn is_text_like(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_none_or(|e| !NOT_TEXT.contains(&e.to_ascii_lowercase().as_str()))
}

fn walk(root: &Path) -> Vec<(String, u32)> {
    ignore::WalkBuilder::new(root)
        .hidden(false)
        .require_git(false)
        .follow_links(false)
        .filter_entry(|e| {
            let name = e.file_name().to_string_lossy();
            !matches!(name.as_ref(), ".git" | ".oculpm" | ".DS_Store")
        })
        .build()
        .filter_map(Result::ok)
        .filter(|e| e.file_type().is_some_and(|t| t.is_file()))
        .take(MAX_WALK)
        .filter_map(|e| {
            let rel = e.path().strip_prefix(root).ok()?;
            if !crate::baseline::in_scope(root, rel) || !is_text_like(rel) {
                return None;
            }
            let bytes = e.metadata().map(|m| m.len()).unwrap_or(0);
            Some((git::slash(rel), u32::try_from(bytes).unwrap_or(u32::MAX)))
        })
        .collect()
}

/// 지도에 놓을 파일들, 경로순.
pub fn read(root: &Path) -> ProjectMap {
    let heat = git::changes_per_file(root, HEAT_DAYS);
    let mut files: Vec<MapFile> = walk(root)
        .into_iter()
        .map(|(path, bytes)| MapFile {
            changes: heat.get(&path).copied().unwrap_or(0),
            path,
            bytes,
        })
        .collect();
    let total = u32::try_from(files.len()).unwrap_or(u32::MAX);
    keep_most_telling(&mut files, MAX_FILES);
    files.sort_by(|a, b| a.path.cmp(&b.path));
    ProjectMap { files, total }
}

/// 상한을 넘으면 최근에 바뀐 것, 그다음 큰 것부터 남긴다.
fn keep_most_telling(files: &mut Vec<MapFile>, max: usize) {
    if files.len() <= max {
        return;
    }
    files.sort_by(|a, b| {
        (b.changes, b.bytes)
            .cmp(&(a.changes, a.bytes))
            .then_with(|| a.path.cmp(&b.path))
    });
    files.truncate(max);
}

/// 이 파일을 바꾼 최근 커밋, 새것부터. 프로젝트 밖을 가리키는 경로는 빈 목록이다.
pub fn commits_of(root: &Path, path: &str) -> Vec<FileCommit> {
    let rel = Path::new(path);
    let inside = rel
        .components()
        .all(|c| matches!(c, std::path::Component::Normal(_)));
    if !inside || path.is_empty() {
        return Vec::new();
    }
    git::commits_of_file(root, path, STORY_COMMITS)
        .into_iter()
        .map(|(sha, at, subject)| FileCommit { sha, subject, at })
        .collect()
}

/// 날짜 하나의 일지가 적은 파일 — 일지 경로 → 파일들.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct EntryFiles {
    pub entry: String,
    pub files: Vec<String>,
}

/// 이 파일을 적은 일지 하나.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct FileVisit {
    pub entry: String,
    pub title: String,
    pub created_at: String,
}

/// 파일 하나의 이야기 — 다녀간 작업과 커밋.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct FileStory {
    /// 이 파일을 적은 일지, 새것부터 (최대 8).
    pub visits: Vec<FileVisit>,
    /// 이 파일을 적은 일지 전부의 수.
    pub visits_total: u32,
    pub commits: Vec<FileCommit>,
}

#[cfg(test)]
#[path = "project_map_tests.rs"]
mod tests;
