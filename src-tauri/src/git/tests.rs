//! `git` 모듈 단위 테스트 — 패치 가르기·스냅샷 렌더·거터·porcelain 매핑·중첩
//! 저장소 회귀. 예전 `git.rs` 의 `mod tests` 를 그대로 옮겼다.

use std::path::Path;

use super::changes::porcelain_op;
use super::diff::split_multi_diff;
use super::repo::is_repo;
use super::*;

// ─── 일지 diff 캡처 묶음 (완성도 라운드 Phase 3) ─────────────────────────

/// `git diff -- a b c` 출력을 `diff --git` 머리글로 가른다 — 각 조각은
/// 자기 머리글부터, 키는 새 이름(`b/`) 쪽이다.
#[test]
fn split_multi_diff_keys_each_patch_by_its_b_path() {
    let text = "diff --git a/src/a.rs b/src/a.rs\nindex 1..2 100644\n--- a/src/a.rs\n+++ b/src/a.rs\n@@ -1 +1 @@\n-x\n+y\ndiff --git a/docs/old.md b/docs/new.md\nsimilarity index 90%\nrename from docs/old.md\nrename to docs/new.md\n";
    let parts = split_multi_diff(text);
    assert_eq!(parts.len(), 2);
    assert_eq!(parts[0].0, "src/a.rs");
    assert!(parts[0].1.starts_with("diff --git a/src/a.rs b/src/a.rs\n"));
    assert!(parts[0].1.contains("+y\n"));
    assert!(!parts[0].1.contains("rename"));
    assert_eq!(parts[1].0, "docs/new.md");
    assert!(parts[1].1.contains("rename to docs/new.md"));
}

#[test]
fn split_multi_diff_of_empty_output_is_empty() {
    assert!(split_multi_diff("").is_empty());
    // 머리글 없는 잡음은 어느 조각에도 붙지 않는다.
    assert!(split_multi_diff("warning: LF will be replaced\n").is_empty());
}

// ─── 스냅샷 diff 렌더 ─────────────────────────────────────────────────

#[test]
fn render_unified_diff_produces_git_compatible_headers() {
    let prev = "line a\nline b\nline c\n";
    let next = "line a\nline B\nline c\n";
    let out = render_unified_diff("src/sample.txt", prev, next, 65_536);
    assert!(
        out.starts_with("diff --git a/src/sample.txt b/src/sample.txt\n"),
        "missing diff header: {out}"
    );
    assert!(
        out.contains("--- a/src/sample.txt"),
        "missing --- header: {out}"
    );
    assert!(
        out.contains("+++ b/src/sample.txt"),
        "missing +++ header: {out}"
    );
    assert!(out.contains("-line b"), "missing - line: {out}");
    assert!(out.contains("+line B"), "missing + line: {out}");
}

#[test]
fn render_unified_diff_truncates_oversized_output() {
    let mut prev = String::new();
    let mut next = String::new();
    for i in 0..2_000 {
        prev.push_str(&format!("prev line {i}\n"));
        next.push_str(&format!("next line {i}\n"));
    }
    let out = render_unified_diff("big.txt", &prev, &next, 1_024);
    assert!(out.contains("... (truncated,"), "missing truncation marker");
    assert!(
        out.len() < 1_024 + 512,
        "truncation budget overshot: {}",
        out.len()
    );
}

#[test]
fn render_unified_diff_truncation_respects_byte_budget_for_multibyte_text() {
    // 옛 구현은 chars 기준으로 잘라 한글 diff 가 예산의 최대 3~4배로 부풀었다.
    let prev: String = "이전 줄입니다\n".repeat(2_000);
    let next: String = "다음 줄입니다\n".repeat(2_000);
    let out = render_unified_diff("big-ko.txt", &prev, &next, 1_024);
    assert!(out.contains("... (truncated,"), "missing truncation marker");
    assert!(
        out.len() < 1_024 + 128,
        "byte budget overshot: {}",
        out.len()
    );
}

