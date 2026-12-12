//! Lite-W6 PR6 — backend foundation for LocalDiffView (D5).
//!
//! `compute_diff` 가 이 파일의 뼈대다:
//!   - `compute_diff`: returns the unified-diff text for a single path. The
//!     1.0 implementation is **git-only**; non-git projects receive an
//!     explicit `SnapshotsUnavailable` error so the UI can surface a
//!     "(snapshots arrive in 1.1)" hint instead of a generic failure.

use std::fs;
use std::io::Read;
use std::path::PathBuf;

use serde::Serialize;
use tauri::State;

use super::blocking;
use crate::db::Db;
use crate::git::{self, render_unified_diff_capped, CappedPatch};

#[derive(Debug, Clone, Serialize, specta::Type)]
#[serde(tag = "source", rename_all = "snake_case")]
pub enum DiffSource {
    /// `git diff HEAD -- <path>` output. Empty `patch` = no diff.
    Git { patch: String },
    /// PR6.6 — snapshot vs disk unified-diff. Used when the git path can't
    /// serve a baseline: fresh repo (HEAD-less), non-git project, or git
    /// returned an empty patch but the file changed on disk after indexing.
    Snapshot { patch: String },
    /// 기준본도 스냅샷도 없는 새 파일 — 앞 `max_bytes` 만 읽어 통째로 더한 줄로 만든 패치
    /// (11-15). 예전엔 `SnapshotsUnavailable` 를 받은 프런트가 파일을 크기 제한 없이 읽었다.
    NewFile { patch: String },
    /// 이미지/기타 바이너리 파일 — 텍스트 diff 는 의미가 없어(깨진 문자 나열)
    /// 파일 카드(이미지는 이전/현재 프리뷰 포함)로 렌더한다. 사이즈는 선택한
    /// baseline 기준 이전/현재 바이트 수; `None` 쪽은 존재하지 않음(신규/삭제).
    Binary {
        is_image: bool,
        old_size: Option<u32>,
        new_size: Option<u32>,
    },
    /// The file has neither a git baseline nor a captured snapshot (the watcher
    /// snapshots a non-HEAD file the first time it sees it change — `crate::baseline`).
    SnapshotsUnavailable,
}

/// 패치가 바이트 예산에서 잘렸다 — 보인 바이트 · 원래 바이트 (새 파일이면 파일 크기). 화면이
/// 끝에 「64 KB / 212 KB 만 보여요」 를 달고, +N/−M 을 「이상」 으로 읽는다.
#[derive(Debug, Clone, Copy, Serialize, specta::Type)]
pub struct DiffTruncated {
    pub shown: u32,
    pub total: u32,
}

#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct DiffResult {
    pub path: String,
    pub source: DiffSource,
    /// 잘렸으면 — 본문 끝에 영어 문장을 붙이던 것을 숫자로 따로 (11-15 #diff-receipt).
    pub truncated: Option<DiffTruncated>,
}

impl DiffResult {
    fn new(path: String, source: DiffSource) -> Self {
        Self {
            path,
            source,
            truncated: None,
        }
    }

    /// 자른 패치 하나로 — `source` 가 패치를 감싼다.
    fn capped(path: String, capped: CappedPatch, source: fn(String) -> DiffSource) -> Self {
        Self {
            path,
            truncated: capped.cut.map(|c| DiffTruncated {
                shown: clamp_u32(c.shown as u64),
                total: clamp_u32(c.total as u64),
            }),
            source: source(capped.text),
        }
    }
}

fn git_source(patch: String) -> DiffSource {
    DiffSource::Git { patch }
}

