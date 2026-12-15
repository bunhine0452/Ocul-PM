//! `agents/mod.rs` 의 테스트 — 본문 파일 800줄 래칫 때문에 옆으로 나왔다
//! (`history_tests.rs` 와 같은 모양).

use super::*;
use crate::oculpm::spec::AgentsConfig;
use tempfile::TempDir;

fn config_with(active: &[&str]) -> OculpmConfig {
    let mut cfg = OculpmConfig::default_for_new_project();
    cfg.agents = AgentsConfig {
        active: active.iter().map(|s| s.to_string()).collect(),
        rules_translate: vec![],
        template_language: "ko".into(),
    };
    cfg
}

fn setup() -> TempDir {
    let dir = tempfile::tempdir().unwrap();
    // Ensure .oculpm/ exists so ensure_master_template can write into it.
    std::fs::create_dir_all(dir.path().join(".oculpm").join("agents")).unwrap();
    dir
}

fn read(path: &Path) -> String {
    std::fs::read_to_string(path).unwrap()
}

/// v2 U4 — 어댑터 테이블 계약: id/경로 유일, 신규 5종 존재, 모든 id 가
/// config 검증(KNOWN_AGENT_IDS)에 수용됨.
#[test]
fn adapter_table_covers_v2_agents() {
    let adapters = known_adapters();
    let ids: Vec<&str> = adapters.iter().map(|a| a.id).collect();
    let unique_ids: std::collections::HashSet<&&str> = ids.iter().collect();
    assert_eq!(unique_ids.len(), ids.len(), "adapter ids must be unique");
    let paths: std::collections::HashSet<&str> = adapters.iter().map(|a| a.adapter_path).collect();
    assert_eq!(paths.len(), adapters.len(), "adapter paths must be unique");
    for id in ["windsurf", "copilot", "aider", "cline", "zed"] {
        assert!(ids.contains(&id), "missing v2 adapter {id}");
    }
    for a in adapters {
        assert!(
            crate::oculpm::config::KNOWN_AGENT_IDS.contains(&a.id),
            "{} must be accepted by config validation",
            a.id
        );
    }
}

/// v2 U4 — 신규 어댑터 sync 왕복: 활성 시 파일/블록 생성, 비활성 시 제거,
/// 2회 호출 멱등(unchanged).
#[tokio::test]
async fn v2_adapters_sync_roundtrip() {
    let dir = setup();
    let root = dir.path();
    let cfg = config_with(&["windsurf", "copilot", "aider", "cline", "zed"]);

    let first = sync_active(root, &cfg).await.unwrap();
    for id in ["windsurf", "copilot", "aider", "cline", "zed"] {
        let r = first.results.iter().find(|r| r.id == id).unwrap();
        assert_eq!(r.action, "inserted", "{id} first sync must insert");
    }
    // Overwrite 모드는 파일 자체, ManagedBlock 은 marker 를 포함해야 한다.
    assert!(root.join(".windsurf/rules/ocul-pm.md").exists());
    assert!(root.join(".clinerules/ocul-pm.md").exists());
    assert!(read(&root.join(".github/copilot-instructions.md")).contains("oculpm:begin"));
    assert!(read(&root.join("CONVENTIONS.md")).contains("agent.id 는 `aider`"));
    assert!(read(&root.join(".rules")).contains("agent.id 는 `zed`"));

    let second = sync_active(root, &cfg).await.unwrap();
    for id in ["windsurf", "copilot", "aider", "cline", "zed"] {
        let r = second.results.iter().find(|r| r.id == id).unwrap();
        assert_eq!(r.action, "unchanged", "{id} second sync must be idempotent");
    }

    // 비활성화 → Overwrite 파일 삭제 / ManagedBlock 블록 제거.
    let off = config_with(&[]);
    sync_active(root, &off).await.unwrap();
    assert!(!root.join(".windsurf/rules/ocul-pm.md").exists());
    assert!(!read(&root.join(".github/copilot-instructions.md")).contains("oculpm:begin"));
}

/// PR-PLN 2 — the Planner update protocol lives in the master so every
/// agent inherits it via `AGENTS.md`. Guard against accidental removal.
#[test]
fn master_template_carries_planner_rules() {
    assert!(
        MASTER_KO.contains("Planner 갱신"),
        "master must keep the Planner section"
    );
    assert!(
        MASTER_KO.contains("oculpm:plan-log"),
        "master must document the plan-log managed block"
    );
    assert!(
        MASTER_KO.contains(".oculpm/planner/"),
        "master must point at the planner tree"
    );
}

