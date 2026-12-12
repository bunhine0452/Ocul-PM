//! 증거 대조 — 일지의 검증 칸이 「돌렸다」 고 적은 명령이 **그 대화의 실행 기록**에 있는가
//! (플랜 `trend-gap-20261205` {#claims-gate}).
//!
//! # 왜
//!
//! 검증 칸의 증거 등급([`crate::oculpm::evidence`])은 일지 본문만 읽는다. `cargo test 통과` 라고
//! 적혀 있으면 증거로 세지만, 그 명령이 실제로 돌았는지는 아무도 보지 않았다 — 증거가 여전히
//! 에이전트의 말이었다. 같은 대화의 트랜스크립트에는 그 대화가 부른 셸 명령이 적혀 있다(1차
//! 출처). 둘을 견줘 **적었는데 돈 흔적이 없는** 명령을 대화당 한 번 짚는다.
//!
//! # 앱은 판정을 내리지 않는다
//!
//! 확인 게이트([`super::check`])와 같다. 명령을 돌리지도, 결과를 읽지도, 일지를 고치지도 않는다.
//! 「돌리고 결과로 고쳐 적어라, 다른 곳에서 돌았으면 어디서인지 적어라」 고 말할 뿐이다. 통과 ·
//! 실패가 맞는지도 견주지 않는다 — `a && b` 의 종료 코드는 어느 쪽 것인지 말해 주지 않는다.
//!
//! # 틀리는 방향
//!
//! **덜 붙잡는** 쪽으로만 틀린다. 다음은 전부 침묵이다:
//!
//! - 트랜스크립트가 없거나, 이 대화가 편집 도구로 고친 파일이 없다 (기록만 대신 쓰는 대화 ·
//!   우리가 못 읽는 형식의 에이전트)
//! - 이 대화가 서브에이전트 · 워크플로를 불렀다 — 명령이 거기서 돌았을 수 있고 그 기록은 다른 파일이다
//! - 검증 칸이 다른 곳(CI · 러너 · 서브에이전트 · 이전 대화)을 말한다, 또는 스스로 안 봤다고 적었다
//! - 명령을 넓게 맞춘다 — `cargo nextest` 는 `cargo test` 를, `pnpm build` 는 `tsc` 를 돌린 것으로 센다
//!
//! 못 잡는 것도 있다: 감싸는 스크립트(`make check`)로 돌린 명령은 이름이 안 보여 한 번 짚인다.
//! 그때는 검증 칸에 어디서 돌았는지 한 줄 적고 지나가면 된다 — 막지 않는다.

use std::path::Path;
use std::sync::OnceLock;

use regex::Regex;

use super::transcript::Transcript;
use crate::oculpm::evidence;
use crate::oculpm::file_guard::{FileGuard, GuardPolicy};

/// 명령 묶음 하나 — (보여 줄 이름, 검증 칸에서 찾는 말, 실행한 명령에서 찾는 말).
///
/// 검증 칸 쪽 목록은 [`evidence::command_without_result`] 의 명령 이름과 같은 범위다. 실행 쪽은
/// 일부러 넓다 — 넓을수록 덜 붙잡는다.
const FAMILIES: [(&str, &str, &str); 10] = [
    ("cargo test", r"cargo test", r"(?s)cargo\b.*\b(nex)?test"),
    ("cargo clippy", r"cargo clippy", r"(?s)cargo\b.*\bclippy"),
    (
        "cargo build",
        r"cargo build",
        r"(?s)cargo\b.*\b(build|test|check|clippy|run)\b|tauri (build|dev)",
    ),
    (
        "cargo check",
        r"cargo check",
        r"(?s)cargo\b.*\b(check|build|test|clippy)\b",
    ),
    ("cargo fmt", r"cargo fmt", r"(?s)cargo\b.*\bfmt\b|rustfmt"),
    (
        "pnpm test",
        r"pnpm (test|vitest)|\bvitest\b|npm (run )?test",
        r"(?s)vitest|jest|\b(pnpm|npm|yarn|bun)\b.*\btest",
    ),
    (
        "pnpm typecheck",
        r"pnpm typecheck|\btsc\b",
        r"(?s)typecheck|\btsc\b|\b(pnpm|npm|yarn|bun)\b.*\bbuild\b",
    ),
    ("pnpm lint", r"pnpm lint", r"lint"),
    (
        "pnpm build",
        r"pnpm (build|tauri build)",
        r"(?s)\b(pnpm|npm|yarn|bun)\b.*\bbuild\b|vite build|tauri build",
    ),
    (
        "pytest",
        r"pytest",
        r"pytest|python3? -m unittest|\btox\b|\bnox\b",
    ),
];

