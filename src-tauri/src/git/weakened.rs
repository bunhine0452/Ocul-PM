//! 검증을 약하게 만든 변경 (12-12, `#weakened-checks`) — 시험을 건너뛰게 하거나 · 시험 줄을 줄이거나 · CI 가
//! 실패를 삼키게 하거나 · 커버리지 문턱을 낮춘 변경을 diff 에서 짚는다.
//!
//! 근거는 GitHub 블로그 「에이전트 PR 검토법」(2026-03): 에이전트 PR 은 시험이 늘어도 검증이 약해질 수 있고, 사람이
//! 가장 먼저 볼 것은 시험 · CI 를 약하게 만든 변경이다. 판정은 바꾸지 않는다 — 오늘 화면에 사람이 볼 줄 하나다.
//!
//! 규칙은 표 하나(`weakened_rules.json`)다. PR 영수증(`extension/src/model/weakened.ts` → `action/`)이 같은 표를
//! 읽고, 사례표(`weakened_cases.json`)가 둘을 묶는다 — 한쪽 해석만 바꾸면 둘 다 붉어진다. diff 의 더한 줄 · 지운
//! 줄과 파일 단위 변화만 본다(LLM 0, 결정적). git 은 읽기만(`log` · `diff` · `ls-files`) · 네트워크 0.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::LazyLock;

use regex::Regex;
use serde::{Deserialize, Serialize};

use super::{run_git, unquote_git_path, EMPTY_TREE};