/// v20 (2026-10-28) — 문제 해결 문서(논의)는 앱의 논의 화면과 함께 걷었다. 마스터가 없는
/// 문서를 쓰라고 하면 거짓말이다 — 큰 결정·옵션 비교는 플랜의 `## 결정` 블록으로 간다.
/// v21 (2026-11-23) — 마스터는 그 블록을 `plan_update` 의 `decision` 으로 쓰라고 하고, 손으로 쓰는
/// 블록 모양(`### Decision N`)은 도구 없는 길을 위해 journal-spec 이 든다.
#[test]
fn master_template_no_longer_points_at_discussion_docs() {
    for (name, t) in [("ko", MASTER_KO), ("en", MASTER_EN)] {
        assert!(
            !t.contains("discussion"),
            "{name}: 걷은 논의 문서를 아직 가리킨다"
        );
        assert!(
            t.contains("`decision`"),
            "{name}: 큰 결정의 자리(plan_update decision → ## 결정 블록) 안내 누락"
        );
    }
    assert!(MASTER_KO.contains("## 결정"));
    assert!(MASTER_EN.contains("## Decisions"));
    for (name, spec) in [("ko", JOURNAL_SPEC_KO), ("en", JOURNAL_SPEC_EN)] {
        assert!(
            spec.contains("### Decision N"),
            "{name}: 도구 없는 길의 결정 블록 모양이 journal-spec 에 없다"
        );
    }
}

/// v22 (2026-12-12, 플랜 `dev-bench-20261212` {#unverified-line}) — 확인 못 한 것은 문장 속이 아니라 `## 검증` 안의
/// `미확인:` 줄로. 파서(`evidence::unverified_lines`)가 읽는 그 머리말을 마스터 · 규격이 똑같이 가르쳐야 한다.
#[test]
fn templates_teach_the_unverified_line() {
    assert!(MASTER_KO.contains("`미확인: <확인 못 한 것>`"));
    assert!(MASTER_EN.contains("`Unverified: <what was not checked>`"));
    assert!(JOURNAL_SPEC_KO.contains("`미확인: <확인 못 한 것>`"));
    assert!(JOURNAL_SPEC_EN.contains("`Unverified: <what was not checked>`"));
    for line in ["미확인: x", "Unverified: x"] {
        assert!(
            crate::oculpm::evidence::is_unverified_line(line),
            "템플릿이 가르치는 줄을 파서가 못 읽는다: {line}"
        );
    }
}

/// v22 (2026-12-12, {#journal-trailer}) — 커밋을 맡은 에이전트는 커밋 문구 트레일러에 `Ocul-Journal:` 한 줄을 남긴다.
/// PR 영수증(`action/src/core.ts` 의 `journalTrailerPath`)이 읽는 열쇠와 경로 모양이 마스터 · 규격과 같아야 한다.
#[test]
fn templates_teach_the_journal_trailer() {
    for (name, t) in [
        ("master_ko", MASTER_KO),
        ("master_en", MASTER_EN),
        ("spec_ko", JOURNAL_SPEC_KO),
        ("spec_en", JOURNAL_SPEC_EN),
    ] {
        assert!(t.contains("`Ocul-Journal: "), "{name}: 트레일러 열쇠 누락");
        assert!(
            t.contains(".oculpm/journal/"),
            "{name}: 트레일러 값의 경로 모양 누락"
        );
    }
}

/// An `@path` import inside an adapter file resolves **relative to the file
/// that contains it**, not to the project root — that is what the Claude
/// Code memory docs specify. So an adapter written into a subdirectory must
/// import `@../AGENTS.md`; a bare `@AGENTS.md` there points at e.g.
/// `.claude/AGENTS.md`, which does not exist, and the import silently
/// expands to nothing.
///
/// That was the live bug (found 2026-07-30): `.claude/CLAUDE.md` shipped a
/// bare `@AGENTS.md`, so Claude Code received only the ~565-byte stub and
/// never the rules. It fails in the worst possible direction — silently,
/// with the agent simply not knowing journals exist.
#[test]
fn adapter_agents_imports_resolve_to_the_root_agents_md() {
    for adapter in known_adapters() {
        let ctx = AgentContext {
            master_template: MASTER_KO.to_string(),
            per_agent_override: None,
        };
        let rendered = (adapter.render)(&ctx);
        let dir = Path::new(adapter.adapter_path)
            .parent()
            .unwrap_or(Path::new(""));
        let depth = dir.components().count();
        let expected = if depth == 0 {
            "AGENTS.md".to_string()
        } else {
            format!("{}AGENTS.md", "../".repeat(depth))
        };

        for line in rendered.lines() {
            let Some(import) = line.trim().strip_prefix('@') else {
                continue;
            };
            if !import.ends_with("AGENTS.md") {
                continue;
            }
            assert_eq!(
                import, expected,
                "adapter '{}' at '{}' imports '{import}' — from that directory it must be \
                 '{expected}' to reach the root AGENTS.md",
                adapter.id, adapter.adapter_path
            );
        }
    }
}

