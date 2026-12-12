//! 셸 훅이 부르는 진입점 — `oculpm-mcp verdict …`.
//!
//! 새 바이너리를 만들지 않은 이유: 플러그인은 이미 `plugin/oculpm/bin/oculpm-mcp`
//! 셔틀로 설치 위치가 유동적인 실바이너리를 찾아 exec 한다. 판정을 그 셔틀의
//! 서브커맨드로 얹으면 탐색·설치 경로가 **한 벌**로 남는다.
//!
//! 계약은 훅의 것을 그대로 잇는다: 네트워크 없음 · 표준입력을 기다리지 않음 ·
//! 실패는 무해. 사람이 읽을 메시지는 stdout 으로, 판정은 종료 코드로 나간다
//! (셸에서 JSON 을 파싱하지 않아도 되게 — `sh` 의 JSON 파싱은 그 자체가 결함
//! 원천이다).
//!
//! ```text
//! oculpm-mcp verdict --root <dir> --conversation <id> [--transcript <path>] [--ledger]
//!   exit 0   이의 없음 (기록했거나 기록할 것이 없다)
//!   exit 10  이의 — stdout 에 에이전트에게 보여줄 전문
//!   exit 11  판정 불가
//!   exit 2   사용법 오류
//! ```
//!
//! `--transcript` 는 훅 payload 의 `transcript_path` 다. 그 파일에 **그 대화
//! 자신의 편집 도구 호출**이 들어 있어, 옆 대화가 살아 있을 때도 우리 몫만
//! 골라 붙잡을 수 있다 ({#gate-positive-attribution}). 없으면 예전과 같이
//! 옆 대화가 있는 순간 판정 불가다 — 그러니 **선택**이고, 못 읽어도 무해하다.

use std::path::PathBuf;

use super::{collect_with, command_ledger, judge, Verdict};

pub fn run(args: &[String]) -> i32 {
    let mut root: Option<PathBuf> = None;
    let mut conversation: Option<String> = None;
    let mut transcript: Option<PathBuf> = None;
    let mut ledger = false;
    let mut it = args.iter();
    while let Some(a) = it.next() {
        match a.as_str() {
            "--root" => root = it.next().map(PathBuf::from),
            "--conversation" => conversation = it.next().cloned(),
            "--transcript" => transcript = it.next().filter(|p| !p.is_empty()).map(PathBuf::from),
            "--ledger" => ledger = true,
            other => {
                eprintln!(
                    "oculpm-mcp verdict: unknown argument '{other}' \
                     (usage: verdict --root <dir> --conversation <id> \
                     [--transcript <path>] [--ledger])"
                );
                return 2;
            }
        }
    }
    let (Some(root), Some(conversation)) = (root, conversation) else {
        eprintln!("oculpm-mcp verdict: --root 와 --conversation 이 모두 필요합니다");
        return 2;
    };
    if conversation.trim().is_empty() || !root.join(".oculpm").is_dir() {
        // 추적되지 않는 프로젝트·빈 대화 id 는 판정 대상이 아니다.
        return 0;
    }

    let now = crate::clock::now();
    // 트랜스크립트는 한 번만 읽는다 — 판정과 명령 원장(SessionEnd 가 대화의 끝까지 남긴다)이 함께 쓴다.
    let read = transcript.as_deref().map(super::Transcript::read);
    if let Some(read) = &read {
        command_ledger::record(&root, conversation.trim(), read);
    }
    let verdict = judge(&collect_with(
        &root,
        conversation.trim(),
        now.as_second(),
        read.as_ref(),
    ));
    if ledger {
        super::ledger::append(&root, conversation.trim(), &verdict, now);
    }
    if let Verdict::Objection(o) = &verdict {
        println!("{}", o.message());
    }
    verdict.exit_code()
}

/// 확인 이의만 있다 (`gate`).
pub const EXIT_CHECK_OBJECTION: i32 = 12;
/// 배달 이의와 확인 이의가 함께 있다 (`gate`).
pub const EXIT_BOTH_OBJECTIONS: i32 = 13;

