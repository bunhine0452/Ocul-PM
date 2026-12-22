use super::*;

fn git(dir: &Path, args: &[&str]) {
    let ok = crate::proc::std_cmd("git")
        .arg("-C")
        .arg(dir)
        .args([
            "-c",
            "user.name=t",
            "-c",
            "user.email=t@example.invalid",
            "-c",
            "commit.gpgsign=false",
        ])
        .args(args)
        .output()
        .expect("git")
        .status
        .success();
    assert!(ok, "git {args:?}");
}

fn write(root: &Path, rel: &str, text: &str) {
    let path = root.join(rel);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, text).unwrap();
}

fn paths(map: &ProjectMap) -> Vec<&str> {
    map.files.iter().map(|f| f.path.as_str()).collect()
}

#[test]
fn a_plain_folder_becomes_a_map_without_git() {
    let dir = tempfile::tempdir().unwrap();
    write(dir.path(), "src/a.ts", "12345");
    write(dir.path(), "node_modules/x/index.js", "no");
    write(dir.path(), "out/built.js", "no");
    write(dir.path(), ".gitignore", "out/\n");
    write(dir.path(), "logo.png", "no");
    write(dir.path(), "pnpm-lock.yaml", "no");
    write(dir.path(), ".oculpm/journal/x.md", "no");
    let map = read(dir.path());
    assert_eq!(paths(&map), [".gitignore", "src/a.ts"]);
    assert_eq!(
        (map.files[1].bytes, map.files[1].changes, map.total),
        (5, 0, 2)
    );
}

#[test]
fn counts_recent_commits_per_file_and_tells_who_came_by() {
    let dir = tempfile::tempdir().unwrap();
    git(dir.path(), &["init", "-q"]);
    for i in 0..3 {
        write(dir.path(), "src/한글 이름.ts", &format!("{i}"));
        git(dir.path(), &["add", "src"]);
        git(dir.path(), &["commit", "-qm", &format!("feat: {i}번째")]);
    }
    write(dir.path(), "src/[id].ts", "x");
    write(dir.path(), "src/i.ts", "x");
    git(dir.path(), &["add", "src"]);
    git(dir.path(), &["commit", "-qm", "feat: 대괄호"]);

    let map = read(dir.path());
    let hot = map.files.iter().find(|f| f.path.contains("한글")).unwrap();
    assert_eq!(hot.changes, 3);

    let story = commits_of(dir.path(), "src/한글 이름.ts");
    let subjects: Vec<_> = story.iter().map(|c| c.subject.as_str()).collect();
    assert_eq!(subjects, ["feat: 2번째", "feat: 1번째", "feat: 0번째"]);
    // 대괄호는 무늬가 아니라 이름이다.
    assert_eq!(commits_of(dir.path(), "src/[id].ts").len(), 1);
}

#[test]
fn a_repository_below_the_project_keeps_its_folder_in_the_path() {
    let dir = tempfile::tempdir().unwrap();
    let repo = dir.path().join("app");
    std::fs::create_dir_all(&repo).unwrap();
    git(&repo, &["init", "-q"]);
    write(&repo, "main.rs", "fn main() {}");
    git(&repo, &["add", "main.rs"]);
    git(&repo, &["commit", "-qm", "first"]);
    let map = read(dir.path());
    assert_eq!(paths(&map), ["app/main.rs"]);
    assert_eq!(map.files[0].changes, 1);
    assert_eq!(commits_of(dir.path(), "app/main.rs").len(), 1);
}

#[test]
fn never_looks_outside_the_project() {
    let dir = tempfile::tempdir().unwrap();
    for path in ["", "../secret", "/etc/passwd", "a/../../b"] {
        assert!(commits_of(dir.path(), path).is_empty(), "{path}");
    }
}

#[test]
fn over_the_limit_the_changed_and_the_large_stay() {
    let file = |path: &str, bytes, changes| MapFile {
        path: path.into(),
        bytes,
        changes,
    };
    let mut files = vec![
        file("small", 1, 0),
        file("large", 900, 0),
        file("busy", 2, 4),
    ];
    keep_most_telling(&mut files, 2);
    let left: Vec<_> = files.iter().map(|f| f.path.as_str()).collect();
    assert_eq!(left, ["busy", "large"]);
}
