//! `plan_status` 이어보기 — 두 플랜이 같은 항목 id 를 쓸 때 (`plan.rs` 가 800줄 래칫 위라 옆으로 나왔다).

use crate::oculpm::mcp::tools::call_tool;
use tempfile::TempDir;

/// 할 일 `n` 개(`{#it-0}` …)를 가진 활성 플랜 하나.
fn seed_plan_with_items(root: &std::path::Path, id: &str, n: usize) {
    let dir = root.join(".oculpm").join("planner");
    std::fs::create_dir_all(&dir).unwrap();
    let mut md = format!(
        "---\noculpm_plan: v1\nid: {id}\ntitle: \"플랜 {id}\"\nstatus: active\n\
         created: 2026-07-30\nupdated: 2026-07-30\nowner: claude-code\n---\n\n## Phase 1 {{#p1}}\n"
    );
    for i in 0..n {
        md.push_str(&format!("- [ ] 항목 {i} {{#it-{i}}}\n"));
    }
    md.push_str("\n<!-- oculpm:plan-log begin v1 -->\n<!-- oculpm:plan-log end -->\n");
    std::fs::write(dir.join(format!("{id}.md")), md).unwrap();
}

/// 응답의 (plan, item) 쌍들 — 헤더는 뺀다.
fn page_rows(out: &serde_json::Value) -> Vec<(String, String)> {
    out["items_tsv"]
        .as_str()
        .unwrap()
        .lines()
        .skip(1)
        .map(|l| {
            let mut cells = l.split('\t');
            (
                cells.next().unwrap().to_string(),
                cells.next().unwrap().to_string(),
            )
        })
        .collect()
}

/// 항목 id 는 플랜 안에서만 유일하다. cursor 가 맨 id 였을 때는 둘째 플랜의 `it-1` 이 첫 플랜의 `it-1` 로
/// 읽혀 다음 쪽이 앞으로 되돌아갔고, 그 쪽의 next_cursor 가 다시 앞을 가리켜 끝없이 돌았다.
#[test]
fn plan_status_cursor_walks_every_row_once_when_plans_share_item_ids() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    seed_plan_with_items(root, "aaa", 3);
    seed_plan_with_items(root, "bbb", 3);

    let mut seen: Vec<(String, String)> = Vec::new();
    let mut cursor: Option<String> = None;
    for _ in 0..10 {
        let mut args = serde_json::json!({ "limit": 2 });
        if let Some(c) = &cursor {
            args["cursor"] = serde_json::json!(c);
        }
        let out = call_tool(root, "plan_status", &args).unwrap();
        assert_eq!(out["total"], 6);
        seen.extend(page_rows(&out));
        cursor = out["next_cursor"].as_str().map(str::to_string);
        if cursor.is_none() {
            assert_eq!(out["more"], false);
            break;
        }
    }
    let want: Vec<(String, String)> = ["aaa", "bbb"]
        .iter()
        .flat_map(|p| (0..3).map(move |i| (p.to_string(), format!("it-{i}"))))
        .collect();
    assert_eq!(seen, want);

    // 겹치는 id 를 가리키는 cursor 는 플랜까지 말한다 — 그리고 그 자리에서 시작한다.
    let out = call_tool(
        root,
        "plan_status",
        &serde_json::json!({ "limit": 1, "cursor": "bbb#it-1" }),
    )
    .unwrap();
    assert_eq!(
        page_rows(&out),
        vec![("bbb".to_string(), "it-1".to_string())]
    );
    assert_eq!(out["next_cursor"], "bbb#it-2");

    // 맨 id 도 그대로 받는다 (겹치면 앞 플랜의 것 — 예전과 같다).
    let out = call_tool(
        root,
        "plan_status",
        &serde_json::json!({ "limit": 1, "cursor": "it-2" }),
    )
    .unwrap();
    assert_eq!(
        page_rows(&out),
        vec![("aaa".to_string(), "it-2".to_string())]
    );
}
