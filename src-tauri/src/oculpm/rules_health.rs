//! 규칙 점검 — 매 대화가 읽고 시작하는 글이 낡지 않았나 (플랜 `read-the-trail-20261222` {#rule-health}).
//!
//! 규칙 파일은 한 줄씩 자란다. 한 줄씩은 다 옳아서 아무도 막지 않는다(이 저장소의 `CLAUDE.md` 는 반년에 7.5KB →
//! 27KB 가 됐다). 그리고 에이전트는 몇 달마다 바뀐다 — 옛 모델에게 필요했던 말이 새 모델에게는 짐이 된다. 앱은
//! 규칙을 고치지 않는다. **다시 볼 때가 됐다**고 말할 뿐이고, 때는 셋이다:
//!
//! - 규칙이 [`HEAVY_BYTES`] 를 넘었거나, 마지막으로 본 뒤 크게 늘었다
//! - 규칙이 가리키는 파일이 지금은 없다
//! - 이 프로젝트에서 처음 보는 모델이 일하기 시작했다
//!
//! 「이대로 둘게요」 는 지금 상태를 기준([`Baseline`])으로 적는다. 같은 까닭으로 두 번 말하지 않는다.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use regex::Regex;
use serde::{Deserialize, Serialize};

/// 이만큼이면 한 번 말한다 — 대략 5천 토큰이 매 대화의 첫머리에 실린다.
const HEAVY_BYTES: u32 = 16 * 1024;
/// 이보다 작으면 모델이 바뀌어도 말하지 않는다 — 덜어낼 것이 없다.
const LIGHT_BYTES: u32 = 2 * 1024;
/// 기준보다 이만큼 늘면 다시 말한다.
const GREW_BYTES: u32 = 4 * 1024;
/// 규칙 파일 하나를 읽는 상한.
const MAX_FILE_BYTES: u64 = 512 * 1024;
const MAX_RULE_FILES: usize = 100;
/// 기준 파일 — 이 기기의 것이다(`.oculpm/index/` 는 git 이 무시한다).
const BASELINE_REL: &str = ".oculpm/index/rules-review.json";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct RuleFile {
    /// 프로젝트 기준 경로.
    pub path: String,
    pub bytes: u32,
    /// 이 파일이 가리키는데 지금 없는 경로.
    pub missing: Vec<String>,
}

