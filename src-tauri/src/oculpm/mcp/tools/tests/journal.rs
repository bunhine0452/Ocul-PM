//! `journal_write` — 규격에 맞는 일지가 나오는지, 무엇을 가리는지.

use crate::oculpm::frontmatter::parse_frontmatter_and_body;
use crate::oculpm::mcp::tools::*;
use crate::oculpm::spec::FileOp;
use tempfile::TempDir;

#[test]
fn journal_write_produces_spec_valid_entry() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    let args = serde_json::json!({
        "type": "bug",
        "slug": "Fix Cache!!",
        "title": "캐시: 무효화 수정",
        "body_markdown": "## 발생 원인\n\n키 불일치.\n\n## 해결 방법\n\n정규화.\n\n## 검증\n\ncargo test 그린",
        "files_touched": [{ "path": "src/cache.rs", "op": "update" }],
        "agent_version": "Opus 4.8"
    });
    let out = call_tool(root, "journal_write", &args).unwrap();
    let rel = out["path"].as_str().unwrap();
    assert!(rel.contains("/Bugs/"), "{rel}");
    assert!(
        rel.ends_with("_bug_fix-cache.md"),
        "slug 는 kebab 강제: {rel}"
    );

    let raw = std::fs::read_to_string(root.join(rel)).unwrap();
    let (parsed, body) = parse_frontmatter_and_body(&raw);
    let fm = parsed.parsed.expect("frontmatter parses");
    assert!(
        parsed.parse_warnings.is_empty(),
        "파서 경고 0 이 계약: {:?}",
        parsed.parse_warnings
    );
    assert_eq!(fm.agent.id, "claude-code");
    assert_eq!(fm.agent.version.as_deref(), Some("Opus 4.8"));
    assert!(!fm.verified_by_user);
    assert!(fm.tags.iter().any(|t| t == "mcp-tool"));
    // No sessions.json (app not running) → synthetic fallback stands.
    assert!(fm.session_id.starts_with("mcp-"));
    assert!(body.trim_start().starts_with("[x] 캐시: 무효화 수정"));
}

/// 터미널 분할 회귀 — 일지가 **어느 대화**의 것인지 적을 수 있어야 한다.
/// 우리 `session_id` 는 프로젝트의 작업 시간대라 동시에 도는 대화 넷이
/// 전부 같은 값을 받는다. 대화를 가르는 것은 이 값뿐이다.
#[test]
fn journal_entries_carry_the_conversation_that_wrote_them() {
    assert_eq!(claude_session_or_none(None), None);
    assert_eq!(claude_session_or_none(Some(String::new())), None);
    assert_eq!(claude_session_or_none(Some("   ".to_string())), None);
    assert_eq!(
        claude_session_or_none(Some(" cb342a36-cd70-496a-a17b-ae516eb30c04 ".to_string()))
            .as_deref(),
        Some("cb342a36-cd70-496a-a17b-ae516eb30c04")
    );
}

/// **우리가 실은 신원이 이긴다** (플랜 `v3-record-integrity` {#gate-beyond-cc}).
///
/// 앱 안 ACP 대화에는 우리가 발급한 토큰이 마커·원장·일지에 다 같이 실려야
/// 판정이 선다. 그런데 `CLAUDE_CODE_SESSION_ID` 는 Claude Code CLI 도 자식에게
/// 실어 주는 이름이라, 그 하나만 보던 동안은 어댑터가 우리 값을 덮어쓰면
/// 일지의 `agent.session` 이 마커와 갈라졌다.
#[test]
fn our_own_session_variable_wins_over_the_claude_one() {
    assert_eq!(
        session_id_from(
            Some("acp-20260905-abcd1234".into()),
            Some("cli-uuid".into())
        )
        .as_deref(),
        Some("acp-20260905-abcd1234"),
        "어댑터가 덮어쓴 값이 우리 신원을 이겼다"
    );
    // 터미널에서 직접 띄운 Claude Code 는 우리 이름을 모른다 — 예전 길 그대로.
    assert_eq!(
        session_id_from(None, Some("cli-uuid".into())).as_deref(),
        Some("cli-uuid")
    );
    // 빈 값은 없는 것이다. 여기서 못 내려가면 어댑터가 빈 값을 실어 주는 순간
    // 신원이 통째로 사라진다.
    assert_eq!(
        session_id_from(Some("  ".into()), Some("cli-uuid".into())).as_deref(),
        Some("cli-uuid")
    );
    assert_eq!(session_id_from(None, None), None);
}