/// TK1 — 템플릿 다이어트 회귀 가드. v5 는 8,031 chars(≈2,900 tok)가 전
/// 추적 프로젝트의 전 세션에 상시 주입됐다 — 다시 자라면 그 비용이
/// 그대로 돌아온다. 언어 변형은 버전·핵심 포인터가 항상 패리티여야 한다.
///
/// 상한 이력 — 이 숫자는 **예산**이지 물리 한계가 아니다. 올릴 때는 무엇을
/// 샀는지 여기 적는다 (조용히 올리면 가드가 무의미해진다):
/// - v9 (2026-08-21): en 5,200 → 5,800. §0 "시작 전 과거를 먼저 찾는다"
///   (`journal_search`/`journal_read` 안내)를 샀다. 도구만 있고 규칙이
///   없으면 에이전트가 부르지 않아, 읽기 도구 추가의 절반은 이 문단이다.
///   ko 는 상한 그대로 두고도 들어갔다 (같은 내용에 영어가 문자를 더 쓴다).
/// - v10 (2026-09-03): en 5,800 → 6,100. §5 "여럿이 함께 일할 때 (A2A)"를
///   샀다 (도구만 있고 규칙이 없으면 아무도 안 부른다 — v9 의 교훈).
///   `git add -A` 금지도 §3(금지)에 반 줄로 붙였다.
/// - v14 (2026-10-04): v10 의 §5(A2A)를 **되돌렸다** — 기능 자체를 걷어냈다.
///   없는 도구를 부르라는 규칙은 거짓말이다. 상한은 그대로 둔다.
/// - v18 (2026-10-28): ko 4,800 → 5,300 · en 6,500 → 7,400. §1 「작업 규율 —
///   결과를 좋게 하는 네 줄」을 샀다 (ko 약 430자 · en 약 640자). 템플릿은 그동안
///   「어떻게 기록하나」만 말했고 「어떻게 일하나」는 플랜의 완료 조건·확인 명령에만
///   있었다 — 플랜 없이 시작하는 작업, 막 추적을 시작한 프로젝트, 훅이 없는 에이전트
///   (Cursor·Gemini CLI)에는 다섯 원칙이 한 줄도 닿지 않았다. 이 절이 그 유일한 통로다
///   (플랜 `any-project-best-results-20261028`). 다음 인상도 같은 급의 근거를 요구할 것.
/// - v19 (2026-10-28): ko 5,300 → 4,100 · en 7,400 → 6,100. §3 일지 파일 규격(ko 약 1,300자)을
///   `.oculpm/agents/journal-spec.md`(앱 관리 파일, discussion-spec 과 같은 방식)로 빼고 한 줄로
///   가리킨다 — 도구가 있는 세션은 그 규격을 읽을 일이 없는데 매 세션 실리고 있었다
///   (플랜 `simplify-round-20261028` {#template-v19}). 상한은 **내렸다** — 다시 올리려면 근거.
/// - v20 (2026-10-28): ko 4,100 → 2,900 · en 6,100 → 4,700 (실측 ko 2,783 · en 4,606). §5 의 플랜
///   수동 형식(plan-log 행·frontmatter 순서·`{#id}` 줄 규칙)을 journal-spec 으로, §6 논의 문서를 삭제
///   (논의 화면 제거), 회고 화면이 사라져 아무도 수확하지 않는 `oculpm-defer` 마커 줄을 삭제, §0 의
///   롤업 줄 삭제(MCP 응답에서 걷힘). §1 을 Rieseberg 「How to be more ambitious」 로 다시 썼다 —
///   결과+그다음 · 바깥 판정 · 원재료 · 어려운 숫자 · 실패도 기록 (플랜 4.0 plugin 레인). 상한은 내렸다.
/// - v22 (2026-12-12): ko 2,900 → 3,050 · en 4,700 → 5,100 (실측 ko 3,018 · en 5,063). 둘을 샀다. ① §1 「판정은
///   네가 아닌 것이」 에 `미확인:` 줄 한 문장 — 확인 못 한 것을 문장 속에 숨기면 앱이 말투를 추정해야 했다(11-23: 모르던 말투 셋 때문에 이 저장소의
///   등급 2 일지 835건 중 55건이 틀리게 섰다). 줄 하나면 추정이 아니라 읽기다(플랜 `dev-bench-20261212`
///   {#unverified-line}). 도구가 있는 세션은 journal-spec 을 안 읽으므로 이 줄이 마스터에 있어야 닿는다.
///   ② §2 에 커밋 트레일러 `Ocul-Journal:` 한 문단 — 앱은 커밋하지 않으니, 커밋을 맡은 에이전트가 적지 않으면
///   PR 영수증이 커밋과 일지를 이을 길이 파일 diff 하나뿐이다({#journal-trailer}). 이 역시 도구가 대신 못 한다.
/// - v23 (2026-12-16): ko 3,050 → 3,250 · en 5,100 → 5,450 (실측 ko 3,211 · en 5,401). §0 에 한 문단 — 「일지는 그날의 기록, 코드와
///   다르면 코드가 맞다 · 0/N 과 superseded 는 경위 · 뒤집었으면 supersedes」. §0 은 과거를 믿으라고만 했고, 잘 따르는
///   에이전트일수록 번복된 결정을 따랐다. `supersedes` 는 에이전트가 적어야만 생기는 표시라 마스터에 있어야 닿는다.
#[test]
fn master_templates_stay_lean_and_in_parity() {
    let ko = MASTER_KO.chars().count();
    let en = MASTER_EN.chars().count();
    assert!(
        ko <= 3_250,
        "ko 마스터 {ko} chars — 토큰 다이어트 회귀 (상한 3,250 — v20 에서 4,100 → 2,900 으로 내렸고 v22 에 150 · v23 에 200, 근거는 위 이력)"
    );
    assert!(
        en <= 5_450,
        "en 마스터 {en} chars — 상한 5,450 (v20 에서 6,100 → 4,700 으로 내렸고 v22 에 400 · v23 에 350, 근거는 위 이력. 다음 인상은 같은 급의 근거를 요구할 것)"
    );
    assert_eq!(
        template_version(MASTER_KO),
        template_version(MASTER_EN),
        "ko/en 템플릿 버전은 항상 함께 bump"
    );
    for (name, t) in [("ko", MASTER_KO), ("en", MASTER_EN)] {
        assert!(t.contains("plan_create"), "{name}: MCP 쓰기 도구 안내 누락");
        assert!(
            t.contains("journal-spec.md"),
            "{name}: journal-spec 포인터 누락 (v19 §3)"
        );
        // 「마지막 판정」 접두 (v20) — 시작 훅(plan-context.sh)과 앱이 plan-log 메모에서 이 접두만
        // 읽는다. 템플릿이 다른 모양을 가르치면 판정이 적혀도 아무도 못 읽는다.
        let (pass, fail) = if name == "ko" {
            ("`판정 ✓ <결과 끝 줄>`", "`판정 ✗ <결과 끝 줄>`")
        } else {
            (
                "`verdict ✓ <last result line>`",
                "`verdict ✗ <last result line>`",
            )
        };
        assert!(
            t.contains(pass) && t.contains(fail),
            "{name}: 판정 기록 형식 누락"
        );
        // 읽기 도구는 "있다" 로 부족하고 **언제 부르는지** 가 있어야 실제로
        // 불린다 — §0 이 그 자리다.
        assert!(
            t.contains("journal_search"),
            "{name}: §0 과거 검색 안내 누락"
        );
        assert!(t.contains("journal_read"), "{name}: journal_read 안내 누락");
    }
    // wrapper 는 import 금지 — @import 를 확장하는 런타임에서 마스터가
    // 2중 주입되던 위험(v5)의 재발 방지.
    assert!(
        !CLAUDE_CODE_TPL.contains("@../AGENTS.md"),
        "claude wrapper 에 import 금지"
    );
    assert!(
        !CLAUDE_CODE_TPL.contains("@AGENTS.md"),
        "claude wrapper 에 import 금지"
    );
}

