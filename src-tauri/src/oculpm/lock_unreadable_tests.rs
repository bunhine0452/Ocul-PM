//! 읽을 수 없는 락 파일 — 오류가 아니라 회수다.
//!
//! 예전에는 `acquire_with` 가 `JsonParse` 를 올렸고, `init_project` 가 그걸 `?` 로
//! 그대로 내보내서 `.oculpm/.lock` 이 한 번 깨지면(정전 뒤 0바이트 · 손 편집)
//! 사용자가 그 파일을 손으로 지울 때까지 프로젝트가 열리지 않았다.

use super::*;
use tempfile::tempdir;

#[tokio::test]
async fn acquire_recovers_an_empty_or_cut_lock_file() {
    let dir = tempdir().unwrap();
    let cases: [(&str, &[u8]); 3] = [
        ("empty.lock", b""),
        ("cut.lock", b"{ \"schema_version\": 1, \"pid\""),
        // UTF-8 이 아닌 바이트 — 예전에는 `read_to_string` 이 `InvalidData` 로 실패했다.
        ("not-utf8.lock", b"\xff\xfe\x00{"),
    ];
    for (name, bytes) in cases {
        let path = dir.path().join(name);
        std::fs::write(&path, bytes).unwrap();
        match LockGuard::acquire(&path).await.unwrap() {
            LockAcquisition::Recovered { info, guard } => {
                assert_eq!(info.previous_pid, 0, "{name}");
                // 회수한 뒤의 파일은 우리 것이고 다시 읽힌다.
                assert_eq!(read_lock_pid(&path), Some(std::process::id()), "{name}");
                guard.release().await.unwrap();
            }
            other => panic!("{name}: expected Recovered, got {other:?}"),
        }
    }
}

/// JSON 은 멀쩡한데 `heartbeat_at` 이 시각이 아니다 — pid 가 살아 있어도(여기선
/// 이 프로세스) 나이를 잴 수 없으니 회수한다.
#[tokio::test]
async fn acquire_recovers_a_lock_whose_heartbeat_is_not_a_time() {
    let dir = tempdir().unwrap();
    let path = dir.path().join(".lock");
    let lock = LockFile {
        schema_version: SCHEMA_VERSION,
        pid: std::process::id(),
        hostname: "test".into(),
        started_at: "어제쯤".into(),
        heartbeat_at: "어제쯤".into(),
    };
    std::fs::write(&path, serde_json::to_string_pretty(&lock).unwrap()).unwrap();

    match LockGuard::acquire(&path).await.unwrap() {
        LockAcquisition::Recovered { guard, .. } => guard.release().await.unwrap(),
        other => panic!("expected Recovered, got {other:?}"),
    }
}

/// 멀쩡한 락은 그대로 읽힌다 — 회수 분기가 정상 길을 삼키지 않는다.
#[test]
fn parse_existing_reads_a_well_formed_lock() {
    let now = crate::clock::rfc3339(crate::clock::now());
    let text = format!(
        "{{\"schema_version\":1,\"pid\":7,\"hostname\":\"h\",\"started_at\":\"{now}\",\"heartbeat_at\":\"{now}\"}}"
    );
    let (lock, age) = parse_existing(text.as_bytes()).expect("well-formed lock parses");
    assert_eq!(lock.pid, 7);
    assert!(age <= 5, "방금 쓴 하트비트의 나이: {age}");
    assert!(parse_existing(b"").is_none());
    assert!(parse_existing(b"{ not json").is_none());
    assert!(parse_existing(b"\xff\xfe").is_none());
}

/// 파일이 없거나 깨져 있으면 **인계로 보지 않는다** — 그렇게 읽으면
/// 멀쩡한 소유자가 일시적인 읽기 실패에 스스로 물러난다.
#[test]
fn heartbeat_does_not_cry_eviction_on_a_missing_or_broken_file() {
    let dir = tempdir().unwrap();
    let missing = dir.path().join("nope.lock");
    assert_eq!(
        heartbeat_pulse(&missing, std::process::id(), false).unwrap(),
        Ownership::Held
    );

    let broken = dir.path().join("broken.lock");
    std::fs::write(&broken, b"{ not json").unwrap();
    assert_eq!(
        heartbeat_pulse(&broken, std::process::id(), false).unwrap(),
        Ownership::Held
    );
}

/// 믿을 수 없는 하트비트 하나 더 — **미래 시각**(시계가 뒤로 갔다). 5분 넘게 미래면
/// pid 가 살아 있어도(여기선 이 프로세스) 죽은 락이고, 조금 앞선 것(시계 흔들림)은
/// 여전히 살아 있는 소유자다.
#[tokio::test]
async fn acquire_treats_a_far_future_heartbeat_as_stale_but_tolerates_small_skew() {
    let dir = tempdir().unwrap();
    let path = dir.path().join(".lock");
    let write_ahead = |secs: i64| {
        let at = crate::clock::rfc3339(
            crate::clock::now() + crate::clock::SignedDuration::from_secs(secs),
        );
        let lock = LockFile {
            schema_version: SCHEMA_VERSION,
            pid: std::process::id(),
            hostname: "test".into(),
            started_at: at.clone(),
            heartbeat_at: at,
        };
        std::fs::write(&path, serde_json::to_string_pretty(&lock).unwrap()).unwrap();
    };

    write_ahead(30);
    match LockGuard::acquire(&path).await.unwrap() {
        LockAcquisition::Held { by_pid, .. } => assert_eq!(by_pid, std::process::id()),
        other => panic!("expected Held, got {other:?}"),
    }

    write_ahead(STALE_THRESHOLD_SECS + 60);
    match LockGuard::acquire(&path).await.unwrap() {
        LockAcquisition::Recovered { info, guard } => {
            assert!(info.heartbeat_age_seconds < -STALE_THRESHOLD_SECS);
            guard.release().await.unwrap();
        }
        other => panic!("expected Recovered, got {other:?}"),
    }
}
