//! `release()` 는 하트비트 태스크를 **기다리다 지치지도 · 남기지도** 않는다.
//! 그리고 인계 신호는 듣는 쪽이 자리에 없던 순간에 울려도 사라지지 않는다.

use super::*;
use tempfile::tempdir;

/// 획득 직후의 `release` — 현재 스레드 런타임에서는 하트비트 태스크가 아직 한 번도
/// 안 돈 때다. 예전에는 `notify_waiters` 가 기다리는 쪽 없이 사라져, 1초 타임아웃을
/// 다 채운 뒤 태스크를 남긴 채 돌아갔다. 멈춘 시계에서는 그 1초가 그대로 흐르므로
/// 흐른 시간으로 가른다.
#[tokio::test(start_paused = true)]
async fn release_right_after_acquire_does_not_wait_out_the_timeout() {
    let dir = tempdir().unwrap();
    let path = dir.path().join(".lock");
    let guard = match LockGuard::acquire(&path).await.unwrap() {
        LockAcquisition::Acquired(g) => g,
        other => panic!("expected Acquired, got {other:?}"),
    };

    let before = tokio::time::Instant::now();
    guard.release().await.unwrap();
    let waited = before.elapsed();

    assert!(
        waited < tokio::time::Duration::from_secs(1),
        "release 가 {waited:?} 를 기다렸다"
    );
    assert!(!path.exists(), "락 파일은 지워져야 한다");
}

/// 인계 신호 — 감독관이 `notified()` 에 서 있지 않을 때(틱을 도는 중) 인계당해도
/// 다음에 귀를 대는 순간 바로 듣는다. 예전의 `notify_waiters` 는 그 신호를 버려서
/// 락을 놓는 일이 다음 60초 틱까지 밀렸다(그동안 두 인스턴스가 같이 감시한다).
#[tokio::test(start_paused = true)]
async fn an_eviction_nobody_was_listening_for_is_still_heard_later() {
    let dir = tempdir().unwrap();
    let path = dir.path().join(".lock");
    let signal = Arc::new(Notify::new());
    let guard = match LockGuard::acquire_with(&path, AcquirePolicy::Polite, signal.clone())
        .await
        .unwrap()
    {
        LockAcquisition::Acquired(g) => g,
        other => panic!("expected Acquired, got {other:?}"),
    };

    // 다른 인스턴스가 락을 가져갔다 — 파일에 남의 pid 가 적힌다.
    let now = crate::clock::rfc3339(crate::clock::now());
    let theirs = LockFile {
        schema_version: SCHEMA_VERSION,
        pid: std::process::id().wrapping_add(1),
        hostname: "test".into(),
        started_at: now.clone(),
        heartbeat_at: now,
    };
    std::fs::write(&path, serde_json::to_string_pretty(&theirs).unwrap()).unwrap();

    // 소유권 확인 한 번이 지나간다. 이 동안 `signal` 을 기다리는 쪽은 없다.
    tokio::time::sleep(tokio::time::Duration::from_secs(OWNERSHIP_CHECK_SECS + 1)).await;
    assert!(guard.is_evicted());

    let heard = tokio::time::timeout(tokio::time::Duration::from_secs(1), signal.notified());
    assert!(heard.await.is_ok(), "인계 신호가 사라졌다");
}