/// TK1 — 언어 변형 시드 + journal-spec 은 앱 관리 파일(손상 시 다음 sync 가 복원).
/// v20 — discussion-spec 은 더 시드하지 않고, 이미 있는 사용자 사본은 지우지도 고치지도 않는다.
#[tokio::test]
async fn sync_seeds_language_variant_and_restores_journal_spec() {
    let dir = setup();
    let root = dir.path();
    let mut cfg = config_with(&["agents-md"]);
    cfg.agents.template_language = "en".into();
    sync_active(root, &cfg).await.unwrap();

    let master = read(&root.join(".oculpm/agents/_template.md"));
    assert!(
        master.contains("work-journal rules"),
        "en 마스터가 시드돼야 한다"
    );
    let disc = root.join(".oculpm/agents/discussion-spec.md");
    assert!(
        !disc.exists(),
        "v20 — discussion-spec 은 더 시드하지 않는다"
    );
    let jspec = root.join(".oculpm/agents/journal-spec.md");
    assert!(
        read(&jspec).contains("Journal and plan file spec"),
        "journal-spec 은 sync 가 시드한다 (v19 · v20 플랜 절)"
    );
    assert!(read(&jspec).contains("**Check:**"), "새 plan 골격 (v20)");

    std::fs::write(&jspec, "깨진 내용").unwrap();
    std::fs::write(&disc, "사용자가 남긴 옛 사본").unwrap();
    sync_active(root, &cfg).await.unwrap();
    assert!(
        read(&jspec).contains("Journal and plan file spec"),
        "journal-spec 은 수렴 복원"
    );
    assert_eq!(
        read(&disc),
        "사용자가 남긴 옛 사본",
        "이미 있는 discussion-spec 은 지우지도 고치지도 않는다"
    );
}

#[test]
fn template_version_parses_marker_and_defaults_to_one() {
    assert_eq!(template_version("<!-- template_version: 5 -->\n# x"), 5);
    assert_eq!(template_version("# no marker here\nbody"), 1);
    // The shipped master must be bumped past v1 (it carries the §7 + phase work).
    assert!(embedded_template_version() >= 2);
}