/// Hybrid diff: tries git first, falls back to the captured snapshot when git
/// can't help. Returns `SnapshotsUnavailable` only when neither baseline exists
/// — never bubbles `fatal: bad revision 'HEAD'` to the UI. 이미지/바이너리는
/// 텍스트 diff 대신 `DiffSource::Binary` 로 내려간다 (파일 카드 렌더).
#[tauri::command]
#[specta::specta]
pub async fn compute_diff(
    db: State<'_, Db>,
    project_id: u32,
    path: String,
    max_bytes: u32,
    // Which baseline to diff against. `None`/`"working"` = the working tree vs
    // `HEAD` (with snapshot fallback) — the default. `"last_commit"` = the most
    // recent commit (`HEAD~1..HEAD`), shown when the working tree is clean.
    baseline: Option<String>,
    // 공백 무시 (`git diff -w`) — git 갈래에만 걸린다. 스냅샷 · 새 파일 갈래는 그대로.
    ignore_whitespace: Option<bool>,
    // 바뀐 줄 둘레의 안 바뀐 줄 수 (12-12 #fold-context) — git 갈래의 `--unified=N`, 스냅샷 갈래의 맥락 반경.
    // 없으면 3(평소 보기), 「맥락 펼치기」 는 파일 전체만큼을 묻는다. `context_lines` 가 자른다.
    context: Option<u32>,
) -> Result<DiffResult, String> {
    let project = db
        .list_projects()
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|p| p.id == project_id)
        .ok_or_else(|| format!("project {project_id} not found"))?;

    let root = PathBuf::from(&project.root_path);
    // 경로는 IPC 인자다 — 변경 목록(git·워처)에서도, 일지의 `files_touched` 에서도
    // 온다. 루트 밖으로 풀리는 경로는 어느 갈래로도 다루지 않는다. 마지막 구간의
    // 링크는 git 갈래가 링크 글자로 보여 주고, 디스크를 읽는 갈래가 따라가며 다시 본다.
    crate::path_guard::secure_join_entry(&root, &path)?;
    let max_bytes = max_bytes as usize;
    let is_last_commit = baseline.as_deref() == Some("last_commit");
    let ignore_ws = ignore_whitespace.unwrap_or(false);
    let context = context_lines(context);

    // 이미지 확장자는 diff 출력과 무관하게 항상 파일 카드로 — untracked 이미지는
    // git diff 가 빈 패치를 내놓아 "Binary files …" 감지에 걸리지 않는다.
    if image_mime(&path).is_some() {
        let source = binary_source(&db, project_id, &root, &path, true, is_last_commit).await;
        return Ok(DiffResult::new(path, source));
    }

    // git·디스크는 전부 blocking 풀에서 — DB 조회(스냅샷)만 여기서 기다린다.
    if is_last_commit {
        let r = root.clone();
        let result =
            blocking(move || committed_diff(&r, path, max_bytes, ignore_ws, context)).await?;
        if let DiffSource::Git { patch } = &result.source {
            if patch_reports_binary(patch) {
                let source = binary_source(&db, project_id, &root, &result.path, false, true).await;
                return Ok(DiffResult::new(result.path, source));
            }
        }
        return Ok(result);
    }

    let (r, p) = (root.clone(), path.clone());
    let patch = blocking(move || Ok(working_patch(&r, &p, max_bytes, ignore_ws, context))).await?;
    match patch {
        // git 이 직접 바이너리라고 판정한 경우 (tracked 바이너리의 수정/삭제/스테이지된 추가).
        Ok(Working::Patch(capped)) if patch_reports_binary(&capped.text) => {
            let source = binary_source(&db, project_id, &root, &path, false, false).await;
            Ok(DiffResult::new(path, source))
        }
        Ok(Working::Patch(capped)) => Ok(DiffResult::capped(path, capped, git_source)),
        Ok(Working::WhitespaceOnly) => Ok(DiffResult::new(path, git_source(String::new()))),
        // git succeeded but produced an empty patch — for tracked files
        // that's the truth (HEAD == disk); for untracked files git silently
        // returns empty. Try the snapshot to disambiguate.
        Ok(Working::Empty) => snapshot_diff(&db, project_id, &root, path, max_bytes, context).await,
        Err(e) if is_recoverable_git_failure(&e) => {
            snapshot_diff(&db, project_id, &root, path, max_bytes, context).await
        }
        Err(e) => Err(e),
    }
}

/// 평소 보기의 맥락 줄 수 — `git diff` 의 기본값과 같다.
const DEFAULT_CONTEXT: u32 = 3;
/// 맥락 줄 수의 상한 — 「맥락 펼치기」 가 묻는 값. 이보다 긴 파일은 어차피 `max_bytes` 에서 잘린다.
const MAX_CONTEXT: u32 = 100_000;

/// IPC 인자의 맥락 줄 수 → 실제로 넘길 값. 없으면 3, `0..=100000` 으로 자른다.
fn context_lines(context: Option<u32>) -> u32 {
    context.unwrap_or(DEFAULT_CONTEXT).min(MAX_CONTEXT)
}

