//! 재색인이 **읽지 못한 파일**을 조용히 넘기지 않는다.
//!
//! 예전에는 `read_to_string` 실패를 전부 "훑는 사이 지워졌다" 로 보고 `continue`
//! 했다. UTF-8 이 아닌 바이트가 섞인 일지는 그래서 세어지지도 · 로그에 남지도 않았다.
//! `tests.rs` 는 파일 크기 래칫에 묶여 있어 옆에 따로 둔다.

use super::*;
use crate::db::Db;
use std::fs;
use tempfile::tempdir;

const GOOD: &str = "---\nschema_version: 1\ntype: bug\nslug: ok\nstatus: done\ndifficulty: medium\ncreated_at: \"2026-05-24T09:25:13+09:00\"\nsession_id: \"20260524-001\"\nagent: { id: claude-code }\nlanguage: ko\n---\n본문\n";

#[tokio::test]
async fn reindex_counts_a_file_it_could_not_read() {
    let dir = tempdir().unwrap();
    let db = Db::open(dir.path().join("test.db")).await.expect("open db");
    let cache = JournalCache::new(&db);
    let day = dir.path().join("journal").join("20260524").join("Bugs");
    fs::create_dir_all(&day).unwrap();
    fs::write(day.join("0925_ok.md"), GOOD).unwrap();
    let journal_root = dir.path().join("journal");

    // 기준선 — 멀쩡한 일지 하나만 있을 때의 수.
    let base_full = cache.reindex_full(1, &journal_root).await.unwrap();
    let base_incr = cache.reindex_incremental(1, &journal_root).await.unwrap();

    // UTF-8 이 아닌 바이트가 섞인 일지 — `read_to_string` 이 `InvalidData` 로 실패한다.
    fs::write(
        day.join("0930_broken.md"),
        b"---\ntype: bug\n---\n\xff\xfe\n",
    )
    .unwrap();

    let incr = cache.reindex_incremental(1, &journal_root).await.unwrap();
    assert_eq!(incr.parse_errors, base_incr.parse_errors + 1);
    let full = cache.reindex_full(1, &journal_root).await.unwrap();
    assert_eq!(full.parse_errors, base_full.parse_errors + 1);
    // 멀쩡한 쪽은 그대로 들어간다.
    assert_eq!(full.inserted, base_full.inserted);
}