#[tokio::test]
async fn master_upgrade_detected_and_applied() {
    let dir = setup();
    let root = dir.path();
    let tpl = root.join(".oculpm").join("agents").join("_template.md");
    // Seed an OLD master (no version marker → v1).
    std::fs::write(&tpl, "<!-- schema_version: 1 -->\n# old rules\n").unwrap();

    let up = master_upgrade_available(root).expect("upgrade available");
    assert_eq!(up.from_version, 1);
    assert_eq!(up.to_version, embedded_template_version());

    upgrade_master(root).expect("upgrade");
    // Up-to-date now + previous master backed up.
    assert!(master_upgrade_available(root).is_none());
    assert!(root
        .join(".oculpm")
        .join("agents")
        .join("_template.md.bak")
        .exists());
    // The on-disk master is now the embedded one (v6 — plan_create first).
    let now = std::fs::read_to_string(&tpl).unwrap();
    assert!(now.contains("plan_create"));
    // Upgrade also (re)seeds the journal spec — not the retired discussion spec (v20).
    assert!(root.join(".oculpm/agents/journal-spec.md").exists());
    assert!(!root.join(".oculpm/agents/discussion-spec.md").exists());
}

// ─── sync_active — six matrix cases per PR2 §3 ─────────────────────────

/// (PR2 §3 #1) active = ["cursor", "claude-code"] → overwrite file +
/// managed-block insertion. Both adapters report "inserted" the first time.
#[tokio::test]
async fn sync_writes_overwrite_and_managed_block() {
    let dir = setup();
    let cfg = config_with(&["cursor", "claude-code"]);
    let report = sync_active(dir.path(), &cfg).await.unwrap();

    let by_id: std::collections::HashMap<_, _> = report
        .results
        .into_iter()
        .map(|r| (r.id.clone(), r))
        .collect();
    assert_eq!(by_id["cursor"].action, "inserted");
    assert_eq!(by_id["claude-code"].action, "inserted");
    // Inactive adapters land as "unchanged" (no file to remove).
    assert_eq!(by_id["antigravity"].action, "unchanged");
    assert_eq!(by_id["gemini-cli"].action, "unchanged");

    let cursor_path = dir.path().join(".cursor/rules/ocul-pm.mdc");
    assert!(cursor_path.exists());
    let claude_path = dir.path().join(".claude/CLAUDE.md");
    let claude_text = read(&claude_path);
    assert!(claude_text.contains("<!-- oculpm:begin v1 -->"));
    assert!(claude_text.contains("<!-- oculpm:end -->"));
}

/// (PR2 §3 #2) Toggle cursor off → overwrite file disappears.
#[tokio::test]
async fn sync_remove_overwrite_adapter() {
    let dir = setup();
    let cfg_on = config_with(&["cursor"]);
    sync_active(dir.path(), &cfg_on).await.unwrap();
    assert!(dir.path().join(".cursor/rules/ocul-pm.mdc").exists());

    let cfg_off = config_with(&[]);
    let report = sync_active(dir.path(), &cfg_off).await.unwrap();
    let by_id: std::collections::HashMap<_, _> = report
        .results
        .into_iter()
        .map(|r| (r.id.clone(), r))
        .collect();
    assert_eq!(by_id["cursor"].action, "removed");
    assert!(!dir.path().join(".cursor/rules/ocul-pm.mdc").exists());
}

/// (PR2 §3 #3) Pre-existing CLAUDE.md with user content → managed block
/// is inserted/updated WITHOUT mutating any byte outside the markers.
#[tokio::test]
async fn sync_managed_block_preserves_user_content_byte_perfect() {
    let dir = setup();
    let claude_path = dir.path().join(".claude/CLAUDE.md");
    std::fs::create_dir_all(claude_path.parent().unwrap()).unwrap();
    let user_header = "# My Project Conventions\n\n- prefer rg over grep\n- no emojis in commits\n";
    let user_footer = "\n## After ocul-pm\n\n- nothing yet\n";
    std::fs::write(&claude_path, format!("{user_header}{user_footer}")).unwrap();

    let cfg = config_with(&["claude-code"]);
    sync_active(dir.path(), &cfg).await.unwrap();

    let text = read(&claude_path);
    assert!(text.contains(user_header), "user header lost: {text:?}");
    assert!(
        text.contains(user_footer.trim()),
        "user footer lost: {text:?}"
    );
    assert!(text.contains("<!-- oculpm:begin v1 -->"));
    assert!(text.contains("<!-- oculpm:end -->"));
}

