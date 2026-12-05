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

use std::sync::OnceLock;

use regex::Regex;

use super::transcript::Transcript;
use crate::oculpm::evidence;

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

/// 검증 칸에 적힌 명령이 실행 기록에 없는 일지 하나.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnseenClaim {
    /// 일지 제목 (도구 인자 그대로).
    pub title: String,
    /// 적혔는데 못 찾은 명령 묶음의 이름.
    pub commands: Vec<&'static str>,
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

    #[test]
    fn the_message_names_the_journal_and_the_way_out() {
        let msg = ClaimObjection {
            journals: vec![UnseenClaim {
                title: "터미널: 붙여넣기를 고친다".into(),
                commands: vec!["cargo test", "pnpm lint"],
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
