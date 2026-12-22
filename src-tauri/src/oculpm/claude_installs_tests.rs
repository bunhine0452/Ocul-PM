//! PATH 의 claude 설치본과 그 판 읽기 (2026-12-22).

use super::*;

fn path_of(dirs: &[&Path]) -> String {
    std::env::join_paths(dirs).unwrap().into_string().unwrap()
}

/// npm 판 한 벌 — `<root>/lib/node_modules/@anthropic-ai/claude-code/{package.json,bin/claude.exe}` 와
/// `<root>/bin/claude` 링크. PATH 에 넣을 `<root>/bin` 을 돌려준다.
#[cfg(unix)]
fn npm_install(root: &Path, version: &str) -> PathBuf {
    let pkg = root.join("lib/node_modules").join(PACKAGE);
    std::fs::create_dir_all(pkg.join("bin")).unwrap();
    std::fs::write(
        pkg.join("package.json"),
        format!(r#"{{"name":"{PACKAGE}","version":"{version}"}}"#),
    )
    .unwrap();
    std::fs::write(pkg.join("bin/claude.exe"), b"").unwrap();
    let bin = root.join("bin");
    std::fs::create_dir_all(&bin).unwrap();
    std::os::unix::fs::symlink(pkg.join("bin/claude.exe"), bin.join("claude")).unwrap();
    bin
}

/// 2026-12-22 에 겪은 꼴 — npm 판 두 벌이 PATH 에 함께 있고 판이 다르다. 첫 칸이 셸이 띄우는 것이다.
#[cfg(unix)]
#[test]
fn two_npm_installs_come_back_in_path_order_with_their_versions() {
    let home = tempfile::tempdir().unwrap();
    let old = npm_install(&home.path().join(".local"), "2.1.330");
    let other = tempfile::tempdir().unwrap();
    let new = npm_install(other.path(), "2.1.355");
    let got = installs_in(&path_of(&[&old, &new]), Some(home.path()));
    assert_eq!(got.len(), 2, "{got:?}");
    assert_eq!(got[0].path, "~/.local/bin/claude");
    assert_eq!(got[0].version.as_deref(), Some("2.1.330"));
    assert_eq!(got[1].version.as_deref(), Some("2.1.355"));
}

/// fnm 은 셸마다 링크 폴더를 PATH 에 넣는다 — 같은 파일로 이어지는 칸은 설치본 하나다.
#[cfg(unix)]
#[test]
fn two_path_entries_that_reach_the_same_file_are_one_install() {
    let root = tempfile::tempdir().unwrap();
    let bin = npm_install(root.path(), "2.1.355");
    let shell_link = root.path().join("multishell");
    std::os::unix::fs::symlink(&bin, &shell_link).unwrap();
    let got = installs_in(&path_of(&[&shell_link, &bin]), None);
    assert_eq!(got.len(), 1, "{got:?}");
    assert_eq!(got[0].version.as_deref(), Some("2.1.355"));
}

/// 네이티브판은 `…/versions/<판>` 파일로, Homebrew 는 `…/<판>/claude` 로 이어진다 — 이름에서 읽는다.
#[cfg(unix)]
#[test]
fn a_native_or_cask_install_reads_its_version_from_the_name() {
    let root = tempfile::tempdir().unwrap();
    let versions = root.path().join("share/claude/versions");
    std::fs::create_dir_all(&versions).unwrap();
    std::fs::write(versions.join("2.1.138"), b"").unwrap();
    let native = root.path().join("native-bin");
    std::fs::create_dir_all(&native).unwrap();
    std::os::unix::fs::symlink(versions.join("2.1.138"), native.join("claude")).unwrap();

    let cask = root.path().join("Caskroom/claude-code/2.1.200");
    std::fs::create_dir_all(&cask).unwrap();
    std::fs::write(cask.join("claude"), b"").unwrap();
    let brew = root.path().join("brew-bin");
    std::fs::create_dir_all(&brew).unwrap();
    std::os::unix::fs::symlink(cask.join("claude"), brew.join("claude")).unwrap();

    let got = installs_in(&path_of(&[&native, &brew]), None);
    let versions: Vec<_> = got.iter().map(|i| i.version.as_deref()).collect();
    assert_eq!(versions, [Some("2.1.138"), Some("2.1.200")]);
}

/// Node 의 판이 경로에 있어도(asdf `…/nodejs/22.1.0/…`) claude 의 판은 `package.json` 에서 읽는다.
#[cfg(unix)]
#[test]
fn the_package_file_wins_over_a_version_looking_folder() {
    let root = tempfile::tempdir().unwrap();
    let bin = npm_install(&root.path().join("nodejs/22.1.0"), "2.1.355");
    let got = installs_in(&path_of(&[&bin]), None);
    assert_eq!(got[0].version.as_deref(), Some("2.1.355"));
}

/// Windows 의 npm 판은 링크가 아니라 `claude.cmd` 다 — 그 칸의 `node_modules` 에서 읽는다.
#[test]
fn a_shim_beside_node_modules_reads_the_package_there() {
    let root = tempfile::tempdir().unwrap();
    let pkg = root.path().join("node_modules").join(PACKAGE);
    std::fs::create_dir_all(&pkg).unwrap();
    std::fs::write(
        pkg.join("package.json"),
        format!(r#"{{"name":"{PACKAGE}","version":"2.1.300"}}"#),
    )
    .unwrap();
    std::fs::write(root.path().join("claude.cmd"), b"").unwrap();
    std::fs::write(root.path().join("claude.ps1"), b"").unwrap();
    let got = installs_in(&path_of(&[root.path()]), None);
    assert_eq!(got.len(), 1, "{got:?}");
    assert_eq!(got[0].version.as_deref(), Some("2.1.300"));
}

/// 판을 못 읽으면 `None` — 지어내지 않는다. 다른 꾸러미의 `package.json` 도, 폴더 `claude` 도, 상대 칸도 아니다.
#[test]
fn what_cannot_be_read_stays_unknown_and_what_is_not_claude_is_skipped() {
    let root = tempfile::tempdir().unwrap();
    let plain = root.path().join("plain");
    std::fs::create_dir_all(&plain).unwrap();
    std::fs::write(plain.join("claude"), b"").unwrap();
    std::fs::write(
        plain.join("package.json"),
        r#"{"name":"something-else","version":"9.9.9"}"#,
    )
    .unwrap();
    let folder = root.path().join("folder");
    std::fs::create_dir_all(folder.join("claude")).unwrap();

    let got = installs_in(
        &path_of(&[&folder, &plain, Path::new("relative/bin")]),
        None,
    );
    assert_eq!(got.len(), 1, "{got:?}");
    assert_eq!(got[0].version, None);
    assert!(installs_in(&"x".repeat(MAX_PATH_LEN + 1), None).is_empty());
    assert!(installs_in("", None).is_empty());
}

#[test]
fn only_short_dotted_numbers_read_as_a_version() {
    for ok in ["2.1.355", "2.2.0-beta.1", "10.0"] {
        assert!(is_version(ok), "{ok}");
    }
    for bad in [
        "claude",
        "claude.exe",
        "v24.14.1",
        "bin",
        "2",
        "2.1 rm -rf",
        "",
    ] {
        assert!(!is_version(bad), "{bad}");
    }
}