/// 스냅샷 갈래의 맥락 (12-12 #fold-context) — 평소(3)엔 바뀐 줄에서 먼 안 바뀐 줄이 빠지고, 크게 물으면 파일 첫 줄 ·
/// 끝 줄까지 들어온다. git 갈래의 `--unified=N` 과 같은 뜻이다.
#[test]
fn render_unified_diff_capped_widens_the_context_on_request() {
    let prev: String = (1..=40).map(|i| format!("line {i}\n")).collect();
    let next = prev.replace("line 20\n", "line twenty\n");
    let narrow = render_unified_diff_capped("a.txt", &prev, &next, 65_536, 3).text;
    assert!(narrow.contains(" line 17\n"), "{narrow}");
    assert!(!narrow.contains(" line 16\n"), "{narrow}");
    let wide = render_unified_diff_capped("a.txt", &prev, &next, 65_536, 100_000).text;
    assert!(wide.contains(" line 1\n"), "{wide}");
    assert!(wide.contains(" line 40\n"), "{wide}");
    assert!(wide.contains("+line twenty\n"), "{wide}");
}

#[test]
fn porcelain_op_maps_status_pairs() {
    // Untracked file (`?? path`).
    assert_eq!(porcelain_op('?', '?'), "A");
    // Added to index.
    assert_eq!(porcelain_op('A', ' '), "A");
    // Rename / copy targets count as adds (new path).
    assert_eq!(porcelain_op('R', ' '), "A");
    assert_eq!(porcelain_op('C', ' '), "A");
    // Any deletion → delete, regardless of which column.
    assert_eq!(porcelain_op('D', ' '), "D");
    assert_eq!(porcelain_op(' ', 'D'), "D");
    assert_eq!(porcelain_op('M', 'D'), "D");
    // Plain modifications (staged, unstaged, or both).
    assert_eq!(porcelain_op('M', ' '), "M");
    assert_eq!(porcelain_op(' ', 'M'), "M");
    assert_eq!(porcelain_op('M', 'M'), "M");
}

fn git(dir: &Path, args: &[&str]) -> Result<(), ()> {
    crate::proc::std_cmd("git")
        .arg("-C")
        .arg(dir)
        .args(args)
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|_| ())
        .ok_or(())
}