/// 다시 볼 까닭.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "snake_case")]
pub enum RulesReason {
    Heavy,
    Grew,
    Missing,
    NewModel,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
pub struct RulesHealth {
    /// 매 대화에 실리는 것만, 큰 것이 위.
    pub files: Vec<RuleFile>,
    pub total: u32,
    /// 비어 있으면 볼 것이 없다.
    pub reasons: Vec<RulesReason>,
    /// 가장 최근 대화의 모델.
    pub model: Option<String>,
    /// 마지막으로 본 때의 크기.
    pub reviewed_total: Option<u32>,
}

/// 사람이 마지막으로 「이대로 둘게요」 라고 한 상태.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
struct Baseline {
    total: u32,
    /// 이 프로젝트에서 본 모델 전부 — 두 모델을 오가며 쓰는 사람에게 번갈아 말하지 않는다.
    models: BTreeSet<String>,
    missing: BTreeSet<String>,
}

/// 지금 규칙의 상태. 기준이 없고 말할 것도 없으면 지금을 기준으로 적는다 — 그래야 다음 모델을 「처음」 으로 안다.
pub fn check(root: &Path, model: Option<String>) -> RulesHealth {
    let files = rule_files(root);
    let total = files.iter().map(|f| f.bytes).sum();
    let baseline = load(root);
    let reasons = reasons(&files, total, model.as_deref(), baseline.as_ref());
    if reasons.is_empty() && baseline.is_none() && model.is_some() {
        store(root, None, &files, total, model.as_deref());
    }
    RulesHealth {
        files,
        total,
        reasons,
        model,
        reviewed_total: baseline.map(|b| b.total),
    }
}

/// 「이대로 둘게요」 — 지금 상태를 기준으로 적는다.
pub fn reviewed(root: &Path, model: Option<String>) {
    let files = rule_files(root);
    let total = files.iter().map(|f| f.bytes).sum();
    store(root, load(root), &files, total, model.as_deref());
}

fn reasons(
    files: &[RuleFile],
    total: u32,
    model: Option<&str>,
    baseline: Option<&Baseline>,
) -> Vec<RulesReason> {
    let mut out = Vec::new();
    match baseline {
        None if total > HEAVY_BYTES => out.push(RulesReason::Heavy),
        Some(b) if total > HEAVY_BYTES && total > b.total + GREW_BYTES => {
            out.push(RulesReason::Grew)
        }
        _ => {}
    }
    let known = |p: &String| baseline.is_some_and(|b| b.missing.contains(p));
    if files.iter().flat_map(|f| &f.missing).any(|p| !known(p)) {
        out.push(RulesReason::Missing);
    }
    let unseen = |m: &str| baseline.is_some_and(|b| !b.models.is_empty() && !b.models.contains(m));
    if total >= LIGHT_BYTES && model.is_some_and(unseen) {
        out.push(RulesReason::NewModel);
    }
    out
}

/// 매 대화에 실리는 규칙 파일 — 루트와 `.claude/` 의 `CLAUDE.md`, `AGENTS.md`, 그리고 `paths:` 로 좁히지 않은
/// `.claude/rules/**/*.md`. 홈의 규칙은 이 프로젝트의 것이 아니라 읽지 않는다.
fn rule_files(root: &Path) -> Vec<RuleFile> {
    let mut paths: Vec<PathBuf> = [
        "CLAUDE.md",
        "CLAUDE.local.md",
        ".claude/CLAUDE.md",
        "AGENTS.md",
    ]
    .iter()
    .map(|p| root.join(p))
    .collect();
    let rules = root.join(".claude").join("rules");
    collect_md(&rules, 4, &mut paths);
    let mut out: Vec<RuleFile> = paths
        .into_iter()
        .filter_map(|p| {
            let meta = std::fs::symlink_metadata(&p).ok()?;
            if !meta.is_file() || meta.len() > MAX_FILE_BYTES {
                return None;
            }
            let text = std::fs::read_to_string(&p).ok()?;
            if p.starts_with(&rules) && narrowed(&text) {
                return None;
            }
            Some(RuleFile {
                path: p.strip_prefix(root).ok()?.to_str()?.replace('\\', "/"),
                bytes: text.len() as u32,
                missing: missing_paths(root, &text),
            })
        })
        .collect();
    out.sort_by(|a, b| b.bytes.cmp(&a.bytes).then_with(|| a.path.cmp(&b.path)));
    out
}

fn collect_md(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    let Ok(rd) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in rd.flatten() {
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        let path = entry.path();
        if out.len() >= MAX_RULE_FILES {
            return;
        }
        if kind.is_dir() && depth > 0 {
            collect_md(&path, depth - 1, out);
        } else if kind.is_file() && path.extension().is_some_and(|x| x == "md") {
            out.push(path);
        }
    }
}

/// frontmatter 의 `paths:` — 그 경로를 만질 때만 실리는 규칙이다.
fn narrowed(text: &str) -> bool {
    text.strip_prefix("---")
        .and_then(|rest| rest.split_once("\n---"))
        .is_some_and(|(head, _)| head.lines().any(|l| l.starts_with("paths:")))
}

/// 백틱 안의 저장소 경로 가운데 지금 없는 것.
///
/// 덜 말하는 쪽으로 틀린다: 첫 폴더가 실제로 있고(`origin/main` · `application/json` 은 경로가 아니다) 끝에
/// 확장자나 `/` 가 있는 것만 경로로 본다. 코드 블록과 자리표시(`*` · `<이름>`)는 보지 않는다.
fn missing_paths(root: &Path, text: &str) -> Vec<String> {
    static PATH: OnceLock<Regex> = OnceLock::new();
    let shape = PATH.get_or_init(|| {
        Regex::new(r"`([\w.@-]+/(?:[\w.@-]+/)*(?:[\w.@-]+\.[A-Za-z][A-Za-z0-9]{0,7})?)`")
            .expect("regex")
    });
    let mut fenced = false;
    let mut out = BTreeSet::new();
    for line in text.lines() {
        if line.trim_start().starts_with("```") {
            fenced = !fenced;
            continue;
        }
        if fenced {
            continue;
        }
        for found in shape.captures_iter(line) {
            let path = &found[1];
            let first = path.split('/').next().unwrap_or(path);
            let ours = first == ".oculpm" || first == ".." || first == ".";
            if !ours && root.join(first).is_dir() && !root.join(path).exists() {
                out.insert(path.to_string());
            }
        }
    }
    out.into_iter().collect()
}

fn load(root: &Path) -> Option<Baseline> {
    let path = root.join(BASELINE_REL);
    if path.is_symlink() {
        return None;
    }
    serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()
}

/// 모든 실패는 무해하다 — 못 적으면 다음에 한 번 더 말할 뿐이다.
fn store(root: &Path, old: Option<Baseline>, files: &[RuleFile], total: u32, model: Option<&str>) {
    let mut models = old.map(|b| b.models).unwrap_or_default();
    models.extend(model.map(str::to_string));
    let next = Baseline {
        total,
        models,
        missing: files.iter().flat_map(|f| f.missing.clone()).collect(),
    };
    let path = root.join(BASELINE_REL);
    let Some(dir) = path.parent() else { return };
    if dir.is_symlink() || path.is_symlink() || std::fs::create_dir_all(dir).is_err() {
        return;
    }
    if let Ok(bytes) = serde_json::to_vec(&next) {
        let _ = crate::oculpm::atomic_io::write_atomic(&path, &bytes);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project(claude_md: &str) -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join(".oculpm")).unwrap();
        std::fs::create_dir_all(dir.path().join("src")).unwrap();
        std::fs::write(dir.path().join("src/here.rs"), "").unwrap();
        std::fs::write(dir.path().join("CLAUDE.md"), claude_md).unwrap();
        dir
    }

