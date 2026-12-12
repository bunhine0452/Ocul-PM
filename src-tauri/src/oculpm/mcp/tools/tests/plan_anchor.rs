//! plan_create 의 앵커 중복 (`plan.rs` 가 800줄 래칫 위라 옆으로 나왔다).

use crate::oculpm::mcp::tools::*;
use tempfile::TempDir;

/// plan_create — 항목 글에 자기 앵커를 붙여 와도 한 번만 쓴다 (실측 2026-10-18:
/// `… {#pin-badge} {#pin-badge}` 35항목, 앞의 것이 제목에 글자로 남았다). id 를
/// 안 줬으면 붙여 온 앵커가 곧 id 다.
#[test]
fn plan_create_does_not_double_an_anchor_carried_in_the_text() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    let args = serde_json::json!({
        "plan_id": "anchor-dup",
        "title": "앵커 중복",
        "phases": [{ "title": "P0", "items": [
            { "text": "지정 배지 {#pin-badge}", "id": "pin-badge", "children": [
                { "text": "하위 {#pin-sub}" }
            ]},
            { "text": "공유 렌더 {#notice-render}" }
        ]}]
    });
    call_tool(root, "plan_create", &args).unwrap();
    let md = std::fs::read_to_string(root.join(".oculpm/planner/anchor-dup.md")).unwrap();
    assert!(md.contains("- [ ] 지정 배지 {#pin-badge}\n"), "{md}");
    assert!(md.contains("  - [ ] 하위 {#pin-sub}\n"), "{md}");
    assert!(md.contains("- [ ] 공유 렌더 {#notice-render}\n"), "{md}");
    let status = call_tool(root, "plan_status", &serde_json::json!({})).unwrap();
    let text = status.to_string();
    assert!(
        !text.contains("{#"),
        "titles must not carry anchors: {text}"
    );
}

/// 허용 문자만으로 된 agent_id 도 머리말을 깨뜨릴 수 있었다 — `codex:` 는 `owner: codex:` 가 되어 YAML 이
/// 못 읽고, 다음 읽기에서 id · 제목 · 상태가 경고 없이 사라졌다. 그런 id 는 따옴표로 싸서 쓴다.
#[test]
fn plan_create_keeps_the_frontmatter_readable_for_a_colon_ended_agent_id() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    let args = serde_json::json!({
        "plan_id": "file-name",
        "title": "머리말이 남는 계획",
        "agent_id": "codex:",
        "phases": [{ "title": "P0", "items": [{ "text": "하나", "id": "one" }] }]
    });
    call_tool(root, "plan_create", &args).unwrap();
    let md = std::fs::read_to_string(root.join(".oculpm/planner/file-name.md")).unwrap();
    assert!(md.contains("\nowner: \"codex:\"\n"), "{md}");
    // 파일 이름이 아니라 머리말에서 읽혔는지 — fallback id 를 다르게 준다.
    let parsed = crate::oculpm::planner::parse::parse_plan(&md, "not-the-file-name");
    assert_eq!(parsed.frontmatter.id, "file-name");
    assert_eq!(parsed.frontmatter.title, "머리말이 남는 계획");
    assert_eq!(parsed.frontmatter.owner, "codex:");

    // 평소 id 는 예전처럼 따옴표 없이 쓴다 (비슷한 계획 검사와 얽히지 않게 다른 프로젝트에서).
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    let args = serde_json::json!({
        "plan_id": "plain-owner",
        "title": "전혀 다른 이름의 둘째 것",
        "agent_id": "claude-code",
        "phases": [{ "title": "P0", "items": [{ "text": "둘", "id": "two" }] }]
    });
    call_tool(root, "plan_create", &args).unwrap();
    let md = std::fs::read_to_string(root.join(".oculpm/planner/plain-owner.md")).unwrap();
    assert!(md.contains("\nowner: claude-code\n"), "{md}");
}
