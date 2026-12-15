//! 뒤집힌 결정 — `journal_write` 가 옛 일지에 표시를 남기고, `journal_search` · `journal_read`
//! 가 그것을 말한다 (`oculpm::supersede`, 12-16).
//!
//! 막는 것: 건드린 파일이 남아 있어 「살아 있는」 옛 일지가 번복된 결정을 지금의 사실과 같은
//! 얼굴로 내놓는 일.

use super::search::{cache_of, hit_paths, seed_entry};
use crate::oculpm::frontmatter::parse_frontmatter_and_body;
use crate::oculpm::mcp::tools::*;
use tempfile::TempDir;

const OLD: &str = "20260701/Features_to_add/0900_feature_sidebar.md";

/// 옛 결정 하나(`OLD`)와, 같은 낱말이 걸리는 무관한 일지 하나.
fn seed(root: &Path) {
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    std::fs::create_dir_all(root.join("src")).unwrap();
    std::fs::write(root.join("src/shell.rs"), "x").unwrap();
    let entry = |slug: &str, title: &str| {
        format!(
            "---\nschema_version: 1\ntype: feature\nslug: {slug}\nstatus: done\n\
             created_at: \"2026-07-01T09:00:00+09:00\"\nsession_id: \"manual-1\"\n\
             agent:\n  id: claude-code\n  version: opus\nlanguage: ko\n\
             verified_by_user: false\nx_hand_written: 그대로\n\
             files_touched:\n  - path: \"src/shell.rs\"\n    op: update\n\
             related: []\ntags: []\n---\n\n[x] {title}\n\n본문.\n"
        )
    };
    seed_entry(
        root,
        "20260701",
        "Features_to_add",
        "0900_feature_sidebar.md",
        &entry("sidebar", "내비: 사이드바로 정한다"),
    );
    seed_entry(
        root,
        "20260601",
        "Features_to_add",
        "0900_feature_other.md",
        &entry("other", "내비: 단축키를 더한다"),
    );
}

/// `supersedes` 로 `OLD` 를 뒤집는 새 일지를 쓴다. 돌려주는 것은 도구 응답.
fn reverse(root: &Path) -> Value {
    call_tool(
        root,
        "journal_write",
        &serde_json::json!({
            "type": "feature",
            "slug": "top-bar",
            "title": "내비: 윗줄로 옮긴다",
            "body_markdown": "## 추가 기능\n\n사이드바를 걷었다.\n\n## 검증\n\npnpm test 12 passed",
            "files_touched": [{ "path": "src/shell.rs", "op": "update" }],
            "related": [{ "ref": format!(".oculpm/journal/{OLD}"), "kind": "supersedes" }],
        }),
    )
    .unwrap()
}

fn st_cells(out: &Value) -> Vec<String> {
    out["hits_tsv"]
        .as_str()
        .unwrap()
        .lines()
        .skip(1)
        .map(|l| l.split('\t').nth(3).unwrap().to_string())
        .collect()
}