/// Dogfooding follow-up (2026-08-20) — when the app *is* running, the
/// watcher's live session is on disk and the entry must adopt it. A
/// synthetic `mcp-…` id can never join against a real session, which is
/// what left `matched` / `jaccard_index` dead.
/// `related` 는 AGENTS.md 가 요구하는 인자인데 도구가 안 받아 늘 비어 있었다.
/// 접두 `.oculpm/journal/` 은 벗겨 저장하고, 없는 참조·낯선 kind 는 거부 대신
/// 경고로 돌려준다. `language` 는 프로젝트 설정을 따른다.
#[test]
fn journal_write_records_related_and_project_language() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm/journal/20260522/Bugs")).unwrap();
    std::fs::write(
        root.join(".oculpm/journal/20260522/Bugs/2050_bug_x.md"),
        "---\nschema_version: 1\n---\n[x] x\n",
    )
    .unwrap();
    let mut cfg = OculpmConfig::default_for_new_project();
    cfg.agents.template_language = "en".to_string();
    cfg.save(&root.join(".oculpm/config.toml")).unwrap();
    let args = serde_json::json!({
        "type": "chore",
        "slug": "link-test",
        "title": "일지: links",
        "body_markdown": "body\n\n## Verification\n\nok",
        "related": [
            { "ref": ".oculpm/journal/20260522/Bugs/2050_bug_x.md", "kind": "followup" },
            { "ref": "20260101/Chores/0000_chore_missing.md", "kind": "weird" }
        ]
    });
    let out = call_tool(root, "journal_write", &args).unwrap();
    assert_eq!(out["related"], 2);
    assert_eq!(out["language"], "en");
    let warnings: Vec<String> = out["warnings"]
        .as_array()
        .unwrap()
        .iter()
        .map(|w| w.as_str().unwrap().to_string())
        .collect();
    assert_eq!(warnings.len(), 2, "{warnings:?}");
    assert!(warnings.iter().any(|w| w.contains("weird")));
    assert!(warnings.iter().any(|w| w.contains("0000_chore_missing.md")));

    let raw = std::fs::read_to_string(root.join(out["path"].as_str().unwrap())).unwrap();
    let (parsed, _) = parse_frontmatter_and_body(&raw);
    let fm = parsed.parsed.expect("frontmatter parses");
    assert_eq!(fm.language, "en");
    assert_eq!(fm.related.len(), 2);
    assert_eq!(
        fm.related[0].ref_path, "20260522/Bugs/2050_bug_x.md",
        "접두는 벗긴다"
    );
    assert_eq!(fm.related[1].kind, "followup", "낯선 kind 는 followup 으로");
}

#[test]
fn journal_write_adopts_the_live_watcher_session() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();

    // Stage a sessions.json the way the watcher would, opened an hour ago.
    let cfg = load_config(root);
    let resolver = resolver_of(&cfg);
    let now = crate::clock::now();
    let workday = resolver.workday_of(now);
    let started = crate::clock::zoned_rfc3339_secs(
        &(now - crate::clock::SignedDuration::from_hours(1)).to_zoned(resolver.tz.clone()),
    );
    let index_dir = resolver.index_dir(root, &workday);
    std::fs::create_dir_all(&index_dir).unwrap();
    std::fs::write(
        index_dir.join("sessions.json"),
        serde_json::json!({
            "schema_version": 1,
            "sessions": [{
                "id": format!("{workday}-002"),
                "started_at": started,
                "ended_at": null,
                "ended_reason": null,
                "active_window_ms": 0,
                "file_event_count": 0,
                "files_unique": 0,
                "git_head_at_start": null,
                "git_head_at_end": null,
                "agent_label_guess": "claude-code",
                "linked_journal_entries": []
            }]
        })
        .to_string(),
    )
    .unwrap();

    let out = call_tool(
        root,
        "journal_write",
        &serde_json::json!({
            "type": "bug",
            "slug": "live-session",
            "title": "세션: 라이브 세션 채택",
            "body_markdown": "## 발생 원인\n\nx\n\n## 해결 방법\n\ny\n\n## 검증\n\nz",
        }),
    )
    .unwrap();

    assert_eq!(
        out["session_id"].as_str().unwrap(),
        format!("{workday}-002")
    );
    let raw = std::fs::read_to_string(root.join(out["path"].as_str().unwrap())).unwrap();
    let fm = parse_frontmatter_and_body(&raw).0.parsed.unwrap();
    assert_eq!(fm.session_id, format!("{workday}-002"));
}