/// Regression (2026-06-14): when the git repo sits *below* the project root
/// (the .oculpm folder is opened on a parent), the live 변경 diff 화면 used
/// to fall back to the volatile watcher buffer — so it reset on every app
/// update. The git layer must discover the nested repo and report/diff its
/// changes with paths relative to the project root.
#[test]
fn nested_repo_below_root_is_diffable() {
    let root = std::env::temp_dir().join(format!("ocul-nested-git-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    let repo = root.join("app");
    std::fs::create_dir_all(repo.join("src")).unwrap();
    // root itself is NOT a repo; `app/` is.
    if git(&repo, &["init", "-q"]).is_err() {
        return; // git unavailable
    }
    git(&repo, &["config", "user.email", "t@t.dev"]).unwrap();
    git(&repo, &["config", "user.name", "t"]).unwrap();
    let rel_in_repo = "src/page.tsx";
    std::fs::write(repo.join(rel_in_repo), "const a = 1;\n").unwrap();
    git(&repo, &["add", "."]).unwrap();
    git(&repo, &["commit", "-qm", "base"]).unwrap();
    // Modify (uncommitted) — should surface in the change list.
    std::fs::write(repo.join(rel_in_repo), "const a = 2;\n").unwrap();

    // root is not itself a repo, but discovery finds app/.
    assert!(!is_repo(&root), "root must not be a repo for this fixture");
    let changes = uncommitted_changes(&root);
    assert!(
        changes.iter().any(|c| c.path == "app/src/page.tsx"),
        "expected the nested repo's change at a root-relative path, got: {changes:?}"
    );

    // Per-file diff resolves the nested repo and shows the working change.
    let patch = diff_patch(&root, "app/src/page.tsx", None, None, 64 * 1024).unwrap();
    assert!(patch.contains("const a = 2;"), "diff_patch: {patch}");

    // Commit it, then the history fallback still recovers the diff.
    git(&repo, &["add", "."]).unwrap();
    git(&repo, &["commit", "-qm", "change"]).unwrap();
    let hist = diff_at_nearest_commit(&root, "app/src/page.tsx", None, 64 * 1024).unwrap();
    assert!(hist.contains("const a = 2;"), "history: {hist}");

    let _ = std::fs::remove_dir_all(&root);
}

/// 공백 무시 (11-15) — 들여쓰기만 바뀐 파일은 `-w` 로 빈 패치, 없이는 그대로 보인다.
#[test]
fn ignore_whitespace_empties_a_whitespace_only_patch() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    if git(root, &["init", "-q"]).is_err() {
        return; // git unavailable
    }
    for args in [
        ["config", "user.email", "t@t.dev"],
        ["config", "user.name", "t"],
        ["config", "core.autocrlf", "false"],
    ] {
        git(root, &args).unwrap();
    }
    std::fs::write(root.join("a.ts"), "if (x) {\n  run();\n}\n").unwrap();
    git(root, &["add", "."]).unwrap();
    git(
        root,
        &["-c", "commit.gpgsign=false", "commit", "-qm", "base"],
    )
    .unwrap();
    std::fs::write(root.join("a.ts"), "if (x) {\n      run();\n}\n").unwrap();

    let plain = diff_patch_capped(root, "a.ts", None, None, 65_536, false, 3).unwrap();
    assert!(plain.text.contains("+      run();"), "{}", plain.text);
    let quiet = diff_patch_capped(root, "a.ts", None, None, 65_536, true, 3).unwrap();
    assert!(quiet.text.trim().is_empty(), "{}", quiet.text);
}

/// 「맥락 펼치기」 (12-12 #fold-context) — 같은 git 실행에 `--unified=N` 값만 바뀐다. 평소(3)엔 바뀐 줄에서 먼
/// 안 바뀐 줄이 빠지고, 크게 물으면 파일 첫 줄 · 끝 줄까지 들어온다.
#[test]
fn diff_patch_capped_widens_the_context_on_request() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let before: String = (1..=40).map(|i| format!("line {i}\n")).collect();
    if !committed_repo(root, &[("a.txt", before.as_str())]) {
        return; // git unavailable
    }
    std::fs::write(
        root.join("a.txt"),
        before.replace("line 20\n", "line twenty\n"),
    )
    .unwrap();

    let narrow = diff_patch_capped(root, "a.txt", None, None, 65_536, false, 3).unwrap();
    assert!(narrow.text.contains(" line 17\n"), "{}", narrow.text);
    assert!(!narrow.text.contains(" line 1\n"), "{}", narrow.text);
    let wide = diff_patch_capped(root, "a.txt", None, None, 65_536, false, 100_000).unwrap();
    assert!(wide.text.contains(" line 1\n"), "{}", wide.text);
    assert!(wide.text.contains(" line 40\n"), "{}", wide.text);
    assert!(wide.text.contains("+line twenty\n"), "{}", wide.text);
}

/// 커밋 하나가 선 임시 저장소 — `files` 를 쓰고 커밋한다. git 이 없으면 `false`.
fn committed_repo(root: &Path, files: &[(&str, &str)]) -> bool {
    if git(root, &["init", "-q"]).is_err() {
        return false;
    }
    for args in [
        ["config", "user.email", "t@t.dev"],
        ["config", "user.name", "t"],
        ["config", "core.autocrlf", "false"],
    ] {
        git(root, &args).unwrap();
    }
    for (rel, text) in files {
        std::fs::write(root.join(rel), text).unwrap();
    }
    git(root, &["add", "."]).unwrap();
    git(
        root,
        &["-c", "commit.gpgsign=false", "commit", "-qm", "base"],
    )
    .unwrap();
    true
}

/// 공백 무시의 두 번째 git 실행 (11-15 검수) — `-w` 로 빈 패치가 나오면 `-w` 없이 한 번 더 물어 「공백만 바뀐
/// 추적 파일」 과 「git 이 모르는 파일」 을 가른다. 그 갈래가 없으면 들여쓰기만 고친 추적 파일이 빈 답 → 스냅샷
/// 없음 → 새 파일 갈래로 빠져, 파일 전체가 더한 줄로 그려졌다(`commands::diff::compute_diff`).
#[test]
fn working_patch_tells_a_whitespace_only_file_from_an_untracked_one() {
    use crate::commands::diff::{working_patch, Working};
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    if !committed_repo(root, &[("a.ts", "if (x) {\n  run();\n}\n")]) {
        return; // git unavailable
    }
    std::fs::write(root.join("a.ts"), "if (x) {\n      run();\n}\n").unwrap();
    std::fs::write(root.join("new.ts"), "export const fresh = 1;\n").unwrap();

    let ws = working_patch(root, "a.ts", 65_536, true, 3);
    assert!(matches!(ws, Ok(Working::WhitespaceOnly)), "{ws:?}");
    let untracked = working_patch(root, "new.ts", 65_536, true, 3);
    assert!(matches!(untracked, Ok(Working::Empty)), "{untracked:?}");
    let plain = working_patch(root, "a.ts", 65_536, false, 3);
    assert!(
        matches!(&plain, Ok(Working::Patch(p)) if p.text.contains("+      run();")),
        "{plain:?}"
    );
}