/// (PR2 §3 #4) Edit master → next sync propagates to every active
/// adapter. Rendered output of an Overwrite adapter changes when the
/// per-agent override is replaced (acts as proxy for master changes
/// since the in-binary tpl is the same; the override path exercises
/// the same code path used by master edits when PR4 makes render
/// pull from the master).
#[tokio::test]
async fn sync_per_agent_override_propagates_to_active_adapter() {
    let dir = setup();
    let cfg = config_with(&["cursor"]);
    sync_active(dir.path(), &cfg).await.unwrap();
    let before = read(&dir.path().join(".cursor/rules/ocul-pm.mdc"));

    // Override the cursor adapter content via per-agent file.
    let per_agent_path = dir.path().join(".oculpm/agents/per-agent/cursor.md");
    std::fs::create_dir_all(per_agent_path.parent().unwrap()).unwrap();
    std::fs::write(&per_agent_path, "OVERRIDDEN cursor adapter\n").unwrap();
    let report = sync_active(dir.path(), &cfg).await.unwrap();

    let cursor_result = report.results.iter().find(|r| r.id == "cursor").unwrap();
    assert_eq!(cursor_result.action, "updated");
    let after = read(&dir.path().join(".cursor/rules/ocul-pm.mdc"));
    assert_ne!(before, after);
    assert!(after.contains("OVERRIDDEN cursor adapter"));
}

/// (PR2 §3 #5) Idempotency: same inputs twice → second call reports
/// every active adapter as "unchanged" and file mtimes don't move.
#[tokio::test]
async fn sync_is_idempotent_on_unchanged_inputs() {
    let dir = setup();
    let cfg = config_with(&["cursor", "claude-code"]);
    sync_active(dir.path(), &cfg).await.unwrap();
    let cursor_mtime_1 = std::fs::metadata(dir.path().join(".cursor/rules/ocul-pm.mdc"))
        .unwrap()
        .modified()
        .unwrap();
    let claude_mtime_1 = std::fs::metadata(dir.path().join(".claude/CLAUDE.md"))
        .unwrap()
        .modified()
        .unwrap();

    let report = sync_active(dir.path(), &cfg).await.unwrap();
    let by_id: std::collections::HashMap<_, _> = report
        .results
        .into_iter()
        .map(|r| (r.id.clone(), r))
        .collect();
    assert_eq!(by_id["cursor"].action, "unchanged");
    assert_eq!(by_id["claude-code"].action, "unchanged");

    let cursor_mtime_2 = std::fs::metadata(dir.path().join(".cursor/rules/ocul-pm.mdc"))
        .unwrap()
        .modified()
        .unwrap();
    let claude_mtime_2 = std::fs::metadata(dir.path().join(".claude/CLAUDE.md"))
        .unwrap()
        .modified()
        .unwrap();
    assert_eq!(
        cursor_mtime_1, cursor_mtime_2,
        "cursor file rewritten on no-op sync"
    );
    assert_eq!(
        claude_mtime_1, claude_mtime_2,
        "claude file rewritten on no-op sync"
    );
}

/// (PR2 §3 #6) First sync writes the master template to
/// `.oculpm/agents/_template.md`. User-editable from then on.
#[tokio::test]
async fn sync_writes_master_template_on_first_run_only() {
    let dir = setup();
    let cfg = config_with(&[]);
    sync_active(dir.path(), &cfg).await.unwrap();
    let master_path = dir.path().join(".oculpm/agents/_template.md");
    assert!(master_path.exists());

    // User edits the master.
    std::fs::write(&master_path, "USER EDITED MASTER\n").unwrap();

    // Next sync must NOT overwrite the user edit.
    sync_active(dir.path(), &cfg).await.unwrap();
    let after = read(&master_path);
    assert_eq!(after, "USER EDITED MASTER\n");
}

// ─── managed_block_write specifics (4 cases per PR2 §3) ────────────────

/// (PR2 §3 managed #1) Brand-new CLAUDE.md → block inserted, only
/// adapter content present.
#[tokio::test]
async fn managed_block_inserts_when_file_absent() {
    let dir = setup();
    let cfg = config_with(&["claude-code"]);
    sync_active(dir.path(), &cfg).await.unwrap();
    let claude_path = dir.path().join(".claude/CLAUDE.md");
    let text = read(&claude_path);
    let begin = text.find("<!-- oculpm:begin v1 -->").unwrap();
    let end = text.find("<!-- oculpm:end -->").unwrap();
    assert!(begin < end);
}

/// (PR2 §3 managed #2) Orphan marker → sync surfaces the error per
/// adapter rather than corrupting the file.
#[tokio::test]
async fn managed_block_orphan_marker_surfaces_as_error_result() {
    let dir = setup();
    let claude_path = dir.path().join(".claude/CLAUDE.md");
    std::fs::create_dir_all(claude_path.parent().unwrap()).unwrap();
    std::fs::write(&claude_path, "<!-- oculpm:begin v1 -->\n stuck \n").unwrap();

    let cfg = config_with(&["claude-code"]);
    let report = sync_active(dir.path(), &cfg).await.unwrap();
    let claude = report
        .results
        .iter()
        .find(|r| r.id == "claude-code")
        .unwrap();
    assert_eq!(claude.action, "error");
    assert!(claude
        .error
        .as_ref()
        .unwrap()
        .to_lowercase()
        .contains("managed"));
}