struct Family {
    name: &'static str,
    claimed: Regex,
    ran: Regex,
}

fn families() -> &'static [Family] {
    static F: OnceLock<Vec<Family>> = OnceLock::new();
    F.get_or_init(|| {
        FAMILIES
            .iter()
            .map(|(name, claimed, ran)| Family {
                name,
                claimed: Regex::new(claimed).expect("regex"),
                ran: Regex::new(ran).expect("regex"),
            })
            .collect()
    })
}

/// 검증 칸이 「여기서 돌린 것이 아니다」 라고 말하는 낱말 — 있으면 그 일지는 견주지 않는다.
fn elsewhere() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| {
        Regex::new(
            r"(^|[^A-Za-z])CI([^A-Za-z]|$)|러너|(?i:runner|github|workflow|subagent)|깃허브|\bgh (run|pr)\b|워크플로|release run|서브에이전트|레인|(병렬|이전|옆|다른) (세션|대화)",
        )
        .expect("regex")
    })
}

/// 셸 명령 하나가 돌린 것으로 셀 묶음 — [`FAMILIES`] 자리의 비트.
pub fn ran_mask(command: &str) -> u32 {
    families()
        .iter()
        .enumerate()
        .filter(|(_, f)| f.ran.is_match(command))
        .fold(0, |mask, (i, _)| mask | (1 << i))
}

/// 일지 본문의 검증 칸이 적은 명령 묶음 가운데 `ran`(이 대화가 그때까지 돌린 것)에 없는 것.
///
/// 검증 칸이 없거나, 스스로 안 봤다고 적었거나, 다른 곳에서 돌았다고 말하면 빈 목록이다.
pub fn unseen(body: &str, ran: u32) -> Vec<&'static str> {
    let Some(section) = evidence::verification_section(body) else {
        return Vec::new();
    };
    if evidence::admits_unverified(section) || elsewhere().is_match(section) {
        return Vec::new();
    }
    families()
        .iter()
        .enumerate()
        .filter(|(i, f)| ran & (1 << i) == 0 && f.claimed.is_match(section))
        .map(|(_, f)| f.name)
        .collect()
}

/// 앞선 기록이 안 것 — `prior`(명령 원장에만 남은 명령의 묶음)에 든 명령은 짚지 않는다. 다 빠진 일지는 내린다.
pub fn credit_prior(claims: &mut Vec<UnseenClaim>, prior: u32) {
    if prior == 0 {
        return;
    }
    let ran: Vec<&str> = families()
        .iter()
        .enumerate()
        .filter(|(i, _)| prior & (1 << i) != 0)
        .map(|(_, f)| f.name)
        .collect();
    for c in claims.iter_mut() {
        c.commands.retain(|name| !ran.contains(name));
    }
    claims.retain(|c| !c.commands.is_empty());
}

/// 검증 칸에 적힌 명령이 실행 기록에 없는 일지 하나.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnseenClaim {
    /// 일지 제목 (도구 인자 그대로).
    pub title: String,
    /// 적혔는데 못 찾은 명령 묶음의 이름.
    pub commands: Vec<&'static str>,
    /// 그 일지의 자리 — 일지 폴더 기준. 도구 결과에서 못 읽었으면 `None`(오늘 화면에 세우지 못한다).
    pub journal: Option<String>,
}

