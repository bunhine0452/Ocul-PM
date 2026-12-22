//! `transcript` 의 시험 — 파일 크기 한계 때문에 옆에 둔다.

use super::*;

const TOP: &str = "/repo";

fn scan_lines(lines: &[&str]) -> BTreeSet<String> {
    scan(lines.join("\n").as_bytes(), Path::new(TOP))
}

fn tool_use(id: &str, name: &str, path: &str) -> String {
    format!(
        r#"{{"type":"assistant","message":{{"content":[{{"type":"tool_use","id":"{id}","name":"{name}","input":{{"file_path":"{path}"}}}}]}}}}"#
    )
}

fn tool_result(id: &str, is_error: &str) -> String {
    format!(
        r#"{{"type":"user","message":{{"content":[{{"type":"tool_result","tool_use_id":"{id}","is_error":{is_error}}}]}}}}"#
    )
}

/// 골자 — 성공한 편집 하나가 `top` 기준 상대경로로 나온다.
#[test]
fn a_successful_edit_is_reported_relative_to_the_repo_top() {
    let got = scan_lines(&[
        &tool_use("t1", "Edit", "/repo/src/lib.rs"),
        &tool_result("t1", "false"),
    ]);
    assert_eq!(got, BTreeSet::from(["src/lib.rs".to_string()]));
}

/// **결과가 오류면 안 센다.** 실패한 편집은 파일을 안 바꿨는데, 그것으로
/// 사람을 붙잡으면 게이트가 거짓말을 한다.
#[test]
fn an_errored_edit_is_not_counted() {
    assert!(scan_lines(&[
        &tool_use("t1", "Edit", "/repo/src/lib.rs"),
        &tool_result("t1", "true"),
    ])
    .is_empty());
}

/// **결과를 못 본 호출도 안 센다** — 턴이 잘렸거나 아직 쓰이는 중이다.
#[test]
fn an_unfinished_call_is_not_counted() {
    assert!(scan_lines(&[&tool_use("t1", "Write", "/repo/a.rs")]).is_empty());
}

/// `Bash` 로 고친 것은 통째로 놓친다 — 인자 파싱은 틀리는 순간 오탐이다.
#[test]
fn a_bash_edit_is_deliberately_missed() {
    let line = r#"{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"sed -i s/a/b/ /repo/a.rs"}}]}}"#;
    assert!(scan_lines(&[line, &tool_result("t1", "false")]).is_empty());
}

/// 저장소 밖의 편집은 버린다 — 이 프로젝트의 더티 목록에 있을 수가 없다.
#[test]
fn an_edit_outside_the_repo_is_dropped() {
    assert!(scan_lines(&[
        &tool_use("t1", "Write", "/tmp/scratch.md"),
        &tool_result("t1", "false"),
    ])
    .is_empty());
}

/// 노트북은 `notebook_path` 로 온다.
#[test]
fn a_notebook_edit_is_read_from_its_own_key() {
    let use_line = r#"{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"NotebookEdit","input":{"notebook_path":"/repo/nb.ipynb"}}]}}"#;
    let got = scan(
        format!("{use_line}\n{}", tool_result("t1", "false")).as_bytes(),
        Path::new(TOP),
    );
    assert_eq!(got, BTreeSet::from(["nb.ipynb".to_string()]));
}

/// 깨진 줄 하나가 나머지를 막지 않는다 — 트랜스크립트는 우리 파일이 아니다.
#[test]
fn a_broken_line_does_not_stop_the_scan() {
    let got = scan_lines(&[
        "{ this is not json",
        &tool_use("t1", "Edit", "/repo/a.rs"),
        &tool_result("t1", "false"),
    ]);
    assert_eq!(got, BTreeSet::from(["a.rs".to_string()]));
}

/// `is_error` 가 문자열로 와도 오류는 오류다 (직렬화 구현에 안 기댄다).
#[test]
fn a_stringly_typed_error_flag_is_still_an_error() {
    assert!(scan_lines(&[
        &tool_use("t1", "Edit", "/repo/a.rs"),
        &tool_result("t1", "\"true\""),
    ])
    .is_empty());
}

