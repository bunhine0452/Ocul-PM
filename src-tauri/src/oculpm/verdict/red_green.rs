//! 빨강 → 초록 — 같은 확인 명령이 그 대화 안에서 실패한 뒤 통과했다는 **사실**
//! (플랜 `dev-bench-20261212` {#red-green}).
//!
//! # 무엇을 보이나
//!
//! 일지 하나의 몫은 명령 원장([`super::command_ledger`])에서 그 일지의 표지와 앞 표지 사이에 돈 명령이다.
//! 그 가운데 확인 명령(이 프로젝트 계획의 `**확인 명령:**` 줄, 또는 그 일지 검증 칸의 백틱 명령)을 품은 것을
//! **글 그대로** 묶어, 같은 글의 명령이 실패한 적이 있고 그 묶음의 마지막 실행이 통과면 그 명령과 두 시각을 준다.
//!
//! # 판정이 아니다
//!
//! 판정 줄(`판정 ✓|✗`)은 에이전트의 것이다(11-15). 이것은 그 줄을 바꾸지도, 통과를 증명하지도 않는다 — 원장이
//! 본 종료 코드의 차례만 말한다. 처음부터 통과했거나 마지막이 실패면 아무것도 주지 않는다(영수증 규칙 1).
//!
//! # 틀리는 방향
//!
//! 덜 말한다: 글이 한 글자라도 다른 명령은 다른 명령이다(`cargo test` 실패 → `cargo test --lib` 통과는 아니다).
//! 원장이 없거나(이 기능 전의 대화 · 훅 밖의 에이전트) 일지가 도구로 쓰이지 않아 표지가 없으면 말하지 않는다.

use std::path::Path;

use super::command_ledger::{self, Event, Ledger};
use crate::oculpm::evidence;
use crate::oculpm::frontmatter::parse_frontmatter_and_body;
use crate::oculpm::planner::{done_when, log_archive, paths};

/// 검증 칸의 백틱 조각을 확인 명령으로 볼 최소 글자 수 — `ls` 같은 조각이 아무 명령에나 맞지 않게.
const MIN_SPAN_CHARS: usize = 5;

/// 실패한 뒤 통과한 확인 명령 하나.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, specta::Type)]
pub struct RedGreen {
    /// 그 명령 — 원장의 글(가려지고 300자에서 잘렸을 수 있다), 공백은 하나로 접었다.
    pub command: String,
    /// 그 통과 앞의 마지막 실패 시각 (원장이 시각을 모르면 `null`).
    pub failed_at: Option<String>,
    /// 그 실패 뒤 첫 통과 시각.
    pub passed_at: Option<String>,
}

/// 일지 하나(일지 폴더 기준 경로)의 빨강 → 초록. 모르거나 없으면 `None`.
pub fn red_green(root: &Path, journal: &str) -> Option<RedGreen> {
    let plain = journal.ends_with(".md")
        && journal
            .split('/')
            .all(|p| !p.is_empty() && p != "." && p != "..");
    if !plain {
        return None;
    }
    let text = std::fs::read_to_string(root.join(".oculpm").join("journal").join(journal)).ok()?;
    let (fm, body) = parse_frontmatter_and_body(&text);
    let conversation = fm.parsed?.agent.session?;
    let ledger = command_ledger::load(root, conversation.trim())?;
    let checks = check_commands(root, &body);
    if checks.is_empty() {
        return None;
    }
    red_green_in(window_of(&ledger, journal)?, &checks)
}

/// 이 일지의 몫 — 앞 일지 표지 뒤부터 이 일지 표지 앞까지.
fn window_of<'a>(ledger: &'a Ledger, journal: &str) -> Option<&'a [Event]> {
    let at = ledger
        .events
        .iter()
        .position(|e| matches!(e, Event::Journal { path, .. } if path == journal))?;
    let start = ledger.events[..at]
        .iter()
        .rposition(|e| matches!(e, Event::Journal { .. }))
        .map_or(0, |i| i + 1);
    Some(&ledger.events[start..at])
}

/// 확인 명령으로 볼 글 — 계획들의 `**확인 명령:**` 줄과 이 일지 검증 칸의 백틱 명령, 공백을 접어서.
fn check_commands(root: &Path, body: &str) -> Vec<String> {
    let mut out = plan_checks(root);
    if let Some(section) = evidence::verification_section(body) {
        out.extend(
            section
                .split('`')
                .skip(1)
                .step_by(2)
                .filter(|s| s.trim().chars().count() >= MIN_SPAN_CHARS)
                .map(fold),
        );
    }
    out.sort();
    out.dedup();
    out
}

