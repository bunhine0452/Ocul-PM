//! 같은 일을 worktree 여럿에서 (2026-10-30, Orca 「Parallel Worktrees」 벤치마킹).
//!
//! 같은 프롬프트를 격리된 worktree 여럿에서 돌리고, 각 변경을 비교해 하나를 고른다. 고른 것은
//! **원래 작업 폴더에 커밋 전 변경으로** 옮긴다 — 그러면 변경 화면의 검토 · 줄 메모 · 커밋 흐름을
//! 그대로 탄다. 나머지는 worktree 와 가지째 지운다.
//!
//! - 레인은 `ocul-race/<도장>-<n>` 가지의 worktree 다. 상태를 따로 적지 않는다 — `git worktree
//!   list` 에서 이 가지를 찾으면 그것이 레인이다(앱을 다시 켜도 그대로 보인다).
//! - worktree 는 앱 데이터 폴더(`races/p<프로젝트>/`)에 둔다. 프로젝트 폴더 옆에 두면 사용자의 폴더를
//!   어지럽히고, 안에 두면 워처 · `git status` 가 그것을 본다.
//! - git 은 `safe::cmd` 로만 — 저장소 설정의 훅 · 필터 · fsmonitor 가 꺼진 채다.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::safe;

/// 레인 가지의 머리.
pub const BRANCH_PREFIX: &str = "ocul-race/";
/// 한 번에 만드는 레인 수의 범위.
pub const MIN_LANES: u8 = 2;
pub const MAX_LANES: u8 = 4;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
pub struct RaceLane {
    /// `<도장>-<n>` — 사람이 부르는 이름.
    pub name: String,
    pub path: String,
    pub branch: String,
    /// 기준 커밋에서 바뀐 파일 수(새 파일 포함) · 더한 줄 · 뺀 줄.
    pub files: u32,
    pub added: u32,
    pub removed: u32,
    /// 레인을 만든 뒤 그 안의 Claude 가 쓴 일지 수 — Orca 는 diff 를 눈으로만 비교한다(10-30 #lane-evidence).
    pub journals: u32,
    /// 그 가운데 가장 최근 일지의 제목 · 증거 등급(`evidence::NONE|SECTION|COMMAND`) · 검증 칸의 끝 줄.
    pub journal_title: Option<String>,
    pub evidence: u8,
    /// 등급 1 의 이유 (`evidence::Gap` 의 수) — 칩이 「명령 없음」 과 「안 봤다고 적음」 을 가른다.
    /// TS 는 선택 속성(`TermStatus.app` 과 같은 까닭).
    #[specta(optional)]
    pub evidence_gap: Option<u8>,
    pub proof: Option<String>,
    /// 만들 때만 — `.worktreeinclude` 로 레인에 복사한 git 무시 파일의 이름(`race_include`). 내용은 싣지 않는다.
    /// TS 는 선택 속성(`TermStatus.app` 과 같은 까닭) — 목록(`lanes`)에는 없다.
    #[specta(optional)]
    pub included: Option<Vec<String>>,
}

impl RaceLane {
    fn bare(name: String, path: String, branch: String) -> Self {
        Self {
            name,
            path,
            branch,
            files: 0,
            added: 0,
            removed: 0,
            journals: 0,
            journal_title: None,
            evidence: 0,
            evidence_gap: None,
            proof: None,
            included: None,
        }
    }
}

pub(super) fn run(dir: &Path, args: &[&str]) -> Result<String, String> {
    let out = safe::output(&mut safe::cmd(dir, args)).map_err(|e| e.to_string())?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if err.is_empty() {
            format!("git {} failed", args[0])
        } else {
            err
        });
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

/// `git worktree list --porcelain` → (경로, 가지 이름) — 레인 가지만.
pub fn parse_lanes(porcelain: &str) -> Vec<(String, String)> {
    porcelain
        .split("\n\n")
        .filter_map(|block| {
            let mut path = None;
            let mut branch = None;
            for line in block.lines() {
                if let Some(p) = line.strip_prefix("worktree ") {
                    path = Some(p.to_string());
                } else if let Some(b) = line.strip_prefix("branch refs/heads/") {
                    branch = Some(b.to_string());
                }
            }
            match (path, branch) {
                (Some(p), Some(b)) if b.starts_with(BRANCH_PREFIX) => Some((p, b)),
                _ => None,
            }
        })
        .collect()
}