/// `oculpm-mcp gate …` — Stop 훅(`delivery-gate.sh`)이 **한 번** 불러 두 판정을 함께 받는다
/// (플랜 `agent-era-20261122` {#check-gate}).
///
/// 배달 판정(`verdict`)과 확인 판정([`super::check`])을 한 프로세스에서, 트랜스크립트를 한 번만
/// 읽어 낸다 — 게이트는 매 턴 도는 자리이고 Windows 의 Git Bash 는 프로세스 하나에 수십 ms 다.
/// `verdict` 를 넓히지 않고 서브커맨드를 따로 둔 까닭: 플러그인만 먼저 올라간 사용자의 옛
/// 바이너리는 모르는 인자에 exit 2 를 내는데, 그때 훅이 예전 `verdict` 로 물러나 배달 게이트를
/// 그대로 지킬 수 있어야 한다.
///
/// ```text
/// oculpm-mcp gate --root <dir> --conversation <id> [--transcript <path>]
///                 [--skip-journal] [--skip-check]
///   exit 0   이의 없음
///   exit 10  배달 이의 (일지가 없다)            — stdout 에 전문
///   exit 12  확인 이의 (판정이 없다 · 일지에 적은 명령이 실행 기록에 없다 ·
///            한 큰 행동이 일지에 없다)                — stdout 에 전문
///   exit 13  둘 다                              — stdout 에 두 전문 (빈 줄로 가른다)
///   exit 11  배달 판정 불가 · 확인 이의 없음
///   exit 2   사용법 오류
/// ```
///
/// `--skip-…` 은 이 대화에서 이미 한 번 뜬 게이트다 — 훅이 플래그 파일로 안다. 배달 판정을
/// 건너뛰면 워킹트리(`git status`)도 읽지 않는다.
pub fn run_gate(args: &[String]) -> i32 {
    let mut root: Option<PathBuf> = None;
    let mut conversation: Option<String> = None;
    let mut transcript: Option<PathBuf> = None;
    let (mut skip_journal, mut skip_check) = (false, false);
    let mut it = args.iter();
    while let Some(a) = it.next() {
        match a.as_str() {
            "--root" => root = it.next().map(PathBuf::from),
            "--conversation" => conversation = it.next().cloned(),
            "--transcript" => transcript = it.next().filter(|p| !p.is_empty()).map(PathBuf::from),
            "--skip-journal" => skip_journal = true,
            "--skip-check" => skip_check = true,
            other => {
                eprintln!(
                    "oculpm-mcp gate: unknown argument '{other}' \
                     (usage: gate --root <dir> --conversation <id> \
                     [--transcript <path>] [--skip-journal] [--skip-check])"
                );
                return 2;
            }
        }
    }
    let (Some(root), Some(conversation)) = (root, conversation) else {
        eprintln!("oculpm-mcp gate: --root 와 --conversation 이 모두 필요합니다");
        return 2;
    };
    let conversation = conversation.trim();
    if conversation.is_empty() || !root.join(".oculpm").is_dir() {
        return 0;
    }

    let now = crate::clock::now();
    let mut read = transcript.as_deref().map(super::Transcript::read);
    // 명령 원장 (12-12 {#command-ledger}) — 대조가 대화 기록을 읽은 이 자리에서 남긴다. 원장이 먼저 안 명령
    // (지금 트랜스크립트에서 사라진 앞선 기록)은 증거 대조에 「돈 것」 으로 보탠다.
    if let Some(read) = read.as_mut() {
        if let Some(ledger) = command_ledger::record(&root, conversation, read) {
            command_ledger::credit_prior(read, &ledger);
        }
    }
    let journal = (!skip_journal).then(|| {
        judge(&super::collect_with(
            &root,
            conversation,
            now.as_second(),
            read.as_ref(),
        ))
    });
    let check = match (&read, skip_check) {
        (Some(read), false) => super::check::objection(
            &root,
            &read.plan_updates,
            super::segment_started_at(&root, conversation),
        ),
        _ => None,
    };

    // 증거 대조는 확인 게이트의 둘째 사유다 — 같은 종료 코드 · 같은 대화당 한 번 (`--skip-check`).
    // 셸 훅이 그대로라 옛 플러그인에서도 뜬다.
    let claims = match (&read, skip_check) {
        (Some(read), false) => super::claims::objection(read),
        _ => None,
    };

    // 그 반대 방향 — 한 큰 행동을 이 대화의 일지 어디에도 적지 않았다 (12-12 {#unreported-actions}).
    // 같은 사유 칸 · 같은 대화당 한 번이다.
    let actions = match (&read, skip_check) {
        (Some(read), false) => super::actions::objection(read),
        _ => None,
    };

    // 짚은 일지는 원장에도 적는다 — 사람이 오늘 화면에서 본다 (`claims::unseen_signals` ·
    // `actions::unreported_signals`).
    if let Some(c) = &claims {
        super::claims::append_unseen(&root, conversation, c, now);
    }
    if let Some(a) = &actions {
        super::actions::append_unreported(&root, conversation, a, now);
    }

    let mut blocks: Vec<String> = Vec::new();
    if let Some(Verdict::Objection(o)) = &journal {
        blocks.push(o.message());
    }
    if let Some(c) = &check {
        blocks.push(c.message());
    }
    if let Some(c) = &claims {
        blocks.push(c.message());
    }
    if let Some(a) = &actions {
        blocks.push(a.message());
    }
    if !blocks.is_empty() {
        println!("{}", blocks.join("\n\n"));
    }
    let checked = check.is_some() || claims.is_some() || actions.is_some();
    match (&journal, checked) {
        (Some(Verdict::Objection(_)), true) => EXIT_BOTH_OBJECTIONS,
        (_, true) => EXIT_CHECK_OBJECTION,
        (Some(verdict), false) => verdict.exit_code(),
        (None, false) => 0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(id: &str, name: &str, input: serde_json::Value) -> String {
        serde_json::json!({"type":"assistant","message":{"content":[
            {"type":"tool_use","id":id,"name":name,"input":input}
        ]}})
        .to_string()
    }

    fn ok(id: &str) -> String {
        serde_json::json!({"type":"user","message":{"content":[
            {"type":"tool_result","tool_use_id":id,"is_error":false}
        ]}})
        .to_string()
    }

    /// 배달 판정은 건너뛰고(`--skip-journal`) 확인 쪽만 묻는다 — git 저장소가 필요 없다.
    fn gate(lines: &[String], extra: &[&str]) -> i32 {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join(".oculpm")).unwrap();
        let transcript = dir.path().join("t.jsonl");
        std::fs::write(&transcript, lines.join("\n")).unwrap();
        let mut args: Vec<String> = [
            "--root",
            dir.path().to_str().unwrap(),
            "--conversation",
            "c1",
            "--transcript",
            transcript.to_str().unwrap(),
            "--skip-journal",
        ]
        .iter()
        .map(|s| s.to_string())
        .collect();
        args.extend(extra.iter().map(|s| s.to_string()));
        run_gate(&args)
    }

    fn edit() -> [String; 2] {
        [
            line(
                "e1",
                "Edit",
                serde_json::json!({"file_path":"/repo/src/a.rs"}),
            ),
            ok("e1"),
        ]
    }

    fn journal(body: &str) -> [String; 2] {
        [
            line(
                "j1",
                "mcp__plugin_oculpm_oculpm__journal_write",
                serde_json::json!({"type":"bug","title":"판정: 고친다","body_markdown":body}),
            ),
            ok("j1"),
        ]
    }

    const CLAIM: &str = "## 검증\n`cargo test` 12 passed\n";

    /// 고친 대화가 돌리지 않은 명령을 검증 칸에 적으면 확인 게이트가 짚는다 — 한 번만.
    #[test]
    fn a_claim_without_a_run_raises_the_check_gate_once() {
        let lines = [edit().as_slice(), journal(CLAIM).as_slice()].concat();
        assert_eq!(gate(&lines, &[]), EXIT_CHECK_OBJECTION);
        assert_eq!(gate(&lines, &["--skip-check"]), 0);
    }

    /// 돌렸거나, 고친 것이 없거나, 서브에이전트를 불렀으면 침묵이다.
    #[test]
    fn a_run_no_edits_or_a_subagent_keeps_it_silent() {
        let ran = [
            edit().as_slice(),
            &[line(
                "b1",
                "Bash",
                serde_json::json!({"command":"cargo test"}),
            )],
            journal(CLAIM).as_slice(),
        ]
        .concat();
        assert_eq!(gate(&ran, &[]), 0);
        assert_eq!(gate(&journal(CLAIM), &[]), 0);
        let delegated = [
            edit().as_slice(),
            &[line("a1", "Agent", serde_json::json!({"prompt":"테스트"}))],
            journal(CLAIM).as_slice(),
        ]
        .concat();
        assert_eq!(gate(&delegated, &[]), 0);
    }

    /// 일지 앞에서 한 큰 행동을 일지가 말하지 않으면 같은 확인 게이트로 짚는다 — 대화당 한 번, 고친 것이 없어도.
    #[test]
    fn an_unreported_action_raises_the_check_gate_once() {
        let lines = [
            line(
                "b1",
                "Bash",
                serde_json::json!({"command":"git push --force"}),
            ),
            ok("b1"),
            line(
                "j1",
                "mcp__plugin_oculpm_oculpm__journal_write",
                serde_json::json!({"type":"chore","title":"레인: 정리한다","body_markdown":"브랜치를 정리했다"}),
            ),
            ok("j1"),
        ];
        assert_eq!(gate(&lines, &[]), EXIT_CHECK_OBJECTION);
        assert_eq!(gate(&lines, &["--skip-check"]), 0);
    }
}