/// 이 프로젝트의 계획들이 적은 확인 명령, 공백을 접어서.
pub(super) fn plan_checks(root: &Path) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(paths::planner_dir(root)) {
        for path in rd.flatten().map(|e| e.path()) {
            if !log_archive::is_plan_path(&path) {
                continue;
            }
            let check = std::fs::read_to_string(&path)
                .ok()
                .and_then(|md| done_when::check_command(&md));
            if let Some(check) = check {
                out.push(fold(&check));
            }
        }
    }
    out.sort();
    out.dedup();
    out
}

fn fold(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// 창 안의 확인 명령을 글마다 묶어, 마지막 실행이 통과이고 그 앞에 실패가 있는 것 — 여럿이면 가장 늦게 끝난 것.
fn red_green_in(window: &[Event], checks: &[String]) -> Option<RedGreen> {
    // (글, [(창 안의 자리, 통과?, 시각)])
    type Runs<'a> = Vec<(usize, bool, Option<&'a str>)>;
    let mut groups: Vec<(String, Runs<'_>)> = Vec::new();
    for (i, e) in window.iter().enumerate() {
        let Event::Cmd { cmd, ok, at, .. } = e else {
            continue;
        };
        let text = fold(cmd);
        if !checks.iter().any(|c| text.contains(c.as_str())) {
            continue;
        }
        let run = (i, *ok, at.as_deref());
        match groups.iter_mut().find(|(t, _)| *t == text) {
            Some((_, runs)) => runs.push(run),
            None => groups.push((text, vec![run])),
        }
    }
    groups
        .into_iter()
        .filter_map(|(command, runs)| {
            let &(last, last_ok, _) = runs.last()?;
            if !last_ok {
                return None;
            }
            let fail = runs.iter().rposition(|(_, ok, _)| !ok)?;
            let pass = runs[fail + 1..].iter().find(|(_, ok, _)| *ok)?;
            let found = RedGreen {
                command,
                failed_at: runs[fail].2.map(str::to_string),
                passed_at: pass.2.map(str::to_string),
            };
            Some((last, found))
        })
        .max_by_key(|(last, _)| *last)
        .map(|(_, found)| found)
}

#[cfg(test)]
mod tests {
    use super::*;

    const JOURNAL: &str = "20261212/Bugs/2200_bug_x.md";

    fn cmd(id: &str, at: &str, text: &str, ok: bool) -> Event {
        Event::Cmd {
            id: id.into(),
            at: Some(at.into()),
            cmd: text.into(),
            ok,
        }
    }

    fn mark(id: &str, path: &str) -> Event {
        Event::Journal {
            id: id.into(),
            at: None,
            path: path.into(),
        }
    }

    /// 일지 · 원장 · (있으면) 계획을 디스크에 놓는다 — 앱이 읽는 그 자리들.
    fn project(
        events: Vec<Event>,
        verification: &str,
        plan_check: Option<&str>,
    ) -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let file = root.join(".oculpm/journal").join(JOURNAL);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        let fm = "---\nschema_version: 1\ntype: bug\nslug: \"x\"\nstatus: done\n\
                  created_at: \"2026-12-12T22:00:00+09:00\"\nsession_id: \"20261212-001\"\n\
                  agent:\n  id: \"claude-code\"\n  session: \"c-1\"\nlanguage: \"ko\"\n\
                  verified_by_user: false\nfiles_touched: []\nrelated: []\ntags: []\n---\n";
        std::fs::write(
            &file,
            format!("{fm}[x] 판정: 고친다\n\n## 검증\n{verification}\n"),
        )
        .unwrap();
        let ledger = Ledger {
            v: 1,
            conversation: "c-1".into(),
            events,
            facts: None,
        };
        let dir_l = root.join(command_ledger::LEDGER_DIR);
        std::fs::create_dir_all(&dir_l).unwrap();
        std::fs::write(
            dir_l.join("c-1.json"),
            serde_json::to_string(&ledger).unwrap(),
        )
        .unwrap();
        if let Some(check) = plan_check {
            let planner = root.join(".oculpm/planner");
            std::fs::create_dir_all(&planner).unwrap();
            std::fs::write(
                planner.join("p.md"),
                format!("---\noculpm_plan: v1\nid: p\n---\n\n**확인 명령:** {check}\n"),
            )
            .unwrap();
        }
        dir
    }

    const T1: &str = "2026-12-12T13:00:00.000Z";
    const T2: &str = "2026-12-12T13:05:00.000Z";
    const T3: &str = "2026-12-12T13:09:00.000Z";

    /// 골자 — 검증 칸의 명령이 같은 글로 실패한 뒤 통과했으면 그 명령과 두 시각이다.
    #[test]
    fn the_same_check_failing_then_passing_is_a_fact() {
        let dir = project(
            vec![
                cmd("b1", T1, "cd src-tauri && cargo test --lib verdict", false),
                cmd("b2", T2, "git diff", true),
                cmd("b3", T3, "cd src-tauri &&  cargo test --lib verdict", true),
                mark("j1", JOURNAL),
            ],
            "`cargo test --lib verdict` → 82 passed",
            None,
        );
        assert_eq!(
            red_green(dir.path(), JOURNAL),
            Some(RedGreen {
                command: "cd src-tauri && cargo test --lib verdict".into(),
                failed_at: Some(T1.into()),
                passed_at: Some(T3.into()),
            })
        );
    }

    /// 처음부터 통과 · 마지막이 실패 · 글이 다른 명령 · 확인 명령이 아닌 것은 아무것도 아니다.
    #[test]
    fn a_clean_pass_a_final_failure_or_a_different_command_says_nothing() {
        let check = "`cargo test` 통과";
        for events in [
            vec![cmd("b1", T1, "cargo test", true), mark("j1", JOURNAL)],
            vec![
                cmd("b1", T1, "cargo test", false),
                cmd("b2", T2, "cargo test", true),
                cmd("b3", T3, "cargo test", false),
                mark("j1", JOURNAL),
            ],
            vec![
                cmd("b1", T1, "cargo test", false),
                cmd("b2", T2, "cargo test --lib", true),
                mark("j1", JOURNAL),
            ],
            vec![
                cmd("b1", T1, "ls -la", false),
                cmd("b2", T2, "ls -la", true),
                mark("j1", JOURNAL),
            ],
        ] {
            let dir = project(events.clone(), check, None);
            assert_eq!(red_green(dir.path(), JOURNAL), None, "{events:?}");
        }
    }

    /// 앞 일지의 몫은 이 일지의 것이 아니다 — 실패가 앞 표지 앞에 있으면 이 일지에는 처음부터 통과다.
    #[test]
    fn the_window_starts_after_the_previous_journal() {
        let dir = project(
            vec![
                cmd("b1", T1, "cargo test", false),
                mark("j0", "20261212/Bugs/2100_bug_w.md"),
                cmd("b2", T2, "cargo test", true),
                mark("j1", JOURNAL),
            ],
            "`cargo test` 통과",
            None,
        );
        assert_eq!(red_green(dir.path(), JOURNAL), None);
    }

    /// 계획의 확인 명령도 확인 명령이다 — 검증 칸에 백틱이 없어도.
    #[test]
    fn a_plan_check_command_counts_as_a_check() {
        let check = "pnpm lint && pnpm test";
        let dir = project(
            vec![
                cmd("b1", T1, check, false),
                cmd("b2", T2, check, true),
                mark("j1", JOURNAL),
            ],
            "린트와 시험이 통과했다",
            Some(check),
        );
        let got = red_green(dir.path(), JOURNAL).expect("red → green");
        assert_eq!(got.command, check);
    }

    /// 원장에 이 일지의 표지가 없으면(도구 밖에서 쓴 일지) · 이상한 경로면 말하지 않는다.
    #[test]
    fn no_mark_or_an_odd_path_says_nothing() {
        let dir = project(
            vec![
                cmd("b1", T1, "cargo test", false),
                cmd("b2", T2, "cargo test", true),
            ],
            "`cargo test` 통과",
            None,
        );
        assert_eq!(red_green(dir.path(), JOURNAL), None);
        assert_eq!(red_green(dir.path(), "../x.md"), None);
        assert_eq!(red_green(dir.path(), "20261212/Bugs/none.md"), None);
    }
}