/// 레인을 만든다 — 지금 `HEAD` 에서 `count` 개. 루트에 `.worktreeinclude` 가 있으면 거기 맞는 git 무시 파일
/// (`.env` 따위)을 레인마다 복사한다(`race_include` — 상한 · 건너뛰는 것은 그쪽 머리말).
pub fn start(
    root: &Path,
    base_dir: &Path,
    count: u8,
    stamp: &str,
) -> Result<Vec<RaceLane>, String> {
    let count = count.clamp(MIN_LANES, MAX_LANES);
    run(root, &["rev-parse", "--verify", "HEAD"]).map_err(|_| "no_commit".to_string())?;
    std::fs::create_dir_all(base_dir).map_err(|e| e.to_string())?;
    let include = super::race_include::plan(root);
    let mut made = Vec::new();
    for n in 1..=count {
        let name = format!("{stamp}-{n}");
        let dir = base_dir.join(&name);
        let branch = format!("{BRANCH_PREFIX}{name}");
        let dir_s = dir.to_string_lossy().into_owned();
        if let Err(e) = run(root, &["worktree", "add", "-b", &branch, &dir_s, "HEAD"]) {
            // 반쯤 만든 것은 거둔다 — 남은 레인이 다음 목록에 유령으로 서지 않게.
            for lane in &made {
                let _ = remove(root, lane);
            }
            return Err(e);
        }
        seed_records(root, &dir);
        let mut lane = RaceLane::bare(name, dir_s, branch);
        lane.included = Some(super::race_include::copy_into(root, &dir, &include));
        made.push(lane);
    }
    Ok(made)
}

/// 지금 있는 레인과 각 변경의 크기.
pub fn lanes(root: &Path) -> Result<Vec<RaceLane>, String> {
    let porcelain = run(root, &["worktree", "list", "--porcelain"])?;
    Ok(parse_lanes(&porcelain)
        .into_iter()
        .map(|(path, branch)| {
            let (files, added, removed) =
                stats(root, Path::new(&path), &branch).unwrap_or((0, 0, 0));
            let name = branch.trim_start_matches(BRANCH_PREFIX).to_string();
            let mut lane = RaceLane::bare(name, path, branch);
            (lane.files, lane.added, lane.removed) = (files, added, removed);
            read_evidence(root, &mut lane);
            lane
        })
        .collect())
}

/// 레인의 기준 커밋 — 가지를 만든 자리(그 뒤 레인이 커밋했어도, 원래 쪽이 나아갔어도).
fn base_of(root: &Path, branch: &str) -> Result<String, String> {
    Ok(run(root, &["merge-base", branch, "HEAD"])?
        .trim()
        .to_string())
}

/// 레인의 모든 변경(커밋 · 미커밋 · 새 파일)을 레인 자신의 인덱스에 올린 뒤 기준과 비교한다.
/// `.oculpm` 을 git 에 올리지 않은 저장소면 레인의 기록 폴더는 [`seed_records`] 가 심은 것이다 — 코드
/// 변경이 아니므로 크기 · 보기 · 가져오기에서 뺀다(가져오면 원래 쪽 config.toml 과 부딪친다).
const NO_RECORDS: &str = ":(exclude).oculpm";

fn records_tracked(root: &Path) -> bool {
    run(root, &["ls-files", "--", ".oculpm"]).is_ok_and(|out| !out.trim().is_empty())
}

fn staged_diff(root: &Path, lane: &Path, branch: &str, extra: &[&str]) -> Result<String, String> {
    let base = base_of(root, branch)?;
    let tracked = records_tracked(root);
    let scope: &[&str] = if tracked {
        &[]
    } else {
        &["--", ".", NO_RECORDS]
    };
    let mut add = vec!["add", "-A"];
    add.extend_from_slice(scope);
    run(lane, &add)?;
    let mut args = vec!["diff", "--cached"];
    args.extend_from_slice(extra);
    args.push(&base);
    args.extend_from_slice(scope);
    run(lane, &args)
}

