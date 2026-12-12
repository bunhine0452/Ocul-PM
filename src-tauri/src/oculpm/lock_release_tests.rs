//! `release()` 는 하트비트 태스크를 **기다리다 지치지도 · 남기지도** 않는다.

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