#[test]
fn reversing_a_decision_marks_the_old_entry_and_search_says_so() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    seed(root);
    let before = std::fs::read_to_string(root.join(".oculpm/journal").join(OLD)).unwrap();

    // 표시 전 — 최신순, 뒤집힌 것 없음.
    let out = journal_search_with(root, &serde_json::json!({ "query": "내비" }), None).unwrap();
    assert_eq!(hit_paths(&out)[0], OLD);
    assert!(out.get("superseded").is_none());

    let written = reverse(root);
    assert_eq!(written["superseded"], serde_json::json!([OLD]));
    let new_rel = written["path"]
        .as_str()
        .unwrap()
        .trim_start_matches(".oculpm/journal/")
        .to_string();

    // 새 일지는 `supersedes`, 옛 일지는 `superseded_by` — 그리고 옛 일지의 나머지는 그대로다.
    let (new_fm, _) = parse_frontmatter_and_body(
        &std::fs::read_to_string(root.join(written["path"].as_str().unwrap())).unwrap(),
    );
    assert!(new_fm
        .parsed
        .unwrap()
        .related
        .iter()
        .any(|r| r.ref_path == OLD && r.kind == "supersedes"));
    let after = std::fs::read_to_string(root.join(".oculpm/journal").join(OLD)).unwrap();
    assert!(
        after.contains("x_hand_written: 그대로\n"),
        "모르는 키를 지웠다"
    );
    assert_eq!(
        after.replace(
            &format!("related:\n  - ref: \"{new_rel}\"\n    kind: \"superseded_by\"\n"),
            "related: []\n"
        ),
        before,
        "더한 두 줄 말고 바뀐 바이트가 있다"
    );

    // 검색 — 옛 결정은 뒤로 가고, 상태 칸과 `superseded` 가 말한다.
    let out = journal_search_with(root, &serde_json::json!({ "query": "내비" }), None).unwrap();
    let paths = hit_paths(&out);
    assert_eq!(paths.last().map(String::as_str), Some(OLD), "{paths:?}");
    assert_eq!(
        st_cells(&out).last().map(String::as_str),
        Some("superseded")
    );
    assert_eq!(
        out["superseded"],
        serde_json::json!([{ "path": OLD, "by": new_rel }])
    );
    assert!(out["note"].as_str().unwrap().contains("뒤집었습니다"));
    // 「남은 파일」로 뒤로 간 것과 섞어 세지 않는다 — 파일은 남아 있다.
    assert!(out.get("gone_last").is_none());

    // 읽기 — 본문보다 먼저 읽히는 자리에.
    let read = call_tool(root, "journal_read", &serde_json::json!({ "path": OLD })).unwrap();
    assert_eq!(read["superseded_by"], new_rel);
    assert!(read["note"].as_str().unwrap().contains(&new_rel));
    let read_new = call_tool(
        root,
        "journal_read",
        &serde_json::json!({ "path": new_rel }),
    )
    .unwrap();
    assert!(read_new.get("superseded_by").is_none());
}

#[test]
fn only_the_server_writes_superseded_by_and_bad_targets_are_left_alone() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    seed(root);
    let before = std::fs::read_to_string(root.join(".oculpm/journal").join(OLD)).unwrap();

    // 에이전트가 `superseded_by` 를 직접 주면 followup 으로 — 남의 일지를 뒤집혔다고 적는 길이 아니다.
    let out = call_tool(
        root,
        "journal_write",
        &serde_json::json!({
            "type": "chore",
            "slug": "note",
            "title": "내비: 메모를 남긴다",
            "body_markdown": "## 변경 요약\n\n메모.\n\n## 검증\n\n해당 없음 — 문서",
            "related": [
                { "ref": OLD, "kind": "superseded_by" },
                { "ref": "20200101/Bugs/0000_bug_missing.md", "kind": "supersedes" },
                { "ref": "../../../etc/passwd.md", "kind": "supersedes" },
            ],
        }),
    )
    .unwrap();
    assert!(out.get("superseded").is_none(), "{out}");
    assert_eq!(
        std::fs::read_to_string(root.join(".oculpm/journal").join(OLD)).unwrap(),
        before
    );
    let search = journal_search_with(root, &serde_json::json!({ "query": "내비" }), None).unwrap();
    assert!(search.get("superseded").is_none());
}

/// 앱이 켜져 있든 아니든 같은 순서 · 같은 표시 (047 `superseded_by` 칸).
#[tokio::test]
async fn the_cache_path_demotes_and_marks_the_same_entries() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    seed(root);
    reverse(root);
    let (_db, handle) = cache_of(root).await;
    for args in [
        serde_json::json!({ "query": "내비" }),
        serde_json::json!({}),
        serde_json::json!({ "query": "사이드바" }),
    ] {
        let disk = journal_search_with(root, &args, None).unwrap();
        let cached = journal_search_with(root, &args, Some(&handle)).unwrap();
        assert_eq!(cached["source"], "cache");
        assert_eq!(cached["hits_tsv"], disk["hits_tsv"], "{args}");
        assert_eq!(cached["superseded"], disk["superseded"], "{args}");
        assert_eq!(cached["note"], disk["note"], "{args}");
        assert!(disk["superseded"].is_array(), "{args}");
    }
}