/// 레인에 기록 폴더를 심는다 — 원래 프로젝트는 추적 중인데 레인 checkout 에 `.oculpm` 이 없으면(git 에
/// 안 올린 저장소). 없으면 MCP 도구가 모두 거절해 레인의 Claude 가 일지를 못 쓴다. 설정(언어 · 시간대)만
/// 옮긴다 — 일지 · 계획은 레인이 새로 쓴다.
fn seed_records(root: &Path, lane: &Path) {
    let (from, to) = (root.join(".oculpm"), lane.join(".oculpm"));
    if !from.is_dir() || to.exists() {
        return;
    }
    if std::fs::create_dir_all(&to).is_ok() {
        let _ = std::fs::copy(from.join("config.toml"), to.join("config.toml"));
    }
}

/// 레인을 만든 뒤 그 안에서 쓰인 일지 — 수 · 가장 최근 것의 제목 · 증거 등급 · 검증 칸 끝 줄.
///
/// 「레인의 것」은 git 으로 가린다. 파일 시각으로 가리던 때(레인 `.git` 파일 뒤에 쓰인 것)는 기록을 git 에
/// 올리는 저장소에서 checkout 이 옛 일지를 `.git` 보다 몇 ms 늦게 써, 옛 일지가 전부 새 것으로 세어졌다
/// (레드팀 10-31). 올리는 저장소: 기준 커밋에서 레인이 더하거나 고친 일지. 안 올리는 저장소: 심은 폴더라
/// 거기 있는 일지가 전부 레인의 것이다.
fn read_evidence(root: &Path, lane: &mut RaceLane) {
    let dir = Path::new(&lane.path);
    let paths: Vec<PathBuf> = if records_tracked(root) {
        let Ok(base) = base_of(root, &lane.branch) else {
            return;
        };
        if run(dir, &["add", "-A", "--", ".oculpm/journal"]).is_err() {
            return;
        }
        let names = run(
            dir,
            &[
                "diff",
                "--cached",
                "--name-only",
                "--diff-filter=AM",
                &base,
                "--",
                ".oculpm/journal",
            ],
        )
        .unwrap_or_default();
        names
            .lines()
            .filter(|l| l.ends_with(".md"))
            .map(|l| dir.join(l))
            .collect()
    } else {
        let mut all = Vec::new();
        let journal = dir.join(".oculpm").join("journal");
        for day in std::fs::read_dir(&journal).into_iter().flatten().flatten() {
            for kind in std::fs::read_dir(day.path())
                .into_iter()
                .flatten()
                .flatten()
            {
                for f in std::fs::read_dir(kind.path())
                    .into_iter()
                    .flatten()
                    .flatten()
                {
                    if f.path().extension().is_some_and(|e| e == "md") {
                        all.push(f.path());
                    }
                }
            }
        }
        all
    };
    let fresh: Vec<(std::time::SystemTime, PathBuf)> = paths
        .into_iter()
        .filter_map(|p| Some((std::fs::metadata(&p).and_then(|m| m.modified()).ok()?, p)))
        .collect();
    lane.journals = fresh.len() as u32;
    let Some((_, newest)) = fresh.into_iter().max_by_key(|(when, _)| *when) else {
        return;
    };
    let Ok(raw) = std::fs::read_to_string(&newest) else {
        return;
    };
    let (_, body) = crate::oculpm::frontmatter::parse_frontmatter_and_body(&raw);
    let title = crate::oculpm::markdown::parse_body(&body).title;
    lane.journal_title = (!title.is_empty()).then_some(title);
    lane.evidence = crate::oculpm::evidence::evidence_level(&body);
    lane.evidence_gap = crate::oculpm::evidence::evidence_gap(&body).map(|g| g.code());
    lane.proof = crate::oculpm::evidence::verification_section(&body).and_then(proof_line);
}

/// 검증 칸의 끝 줄 — 결과가 보통 거기 있다. 목록 기호 · 백틱을 걷고 120자에서 자른다. `미확인:` 줄은
/// 결과가 아니라 사람이 볼 것이라 건너뛴다(템플릿 v22).
pub(super) fn proof_line(section: &str) -> Option<String> {
    let line = section
        .lines()
        .map(|l| l.trim().trim_start_matches(['-', '*']).trim())
        .rfind(|l| {
            !l.is_empty() && !l.starts_with('#') && !crate::oculpm::evidence::is_unverified_line(l)
        })?
        .replace('`', "");
    let mut out: String = line.chars().take(120).collect();
    if line.chars().count() > 120 {
        out.push('…');
    }
    Some(out)
}