/// 작업 트리 대 `HEAD` 의 답 셋. 세 갈래는 `git/tests.rs` 의 픽스처 저장소가 문다(git 을 띄우는 시험의 자리).
#[derive(Debug)]
pub(crate) enum Working {
    Patch(CappedPatch),
    /// 공백 무시로 비었지만 공백까지 보면 바뀐, 추적 중인 파일 — 답은 빈 git 패치다.
    WhitespaceOnly,
    /// git 이 아무것도 안 냈다 — 같거나(추적) git 이 모르는 파일(미추적).
    Empty,
}

/// 공백 무시로 빈 패치가 나오면 공백 없이 한 번 더 묻는다 — 그대로 비우면 공백만 고친 추적 파일이
/// 미추적 파일로 읽혀 스냅샷 · 새 파일 갈래로 넘어간다. 두 번째 실행은 이 드문 경우에만 돈다.
pub(crate) fn working_patch(
    root: &std::path::Path,
    path: &str,
    max_bytes: usize,
    ignore_ws: bool,
    context: u32,
) -> Result<Working, String> {
    let patch = git::diff_patch_capped(root, path, None, None, max_bytes, ignore_ws, context)?;
    if !patch.text.trim().is_empty() {
        return Ok(Working::Patch(patch));
    }
    if ignore_ws
        && !git::diff_patch_capped(root, path, None, None, max_bytes, false, context)?
            .text
            .trim()
            .is_empty()
    {
        return Ok(Working::WhitespaceOnly);
    }
    Ok(Working::Empty)
}

/// Binary variant 의 이전/현재 사이즈 채우기.
///   - working baseline: 이전 = `HEAD` 블롭 (없으면 스냅샷), 현재 = 디스크.
///   - `last_commit` baseline: 이전 = `HEAD~1` 블롭, 현재 = `HEAD` 블롭.
///
/// 어느 쪽이든 조회 실패는 `None`(존재하지 않음)으로 강등 — 여기서 에러를
/// 올리면 파일 카드조차 못 그린다.
async fn binary_source(
    db: &Db,
    project_id: u32,
    root: &std::path::Path,
    path: &str,
    is_image: bool,
    last_commit: bool,
) -> DiffSource {
    let (r, p) = (root.to_path_buf(), path.to_string());
    let (git_old, new_size) = blocking(move || {
        Ok(if last_commit {
            (
                git::blob_size(&r, &p, "HEAD~1"),
                git::blob_size(&r, &p, "HEAD"),
            )
        } else {
            let disk = crate::path_guard::secure_join(&r, &p)
                .ok()
                .and_then(|abs| fs::metadata(abs).ok())
                .filter(|m| m.is_file())
                .map(|m| m.len());
            (git::blob_size(&r, &p, "HEAD"), disk)
        })
    })
    .await
    .unwrap_or((None, None));
    let old_size = match git_old {
        Some(s) => Some(s),
        None if !last_commit => db
            .get_file_snapshot(project_id, path.to_string())
            .await
            .ok()
            .flatten()
            .map(|s| s.content.len() as u64),
        None => None,
    };
    DiffSource::Binary {
        is_image,
        old_size: old_size.map(clamp_u32),
        new_size: new_size.map(clamp_u32),
    }
}

fn clamp_u32(n: u64) -> u32 {
    n.min(u32::MAX as u64) as u32
}

/// Diff a single file across the most recent commit (`HEAD~1..HEAD`). Falls
/// back to the empty tree for a root commit so the first commit's files still
/// render (as all-additions). Always a `Git` source — no snapshot fallback,
/// since both sides are committed refs.
fn committed_diff(
    root: &std::path::Path,
    path: String,
    max_bytes: usize,
    ignore_ws: bool,
    context: u32,
) -> Result<DiffResult, String> {
    let range = |from| {
        git::diff_patch_capped(
            root,
            &path,
            Some(from),
            Some("HEAD"),
            max_bytes,
            ignore_ws,
            context,
        )
    };
    let patch = match range("HEAD~1") {
        Ok(p) => p,
        Err(e) if is_recoverable_git_failure(&e) => range(git::EMPTY_TREE)?,
        Err(e) => return Err(e),
    };
    Ok(DiffResult::capped(path, patch, git_source))
}