/// 이의 — 이 대화가 쓴 일지 가운데 검증 칸의 명령을 실행 기록에서 못 찾은 것들.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ClaimObjection {
    pub journals: Vec<UnseenClaim>,
}

/// 트랜스크립트 하나로 이의를 정한다. 순수하다 — 디스크를 읽지 않는다.
pub fn objection(read: &Transcript) -> Option<ClaimObjection> {
    if read.unseen_claims.is_empty() || read.used_subagent || !read.has_edits() {
        return None;
    }
    Some(ClaimObjection {
        journals: read.unseen_claims.clone(),
    })
}

impl ClaimObjection {
    /// 게이트가 stderr 로 내보내는 전문.
    pub fn message(&self) -> String {
        const SHOWN: usize = 3;
        let mut lines = vec![format!(
            "oculpm 확인 게이트: 이 대화에서 쓴 일지 {}편의 검증 칸에 적힌 명령이 이 대화의 실행 기록에 없습니다.",
            self.journals.len()
        )];
        for j in self.journals.iter().take(SHOWN) {
            lines.push(format!("  {} — {}", j.title, j.commands.join(" · ")));
        }
        if self.journals.len() > SHOWN {
            lines.push(format!("  외 {}편", self.journals.len() - SHOWN));
        }
        lines.push(
            "- 그 명령을 지금 돌리고, 결과의 끝 줄로 그 일지의 검증 칸을 고쳐 적으세요. \
             돌리지 않은 명령을 통과했다고 적은 것은 증거가 아닙니다."
                .to_string(),
        );
        lines.push(
            "- 다른 곳에서 돌았다면(CI · 서브에이전트 · 이전 대화 · 감싸는 스크립트) 어디서 돌았는지 \
             검증 칸에 한 줄 적고 계속하세요 (이 게이트는 대화당 한 번만 뜹니다)."
                .to_string(),
        );
        lines.join("\n")
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// 원장 — 게이트가 짚은 일지를 사람이 보는 자리(오늘 화면)로 넘긴다 ({#claims-today})
// ─────────────────────────────────────────────────────────────────────────────

/// 게이트가 짚은 일지를 한 줄씩 적는 파일 (프로젝트 루트 기준, git 이 무시하는 훅 폴더).
pub const UNSEEN_REL: &str = ".oculpm/hooks/claims-unseen.jsonl";
/// 이 줄 수를 넘으면 최근 절반만 남긴다 (`ledger::append` 와 같은 규칙).
const LEDGER_MAX_LINES: usize = 200;

/// 원장의 한 줄이자 화면에 넘기는 한 건 — 검증 칸에 적힌 명령을 실행 기록에서 못 찾은 일지.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct UnseenClaimSignal {
    /// 게이트가 짚은 시각 (UTC ISO).
    pub ts: String,
    /// 그 일지를 쓴 대화 id.
    pub session_id: String,
    /// 일지 폴더 기준 경로 (`20261205/Bugs/1000_bug_x.md`).
    pub journal: String,
    pub title: String,
    /// 적혔는데 못 찾은 명령 묶음의 이름.
    pub commands: Vec<String>,
}

impl JournalRow for UnseenClaimSignal {
    fn ts(&self) -> &str {
        &self.ts
    }
    fn journal(&self) -> &str {
        &self.journal
    }
    fn has_content(&self) -> bool {
        !self.commands.is_empty()
    }
}

/// 이의에 든 일지를 원장에 더한다. 자리를 모르는 일지는 적지 않는다 — 화면이 가리킬 곳이 없다.
/// 모든 실패는 무해하다(그 줄을 버린다).
pub fn append_unseen(
    root: &Path,
    conversation: &str,
    objection: &ClaimObjection,
    now: crate::clock::Timestamp,
) {
    let ts = crate::clock::rfc3339_z(now);
    let rows: Vec<UnseenClaimSignal> = objection
        .journals
        .iter()
        .filter_map(|j| {
            Some(UnseenClaimSignal {
                ts: ts.clone(),
                session_id: conversation.to_string(),
                journal: j.journal.clone()?,
                title: j.title.clone(),
                commands: j.commands.iter().map(|c| c.to_string()).collect(),
            })
        })
        .collect();
    append_rows(root, UNSEEN_REL, ".claims-unseen.lock", &rows, now);
}

/// 최근 `days` 일 안에 짚인 일지 가운데 **아직 그대로인** 것 — 일지마다 가장 새 줄 하나, 새것이 위.
///
/// 해소는 파일이 말한다: 짚인 뒤에 그 일지가 고쳐졌으면(mtime 이 더 새롭다) 검증 칸을 다시 쓴 것으로
/// 보고 내린다. 일지가 지워졌어도 내린다. 고쳐 적은 내용이 맞는지는 보지 않는다 — 그것은 사람의 몫이다.
pub fn unseen_signals(root: &Path, days: u32) -> Vec<UnseenClaimSignal> {
    recent_unresolved(root, UNSEEN_REL, days)
}

/// 훅 폴더 원장의 한 줄 — 짚인 시각과 일지 자리를 가진 것 (증거 대조 · 안 적은 행동이 함께 쓴다).
pub(super) trait JournalRow: serde::Serialize + serde::de::DeserializeOwned {
    /// 짚인 시각 (UTC ISO).
    fn ts(&self) -> &str;
    /// 일지 폴더 기준 경로.
    fn journal(&self) -> &str;
    /// 화면에 세울 것이 있는가 (빈 줄은 건너뛴다).
    fn has_content(&self) -> bool;
}

/// 원장 파일에 줄들을 더한다 — 잠금 · [`LEDGER_MAX_LINES`] 를 넘으면 최근 절반만 · 원자적 쓰기.
/// 모든 실패는 무해하다(그 줄을 버린다).
pub(super) fn append_rows<T: JournalRow>(
    root: &Path,
    rel: &str,
    lock_name: &str,
    rows: &[T],
    now: crate::clock::Timestamp,
) {
    let lines: Vec<String> = rows
        .iter()
        .filter_map(|r| serde_json::to_string(r).ok())
        .collect();
    if lines.is_empty() {
        return;
    }
    let path = root.join(rel);
    let Some(dir) = path.parent() else { return };
    if dir.is_symlink() || path.is_symlink() || std::fs::create_dir_all(dir).is_err() {
        return;
    }
    let lock = dir.join(lock_name);
    let Ok(_guard) = FileGuard::acquire(&lock, now, GuardPolicy::waiting(300)) else {
        return;
    };
    let existing = std::fs::read_to_string(&path).unwrap_or_default();
    let mut kept: Vec<&str> = existing.lines().filter(|l| !l.trim().is_empty()).collect();
    if kept.len() >= LEDGER_MAX_LINES {
        kept = kept[kept.len() - LEDGER_MAX_LINES / 2..].to_vec();
    }
    let mut out = String::new();
    for line in kept.into_iter().chain(lines.iter().map(String::as_str)) {
        out.push_str(line);
        out.push('\n');
    }
    let _ = crate::oculpm::atomic_io::write_atomic(&path, out.as_bytes());
}

/// 원장의 최근 `days` 일 줄 가운데 일지마다 가장 새 것 하나, 아직 그대로인 것만 — 새것이 위.
pub(super) fn recent_unresolved<T: JournalRow>(root: &Path, rel: &str, days: u32) -> Vec<T> {
    let Ok(content) = std::fs::read_to_string(root.join(rel)) else {
        return Vec::new();
    };
    let days = i64::from(days.clamp(1, 365));
    let cutoff = crate::clock::now() - crate::clock::SignedDuration::from_hours(24 * days);
    let journal_root = root.join(".oculpm").join("journal");
    let mut rows: Vec<(crate::clock::Timestamp, T)> = content
        .lines()
        .filter_map(|line| {
            let row: T = serde_json::from_str(line.trim()).ok()?;
            let at = crate::clock::parse_rfc3339(row.ts())?;
            let plain = row
                .journal()
                .split('/')
                .all(|part| !part.is_empty() && part != "." && part != "..");
            (at >= cutoff && plain && row.has_content()).then_some((at, row))
        })
        .collect();
    rows.sort_by_key(|(at, _)| std::cmp::Reverse(*at));
    let mut seen = std::collections::BTreeSet::new();
    rows.into_iter()
        .filter(|(_, r)| seen.insert(r.journal().to_string()))
        .filter(|(at, r)| {
            let modified = std::fs::metadata(journal_root.join(r.journal()))
                .and_then(|m| m.modified())
                .ok()
                .and_then(|m| m.duration_since(std::time::UNIX_EPOCH).ok());
            // 없는 일지는 내린다. 짚인 뒤에 고쳐진 일지도 내린다.
            modified.is_some_and(|m| (m.as_secs() as i64) <= at.as_second())
        })
        .map(|(_, r)| r)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mask(commands: &[&str]) -> u32 {
        commands.iter().fold(0, |m, c| m | ran_mask(c))
    }

    #[test]
    fn a_claimed_command_that_never_ran_is_named() {
        let body = "## 검증\n`cargo test` 312 passed · `pnpm lint` exit 0\n";
        assert_eq!(unseen(body, 0), ["cargo test", "pnpm lint"]);
        assert_eq!(
            unseen(body, mask(&["cd src-tauri && cargo test --lib verdict"])),
            ["pnpm lint"]
        );
        assert!(unseen(body, mask(&["cargo test", "pnpm lint"])).is_empty());
    }

    #[test]
    fn what_ran_is_matched_widely() {
        // 넓게 맞출수록 덜 붙잡는다.
        let ran = mask(&[
            "cargo nextest run",
            "npx vitest run src/__tests__/today_v4.test.tsx",
            "pnpm build",
            "npx eslint .",
        ]);
        let body =
            "## 검증\ncargo test 통과, pnpm test 12 passed, tsc --noEmit exit 0, pnpm lint 초록\n";
        assert!(unseen(body, ran).is_empty(), "{:?}", unseen(body, ran));
        // 줄을 넘긴 명령도 한 명령이다.
        assert!(unseen(
            "## 검증\ncargo test 통과\n",
            mask(&["cd src-tauri &&\n  cargo \\\n  test"])
        )
        .is_empty());
        // 아무 상관 없는 명령은 아무것도 돌린 것이 아니다.
        assert_eq!(mask(&["git status", "ls -la"]), 0);
    }

    #[test]
    fn a_section_that_points_elsewhere_or_admits_it_is_silent() {
        for body in [
            "## 검증\nCI c538bf7e Rust 잡 success — cargo test 전부 통과\n",
            "## 검증\ncargo test 는 GitHub 러너에서 통과\n",
            "## 검증\n서브에이전트가 pnpm test 2008 passed 를 봤다\n",
            "## 검증\n이전 대화에서 cargo test 통과를 확인\n",
            "## 검증\ncargo test 통과. 실기기 확인은 안 했다\n",
            "## Verification\npnpm test passed in the release workflow\n",
        ] {
            assert!(unseen(body, 0).is_empty(), "{body}");
        }
        // 낱말 속의 `ci` 는 CI 가 아니다.
        assert_eq!(
            unseen("## 검증\nspecific 한 경우에 cargo test 통과\n", 0),
            ["cargo test"]
        );
    }

    #[test]
    fn no_section_or_no_command_means_nothing_to_compare() {
        assert!(unseen("## 변경 요약\ncargo test 통과\n", 0).is_empty());
        assert!(unseen("## 검증\n화면을 눈으로 봤다\n", 0).is_empty());
    }

    fn claim(journal: Option<&str>) -> ClaimObjection {
        ClaimObjection {
            journals: vec![UnseenClaim {
                title: "판정: 고친다".into(),
                commands: vec!["cargo test"],
                journal: journal.map(Into::into),
            }],
        }
    }

    fn backdate(path: &Path, secs: u64) {
        let f = std::fs::OpenOptions::new().append(true).open(path).unwrap();
        f.set_modified(std::time::SystemTime::now() - std::time::Duration::from_secs(secs))
            .unwrap();
    }

    /// 짚인 일지는 원장을 거쳐 화면 쪽으로 가고, 그 뒤에 일지를 고치거나 지우면 내려간다.
    #[test]
    fn a_flagged_journal_stays_until_it_is_rewritten_or_removed() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let rel = "20261205/Bugs/1000_bug_x.md";
        let file = root.join(".oculpm/journal").join(rel);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(&file, "## 검증\ncargo test 통과\n").unwrap();
        backdate(&file, 60);

        append_unseen(root, "c1", &claim(Some(rel)), crate::clock::now());
        // 같은 일지가 또 짚여도 한 건이다. 자리를 모르는 일지는 적지 않는다.
        append_unseen(root, "c2", &claim(Some(rel)), crate::clock::now());
        append_unseen(root, "c3", &claim(None), crate::clock::now());
        let got = unseen_signals(root, 1);
        assert_eq!(got.len(), 1, "{got:?}");
        assert_eq!(got[0].journal, rel);
        assert_eq!(got[0].commands, ["cargo test"]);

        // 검증 칸을 고쳐 적었다 — 짚인 뒤의 mtime.
        std::fs::write(&file, "## 검증\ncargo test 12 passed\n").unwrap();
        let f = std::fs::OpenOptions::new()
            .append(true)
            .open(&file)
            .unwrap();
        f.set_modified(std::time::SystemTime::now() + std::time::Duration::from_secs(5))
            .unwrap();
        assert!(unseen_signals(root, 1).is_empty());
        std::fs::remove_file(&file).unwrap();
        assert!(unseen_signals(root, 1).is_empty());
    }