fn stats(root: &Path, lane: &Path, branch: &str) -> Result<(u32, u32, u32), String> {
    let numstat = staged_diff(root, lane, branch, &["--numstat"])?;
    let (mut files, mut added, mut removed) = (0, 0, 0);
    for line in numstat.lines() {
        let mut cols = line.split('\t');
        let a = cols.next().and_then(|v| v.parse::<u32>().ok()).unwrap_or(0);
        let r = cols.next().and_then(|v| v.parse::<u32>().ok()).unwrap_or(0);
        files += 1;
        added += a;
        removed += r;
    }
    Ok((files, added, removed))
}

/// 이 프로젝트의 레인 하나 — 아니면 거절(터미널 cwd · 보기 · 고르기가 모두 이것으로 확인한다).
pub fn find(root: &Path, path: &Path) -> Result<RaceLane, String> {
    let want = std::fs::canonicalize(path).map_err(|_| "not_a_lane".to_string())?;
    let porcelain = run(root, &["worktree", "list", "--porcelain"])?;
    parse_lanes(&porcelain)
        .into_iter()
        .find(|(p, _)| std::fs::canonicalize(p).is_ok_and(|c| c == want))
        .map(|(path, branch)| {
            RaceLane::bare(
                branch.trim_start_matches(BRANCH_PREFIX).to_string(),
                path,
                branch,
            )
        })
        .ok_or_else(|| "not_a_lane".to_string())
}

/// 레인의 변경 — 보기용 글(바이너리는 「Binary files differ」 한 줄).
pub fn patch(root: &Path, lane: &RaceLane) -> Result<String, String> {
    staged_diff(root, Path::new(&lane.path), &lane.branch, &[])
}

/// 고른 레인의 변경을 원래 작업 폴더에 커밋 전 변경으로 옮긴다. 원래 쪽에 겹치는 변경이 있으면
/// git 이 거절한 말 그대로 돌려준다(아무것도 바뀌지 않는다).
pub fn take(root: &Path, lane: &RaceLane, scratch: &Path) -> Result<(), String> {
    let diff = staged_diff(root, Path::new(&lane.path), &lane.branch, &["--binary"])?;
    if diff.trim().is_empty() {
        return Err("empty_lane".to_string());
    }
    std::fs::create_dir_all(scratch).map_err(|e| e.to_string())?;
    let file = scratch.join(format!("{}.patch", lane.name));
    std::fs::write(&file, diff).map_err(|e| e.to_string())?;
    let file_s = file.to_string_lossy().into_owned();
    let applied = run(root, &["apply", "--whitespace=nowarn", &file_s]);
    let _ = std::fs::remove_file(&file);
    applied.map(|_| ())
}

fn remove(root: &Path, lane: &RaceLane) -> Result<(), String> {
    run(root, &["worktree", "remove", "--force", &lane.path])?;
    run(root, &["branch", "-D", &lane.branch])?;
    Ok(())
}

/// 레인을 모두 지운다 — worktree 와 가지째. 지운 수.
pub fn clear(root: &Path) -> Result<u32, String> {
    let all = lanes(root)?;
    let mut n = 0;
    for lane in &all {
        if remove(root, lane).is_ok() {
            n += 1;
        }
    }
    // 지운 worktree 의 관리 기록도 정리한다(폴더를 손으로 지운 경우).
    let _ = run(root, &["worktree", "prune"]);
    Ok(n)
}

/// 레인 폴더의 자리 — 앱 데이터 폴더 아래 프로젝트별.
pub fn base_dir(app_data: &Path, project_id: u32) -> PathBuf {
    app_data.join("races").join(format!("p{project_id}"))
}

/// 「모두 정리」 전 미리보기 — 레인마다 크기 · 마지막으로 바뀐 때(파일 시스템을 걸어서, 상한 있게).
#[path = "race_size.rs"]
pub mod size;

#[cfg(test)]
#[path = "race_tests.rs"]
mod tests;