/// 파일이 없으면 빈 집합 — 판정은 "모름"으로 접힌다.
#[test]
fn a_missing_transcript_yields_nothing() {
    assert!(edited_paths(Path::new("/nope/none.jsonl"), Path::new(TOP)).is_empty());
}

// ─── plan_update 호출 (확인 게이트의 재료) ──────────────────────────────

const PLUGIN_TOOL: &str = "mcp__plugin_oculpm_oculpm__plan_update";

fn plan_update(id: &str, tool: &str, plan: &str, status: &str, note: Option<&str>) -> String {
    let note = note
        .map(|n| format!(r#","note":"{n}""#))
        .unwrap_or_default();
    format!(
        r#"{{"type":"assistant","message":{{"content":[{{"type":"tool_use","id":"{id}","name":"{tool}","input":{{"plan_id":"{plan}","item_id":"a","status":"{status}"{note}}}}}]}}}}"#
    )
}

/// 성공한 `plan_update` 만, 일어난 순서로 — 플러그인 · 직접 등록 양쪽 이름.
#[test]
fn successful_plan_updates_are_collected_in_order() {
    let lines = [
        plan_update("p1", PLUGIN_TOOL, "round", "in_progress", None),
        tool_result("p1", "false"),
        plan_update(
            "p2",
            "mcp__oculpm__plan_update",
            "round",
            "done",
            Some("판정 ✓ 12 passed"),
        ),
        tool_result("p2", "false"),
    ];
    let got = Transcript::scan(lines.join("\n").as_bytes());
    assert_eq!(
        got.plan_updates,
        vec![
            PlanUpdateCall {
                plan_id: "round".into(),
                status: "in_progress".into(),
                note: None,
            },
            PlanUpdateCall {
                plan_id: "round".into(),
                status: "done".into(),
                note: Some("판정 ✓ 12 passed".into()),
            },
        ]
    );
    assert!(got.edited_under(Path::new(TOP)).is_empty());
}

/// 오류로 끝났거나 결과가 없는 호출, 다른 서버의 같은 이름 도구는 안 센다.
#[test]
fn failed_unfinished_and_foreign_plan_updates_are_not_counted() {
    let lines = [
        plan_update("p1", PLUGIN_TOOL, "round", "done", None),
        tool_result("p1", "true"),
        plan_update("p2", PLUGIN_TOOL, "round", "done", None),
        plan_update("p3", "mcp__linear__plan_update", "round", "done", None),
        tool_result("p3", "false"),
        plan_update("p4", "plan_update", "round", "done", None),
        tool_result("p4", "false"),
    ];
    assert!(Transcript::scan(lines.join("\n").as_bytes())
        .plan_updates
        .is_empty());
}

/// `verdict` 인자로 남긴 판정도 판정이다 — 상태 없이 판정만 준 호출까지 센다.
#[test]
fn a_verdict_argument_counts_as_a_verdict_note() {
    let verdict_only = r#"{"type":"assistant","message":{"content":[{"type":"tool_use","id":"v1","name":"mcp__plugin_oculpm_oculpm__plan_update","input":{"plan_id":"round","base_hash":"h","verdict":{"ok":false,"last_line":"2 failed"}}}]}}"#;
    let lines = [
        plan_update("p1", PLUGIN_TOOL, "round", "done", None),
        tool_result("p1", "false"),
        verdict_only.to_string(),
        tool_result("v1", "false"),
    ];
    let got = Transcript::scan(lines.join("\n").as_bytes());
    assert_eq!(got.plan_updates.len(), 2, "{:?}", got.plan_updates);
    assert_eq!(got.plan_updates[1].status, "");
    assert_eq!(got.plan_updates[1].note.as_deref(), Some("판정 ✗"));
    assert!(super::super::check::closed_without_verdict(&got.plan_updates).is_empty());
}

// ─── 증거 대조 (검증 칸의 명령 ↔ 이 대화의 셸 호출) ─────────────────────

fn call(id: &str, name: &str, input: serde_json::Value) -> String {
    serde_json::json!({"type":"assistant","message":{"content":[
        {"type":"tool_use","id":id,"name":name,"input":input}
    ]}})
    .to_string()
}

fn journal(id: &str, title: &str, body: &str) -> String {
    call(
        id,
        "mcp__plugin_oculpm_oculpm__journal_write",
        serde_json::json!({"type":"bug","title":title,"body_markdown":body}),
    )
}

/// 적은 명령을 그 일지보다 **먼저** 돌렸으면 조용하고, 안 돌렸거나 뒤에 돌렸으면 그 일지가 남는다.
#[test]
fn a_journal_is_compared_with_the_shell_calls_before_it() {
    let body = "## 검증\n`cargo test` 12 passed · `pnpm lint` exit 0\n";
    let lines = [
        call(
            "b1",
            "Bash",
            serde_json::json!({"command":"cargo test --lib"}),
        ),
        journal("j1", "판정: 하나를 고친다", body),
        tool_result("j1", "false"),
        call("b2", "Bash", serde_json::json!({"command":"pnpm lint"})),
        journal("j2", "판정: 둘을 고친다", body),
        tool_result("j2", "false"),
    ];
    let got = Transcript::scan(lines.join("\n").as_bytes());
    assert_eq!(
        got.unseen_claims,
        [UnseenClaim {
            title: "판정: 하나를 고친다".into(),
            commands: vec!["pnpm lint"],
            journal: None,
        }]
    );
    assert!(!got.used_subagent);
}

/// 결과에 실린 일지 자리를 일지 폴더 기준으로 읽는다 — 글 하나든 글 블록이든, 밖을 가리키면 버린다.
#[test]
fn the_journal_path_is_read_from_the_tool_result() {
    let result = |content: serde_json::Value| {
        serde_json::json!({"type":"user","message":{"content":[
            {"type":"tool_result","tool_use_id":"j1","content":content}
        ]}})
        .to_string()
    };
    let read = |content: serde_json::Value| {
        let lines = [
            journal("j1", "판정: 고친다", "## 검증\ncargo test 통과\n"),
            result(content),
        ];
        Transcript::scan(lines.join("\n").as_bytes()).unseen_claims[0]
            .journal
            .clone()
    };
    let ok = r#"{"path":".oculpm/journal/20261205/Bugs/1000_bug_x.md","slug":"x"}"#;
    let want = Some("20261205/Bugs/1000_bug_x.md".to_string());
    assert_eq!(read(serde_json::json!(ok)), want);
    assert_eq!(read(serde_json::json!([{"type":"text","text":ok}])), want);
    assert_eq!(read(serde_json::json!("기록했습니다")), None);
    assert_eq!(
        read(serde_json::json!(
            r#"{"path":".oculpm/journal/../../etc/x.md"}"#
        )),
        None
    );
}

/// 실패한 `journal_write` 는 일지가 아니고, 서브에이전트를 부른 대화는 표시가 남는다.
#[test]
fn a_failed_journal_is_not_compared_and_a_subagent_is_noted() {
    let lines = [
        journal("j1", "판정: 고친다", "## 검증\ncargo test 통과\n"),
        tool_result("j1", "true"),
        call(
            "a1",
            "Agent",
            serde_json::json!({"prompt":"cargo test 를 돌려라"}),
        ),
    ];
    let got = Transcript::scan(lines.join("\n").as_bytes());
    assert!(got.unseen_claims.is_empty());
    assert!(got.used_subagent);
}

/// 도구 호출이 없는 긴 줄은 건너뛰어도 그 앞뒤의 호출은 그대로 읽힌다.
#[test]
fn lines_without_tool_blocks_are_skipped_without_losing_calls() {
    let prose = format!(
        r#"{{"type":"assistant","message":{{"content":[{{"type":"text","text":"{}"}}]}}}}"#,
        "가".repeat(5000)
    );
    let got = scan_lines(&[
        &prose,
        &tool_use("t1", "Edit", "/repo/a.rs"),
        &prose,
        &tool_result("t1", "false"),
    ]);
    assert_eq!(got, BTreeSet::from(["a.rs".to_string()]));
}