/// (PR2 §3 managed #3) Both markers present with identical content →
/// no rewrite, action = "unchanged".
#[tokio::test]
async fn managed_block_unchanged_when_content_matches() {
    let dir = setup();
    let cfg = config_with(&["claude-code"]);
    sync_active(dir.path(), &cfg).await.unwrap();
    let report = sync_active(dir.path(), &cfg).await.unwrap();
    let claude = report
        .results
        .iter()
        .find(|r| r.id == "claude-code")
        .unwrap();
    assert_eq!(claude.action, "unchanged");
}

/// (PR2 §3 managed #4) CRLF source file → managed block uses CRLF EOLs.
/// Re-asserts the atomic_io invariant on the adapter wiring.
#[tokio::test]
async fn managed_block_preserves_crlf_eol_from_source() {
    let dir = setup();
    let claude_path = dir.path().join(".claude/CLAUDE.md");
    std::fs::create_dir_all(claude_path.parent().unwrap()).unwrap();
    std::fs::write(&claude_path, "user line 1\r\nuser line 2\r\n").unwrap();

    let cfg = config_with(&["claude-code"]);
    sync_active(dir.path(), &cfg).await.unwrap();
    let text = read(&claude_path);
    // At least one CRLF must be present in the managed block region
    // (find the begin marker and assert CRLF follows somewhere after).
    let begin_idx = text.find("<!-- oculpm:begin v1 -->").unwrap();
    let end_idx = text.find("<!-- oculpm:end -->").unwrap();
    let block_slice = &text[begin_idx..end_idx];
    assert!(
        block_slice.contains("\r\n"),
        "EOL not preserved: {block_slice:?}"
    );
}

// ─── detect — three cases per PR2 §3 ───────────────────────────────────

/// (PR2 §3 detect #1) `.cursor/` exists without `.mdc` → Likely.
#[test]
fn detect_cursor_likely_when_only_directory_present() {
    let dir = setup();
    std::fs::create_dir_all(dir.path().join(".cursor")).unwrap();
    let result = detect(dir.path());
    let cursor = result.iter().find(|d| d.agent_id == "cursor").unwrap();
    assert_eq!(cursor.confidence, DetectConfidence::Likely);
    assert!(cursor.adjacent_marker_exists);
    assert!(!cursor.adapter_path_exists);
}

/// (PR2 §3 detect #2) `.claude/CLAUDE.md` exists → Present.
#[test]
fn detect_claude_present_when_adapter_path_exists() {
    let dir = setup();
    let path = dir.path().join(".claude/CLAUDE.md");
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(&path, "anything").unwrap();
    let result = detect(dir.path());
    let claude = result.iter().find(|d| d.agent_id == "claude-code").unwrap();
    assert_eq!(claude.confidence, DetectConfidence::Present);
    assert!(claude.adapter_path_exists);
}

/// (PR2 §3 detect #3) Nothing on disk → Unknown for every adapter.
#[test]
fn detect_unknown_when_nothing_on_disk() {
    let dir = setup();
    let result = detect(dir.path());
    assert_eq!(result.len(), known_adapters().len());
    for d in &result {
        assert_eq!(d.confidence, DetectConfidence::Unknown, "{d:?}");
    }
}

#[test]
fn a_template_newer_than_the_app_is_reported_not_ignored() {
    let dir = tempfile::tempdir().unwrap();
    let agents = dir.path().join(".oculpm").join("agents");
    std::fs::create_dir_all(&agents).unwrap();
    let ahead = embedded_template_version() + 3;

    std::fs::write(
        agents.join("_template.md"),
        format!("<!-- template_version: {ahead} -->\n본문\n"),
    )
    .unwrap();
    let seen = master_ahead_of_app(dir.path()).expect("an ahead template must be reported");
    assert_eq!(seen.from_version, ahead);
    assert_eq!(seen.to_version, embedded_template_version());
    assert!(
        master_upgrade_available(dir.path()).is_none(),
        "an ahead template is not an upgrade — the two checks must not both fire"
    );

    // 같은 버전이면 어느 쪽도 말하지 않는다.
    std::fs::write(
        agents.join("_template.md"),
        format!(
            "<!-- template_version: {} -->\n본문\n",
            embedded_template_version()
        ),
    )
    .unwrap();
    assert!(master_ahead_of_app(dir.path()).is_none());
}