    fn model(name: &str) -> Option<String> {
        Some(name.to_string())
    }

    /// 처음 보는 모델이면 한 번 말하고, 두 모델을 오가는 것은 말하지 않는다.
    #[test]
    fn a_model_seen_for_the_first_time_asks_for_a_review_once() {
        let dir = project(&"규칙\n".repeat(400));
        let root = dir.path();
        assert!(
            check(root, model("Opus 5.5")).reasons.is_empty(),
            "처음은 기준이 된다"
        );
        assert_eq!(
            check(root, model("Opus 5.6")).reasons,
            [RulesReason::NewModel]
        );
        reviewed(root, model("Opus 5.6"));
        assert!(check(root, model("Opus 5.6")).reasons.is_empty());
        assert!(check(root, model("Opus 5.5")).reasons.is_empty());
        assert!(check(root, None).reasons.is_empty());
    }

    /// 덜어낼 것이 없는 작은 규칙은 모델이 바뀌어도 조용하다.
    #[test]
    fn light_rules_stay_quiet_across_models() {
        let dir = project("짧다\n");
        check(dir.path(), model("Opus 5.5"));
        assert!(check(dir.path(), model("Opus 5.6")).reasons.is_empty());
    }

    /// 크면 한 번, 그대로 두기로 한 뒤에는 눈에 띄게 늘었을 때만.
    #[test]
    fn heavy_rules_are_said_once_until_they_grow() {
        let dir = project(&"a".repeat(HEAVY_BYTES as usize + 1));
        let root = dir.path();
        assert_eq!(check(root, None).reasons, [RulesReason::Heavy]);
        reviewed(root, None);
        assert!(check(root, None).reasons.is_empty());
        let grown = "a".repeat((HEAVY_BYTES + GREW_BYTES + 2) as usize);
        std::fs::write(root.join("CLAUDE.md"), grown).unwrap();
        let got = check(root, None);
        assert_eq!(got.reasons, [RulesReason::Grew]);
        assert_eq!(got.reviewed_total, Some(HEAVY_BYTES + 1));
    }

    /// 없는 파일을 가리키는 줄만 — 가지 이름 · MIME · 패키지 · 자리표시 · 코드 블록은 경로가 아니다.
    #[test]
    fn only_real_paths_that_are_gone_are_missing() {
        let dir = project(
            "`src/gone.rs` `src/here.rs` `src/old/` `origin/main` `application/json` `src/*.rs`\n\
             `lib/x.ts` `src/no-extension`\n```\n`src/in-block.rs`\n```\n",
        );
        let got = check(dir.path(), None);
        assert_eq!(got.files[0].missing, ["src/gone.rs", "src/old/"]);
        assert_eq!(got.reasons, [RulesReason::Missing]);
        reviewed(dir.path(), None);
        assert!(check(dir.path(), None).reasons.is_empty());
    }

    /// `paths:` 로 좁힌 규칙은 매 대화에 실리지 않는다.
    #[test]
    fn narrowed_rules_do_not_count() {
        let dir = project("a\n");
        let rules = dir.path().join(".claude/rules/web");
        std::fs::create_dir_all(&rules).unwrap();
        std::fs::write(rules.join("a.md"), "---\npaths: src/**\n---\n긴 규칙\n").unwrap();
        std::fs::write(rules.join("b.md"), "늘 실린다\n").unwrap();
        let paths: Vec<String> = check(dir.path(), None)
            .files
            .into_iter()
            .map(|f| f.path)
            .collect();
        assert_eq!(paths, [".claude/rules/web/b.md", "CLAUDE.md"]);
    }
}