/// 약화의 종류 — 표의 순서(건너뛰기 · 시험 줄 순감소 · 시험 파일 삭제 · 실패 삼키기 · 커버리지 문턱 낮춤)가 곧
/// 한 파일 안의 순서다.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, specta::Type,
)]
#[serde(rename_all = "snake_case")]
pub enum WeakenedKind {
    Skip,
    Shrink,
    Deleted,
    Swallow,
    Coverage,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
pub struct WeakenedHit {
    pub kind: WeakenedKind,
    /// 건너뛰기 · 삼키기 · 문턱은 새로 넣은 수, 시험 줄 순감소는 줄 수, 삭제는 1.
    pub count: u32,
    /// 처음 걸린 더한 줄의 새 파일 줄 번호 — 줄 수 · 삭제처럼 파일 단위면 `None`.
    pub line: Option<u32>,
}

/// 파일 하나 — 경로(프로젝트 루트 기준, `/` 구분) → 약화 종류들. 변경 화면이 파일 단위로 쓸 모양이다.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
pub struct WeakenedFile {
    pub path: String,
    pub hits: Vec<WeakenedHit>,
}

// ── 규칙표 ────────────────────────────────────────────────────────────────────

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Mode {
    /// 문자열 안을 비우고 주석을 뗀 줄.
    Code,
    /// 주석만 뗀 줄 — package.json 의 스크립트는 문자열 안에 있다.
    Text,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Where {
    Code,
    Test,
    Ci,
    Coverage,
}

#[derive(Deserialize)]
struct RawPaths {
    ignore: Vec<String>,
    test: Vec<String>,
    code: Vec<String>,
    ci: Vec<String>,
    coverage: Vec<String>,
}

#[derive(Deserialize)]
struct RawComments {
    slash: Vec<String>,
    hash: Vec<String>,
    no_single_quote: Vec<String>,
}

#[derive(Deserialize)]
struct RawRule {
    kind: WeakenedKind,
    #[serde(rename = "in")]
    mode: Mode,
    #[serde(rename = "where")]
    place: Where,
    re: String,
}

#[derive(Deserialize)]
struct RawCoverage {
    #[serde(rename = "in")]
    mode: Mode,
    #[serde(rename = "where")]
    place: Where,
    re: String,
}

#[derive(Deserialize)]
struct RawRules {
    paths: RawPaths,
    comments: RawComments,
    shrink_min: usize,
    rules: Vec<RawRule>,
    coverage: RawCoverage,
}

struct LineRule {
    kind: WeakenedKind,
    mode: Mode,
    place: Where,
    re: Regex,
}

struct CoverageRule {
    mode: Mode,
    place: Where,
    re: Regex,
}

struct Rules {
    ignore: Vec<Regex>,
    test: Vec<Regex>,
    code: Vec<Regex>,
    ci: Vec<Regex>,
    coverage_paths: Vec<Regex>,
    slash: Vec<Regex>,
    hash: Vec<Regex>,
    no_single_quote: Vec<Regex>,
    shrink_min: usize,
    lines: Vec<LineRule>,
    coverage: CoverageRule,
}

impl Rules {
    fn paths(&self, place: Where) -> &[Regex] {
        match place {
            Where::Code => &self.code,
            Where::Test => &self.test,
            Where::Ci => &self.ci,
            Where::Coverage => &self.coverage_paths,
        }
    }
}

fn re(s: &str) -> Regex {
    Regex::new(s).unwrap_or_else(|e| panic!("weakened_rules.json 정규식 {s:?}: {e}"))
}

fn compile(list: &[String]) -> Vec<Regex> {
    list.iter().map(String::as_str).map(re).collect()
}

/// 표는 바이너리에 실린다 — 틀린 정규식은 사례표 시험이 CI 에서 붉힌다.
static RULES: LazyLock<Rules> = LazyLock::new(|| {
    let raw: RawRules =
        serde_json::from_str(include_str!("weakened_rules.json")).expect("weakened_rules.json");
    Rules {
        ignore: compile(&raw.paths.ignore),
        test: compile(&raw.paths.test),
        code: compile(&raw.paths.code),
        ci: compile(&raw.paths.ci),
        coverage_paths: compile(&raw.paths.coverage),
        slash: compile(&raw.comments.slash),
        hash: compile(&raw.comments.hash),
        no_single_quote: compile(&raw.comments.no_single_quote),
        shrink_min: raw.shrink_min,
        lines: raw
            .rules
            .iter()
            .map(|r| LineRule {
                kind: r.kind,
                mode: r.mode,
                place: r.place,
                re: re(&r.re),
            })
            .collect(),
        coverage: CoverageRule {
            mode: raw.coverage.mode,
            place: raw.coverage.place,
            re: re(&raw.coverage.re),
        },
    }
});

static HUNK: LazyLock<Regex> = LazyLock::new(|| re(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@"));

fn any(res: &[Regex], path: &str) -> bool {
    res.iter().any(|re| re.is_match(path))
}

/// 시험 파일인가 — 변경 화면의 검토 순서도 이 칸을 쓴다(표의 `paths.test`).
pub fn is_test_path(path: &str) -> bool {
    any(&RULES.test, path)
}

// ── 줄 다듬기 ─────────────────────────────────────────────────────────────────

#[derive(Clone, Copy, PartialEq, Eq)]
enum Lang {
    Slash,
    Hash,
    Plain,
}

fn lang_of(path: &str) -> Lang {
    if any(&RULES.slash, path) {
        Lang::Slash
    } else if any(&RULES.hash, path) {
        Lang::Hash
    } else {
        Lang::Plain
    }
}

/// 한 줄에서 주석을 떼고(`text`), 문자열 안까지 비운 것(`code`, 따옴표는 남는다)을 함께. 주석은 문자열 밖의
/// `//`(slash) · 줄 머리나 공백 뒤의 `#`(hash). slash 언어에서 `*` · `/*` 로 시작하는 줄은 통째로 주석이다.
/// TS `scrub` 과 한 글자씩 같은 규칙이다.
fn scrub(line: &str, lang: Lang, single_quote: bool) -> (String, String) {
    let head = line.trim_start();
    if lang == Lang::Slash && (head.starts_with('*') || head.starts_with("/*")) {
        return (String::new(), String::new());
    }
    let chars: Vec<char> = line.chars().collect();
    let mut code = String::new();
    let mut text = String::new();
    let mut quote: Option<char> = None;
    let mut escaped = false;
    for (i, &c) in chars.iter().enumerate() {
        if let Some(q) = quote {
            text.push(c);
            if escaped {
                escaped = false;
            } else if c == '\\' {
                escaped = true;
            } else if c == q {
                quote = None;
                code.push(c);
            }
            continue;
        }
        if lang == Lang::Slash && c == '/' && chars.get(i + 1) == Some(&'/') {
            break;
        }
        if lang == Lang::Hash && c == '#' && (i == 0 || chars[i - 1].is_whitespace()) {
            break;
        }
        if c == '"' || c == '`' || (c == '\'' && single_quote) {
            quote = Some(c);
        }
        code.push(c);
        text.push(c);
    }
    (code, text)
}

// ── diff 읽기 ─────────────────────────────────────────────────────────────────

struct Added {
    line: u32,
    text: String,
}

/// diff 한 파일 — 더한 줄(새 파일 줄 번호와) · 지운 줄 · 지웠는가.
struct FileDiff {
    path: String,
    deleted: bool,
    added: Vec<Added>,
    removed: Vec<String>,
}

/// `git diff` 경로 칸 — `a/` · `b/` 를 떼고, 따옴표로 감싼 것은 푼다. 끝의 탭(공백 든 이름)은 버린다.
fn path_of(raw: &str, prefix: &str) -> String {
    let s = raw.trim_end_matches('\t');
    let s = if s.len() >= 2 && s.starts_with('"') && s.ends_with('"') {
        unquote_git_path(s)
    } else {
        s.to_string()
    };
    if let Some(rest) = s.strip_prefix(prefix) {
        return rest.to_string();
    }
    s
}

/// 읽는 중인 파일 — 헝크 안인가 · 다음 새 줄 번호와 함께.
struct Reading {
    file: FileDiff,
    in_hunk: bool,
    next: u32,
}

impl Reading {
    fn start(head: &str) -> Self {
        // 머리의 `b/` 쪽 — `+++` 줄이 없는(이름만 바꾼 · 바이너리) 파일의 경로.
        let path = match (head.rfind(" \"b/"), head.rfind(" b/")) {
            (Some(q), _) => path_of(&head[q + 1..], "b/"),
            (None, Some(b)) => head[b + 3..].to_string(),
            _ => String::new(),
        };
        Reading {
            file: FileDiff {
                path,
                deleted: false,
                added: Vec::new(),
                removed: Vec::new(),
            },
            in_hunk: false,
            next: 0,
        }
    }

    fn finish(self, out: &mut Vec<FileDiff>) {
        if !self.file.path.is_empty() {
            out.push(self.file);
        }
    }

    fn header(&mut self, line: &str) {
        if line.starts_with("deleted file mode") {
            self.file.deleted = true;
        } else if let Some(p) = line.strip_prefix("rename to ") {
            self.file.path = p.to_string();
        } else if let Some(p) = line.strip_prefix("+++ ") {
            if p != "/dev/null" {
                self.file.path = path_of(p, "b/");
            }
        } else if let Some(p) = line.strip_prefix("--- ") {
            if p != "/dev/null" {
                self.file.path = path_of(p, "a/");
            }
        }
    }

    fn body(&mut self, line: &str) {
        if let Some(t) = line.strip_prefix('+') {
            self.file.added.push(Added {
                line: self.next,
                text: t.to_string(),
            });
            self.next += 1;
        } else if let Some(t) = line.strip_prefix('-') {
            self.file.removed.push(t.to_string());
        } else if line.starts_with(' ') {
            self.next += 1;
        }
    }
}

/// 통합 diff(`-U0` 이든 아니든)를 파일마다. 경로는 새 쪽(지운 파일은 옛 쪽).
fn parse_patch(patch: &str) -> Vec<FileDiff> {
    let mut out = Vec::new();
    let mut cur: Option<Reading> = None;
    for raw in patch.split('\n') {
        let line = raw.strip_suffix('\r').unwrap_or(raw);
        if let Some(head) = line.strip_prefix("diff --git ") {
            if let Some(done) = cur.take() {
                done.finish(&mut out);
            }
            cur = Some(Reading::start(head));
            continue;
        }
        let Some(r) = cur.as_mut() else {
            continue;
        };
        if !r.in_hunk {
            r.header(line);
        }
        if let Some(h) = HUNK.captures(line) {
            r.in_hunk = true;
            r.next = h[1].parse().unwrap_or(0);
            continue;
        }
        if r.in_hunk {
            r.body(line);
        }
    }
    if let Some(done) = cur {
        done.finish(&mut out);
    }
    out
}

// ── 판정 ──────────────────────────────────────────────────────────────────────

/// 파일마다의 판정 — 걸린 것이 있는 파일만, 경로 순.
///
/// 같은 규칙에 걸리는 줄을 지운 만큼은 「새로 넣음」 에서 뺀다(옮긴 줄 · 들여쓰기만 바꾼 줄). 시험 줄 순감소는
/// 파일마다 `shrink_min` 줄 이상이고 바뀐 시험 파일 전체로도 그만큼 줄었을 때만, 시험 파일 삭제는 전체로 줄었을
/// 때만 센다 — 다른 시험 파일로 옮긴 것은 줄인 것이 아니다.
fn judge(files: Vec<FileDiff>) -> Vec<WeakenedFile> {
    let rules = &*RULES;
    let live: Vec<FileDiff> = files
        .into_iter()
        .filter(|f| !any(&rules.ignore, &f.path))
        .collect();
    let total_net: i64 = live
        .iter()
        .filter(|f| is_test_path(&f.path))
        .map(|f| f.removed.len() as i64 - f.added.len() as i64)
        .sum();
    let min = rules.shrink_min as i64;
    let mut out = Vec::new();
    for f in &live {
        let lang = lang_of(&f.path);
        let single = !any(&rules.no_single_quote, &f.path);
        let view = |s: &str, mode: Mode| {
            let (code, text) = scrub(s, lang, single);
            match mode {
                Mode::Code => code,
                Mode::Text => text,
            }
        };
        let mut acc: BTreeMap<WeakenedKind, WeakenedHit> = BTreeMap::new();
        let mut bump = |kind: WeakenedKind, count: u32, line: Option<u32>| {
            let hit = acc.entry(kind).or_insert(WeakenedHit {
                kind,
                count: 0,
                line: None,
            });
            hit.count += count;
            if let Some(l) = line {
                if hit.line.is_none_or(|h| l < h) {
                    hit.line = Some(l);
                }
            }
        };
        for r in &rules.lines {
            if !any(rules.paths(r.place), &f.path) {
                continue;
            }
            let hits: Vec<u32> = f
                .added
                .iter()
                .filter(|a| r.re.is_match(&view(a.text.as_str(), r.mode)))
                .map(|a| a.line)
                .collect();
            let Some(&first) = hits.first() else {
                continue;
            };
            let gone = f
                .removed
                .iter()
                .filter(|s| r.re.is_match(&view(s.as_str(), r.mode)))
                .count();
            let net = hits.len().saturating_sub(gone);
            if net > 0 {
                bump(r.kind, net as u32, Some(first));
            }
        }
        if is_test_path(&f.path) {
            let net = f.removed.len() as i64 - f.added.len() as i64;
            if f.deleted && total_net > 0 {
                bump(WeakenedKind::Deleted, 1, None);
            } else if !f.deleted && net >= min && total_net >= min {
                bump(WeakenedKind::Shrink, net as u32, None);
            }
        }
        let cov = &rules.coverage;
        if any(rules.paths(cov.place), &f.path) {
            let values = |s: &str| -> Vec<(String, f64)> {
                cov.re
                    .captures_iter(&view(s, cov.mode))
                    .filter_map(|c| Some((c[1].to_string(), c[2].parse::<f64>().ok()?)))
                    .collect()
            };
            // (이름, 옛 값, 짝을 지었나) — 같은 이름의 지운 줄과 차례로 짝짓는다.
            let mut before: Vec<(String, f64, bool)> = f
                .removed
                .iter()
                .flat_map(|s| values(s.as_str()))
                .map(|(k, v)| (k, v, false))
                .collect();
            for a in &f.added {
                for (key, now) in values(a.text.as_str()) {
                    let Some(old) = before.iter_mut().find(|b| !b.2 && b.0 == key) else {
                        continue;
                    };
                    old.2 = true;
                    if old.1 > now {
                        bump(WeakenedKind::Coverage, 1, Some(a.line));
                    }
                }
            }
        }
        if acc.is_empty() {
            continue;
        }
        out.push(WeakenedFile {
            path: f.path.clone(),
            hits: acc.into_values().collect(),
        });
    }
    out.sort_by(|a, b| a.path.cmp(&b.path));
    out
}

/// diff 글 하나의 판정 — 사례표 시험 · 변경 화면이 이미 가진 패치에 쓴다.
pub fn scan(patch: &str) -> Vec<WeakenedFile> {
    judge(parse_patch(patch))
}

// ── 오늘의 범위 ───────────────────────────────────────────────────────────────

/// 새 파일을 읽는 크기 한도 — 이보다 크면 손으로 쓴 시험 · 스크립트가 아니다.
const UNTRACKED_MAX: u64 = 512 * 1024;

/// `since`(epoch 초) 뒤 첫 커밋(첫 부모 사슬)의 부모. 그 뒤 커밋이 없으면 `HEAD`, 그 커밋이 뿌리면 빈 트리,
/// HEAD 가 없는(커밋 전) 저장소도 빈 트리.
fn base_since(root: &Path, since: u32) -> String {
    let after = format!("--since=@{since}");
    let Ok(out) = run_git(
        root,
        &["log", "--first-parent", "--format=%P", &after, "HEAD"],
    ) else {
        return EMPTY_TREE.to_string();
    };
    match out.lines().next_back() {
        None => "HEAD".to_string(),
        Some(parents) => parents
            .split_whitespace()
            .next()
            .unwrap_or(EMPTY_TREE)
            .to_string(),
    }
}

/// git 이 아직 모르는 새 파일 — 규칙이 보는 경로(코드 · 시험 · CI · 커버리지 설정)만, 줄 전부를 더한 줄로.
fn untracked(root: &Path) -> Vec<FileDiff> {
    let Ok(out) = run_git(root, &["ls-files", "--others", "--exclude-standard", "-z"]) else {
        return Vec::new();
    };
    let rules = &*RULES;
    let watched = |p: &str| {
        [Where::Code, Where::Test, Where::Ci, Where::Coverage]
            .iter()
            .any(|w| any(rules.paths(*w), p))
    };
    out.split('\0')
        .filter(|&p| !p.is_empty() && !any(&rules.ignore, p) && watched(p))
        .filter_map(|p| {
            let abs = root.join(p);
            // 링크는 따라가지 않는다 — 프로젝트 밖이나 끝없는 장치 파일을 읽지 않게.
            let meta = std::fs::symlink_metadata(&abs).ok()?;
            if !meta.is_file() || meta.len() > UNTRACKED_MAX {
                return None;
            }
            let text = std::fs::read_to_string(&abs).ok()?;
            let added = text
                .lines()
                .enumerate()
                .map(|(i, t)| Added {
                    line: i as u32 + 1,
                    text: t.to_string(),
                })
                .collect();
            Some(FileDiff {
                path: p.to_string(),
                deleted: false,
                added,
                removed: Vec::new(),
            })
        })
        .collect()
}

/// 오늘의 변경 범위 — 오늘(`since`) 첫 커밋 앞과 지금 작업 트리 사이(커밋 전 변경 + 오늘 커밋), 그리고 git 이
/// 아직 모르는 새 파일. `since` 가 0 이면 커밋 전 변경만 본다(전 역사를 「오늘」 로 읽지 않게). git 저장소가
/// 아니거나 못 읽으면 빈 목록 — 모르는 것을 약해졌다고 하지 않는다.
pub fn today(root: &Path, since: u32) -> Vec<WeakenedFile> {
    let base = if since == 0 {
        "HEAD".to_string()
    } else {
        base_since(root, since)
    };
    let Ok(patch) = run_git(
        root,
        &[
            "diff",
            "-U0",
            "--no-color",
            "-M",
            "--src-prefix=a/",
            "--dst-prefix=b/",
            "--relative",
            &base,
            "--",
        ],
    ) else {
        return Vec::new();
    };
    let mut files = parse_patch(&patch);
    files.extend(untracked(root));
    judge(files)
}

#[cfg(test)]
#[path = "weakened_tests.rs"]
mod tests;