/// Files changed by the most recent commit, with its sha/subject. The 변경 diff
/// 화면 shows these when the working tree is clean (e.g. the agent committed its
/// work) so the screen isn't empty. `None` for non-git / no-commit repos.
#[tauri::command]
#[specta::specta]
pub async fn git_last_commit_changes(
    db: State<'_, Db>,
    project_id: u32,
) -> Result<Option<git::LastCommitChanges>, String> {
    let project = db
        .list_projects()
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|p| p.id == project_id)
        .ok_or_else(|| format!("project {project_id} not found"))?;
    let root = PathBuf::from(&project.root_path);
    blocking(move || Ok(git::last_commit_changes(&root))).await
}

// 변경 영향(`get_change_impact`, import 그래프 역추적)은 4.0 에서 코드 색인과 함께
// 걷었다 — 그래프가 색인의 AST import 해석 위에 서 있었다.

/// Persistent uncommitted-change list for the 변경 diff 화면. Backed by
/// `git status` so it survives app restarts and project switches (the live
/// file-watcher buffer does neither). Non-git projects return an empty Vec and
/// the UI keeps using the watcher buffer + snapshot baselines.
#[tauri::command]
#[specta::specta]
pub async fn git_uncommitted_changes(
    db: State<'_, Db>,
    project_id: u32,
) -> Result<Vec<git::GitChange>, String> {
    let project = db
        .list_projects()
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|p| p.id == project_id)
        .ok_or_else(|| format!("project {project_id} not found"))?;
    let root = PathBuf::from(&project.root_path);
    blocking(move || Ok(git::uncommitted_changes(&root))).await
}

/// 바이너리 diff 프리뷰의 한 쪽(이전/현재). 프론트가 `data:{mime};base64,…`
/// URI 로 조립해 `<img>` 로 그린다.
#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct BinarySide {
    pub mime: String,
    pub base64: String,
    pub size: u32,
}

/// `diff_binary_preview` 응답 — baseline 기준 이전/현재 바이트. 없는 쪽(신규의
/// 이전, 삭제의 현재)이나 16MB 초과 쪽은 `None` (프론트는 사이즈 카드만 표시).
#[derive(Debug, Clone, Serialize, specta::Type)]
pub struct BinaryPreview {
    pub old: Option<BinarySide>,
    pub new: Option<BinarySide>,
}

/// base64 는 ~33% 부풀고 webview 로 통째로 넘어가므로 프리뷰 상한을 둔다
/// (`code_asset` 의 MAX_ASSET_BYTES 와 동일 기준).
const MAX_PREVIEW_BYTES: usize = 16 * 1024 * 1024;

/// 변경 diff 화면의 이미지 프리뷰 payload. `compute_diff` 가
/// `DiffSource::Binary { is_image: true }` 를 내려준 파일에 대해 호출된다.
///   - working baseline: 이전 = `HEAD` 블롭(없으면 스냅샷), 현재 = 디스크.
///   - `last_commit`: 이전 = `HEAD~1`, 현재 = `HEAD`.
#[tauri::command]
#[specta::specta]
pub async fn diff_binary_preview(
    db: State<'_, Db>,
    project_id: u32,
    path: String,
    baseline: Option<String>,
) -> Result<BinaryPreview, String> {
    let project = db
        .list_projects()
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|p| p.id == project_id)
        .ok_or_else(|| format!("project {project_id} not found"))?;
    let root = PathBuf::from(&project.root_path);
    let mime = image_mime(&path).unwrap_or("application/octet-stream");

    let last_commit = baseline.as_deref() == Some("last_commit");
    let (r, p) = (root.clone(), path.clone());
    // 블롭·디스크 모두 최대 16MB — blocking 풀에서 읽는다.
    let (git_old, new_bytes) = blocking(move || {
        Ok(if last_commit {
            (
                git::show_file_bytes(&r, &p, "HEAD~1", MAX_PREVIEW_BYTES),
                git::show_file_bytes(&r, &p, "HEAD", MAX_PREVIEW_BYTES),
            )
        } else {
            // 경로는 신뢰 경계 밖(watcher/git 출력)에서 온다 — 루트 밖 접근 차단.
            let abs = crate::path_guard::secure_join(&r, &p)?;
            (
                git::show_file_bytes(&r, &p, "HEAD", MAX_PREVIEW_BYTES),
                fs::read(&abs).ok().filter(|b| b.len() <= MAX_PREVIEW_BYTES),
            )
        })
    })
    .await?;
    let old_bytes = match git_old {
        Some(b) => Some(b),
        None if !last_commit => db
            .get_file_snapshot(project_id, path.clone())
            .await
            .ok()
            .flatten()
            .map(|s| s.content)
            .filter(|c| c.len() <= MAX_PREVIEW_BYTES),
        None => None,
    };

    Ok(BinaryPreview {
        old: old_bytes.map(|b| encode_side(mime, b)),
        new: new_bytes.map(|b| encode_side(mime, b)),
    })
}