/// `banner` 줄 뒤의 100,000자 한 줄을 바꾼 파일의 실제 git 패치를 64KB 로 자른다 — 머리줄과 덩이 머리 · 맥락
/// 줄만 남지 않고 그 줄의 앞이 예산 안에서 보이며, 보인 바이트는 예산을 넘지 않는다. git 이 없으면 넘어간다.
fn assert_long_line_patch_shows_a_changed_line(banner: &str) {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let before = format!("{banner}{}\n", "a".repeat(100_000));
    if !committed_repo(root, &[("app.min.js", before.as_str())]) {
        return; // git unavailable
    }
    std::fs::write(
        root.join("app.min.js"),
        format!("{banner}{}\n", "b".repeat(100_000)),
    )
    .unwrap();

    let capped = diff_patch_capped(root, "app.min.js", None, None, 65_536, false, 3).unwrap();
    let cut = capped.cut.expect("200KB 패치는 잘린다");
    assert!(cut.total > 200_000, "{}", cut.total);
    assert!(cut.shown <= 65_536, "{}", cut.shown);
    assert_eq!(capped.text.len(), cut.shown);
    let content = capped
        .text
        .lines()
        .filter(|l| {
            (l.starts_with('-') && !l.starts_with("---"))
                || (l.starts_with('+') && !l.starts_with("+++"))
        })
        .count();
    let shown: String = capped.text.chars().take(200).collect();
    assert!(content >= 1, "내용 줄이 없다:\n{shown}");
}

/// 압축된 한 줄 파일 (11-15 검수) — 바뀐 줄이 파일 첫 줄이라 남긴 글이 `@@` 로 끝나던 꼴.
#[test]
fn a_minified_one_line_file_keeps_part_of_its_changed_line() {
    assert_long_line_patch_shows_a_changed_line("");
}

/// 라이선스 머리줄 + 압축 한 줄 (11-15 재검수) — `-U3` 이 바뀐 줄 앞에 머리줄을 맥락으로 넣어 남긴 글이 맥락
/// 줄로 끝나던 꼴. webpack · terser 번들의 흔한 모양이다.
#[test]
fn a_bannered_minified_file_keeps_part_of_its_changed_line() {
    assert_long_line_patch_shows_a_changed_line(
        "/*! For license information please see main.js.LICENSE.txt */\n",
    );
}

#[test]
fn unquote_git_path_handles_plain_quoted_and_octal_forms() {
    use super::repo::unquote_git_path;
    assert_eq!(unquote_git_path("src/a.rs"), "src/a.rs");
    assert_eq!(unquote_git_path("\"docs/a b.md\""), "docs/a b.md");
    // `quotepath=on` 의 8진수 이스케이프 — "한글 파일.md".
    assert_eq!(
        unquote_git_path("\"\\355\\225\\234\\352\\270\\200 \\355\\214\\214\\354\\235\\274.md\""),
        "한글 파일.md"
    );
    assert_eq!(unquote_git_path("\"a\\\"b\\\\c.md\""), "a\"b\\c.md");
    // 따옴표가 한쪽만 있으면 감싼 것이 아니다 — 그대로.
    assert_eq!(unquote_git_path("\"half"), "\"half");
}

#[test]
fn split_multi_diff_reads_quoted_headers() {
    let text = "diff --git \"a/docs/한글 파일.md\" \"b/docs/한글 파일.md\"\n\
                index 1..2 100644\n--- \"a/docs/한글 파일.md\"\n+++ \"b/docs/한글 파일.md\"\n\
                @@ -1 +1 @@\n-x\n+y\n\
                diff --git a/src/a.rs b/src/a.rs\n@@ -1 +1 @@\n-1\n+2\n";
    let parts = split_multi_diff(text);
    let keys: Vec<&str> = parts.iter().map(|(k, _)| k.as_str()).collect();
    assert_eq!(keys, vec!["docs/한글 파일.md", "src/a.rs"]);
    assert!(parts[0].1.contains("+y"));
    assert!(
        !parts[0].1.contains("+2"),
        "두 번째 파일의 패치가 첫 조각에 붙었다"
    );
}

