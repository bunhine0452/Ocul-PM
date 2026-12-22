//! `facts` 의 시험 — 대화 기록 글에서 영수증의 사실까지.

use super::*;
use serde_json::{json, Value};

const ROOT: &str = "/repo";

fn at(n: u32) -> String {
    format!("2026-12-22T01:{:02}:00.000Z", n)
}

fn call(n: u32, name: &str, input: Value) -> String {
    json!({"type":"assistant","timestamp":at(n),"version":"2.1.355","gitBranch":"main",
        "message":{"model":"claude-opus-5-6","content":[
            {"type":"tool_use","id":format!("t{n}"),"name":name,"input":input}]}})
    .to_string()
}

fn result(n: u32, error: bool, content: &str, extra: Value) -> String {
    json!({"type":"user","timestamp":at(n),"toolUseResult":extra,"message":{"content":[
        {"type":"tool_result","tool_use_id":format!("t{n}"),"is_error":error,"content":content}]}})
    .to_string()
}

fn bash(n: u32, command: &str, output: &str, extra: Value) -> [String; 2] {
    [
        call(n, "Bash", json!({ "command": command })),
        result(n, false, output, extra),
    ]
}

fn facts(lines: Vec<String>) -> Facts {
    let read = Transcript::scan(lines.join("\n").as_bytes());
    Facts::of(Path::new(ROOT), &read, &[], &["make verify".to_string()])
}

/// 골자 — 일지를 한 편도 안 쓴 대화에서 제목 · 모델 · 파일 · 확인 결과가 선다.
#[test]
fn a_conversation_without_a_journal_still_leaves_facts() {
    let got = facts(
        [
            vec![json!({"type":"ai-title","aiTitle":"캐시를 고친다"}).to_string()],
            vec![
                call(1, "Edit", json!({"file_path":"/repo/src/a.rs"})),
                result(1, false, "", json!({})),
            ],
            bash(
                2,
                "sed -i '' s/a/b/ src/b.rs",
                "",
                json!({"bashEditDiff":{"changedFiles":["/repo/src/b.rs","/repo/.oculpm/x.md","/else/c.rs"]}}),
            )
            .to_vec(),
            bash(3, "cargo test", "test result: ok. 2 passed", json!({})).to_vec(),
        ]
        .concat(),
    );
    assert_eq!(got.title.as_deref(), Some("캐시를 고친다"));
    assert_eq!(got.model.as_deref(), Some("claude-opus-5-6"));
    assert_eq!(got.client.as_deref(), Some("2.1.355"));
    assert_eq!(got.branch.as_deref(), Some("main"));
    assert_eq!(got.files, ["src/a.rs", "src/b.rs"]);
    assert_eq!((got.started_at, got.ended_at), (Some(at(1)), Some(at(3))));
    assert_eq!(got.checks.len(), 1);
    assert_eq!(
        (got.checks[0].kinds.as_slice(), got.checks[0].ok),
        (&["test".to_string()][..], Some(true))
    );
    assert!(facts(bash(1, "ls", "", json!({})).to_vec())
        .files
        .is_empty());
}

/// 종류마다 마지막 실행만 — 고친 뒤 통과했으면 실패는 남지 않고, 가려진 실패는 실패로 남는다.
#[test]
fn only_the_last_run_of_each_check_counts() {
    let failed = |n, command: &str| {
        vec![
            call(n, "Bash", json!({ "command": command })),
            result(n, true, "Exit code 1", json!("Error: Exit code 1")),
        ]
    };
    let got = facts(
        [
            failed(1, "pnpm test && pnpm lint"),
            bash(2, "pnpm test", "", json!({})).to_vec(),
            bash(
                3,
                "cargo clippy | tail -3",
                "",
                json!({"hiddenRunFailure":"lint"}),
            )
            .to_vec(),
            bash(4, "make verify", "", json!({})).to_vec(),
        ]
        .concat(),
    );
    let seen: Vec<(String, Option<bool>)> = got
        .checks
        .iter()
        .map(|c| (c.kinds.join("+"), c.ok))
        .collect();
    assert_eq!(
        seen,
        [
            ("test".to_string(), Some(true)),
            ("lint".to_string(), Some(false)),
            ("check".to_string(), Some(true)),
        ]
    );
}

/// 백그라운드로 넘어간 실행은 결과를 모른다 — 앞선 실패를 마지막 결과로 세우지 않는다.
#[test]
fn a_run_that_never_ended_makes_the_result_unknown() {
    let mut lines = vec![
        call(1, "Bash", json!({"command":"cargo test"})),
        result(1, true, "Exit code 101", json!("Error: Exit code 101")),
    ];
    lines.extend(bash(2, "cargo test", "", json!({"backgroundTaskId":"b1"})));
    assert_eq!(facts(lines).checks[0].ok, None);
}

/// 이력을 옮기는 git 명령이 바꾼 파일은 이 대화가 고친 것이 아니다. worktree 안의 편집은 같은 파일이다.
#[test]
fn history_moves_are_not_edits_and_worktrees_fold() {
    let changed = |p: &str| json!({"bashEditDiff":{"changedFiles":[p]}});
    let got = facts(
        [
            bash(1, "git pull --rebase", "", changed("/repo/src/theirs.rs")).to_vec(),
            bash(
                2,
                "cargo fmt",
                "",
                changed("/repo/.claude/worktrees/lane-a/src/ours.rs"),
            )
            .to_vec(),
        ]
        .concat(),
    );
    assert_eq!(got.files, ["src/ours.rs"]);
}

/// 다시 읽은 기록이 짧아져도(정리됨 · 이어받음) 이미 안 파일 · 커밋 · 제목은 남는다.
#[test]
fn merging_never_forgets() {
    let old = Facts {
        title: Some("옛 제목".into()),
        files: vec!["src/a.rs".into()],
        commits: vec![CommitRef {
            sha: "abc1234".into(),
            subject: "feat: a".into(),
        }],
        started_at: Some(at(1)),
        ended_at: Some(at(2)),
        ..Facts::default()
    };
    let new = Facts {
        files: vec!["src/b.rs".into()],
        started_at: Some(at(3)),
        ended_at: Some(at(4)),
        ..Facts::default()
    };
    let got = new.merged_with(Some(&old));
    assert_eq!(got.title.as_deref(), Some("옛 제목"));
    assert_eq!(got.files, ["src/a.rs", "src/b.rs"]);
    assert_eq!(got.commits.len(), 1);
    assert_eq!((got.started_at, got.ended_at), (Some(at(1)), Some(at(4))));
}