fn encode_side(mime: &str, bytes: Vec<u8>) -> BinarySide {
    use base64::Engine;
    BinarySide {
        mime: mime.to_string(),
        size: clamp_u32(bytes.len() as u64),
        base64: base64::engine::general_purpose::STANDARD.encode(&bytes),
    }
}

fn is_recoverable_git_failure(err: &str) -> bool {
    err == "Not a git repository."
        || err.contains("bad revision 'HEAD'")
        || err.contains("unknown revision")
        || err.contains("ambiguous argument 'HEAD'")
}

/// 이미지 프리뷰 대상 확장자 → MIME. SVG 는 텍스트(XML)라 코드 diff 가 더
/// 유용해서 제외한다. (webview = WKWebView/Safari 렌더 가능 포맷 위주)
fn image_mime(path: &str) -> Option<&'static str> {
    let ext = std::path::Path::new(path)
        .extension()?
        .to_str()?
        .to_lowercase();
    Some(match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "tif" | "tiff" => "image/tiff",
        "heic" | "heif" => "image/heic",
        _ => return None,
    })
}

/// git 의 휴리스틱과 동일 — 앞 8000 바이트 안에 NUL 이 있으면 바이너리.
fn is_binary_bytes(bytes: &[u8]) -> bool {
    bytes.iter().take(8000).any(|&b| b == 0)
}

/// 디스크 파일의 앞 8KB 만 읽어 바이너리 여부 판별. 읽기 실패는 "텍스트"로
/// 취급해 기존 경로의 (더 구체적인) 에러 메시지가 유지되게 한다.
fn is_binary_on_disk(abs: &std::path::Path) -> bool {
    let Ok(mut f) = fs::File::open(abs) else {
        return false;
    };
    let mut buf = [0u8; 8000];
    let Ok(n) = f.read(&mut buf) else {
        return false;
    };
    is_binary_bytes(&buf[..n])
}

/// `git diff` 출력이 내용 대신 "Binary files a/… and b/… differ" 안내인지.
fn patch_reports_binary(patch: &str) -> bool {
    patch
        .lines()
        .any(|l| l.starts_with("Binary files ") && l.ends_with(" differ"))
}

async fn snapshot_diff(
    db: &Db,
    project_id: u32,
    root: &std::path::Path,
    path: String,
    max_bytes: usize,
    context: u32,
) -> Result<DiffResult, String> {
    let abs = crate::path_guard::secure_join(root, &path)?;
    let snapshot = db
        .get_file_snapshot(project_id, path.clone())
        .await
        .map_err(|e| e.to_string())?
        .map(|s| s.content);
    // 디스크 읽기·diff 렌더는 blocking 풀에서.
    blocking(move || {
        Ok(diff_against_snapshot(
            &abs, path, snapshot, max_bytes, context,
        ))
    })
    .await?
}