/// An explicit `session_id` argument still wins over the disk lookup —
/// callers that know better must not be overridden.
#[test]
fn journal_write_explicit_session_id_beats_disk_lookup() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    let cfg = load_config(root);
    let resolver = resolver_of(&cfg);
    let workday = resolver.workday_of(crate::clock::now());
    let index_dir = resolver.index_dir(root, &workday);
    std::fs::create_dir_all(&index_dir).unwrap();
    std::fs::write(
        index_dir.join("sessions.json"),
        serde_json::json!({
            "schema_version": 1,
            "sessions": [{
                "id": format!("{workday}-002"),
                "started_at": crate::clock::zoned_rfc3339_secs(&(crate::clock::now() - crate::clock::SignedDuration::from_hours(1)).to_zoned(resolver.tz.clone())),
                "ended_at": null, "ended_reason": null,
                "active_window_ms": 0, "file_event_count": 0, "files_unique": 0,
                "git_head_at_start": null, "git_head_at_end": null,
                "agent_label_guess": null, "linked_journal_entries": []
            }]
        })
        .to_string(),
    )
    .unwrap();

    let out = call_tool(
        root,
        "journal_write",
        &serde_json::json!({
            "type": "chore",
            "slug": "explicit-sid",
            "title": "세션: 명시 세션",
            "body_markdown": "본문\n\n## 검증\n\nok",
            "session_id": "caller-knows-best",
        }),
    )
    .unwrap();
    assert_eq!(out["session_id"].as_str().unwrap(), "caller-knows-best");
}

#[test]
fn journal_write_rejects_forbidden_paths_and_redacts_body() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    std::fs::write(
        root.join(".oculpm/config.toml"),
        "schema_version = 1\n[workday]\ntimezone = \"Asia/Seoul\"\nday_starts_at = \"00:00\"\n[session]\ninactivity_timeout_minutes = 30\nauto_close_on_workday_boundary = true\nauto_close_on_app_quit = true\ncrash_recovery_grace_minutes = 5\n[git]\njournal_committed = true\nforbid_journal_for_paths = [\".env\"]\nauto_redact_patterns = [\"sk-[A-Za-z0-9]+\"]\n[watcher]\nignore = []\nrespect_gitignore = true\ndebounce_ms = 500\nbatch_max_events = 200\n[agents]\nactive = []\nauto_detect_on_open = false\nauto_sync_adapters = false\n",
    )
    .unwrap();

    let forbidden = serde_json::json!({
        "type": "chore", "slug": "x", "title": "테스트: t", "body_markdown": "b",
        "files_touched": [{ "path": ".env" }]
    });
    let err = call_tool(root, "journal_write", &forbidden).unwrap_err();
    assert!(err.contains(".env"));

    let secret = serde_json::json!({
        "type": "chore", "slug": "secret-test", "title": "테스트: t",
        "body_markdown": "키는 sk-abcdef123 이다\n\n## 검증\n없음"
    });
    let out = call_tool(root, "journal_write", &secret).unwrap();
    let raw = std::fs::read_to_string(root.join(out["path"].as_str().unwrap())).unwrap();
    assert!(!raw.contains("sk-abcdef123"), "redact 적용: {raw}");
}

// ─── {#related-auto} — related 를 안 준 bug/error 일지의 자동 연결 ───────────

