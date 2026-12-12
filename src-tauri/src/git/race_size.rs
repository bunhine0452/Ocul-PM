//! 레인 정리 미리보기 (12-12, 계획 `dev-bench-20261212` #lane-cleanup) — 「모두 정리」 를 누르면 지우기 전에 레인
//! worktree 마다 크기와 마지막으로 바뀐 때를 보인다(확인 창의 목록). 지우는 길은 그대로 `race::clear` 다.
//!
//! 크기는 파일 시스템을 걸어 잰다 — 새 프로세스(`du`)를 띄우지 않는다. 링크는 따라가지 않고 링크 자체의 크기만 센다.
//! 한 레인에서 [`MAX_ENTRIES`] 를 넘게 세면 거기서 멈추고 「넘음」 으로 말한다 — `.worktreeinclude` 로 큰 폴더를 복사한
//! 레인이 확인 창을 붙잡지 않게. 레인 목록은 `git worktree list` 한 번이다(레인의 정의, `race::parse_lanes`).

use std::path::Path;
use std::time::SystemTime;

use serde::Serialize;

/// 한 레인에서 세는 항목(파일 · 폴더 · 링크)의 상한.
pub const MAX_ENTRIES: u32 = 200_000;

/// 레인 하나의 크기.
#[derive(Debug, Clone, PartialEq, Serialize, specta::Type)]
pub struct LaneSize {
    /// 레인 폴더 — `RaceLane.path` 와 같은 글자.
    pub path: String,
    /// 바이트 — 다 못 셌으면 센 만큼(`complete` 가 거짓).
    pub bytes: f64,
    /// 센 파일 수(폴더는 빼고).
    pub files: u32,
    /// 그 안에서 마지막으로 바뀐 파일 · 폴더의 때(RFC 3339). 못 읽었으면 없다.
    pub modified: Option<String>,
    /// 상한 전에 다 셌다.
    pub complete: bool,
}

/// 걸어서 센 것.
#[derive(Debug, Default, PartialEq)]
pub(crate) struct Walked {
    pub bytes: u64,
    pub files: u32,
    pub newest: Option<SystemTime>,
    pub complete: bool,
}

/// `root` 아래를 걷는다 — 링크는 따라가지 않고, `limit` 개를 넘게 세면 멈춘다(`complete` 거짓). 못 읽는 폴더는 건너뛴다.
pub(crate) fn walk(root: &Path, limit: u32) -> Walked {
    let mut out = Walked {
        complete: true,
        ..Walked::default()
    };
    let mut newer = |m: &std::fs::Metadata| {
        if let Ok(t) = m.modified() {
            out.newest = Some(out.newest.map_or(t, |n| n.max(t)));
        }
    };
    if let Ok(meta) = std::fs::symlink_metadata(root) {
        newer(&meta);
    }
    let mut seen = 0u32;
    let mut stack = vec![root.to_path_buf()];
    let mut bytes = 0u64;
    let mut files = 0u32;
    'walk: while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            if seen >= limit {
                out.complete = false;
                break 'walk;
            }
            seen += 1;
            // `DirEntry::metadata` 는 링크를 따라가지 않는다 — 링크는 폴더여도 그 자체의 크기만.
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            newer(&meta);
            if meta.is_dir() {
                stack.push(entry.path());
            } else {
                bytes += meta.len();
                files += 1;
            }
        }
    }
    out.bytes = bytes;
    out.files = files;
    out
}

/// 지금 있는 레인마다의 크기 — `git worktree list` 한 번, 크기는 걸어서.
pub fn sizes(root: &Path) -> Result<Vec<LaneSize>, String> {
    let porcelain = super::run(root, &["worktree", "list", "--porcelain"])?;
    Ok(super::parse_lanes(&porcelain)
        .into_iter()
        .map(|(path, _)| size_of(&path))
        .collect())
}

/// 레인 폴더 하나.
pub(crate) fn size_of(path: &str) -> LaneSize {
    let w = walk(Path::new(path), MAX_ENTRIES);
    LaneSize {
        path: path.to_string(),
        bytes: w.bytes as f64,
        files: w.files,
        modified: w
            .newest
            .and_then(|t| crate::clock::Timestamp::try_from(t).ok())
            .map(crate::clock::rfc3339),
        complete: w.complete,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 파일 크기를 더하고 폴더 안까지 걷는다. 상한에 닿으면 멈추고 「다 못 셈」 이다.
    #[test]
    fn walking_adds_file_sizes_and_stops_at_the_limit() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join("a/b")).unwrap();
        std::fs::write(dir.path().join("x.txt"), vec![0u8; 100]).unwrap();
        std::fs::write(dir.path().join("a/y.txt"), vec![0u8; 20]).unwrap();
        std::fs::write(dir.path().join("a/b/z.txt"), vec![0u8; 3]).unwrap();
        let all = walk(dir.path(), 1_000);
        assert_eq!((all.bytes, all.files, all.complete), (123, 3, true));
        assert!(all.newest.is_some());
        let cut = walk(dir.path(), 2);
        assert!(!cut.complete);
        assert!(cut.files <= 2);
    }

    /// 링크는 따라가지 않는다 — 레인 밖의 큰 폴더를 가리키는 링크가 그 폴더의 크기를 더하지 않게.
    #[cfg(unix)]
    #[test]
    fn walking_does_not_follow_links() {
        let outside = tempfile::tempdir().unwrap();
        std::fs::write(outside.path().join("big.bin"), vec![0u8; 4096]).unwrap();
        let lane = tempfile::tempdir().unwrap();
        std::fs::write(lane.path().join("a.txt"), vec![0u8; 10]).unwrap();
        std::os::unix::fs::symlink(outside.path(), lane.path().join("deps")).unwrap();
        let w = walk(lane.path(), 1_000);
        assert!(w.bytes < 4096, "링크 너머를 셌다: {}", w.bytes);
        assert_eq!(w.files, 2, "파일 하나 + 링크 하나");
    }

    /// 없는 폴더(그 사이 손으로 지웠다)는 0 이고 시각이 없다 — 실패가 아니다.
    #[test]
    fn a_missing_folder_is_empty() {
        let dir = tempfile::tempdir().unwrap();
        let s = size_of(&dir.path().join("gone").to_string_lossy());
        assert_eq!(
            (s.bytes, s.files, s.complete, s.modified),
            (0.0, 0, true, None)
        );
    }
}