/// [`snapshot_diff`] 의 동기 몸통 — 스냅샷(없으면 `None`) 대 디스크.
fn diff_against_snapshot(
    abs: &std::path::Path,
    path: String,
    snapshot: Option<Vec<u8>>,
    max_bytes: usize,
    context: u32,
) -> Result<DiffResult, String> {
    let Some(snapshot) = snapshot else {
        // 스냅샷도 git baseline 도 없는 신규 파일. 바이너리면 깨진 문자 나열 대신 파일 카드로.
        if is_binary_on_disk(abs) {
            let new_size = fs::metadata(abs)
                .ok()
                .filter(|m| m.is_file())
                .map(|m| m.len());
            return Ok(DiffResult::new(
                path,
                DiffSource::Binary {
                    is_image: false,
                    old_size: None,
                    new_size: new_size.map(clamp_u32),
                },
            ));
        }
        // 텍스트면 앞 `max_bytes` 만 읽어 통째로 더한 줄로. 디스크에 없으면(지워진 신규 파일)
        // 보여 줄 것이 없다 — 화면이 「삭제됨」 을 말한다.
        return match read_head(abs, max_bytes) {
            Ok((head, total)) => Ok(DiffResult::capped(
                path.clone(),
                git::new_file_patch(&path, &head, total),
                |patch| DiffSource::NewFile { patch },
            )),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                Ok(DiffResult::new(path, DiffSource::SnapshotsUnavailable))
            }
            Err(e) => Err(format!("Failed to read {}: {}", path, e)),
        };
    };

    // A deleted file (no longer on disk) is not an error: render it as an
    // all-deletions diff against the snapshot baseline so the 변경 diff 화면 /
    // EntryDiffModal show "삭제됨" instead of surfacing
    // `No such file or directory (os error 2)`. Other IO errors still propagate.
    let disk_content = match fs::read(abs) {
        Ok(c) => Some(c),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(format!("Failed to read {}: {}", path, e)),
    };

    // 어느 한쪽이라도 바이너리면 lossy 텍스트 diff(깨진 문자 나열) 대신 파일
    // 카드로. 삭제된 파일(disk `None`)은 new_size = None 으로 내려간다.
    if is_binary_bytes(&snapshot) || disk_content.as_deref().is_some_and(is_binary_bytes) {
        return Ok(DiffResult::new(
            path,
            DiffSource::Binary {
                is_image: false,
                old_size: Some(clamp_u32(snapshot.len() as u64)),
                new_size: disk_content.map(|c| clamp_u32(c.len() as u64)),
            },
        ));
    }

    let disk_content = disk_content.unwrap_or_default();
    if disk_content == snapshot {
        return Ok(DiffResult::new(
            path,
            DiffSource::Snapshot {
                patch: String::new(),
            },
        ));
    }

    let prev_text = String::from_utf8_lossy(&snapshot);
    let next_text = String::from_utf8_lossy(&disk_content);
    let patch = render_unified_diff_capped(&path, &prev_text, &next_text, max_bytes, context);
    Ok(DiffResult::capped(path, patch, |patch| {
        DiffSource::Snapshot { patch }
    }))
}

/// 파일의 앞 `max_bytes` 와 전체 크기 — 큰 로그를 통째로 읽지 않는다.
fn read_head(abs: &std::path::Path, max_bytes: usize) -> std::io::Result<(Vec<u8>, usize)> {
    let file = fs::File::open(abs)?;
    let total = file.metadata()?.len() as usize;
    let mut head = Vec::with_capacity(total.min(max_bytes));
    file.take(max_bytes as u64).read_to_end(&mut head)?;
    let total = total.max(head.len());
    Ok((head, total))
}

/// 바뀐 파일 가운데 **생성된 파일** — 맨 위 열 줄(앞 2KB) 안에 생성 표지 주석이 든 것 (11-15
/// #diff-basics). 변경 목록이 끝의 「생성된 파일 N개」 한 줄로 접는다 — 이 저장소의 `bindings.ts`
/// 처럼 매번 목록을 차지하던 것. 표지는 관례 문장만 본다(`is_generated_marker`). 잠금 파일
/// (`Cargo.lock` …)은 이름만으로 알 수 있어 프런트가 가른다. 읽기만 하고, 루트 밖 · 읽지 못하는
/// 파일은 생성된 파일이 아니다.
#[tauri::command]
#[specta::specta]
pub async fn diff_generated_files(
    db: State<'_, Db>,
    project_id: u32,
    paths: Vec<String>,
) -> Result<Vec<String>, String> {
    let project = db
        .list_projects()
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|p| p.id == project_id)
        .ok_or_else(|| format!("project {project_id} not found"))?;
    let root = PathBuf::from(&project.root_path);
    blocking(move || {
        Ok(paths
            .into_iter()
            .filter(|p| head_says_generated(&root, p))
            .collect())
    })
    .await
}

fn head_says_generated(root: &std::path::Path, rel: &str) -> bool {
    let Ok(abs) = crate::path_guard::secure_join(root, rel) else {
        return false;
    };
    let Ok((head, _)) = read_head(&abs, 2048) else {
        return false;
    };
    String::from_utf8_lossy(&head)
        .lines()
        .take(10)
        .any(is_generated_marker)
}