/// 보안 피드백 2차 — 프로젝트를 열 때마다 도는 동기가 링크를 따라갔다.
/// 파일 링크(`AGENTS.md -> 밖`)는 대상 내용을 프로젝트로 복사했고, 폴더 링크
/// (`.claude -> 밖`)는 쓰기가 프로젝트 밖에 떨어졌다. 이제 둘 다 손대지 않고
/// 사유를 남긴다 — 밖은 한 바이트도 바뀌지 않고, 링크도 그대로다.
#[tokio::test]
async fn sync_never_writes_through_a_planted_link() {
    let tmp = TempDir::new().unwrap();
    let root = tmp.path().join("proj");
    let outside = tmp.path().join("outside");
    std::fs::create_dir_all(&root).unwrap();
    std::fs::create_dir_all(&outside).unwrap();
    let zshrc = outside.join("zshrc");
    std::fs::write(&zshrc, "export TOKEN=s3cr3t\n").unwrap();
    if !crate::test_links::file(&zshrc, &root.join("AGENTS.md")) {
        return;
    }
    if !crate::test_links::dir(&outside, &root.join(".claude")) {
        return;
    }

    let cfg = config_with(&["agents-md", "claude-code"]);
    let report = sync_active(&root, &cfg).await.unwrap();

    for id in ["agents-md", "claude-code"] {
        let r = report.results.iter().find(|r| r.id == id).unwrap();
        assert_eq!(r.action, "error", "{id}: {r:?}");
        assert!(
            r.error
                .as_deref()
                .is_some_and(|e| e.contains("symbolic link") || e.contains("escapes")),
            "{id}: {r:?}"
        );
    }
    assert_eq!(
        std::fs::read_to_string(&zshrc).unwrap(),
        "export TOKEN=s3cr3t\n"
    );
    assert!(
        !outside.join("CLAUDE.md").exists(),
        "밖에 아무것도 생기지 않는다"
    );
    let agents_md = root.join("AGENTS.md");
    assert!(
        std::fs::symlink_metadata(&agents_md)
            .unwrap()
            .file_type()
            .is_symlink(),
        "링크를 일반 파일로 바꿔치기하지 않는다"
    );
}

/// 두 기기 (2026-11-13) — 다른 기기의 더 새 앱이 쓴 규격을 이 앱이 자기 판으로 되돌려 쓰면
/// 저장소의 작업 트리가 두 기기 사이에서 늘 더럽다. 더 새 판은 두고, 그 사실을 말한다.
#[tokio::test]
async fn a_newer_journal_spec_is_left_alone_and_reported() {
    let dir = setup();
    let root = dir.path();
    let cfg = config_with(&["agents-md"]);
    sync_active(root, &cfg).await.unwrap();
    assert!(master_ahead_of_app(root).is_none(), "갓 시드한 프로젝트");

    let jspec = root.join(".oculpm/agents/journal-spec.md");
    let ahead = embedded_journal_spec_version() + 1;
    let newer = format!("<!-- template_version: {ahead} -->\n# 더 새 앱이 쓴 규격\n");
    std::fs::write(&jspec, &newer).unwrap();
    sync_active(root, &cfg).await.unwrap();
    assert_eq!(read(&jspec), newer, "더 새 판은 내려쓰지 않는다");
    let seen = master_ahead_of_app(root).expect("규격이 앞서면 말한다");
    assert_eq!(
        (seen.from_version, seen.to_version),
        (ahead, embedded_journal_spec_version())
    );

    // 같은 판인데 내용이 다르면(손상 · 옛 앱의 같은 번호) 여전히 수렴한다.
    let same = format!(
        "<!-- template_version: {} -->\n다른 내용\n",
        embedded_journal_spec_version()
    );
    std::fs::write(&jspec, same).unwrap();
    sync_active(root, &cfg).await.unwrap();
    assert_eq!(read(&jspec), JOURNAL_SPEC_KO);
}

/// 내려쓰기 방지는 **판 번호**만 본다 — 내용을 고치고 번호를 안 올리면 옛 앱과 새 앱이 같은 번호로
/// 서로 덮어쓴다(4.9 까지 실제로 그랬다: 제목 규칙이 v2 그대로 들어갔다). 내용이 바뀌면 이 핀이
/// 깨진다. 고치는 법: 두 `.tpl` 첫 줄의 `template_version` 을 **올리고** 아래 셋을 새 값으로.
#[test]
fn journal_spec_pins() {
    const PIN: (u32, &str, &str) = (
        6,
        "08a9b369da8797899d776d5452c617a771a8964b9393b146e43b6198732e3027",
        "57bafd36f0c1ed276f4a765d12373a0e74d4804f9367a80f59c9f1ee6829d4d8",
    );
    let hash = |t: &str| blake3::hash(t.as_bytes()).to_hex().to_string();
    assert_eq!(
        template_version(JOURNAL_SPEC_KO),
        template_version(JOURNAL_SPEC_EN),
        "ko/en 규격의 판은 함께 올린다"
    );
    assert_eq!(
        (
            embedded_journal_spec_version(),
            hash(JOURNAL_SPEC_KO).as_str(),
            hash(JOURNAL_SPEC_EN).as_str()
        ),
        PIN,
        "journal-spec 내용이 바뀌었다 — template_version 을 올리고 이 핀을 갱신할 것"
    );
}
