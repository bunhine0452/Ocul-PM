use super::*;
use tempfile::TempDir;

/// 배포한 적 있는 옛 원본 하나 — 지문 표에서 찾는 것이라 글이 아니라 이력이 근거다. 가장 짧은 옛 판을 싣는다.
const SHIPPED_OLD: &str = include_str!("agents/fixtures/master_ko_v20.md");

fn project(master: &str) -> TempDir {
    let dir = TempDir::new().unwrap();
    std::fs::create_dir_all(dir.path().join(".oculpm/agents")).unwrap();
    std::fs::write(agents::master_path(dir.path()), master).unwrap();
    dir
}

#[test]
fn an_old_original_lags_and_is_not_edited() {
    let dir = project(SHIPPED_OLD);
    let lag = rules_lag(dir.path()).expect("v20 은 뒤처졌다");
    assert_eq!(lag.from_version, 20);
    assert_eq!(lag.to_version, agents::embedded_template_version());
    assert!(!lag.edited);
}

/// Windows 의 git 이 줄 끝을 CRLF 로 바꿔 받아도 사람이 고친 것이 아니다.
#[test]
fn crlf_is_not_an_edit() {
    let dir = project(&SHIPPED_OLD.replace('\n', "\r\n"));
    assert!(!rules_lag(dir.path()).unwrap().edited);
}

#[test]
fn a_line_added_by_a_person_is_an_edit() {
    let dir = project(&format!("{SHIPPED_OLD}\n- 우리 팀은 스쿼시만 쓴다\n"));
    assert!(rules_lag(dir.path()).unwrap().edited);
}

#[test]
fn the_current_original_and_a_newer_one_do_not_lag() {
    assert_eq!(rules_lag(project(agents::MASTER_KO).path()), None);
    assert_eq!(
        rules_lag(project("<!-- template_version: 999 -->\n").path()),
        None
    );
    assert_eq!(rules_lag(TempDir::new().unwrap().path()), None);
}

#[test]
fn sweeping_removes_only_our_own_old_lock_leftovers() {
    let dir = project(agents::MASTER_KO);
    let base = dir.path().join(".oculpm");
    let ours = ".lock.003e6d4a-5b37-40b6-9387-2bb1ae20ed94.tmp";
    let keep = [
        ".lock",
        ".lock.tmp",
        "config.toml",
        ".lock.mine.tmp",
        "x.lock.003e6d4a-5b37-40b6-9387-2bb1ae20ed94.tmp",
    ];
    for name in keep.iter().chain([&ours]) {
        std::fs::write(base.join(name), "x").unwrap();
    }
    // 폴더는 이름이 같아도 두 번 다시 보지 않는다.
    let dir_like = base.join(".lock.103e6d4a-5b37-40b6-9387-2bb1ae20ed94.tmp");
    std::fs::create_dir(&dir_like).unwrap();

    assert_eq!(
        sweep_strays(dir.path(), SystemTime::now()),
        0,
        "방금 쓴 것은 쓰는 중일 수 있다"
    );
    let later = SystemTime::now() + STRAY_AGE * 2;
    assert_eq!(sweep_strays(dir.path(), later), 1);
    assert!(!base.join(ours).exists());
    assert!(dir_like.is_dir());
    for name in keep {
        assert!(base.join(name).exists(), "{name} 은 우리 찌꺼기가 아니다");
    }
}
