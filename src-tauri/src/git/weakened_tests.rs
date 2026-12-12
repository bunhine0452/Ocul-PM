//! `git::weakened::today` — 진짜 git 저장소로: 오늘 첫 커밋 앞부터 지금 작업 트리까지 · 아직 git 이 모르는 새 파일.
//! 규칙 자체는 사례표(`weakened_cases_tests.rs`)가 본다. 여기서는 범위만 본다.

use super::*;

/// `date` 가 있으면 그 시각의 커밋이다(작성 · 커밋 시각 둘 다) — 「오늘」 보다 앞의 커밋을 세운다.
fn git(dir: &Path, args: &[&str], date: Option<&str>) {
    let mut cmd = crate::proc::std_cmd("git");
    cmd.args([
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@t",
        "-c",
        "commit.gpgsign=false",
    ])
    .args(args)
    .current_dir(dir);
    if let Some(d) = date {
        cmd.env("GIT_AUTHOR_DATE", d).env("GIT_COMMITTER_DATE", d);
    }
    let ok = cmd.output().unwrap().status.success();
    assert!(ok, "git {args:?}");
}

fn write(root: &Path, rel: &str, text: &str) {
    let p = root.join(rel);
    std::fs::create_dir_all(p.parent().unwrap()).unwrap();
    std::fs::write(p, text).unwrap();
}

const OLD: &str = "2020-01-01 00:00:00 +0000";
/// 2023-11-14 — 옛 커밋 뒤, 이 시험이 만드는 「오늘」 커밋 앞.
const SINCE: u32 = 1_700_000_000;

fn hit(kind: WeakenedKind, count: u32, line: Option<u32>) -> WeakenedHit {
    WeakenedHit { kind, count, line }
}

fn repo() -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    let r = dir.path();
    git(r, &["init", "-q"], None);
    git(r, &["config", "core.autocrlf", "false"], None);
    // 옛 커밋의 `.only` 는 오늘 한 일이 아니다 — 범위의 바닥이 그 커밋이어야 한다.
    write(
        r,
        "src/a.test.ts",
        "describe(\"a\", () => {\n  it.only(\"old\", () => {});\n});\n",
    );
    git(r, &["add", "-A"], None);
    git(r, &["commit", "-q", "-m", "old"], Some(OLD));
    dir
}

#[test]
fn today_spans_todays_commits_the_working_tree_and_new_files() {
    let dir = repo();
    let r = dir.path();
    // 오늘의 커밋 — 건너뛰기 하나.
    write(
        r,
        "src/a.test.ts",
        "describe(\"a\", () => {\n  it.only(\"old\", () => {});\n  it.skip(\"new\", () => {});\n});\n",
    );
    git(r, &["commit", "-q", "-am", "today"], None);
    // 커밋 전 · git 이 모르는 새 파일 — 실패 삼키기 하나(첫 줄의 `#!` 는 주석이다).
    write(r, "scripts/ci.sh", "#!/bin/sh\nset +e\n");
    // 규칙이 보지 않는 새 파일은 읽지 않는다.
    write(r, "notes.txt", "it.skip(\n");

    assert_eq!(
        today(r, SINCE),
        vec![
            WeakenedFile {
                path: "scripts/ci.sh".into(),
                hits: vec![hit(WeakenedKind::Swallow, 1, Some(2))],
            },
            WeakenedFile {
                path: "src/a.test.ts".into(),
                hits: vec![hit(WeakenedKind::Skip, 1, Some(3))],
            },
        ]
    );
}

#[test]
fn nothing_since_reads_only_the_working_tree() {
    let dir = repo();
    let r = dir.path();
    // 오늘 커밋이 없고 작업 트리도 깨끗하다 — 옛 커밋의 `.only` 를 말하지 않는다.
    assert_eq!(today(r, SINCE), Vec::new());
    // `since` 가 0 이어도 전 역사를 오늘로 읽지 않는다.
    assert_eq!(today(r, 0), Vec::new());
    // 커밋 전 변경은 본다.
    write(
        r,
        "src/a.test.ts",
        "describe(\"a\", () => {\n  it.only(\"old\", () => {});\n  xit(\"later\", () => {});\n});\n",
    );
    assert_eq!(
        today(r, SINCE),
        vec![WeakenedFile {
            path: "src/a.test.ts".into(),
            hits: vec![hit(WeakenedKind::Skip, 1, Some(3))],
        }]
    );
}

#[test]
fn not_a_repository_says_nothing() {
    let dir = tempfile::tempdir().unwrap();
    write(dir.path(), "src/a.test.ts", "it.skip(\"x\", () => {});\n");
    assert_eq!(today(dir.path(), SINCE), Vec::new());
}