    /// 깨진 줄 · 밖을 가리키는 경로 · 오래된 줄은 조용히 건너뛴다. 원장이 없으면 빈 목록.
    #[test]
    fn broken_escaping_and_old_lines_are_skipped() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        assert!(unseen_signals(root, 1).is_empty());
        std::fs::create_dir_all(root.join(".oculpm/hooks")).unwrap();
        std::fs::write(
            root.join(UNSEEN_REL),
            concat!(
                "{ not json\n",
                r#"{"ts":"2099-01-01T00:00:00Z","session_id":"c","journal":"../../etc/passwd","title":"t","commands":["cargo test"]}"#,
                "\n",
                r#"{"ts":"2020-01-01T00:00:00Z","session_id":"c","journal":"20200101/Bugs/a.md","title":"t","commands":["cargo test"]}"#,
                "\n",
            ),
        )
        .unwrap();
        assert!(unseen_signals(root, 1).is_empty());
    }

    #[test]
    fn the_message_names_the_journal_and_the_way_out() {
        let msg = ClaimObjection {
            journals: vec![UnseenClaim {
                title: "터미널: 붙여넣기를 고친다".into(),
                commands: vec!["cargo test", "pnpm lint"],
                journal: None,
            }],
        }
        .message();
        assert!(
            msg.contains("터미널: 붙여넣기를 고친다 — cargo test · pnpm lint"),
            "{msg}"
        );
        assert!(
            msg.contains("어디서 돌았는지") && msg.contains("대화당 한 번"),
            "{msg}"
        );
    }
}