/// 한국어 파일명(공백 포함)이 git 을 지나며 8진수 이스케이프·C-quote 로 바뀌지
/// 않고 실제 이름으로 돌아오는지 — 백필(`--name-status`)·일지 diff 캡처
/// (`diff_patches`)·변경 목록(`uncommitted_changes`) 세 경로 전부.
#[test]
fn korean_file_names_survive_every_git_reader() {
    let root = std::env::temp_dir().join(format!("ocul-quotepath-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    std::fs::create_dir_all(root.join("docs")).unwrap();
    if git(&root, &["init", "-q"]).is_err() {
        return; // git unavailable
    }
    git(&root, &["config", "user.email", "t@t.dev"]).unwrap();
    git(&root, &["config", "user.name", "t"]).unwrap();
    // 기본값을 강제해 이 머신의 전역 설정과 무관하게 재현한다.
    git(&root, &["config", "core.quotepath", "true"]).unwrap();
    let rel = "docs/한글 파일.md";
    std::fs::write(root.join(rel), "처음\n").unwrap();
    git(&root, &["add", rel]).unwrap();
    git(&root, &["commit", "-qm", "base"]).unwrap();

    let commits = commits_for_backfill(&root, 5).unwrap();
    assert_eq!(
        commits[0].files[0].path, rel,
        "name-status: {:?}",
        commits[0].files
    );

    std::fs::write(root.join(rel), "고침\n").unwrap();
    let changes = uncommitted_changes(&root);
    assert!(
        changes.iter().any(|c| c.path == rel),
        "porcelain: {changes:?}"
    );

    let patches = diff_patches(&root, &[rel.to_string()], 64 * 1024);
    let patch = patches
        .get(rel)
        .unwrap_or_else(|| panic!("diff_patches 에 {rel} 가 없다: {patches:?}"));
    assert!(patch.contains("+고침"), "{patch}");

    let _ = std::fs::remove_dir_all(&root);
}

/// 보안 피드백 3차 (2026-10-08): 블롭 질의는 저장소를 **경로에서** 푼다. 프로젝트
/// 옆의 다른 저장소를 `../`·절대경로·밖을 가리키는 링크로 가리키면, 그 저장소에
/// 커밋된 내용이 나왔다 (`code_head_content`·이미지 미리보기 "이전"·거터).
#[test]
fn blob_queries_stay_inside_the_project_root() {
    let tmp = tempfile::tempdir().unwrap();
    let (proj, other) = (tmp.path().join("proj"), tmp.path().join("other"));
    for repo in [&proj, &other] {
        std::fs::create_dir_all(repo).unwrap();
        if git(repo, &["init", "-q"]).is_err() {
            return; // git unavailable
        }
        git(repo, &["config", "user.email", "t@t.dev"]).unwrap();
        git(repo, &["config", "user.name", "t"]).unwrap();
    }
    std::fs::write(proj.join("mine.txt"), "mine\n").unwrap();
    std::fs::write(other.join("secret.txt"), "theirs\n").unwrap();
    for repo in [&proj, &other] {
        git(repo, &["add", "."]).unwrap();
        git(repo, &["commit", "-qm", "base"]).unwrap();
    }

    assert_eq!(
        show_file_bytes(&proj, "mine.txt", "HEAD", 1024).as_deref(),
        Some(&b"mine\n"[..])
    );
    let absolute = other.join("secret.txt").to_string_lossy().into_owned();
    let mut escapes = vec!["../other/secret.txt".to_string(), absolute];
    if crate::test_links::dir(&other, &proj.join("link")) {
        escapes.push("link/secret.txt".to_string());
    }
    for rel in &escapes {
        assert_eq!(show_file_bytes(&proj, rel, "HEAD", 1024), None, "{rel}");
        assert_eq!(blob_size(&proj, rel, "HEAD"), None, "{rel}");
        assert_eq!(path_in_head(&proj, rel), None, "{rel}");
    }
}
