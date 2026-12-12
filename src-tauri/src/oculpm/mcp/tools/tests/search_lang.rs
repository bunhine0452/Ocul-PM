//! `journal_search` 응답의 언어 (`search.rs` 가 800줄 래칫에 닿아 옆으로 나왔다).

use crate::oculpm::mcp::tools::call_tool;
use tempfile::TempDir;

fn has_hangul(s: &str) -> bool {
    s.chars().any(|c| ('가'..='힣').contains(&c))
}

/// 영어 프로젝트에는 영어로 — 「없음」 안내 · 범례 · 날짜 거절이 프로젝트 규칙 언어를 따른다 (`journal_write` 와 같다).
#[test]
fn journal_search_speaks_english_in_an_english_project() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm").join("journal")).unwrap();
    let nothing = serde_json::json!({ "query": "zzz-no-such-word" });

    // 기본(한국어) 프로젝트는 그대로다.
    let out = call_tool(root, "journal_search", &nothing).unwrap();
    assert!(has_hangul(out["note"].as_str().unwrap()), "{out:#?}");

    std::fs::write(
        root.join(".oculpm").join("config.toml"),
        "[agents]\ntemplate_language = \"en\"\n",
    )
    .unwrap();
    let out = call_tool(root, "journal_search", &nothing).unwrap();
    assert_eq!(out["total_matched"], 0);
    let note = out["note"].as_str().unwrap();
    assert!(note.starts_with("No matching journal entries"), "{note}");
    assert!(!has_hangul(out["legend"].as_str().unwrap()), "{out:#?}");

    let err = call_tool(
        root,
        "journal_search",
        &serde_json::json!({ "since": "yesterday" }),
    )
    .unwrap_err();
    assert!(
        err.contains("must be YYYYMMDD") && !has_hangul(err.as_str()),
        "{err}"
    );
}