/// 과거 결함 일지 하나를 심는다. `files_touched` 가 이 테스트들의 전부다.
fn seed_defect(
    root: &std::path::Path,
    workday: &str,
    hhmm: &str,
    slug: &str,
    file: &str,
) -> String {
    let dir = root.join(".oculpm/journal").join(workday).join("Bugs");
    std::fs::create_dir_all(&dir).unwrap();
    let name = format!("{hhmm}_bug_{slug}.md");
    std::fs::write(
        dir.join(&name),
        format!(
            "---\nschema_version: 1\ntype: bug\nslug: \"{slug}\"\nstatus: done\n\
             created_at: \"{y}-{m}-{d}T{h}:{mi}:00+09:00\"\nsession_id: \"manual-{workday}-000000\"\n\
             agent:\n  id: \"claude-code\"\nlanguage: ko\nverified_by_user: false\n\
             files_touched:\n  - path: \"{file}\"\n    op: update\nrelated: []\ntags: []\n---\n[x] {slug}\n",
            y = &workday[0..4],
            m = &workday[4..6],
            d = &workday[6..8],
            h = &hhmm[0..2],
            mi = &hhmm[2..4],
        ),
    )
    .unwrap();
    format!("{workday}/Bugs/{name}")
}

fn write_bug(root: &std::path::Path, file: &str) -> serde_json::Value {
    call_tool(
        root,
        "journal_write",
        &serde_json::json!({
            "type": "bug",
            "slug": "again",
            "title": "캐시: 또 터졌다",
            "body_markdown": "## 발생 원인\n\n같은 자리.\n\n## 해결 방법\n\n고쳤다.\n\n## 검증\n\n테스트",
            "files_touched": [{ "path": file, "op": "update" }],
        }),
    )
    .unwrap()
}

/// 같은 파일에 붙은 **가장 최근** 결함 일지를 followup 으로 잇는다. 규칙을
/// 읽은 에이전트도 `related` 를 절반 넘게 빼먹는다 (727건 중 243건) — 재발은
/// 그 빈칸에서 안 보이게 된다.
#[test]
fn a_defect_entry_links_the_latest_past_defect_on_the_same_file() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    let old = seed_defect(root, "20260101", "0900", "old", "src/watcher.rs");
    let recent = seed_defect(root, "20260301", "1400", "recent", "src/watcher.rs");
    // 다른 파일의 결함은 후보가 아니다.
    seed_defect(root, "20260401", "1000", "elsewhere", "src/other.rs");

    let out = write_bug(root, "src/watcher.rs");
    let auto = out["auto_related"].as_array().unwrap();
    assert_eq!(auto.len(), 1, "{out}");
    assert_eq!(auto[0]["ref"].as_str().unwrap(), recent, "최신 1건만");
    assert_ne!(auto[0]["ref"].as_str().unwrap(), old);
    assert_eq!(auto[0]["kind"], "followup");
    assert_eq!(auto[0]["via"], "src/watcher.rs", "근거를 드러낸다");
    assert_eq!(out["related"], 1);

    let raw = std::fs::read_to_string(root.join(out["path"].as_str().unwrap())).unwrap();
    let (parsed, _) = parse_frontmatter_and_body(&raw);
    let fm = parsed.parsed.expect("frontmatter parses");
    assert_eq!(fm.related.len(), 1);
    assert_eq!(fm.related[0].ref_path, recent);
    assert_eq!(fm.related[0].kind, "followup");
}

/// 허브 파일은 근거가 아니다 — 이 저장소에서 `src/i18n/ko.ts` 는 일지 199건이
/// 만졌다. 그걸로 이으면 i18n 을 건드린 모든 일지가 서로에게 붙는다.
#[test]
fn hub_files_do_not_earn_an_automatic_link() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    seed_defect(root, "20260301", "1400", "i18n", "src/i18n/ko.ts");

    let out = write_bug(root, "src/i18n/ko.ts");
    assert!(out["auto_related"].as_array().unwrap().is_empty(), "{out}");
    assert_eq!(out["related"], 0);
}