/// 생성 표지 한 줄인가 — 줄 머리 주석의 관례 문장만: `@generated`, `This file was/is (auto-)generated`,
/// `Code generated … DO NOT EDIT`(Go), 그 밖의 「generated」 는 `do not edit` 이 같이 있을 때만.
/// 「generated by」 부분 문자열로 보던 때 `// IDs generated by the server` 같은 손으로 쓴 파일이 접혔다.
fn is_generated_marker(line: &str) -> bool {
    let l = line.trim_start().to_ascii_lowercase();
    let commented = ["//", "#", "/*", "*", "--", "<!--", ";", "%"]
        .iter()
        .any(|c| l.starts_with(c));
    if !commented {
        return false;
    }
    l.contains("@generated")
        || l.contains("this file was generated")
        || l.contains("this file is generated")
        || l.contains("this file was automatically generated")
        || l.contains("this file is automatically generated")
        || l.contains("this file is auto-generated")
        || l.contains("this file was auto-generated")
        || (l.contains("generated") && l.contains("do not edit"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recoverable_git_failures_cover_fresh_repo_and_non_git() {
        assert!(is_recoverable_git_failure("Not a git repository."));
        assert!(is_recoverable_git_failure("fatal: bad revision 'HEAD'"));
        assert!(is_recoverable_git_failure(
            "fatal: ambiguous argument 'HEAD': unknown revision or path not in the working tree."
        ));
        assert!(is_recoverable_git_failure("fatal: unknown revision 'main'"));
        // Real git errors that should bubble up to the user untouched.
        assert!(!is_recoverable_git_failure(
            "fatal: pathspec 'foo' did not match any files"
        ));
        assert!(!is_recoverable_git_failure("Permission denied"));
    }

    #[test]
    fn image_mime_maps_known_extensions_only() {
        assert_eq!(image_mime("assets/logo.PNG"), Some("image/png"));
        assert_eq!(image_mime("a/b/pic.jpeg"), Some("image/jpeg"));
        assert_eq!(image_mime("icon.ico"), Some("image/x-icon"));
        // SVG 는 텍스트 diff 가 더 유용해서 의도적으로 제외.
        assert_eq!(image_mime("logo.svg"), None);
        assert_eq!(image_mime("src/main.rs"), None);
        assert_eq!(image_mime("no_extension"), None);
    }

    #[test]
    fn binary_sniff_finds_nul_only_in_head() {
        assert!(is_binary_bytes(b"\x89PNG\r\n\x1a\n\x00\x00"));
        assert!(!is_binary_bytes("plain text 안녕".as_bytes()));
        // NUL 이 8000 바이트 밖에만 있으면 텍스트 취급 (git 휴리스틱과 동일).
        let mut tail_nul = vec![b'a'; 9000];
        tail_nul[8500] = 0;
        assert!(!is_binary_bytes(&tail_nul));
    }

    /// 기준본 없는 큰 새 파일 — 앞 64KB 만 읽어 더한 줄로, 잘린 자리는 숫자로 (11-15).
    #[test]
    fn a_big_new_file_reads_only_its_head() {
        let dir = tempfile::tempdir().unwrap();
        let abs = dir.path().join("big.log");
        let body: String = (0..20_000).map(|i| format!("log line {i:06}\n")).collect();
        std::fs::write(&abs, &body).unwrap();
        let r = diff_against_snapshot(&abs, "big.log".into(), None, 64 * 1024, 3).unwrap();
        let DiffSource::NewFile { patch } = &r.source else {
            panic!("expected new_file, got {:?}", r.source);
        };
        let cut = r.truncated.expect("truncated");
        assert!(cut.shown <= 64 * 1024, "{}", cut.shown);
        assert_eq!(cut.total as usize, body.len());
        assert!(patch.starts_with("diff --git a/big.log b/big.log\n"));
        assert!(!patch.contains("truncated"));
        // 작은 새 파일은 통째로, 끝 줄바꿈 뒤 빈 조각 없이.
        std::fs::write(&abs, "a\nb\n").unwrap();
        let r = diff_against_snapshot(&abs, "big.log".into(), None, 64 * 1024, 3).unwrap();
        assert!(r.truncated.is_none());
        assert!(
            matches!(&r.source, DiffSource::NewFile { patch } if patch.ends_with("@@ -0,0 +1,2 @@\n+a\n+b\n"))
        );
        // 디스크에 없으면(지워진 신규 파일) 보여 줄 것이 없다.
        let gone =
            diff_against_snapshot(&dir.path().join("gone.txt"), "gone.txt".into(), None, 64, 3)
                .unwrap();
        assert!(matches!(gone.source, DiffSource::SnapshotsUnavailable));
    }

    /// 맥락 줄 수 (12-12 #fold-context) — 없으면 평소 3, 큰 값은 상한에서 자른다.
    #[test]
    fn context_lines_default_to_three_and_cap_at_the_limit() {
        assert_eq!(context_lines(None), 3);
        assert_eq!(context_lines(Some(0)), 0);
        assert_eq!(context_lines(Some(100_000)), 100_000);
        assert_eq!(context_lines(Some(u32::MAX)), 100_000);
    }

    /// 스냅샷 갈래도 맥락을 받는다 — 멀리 떨어진 안 바뀐 줄은 평소엔 빠지고, 펼치면 들어온다.
    #[test]
    fn snapshot_diff_widens_its_context_on_request() {
        let dir = tempfile::tempdir().unwrap();
        let abs = dir.path().join("a.txt");
        let before: String = (1..=40).map(|i| format!("line {i}\n")).collect();
        let after = before.replace("line 20\n", "line twenty\n");
        std::fs::write(&abs, &after).unwrap();
        let snap = Some(before.into_bytes());
        let narrow =
            diff_against_snapshot(&abs, "a.txt".into(), snap.clone(), 64 * 1024, 3).unwrap();
        let DiffSource::Snapshot { patch } = &narrow.source else {
            panic!("expected snapshot, got {:?}", narrow.source);
        };
        assert!(
            patch.contains(" line 17\n") && !patch.contains(" line 16\n"),
            "{patch}"
        );
        let wide = diff_against_snapshot(&abs, "a.txt".into(), snap, 64 * 1024, 100_000).unwrap();
        let DiffSource::Snapshot { patch } = &wide.source else {
            panic!("expected snapshot, got {:?}", wide.source);
        };
        assert!(
            patch.contains(" line 1\n") && patch.contains(" line 40\n"),
            "{patch}"
        );
        assert!(patch.contains("+line twenty\n"), "{patch}");
    }

    /// 생성된 파일 — 맨 위의 표지로만 가린다. 본문 깊은 곳의 「generated by」 는 아니다.
    #[test]
    fn generated_files_are_known_by_their_header() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        std::fs::write(
            root.join("bindings.ts"),
            "// This file was generated by [tauri-specta]. Do not edit.\nexport {};\n",
        )
        .unwrap();
        std::fs::write(root.join("schema.rs"), "// @generated\npub struct A;\n").unwrap();
        let deep: String =
            (0..30).map(|i| format!("line {i}\n")).collect::<String>() + "// generated by hand\n";
        std::fs::write(root.join("deep.ts"), deep).unwrap();
        std::fs::write(root.join("app.ts"), "export const a = 1;\n").unwrap();
        assert!(head_says_generated(root, "bindings.ts"));
        assert!(head_says_generated(root, "schema.rs"));
        assert!(!head_says_generated(root, "deep.ts"));
        assert!(!head_says_generated(root, "app.ts"));
        assert!(!head_says_generated(root, "missing.ts"));
        assert!(!head_says_generated(root, "../outside.ts"));
    }

    /// 표지는 관례 문장만 — 「generated by」 가 든 손으로 쓴 주석 · 코드는 생성된 파일이 아니다.
    #[test]
    fn generated_markers_are_conventional_comment_sentences() {
        for yes in [
            "// This file was generated by [tauri-specta]. Do not edit this file manually.",
            "// @generated",
            "# @generated by sqlx",
            "// Code generated by protoc-gen-go. DO NOT EDIT.",
            "# Generated by the protocol buffer compiler.  DO NOT EDIT!",
            "/* This file is auto-generated */",
            "<!-- This file is automatically generated. -->",
        ] {
            assert!(is_generated_marker(yes), "{yes}");
        }
        for no in [
            "// IDs generated by the server are opaque",
            "const label = \"generated by hand\";",
            "let generated_by = user;",
            "# Generated by Django 4.2 on 2026-11-15",
        ] {
            assert!(!is_generated_marker(no), "{no}");
        }
    }

    #[test]
    fn patch_reports_binary_detects_git_binary_notice() {
        let patch = "diff --git a/img.png b/img.png\nindex 111..222 100644\nBinary files a/img.png and b/img.png differ\n";
        assert!(patch_reports_binary(patch));
        let added = "diff --git a/f.bin b/f.bin\nBinary files /dev/null and b/f.bin differ\n";
        assert!(patch_reports_binary(added));
        // 코드 안에 비슷한 문자열이 인용된 텍스트 diff 는 오탐하지 않는다.
        let text = "diff --git a/a.ts b/a.ts\n+  // Binary files a and b differ somehow\n";
        assert!(!patch_reports_binary(text));
    }
}