/// 자동은 **빈칸을 채우는 것**이지 사람(에이전트)의 판단을 덮는 것이 아니다.
/// 그리고 결함이 아닌 일지는 대상이 아니다.
#[test]
fn an_explicit_related_or_a_non_defect_type_is_left_alone() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    let past = seed_defect(root, "20260301", "1400", "past", "src/watcher.rs");
    let other = seed_defect(root, "20260302", "1400", "other", "src/watcher.rs");

    let explicit = call_tool(
        root,
        "journal_write",
        &serde_json::json!({
            "type": "bug",
            "slug": "explicit",
            "title": "일지: 직접 이은 것",
            "body_markdown": "## 발생 원인\n\nx\n\n## 해결 방법\n\ny\n\n## 검증\n\nz",
            "files_touched": [{ "path": "src/watcher.rs", "op": "update" }],
            "related": [{ "ref": past, "kind": "duplicate" }],
        }),
    )
    .unwrap();
    assert!(explicit["auto_related"].as_array().unwrap().is_empty());
    assert_eq!(explicit["related"], 1);
    let raw = std::fs::read_to_string(root.join(explicit["path"].as_str().unwrap())).unwrap();
    let (parsed, _) = parse_frontmatter_and_body(&raw);
    let fm = parsed.parsed.unwrap();
    assert_eq!(fm.related[0].ref_path, past, "준 것이 그대로 남는다");
    assert_eq!(fm.related[0].kind, "duplicate");
    assert_ne!(fm.related[0].ref_path, other);

    let chore = call_tool(
        root,
        "journal_write",
        &serde_json::json!({
            "type": "chore",
            "slug": "chore-x",
            "title": "잡일: 정리",
            "body_markdown": "그냥 잡일",
            "files_touched": [{ "path": "src/watcher.rs", "op": "update" }],
        }),
    )
    .unwrap();
    assert!(chore["auto_related"].as_array().unwrap().is_empty());
    assert_eq!(chore["related"], 0);
}

/// 에이전트가 준 `files_touched` 는 **쓰는 순간** 저장 모양(`/`)이 된다 — 윈도우
/// 에이전트의 `src\a.ts`·루트 안 절대 경로·`./` 가 diff 사이드카 키(`src/a.ts`)와
/// 어긋나지 않게. 이미 저장 모양이면 그대로 (#fs-files-touched-norm).
#[test]
fn journal_write_stores_files_touched_in_slash_form() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    let abs = root.join("src").join("abs.rs");
    let mut given = vec![
        serde_json::json!({ "path": "src/a.ts" }),
        serde_json::json!({ "path": "./src//b.ts" }),
        serde_json::json!({ "path": abs.to_string_lossy() }),
    ];
    let mut want = vec!["src/a.ts", "src/b.ts", "src/abs.rs"];
    if cfg!(windows) {
        given.push(serde_json::json!({ "path": r"src\win\c.ts" }));
        want.push("src/win/c.ts");
    }
    let out = call_tool(
        root,
        "journal_write",
        &serde_json::json!({
            "type": "chore", "slug": "paths", "title": "경로: 슬래시 형태", "body_markdown": "본문",
            "files_touched": given,
        }),
    )
    .unwrap();
    let raw = std::fs::read_to_string(root.join(out["path"].as_str().unwrap())).unwrap();
    let fm = parse_frontmatter_and_body(&raw).0.parsed.unwrap();
    let got: Vec<&str> = fm.files_touched.iter().map(|f| f.path.as_str()).collect();
    assert_eq!(got, want);
}

/// 경로 문자열 배열도 받는다 — 예전엔 `f.get("path")?` 가 문자열 원소에서 None 이
/// 되어 `files_touched: []` 로 **경고 없이** 저장됐다 (2026-09 실측 250번 중 4번).
#[test]
fn journal_write_accepts_string_paths_in_files_touched() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    let out = call_tool(
        root,
        "journal_write",
        &serde_json::json!({
            "type": "bug", "slug": "strings", "title": "경로: 문자열", "body_markdown": "본문",
            "files_touched": ["src/a.ts", { "path": "src/b.rs", "op": "create" }],
        }),
    )
    .unwrap();
    let raw = std::fs::read_to_string(root.join(out["path"].as_str().unwrap())).unwrap();
    let fm = parse_frontmatter_and_body(&raw).0.parsed.unwrap();
    let got: Vec<(&str, FileOp)> = fm
        .files_touched
        .iter()
        .map(|f| (f.path.as_str(), f.op))
        .collect();
    assert_eq!(
        got,
        vec![("src/a.ts", FileOp::Update), ("src/b.rs", FileOp::Create)]
    );
    // 파일 목록 경고만 없어야 한다 — 검증 칸이 없는 본문은 바깥 심판 경고를 따로 받는다.
    assert!(!out["warnings"]
        .as_array()
        .unwrap()
        .iter()
        .any(|w| w.as_str().unwrap_or("").contains("files_touched")));
}

/// 그래도 못 읽는 원소가 있으면 버리되 **말한다** — 일지와 diff 를 대조하는 앱이
/// 에이전트의 말을 몰래 버리면 대조가 거짓이 된다.
#[test]
fn journal_write_warns_on_unreadable_files_touched() {
    let dir = TempDir::new().unwrap();
    let root = dir.path();
    std::fs::create_dir_all(root.join(".oculpm")).unwrap();
    let write = |files: serde_json::Value| {
        call_tool(
            root,
            "journal_write",
            &serde_json::json!({
                "type": "chore", "slug": "bad-files", "title": "잡일: 정리", "body_markdown": "본문",
                "files_touched": files,
            }),
        )
        .unwrap()
    };
    let mixed = write(serde_json::json!(["src/ok.ts", 42, { "op": "update" }]));
    let warnings = mixed["warnings"].as_array().unwrap();
    assert_eq!(warnings.len(), 1);
    assert!(warnings[0].as_str().unwrap().contains("2개"));
    let raw = std::fs::read_to_string(root.join(mixed["path"].as_str().unwrap())).unwrap();
    let fm = parse_frontmatter_and_body(&raw).0.parsed.unwrap();
    assert_eq!(fm.files_touched.len(), 1);

    let not_array = write(serde_json::json!("src/a.ts, src/b.ts"));
    assert!(not_array["warnings"][0].as_str().unwrap().contains("배열"));
}

/// 인자로 `agent_id` 를 안 줬을 때 **누구의 일지가 되는가.**
///
/// 앱이 어댑터를 띄우며 `OCULPM_AGENT_ID` 를 넘긴다 (Codex 세션이면 `codex`).
/// 이게 없던 동안 Codex 가 쓴 일지가 전부 `claude-code` 로 기록됐다 —
/// 자기 자신을 추적하는 앱에서 귀속이 틀리면 기록이 거짓이 된다.
#[test]
fn default_agent_id_follows_the_session_that_launched_us() {
    assert_eq!(agent_id_or_default(None), "claude-code");
    assert_eq!(agent_id_or_default(Some(String::new())), "claude-code");
    assert_eq!(agent_id_or_default(Some("  ".to_string())), "claude-code");
    assert_eq!(agent_id_or_default(Some("codex".to_string())), "codex");
    assert_eq!(agent_id_or_default(Some(" codex ".to_string())), "codex");
}

/// 깊이 — 바깥 심판. 검증 칸에 명령·게이트 증거가 없는 bug/feature/refactor 일지는 경고를
/// 받는다(막지 않는다). 증거가 있거나 chore 면 조용하다.
#[test]
fn journal_write_nudges_when_verification_has_no_outside_judge() {
    let dir = TempDir::new().unwrap();
    std::fs::create_dir_all(dir.path().join(".oculpm")).unwrap();
    let write = |slug: &str, ty: &str, body: &str| {
        call_tool(
            dir.path(),
            "journal_write",
            &serde_json::json!({ "type": ty, "slug": slug, "title": "테스트: t", "body_markdown": body, "files_touched": [] }),
        )
        .unwrap()["warnings"]
            .to_string()
    };
    assert!(write(
        "no-judge",
        "bug",
        "## 발생 원인\nx\n\n## 해결 방법\ny\n\n## 검증\n확인했다. 문제없다.\n"
    )
    .contains("바깥 심판"));
    assert!(!write(
        "judge",
        "bug",
        "## 발생 원인\nx\n\n## 해결 방법\ny\n\n## 검증\n`cargo test` 통과, `pnpm lint` exit 0.\n"
    )
    .contains("바깥 심판"));
    assert!(
        !write("chore", "chore", "## 변경 요약\nx\n\n## 검증\n눈으로 봄.\n").contains("바깥 심판")
    );
    // 명령은 돌렸고 확인 못 한 것을 솔직히 적었다 — 「증거가 없다」 고 꾸짖으면 그 말을 지우는 쪽으로 배운다(12-12).
    assert!(!write(
        "said",
        "bug",
        "## 발생 원인\nx\n\n## 해결 방법\ny\n\n## 검증\n`cargo test` 12 passed. 실기기 확인은 안 했다.\n"
    )
    .contains("바깥 심판"));
}
