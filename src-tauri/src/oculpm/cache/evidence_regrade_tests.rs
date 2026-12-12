//! 증거 등급 규칙이 바뀌면 본문이 그대로인 일지도 다시 매긴다 (COERCION_VERSION 5, 2026-11-23).
//!
//! `tests.rs` 옆에 따로 둔 이유는 `agent_session_tests.rs` 와 같다(파일 크기 래칫 · 유출 원장의 `*tests.rs` 꼬리).
//! 「설치본에서 눈으로 보지는 않았다」 를 미검증으로 읽게 된 뒤에도, 이미 캐시에 등급 2 로 들어간 일지는 본문 해시가
//! 같아 전면 재작성을 타지 않는다 — 자기치유 UPDATE 가 등급을 함께 고치지 않으면 회색 ✓ 가 영영 남았다.

use super::*;
use crate::db::Db;
use std::fs;
use tempfile::tempdir;

#[tokio::test]
async fn evidence_is_regraded_for_rows_cached_by_an_older_rule() {
    let dir = tempdir().unwrap();
    let db = Db::open(dir.path().join("test.db")).await.expect("open db");
    let journal_root = dir.path().join("journal");
    let rel = "20261123/Features_to_add/0900_feature_unseen.md";
    let abs = journal_root.join(rel);
    fs::create_dir_all(abs.parent().unwrap()).unwrap();
    let fm = "schema_version: 1\ntype: feature\nslug: unseen\nstatus: done\n\
              created_at: \"2026-11-23T09:00:00+09:00\"\nsession_id: \"20261123-001\"\n\
              agent: { id: claude-code }\nlanguage: ko";
    let body =
        "[x] 화면: 무엇을 했다\n\n## 검증\n`pnpm test` 통과. 설치본에서 눈으로 보지는 않았다.\n";
    fs::write(&abs, format!("---\n{fm}\n---\n{body}")).unwrap();

    JournalCache::new(&db)
        .reindex_full(1, &journal_root)
        .await
        .unwrap();

    // 옛 규칙이 매긴 행을 흉내낸다 — 등급 2(명령 있음) · 옛 재투영 도장.
    db.conn()
        .call(|c| {
            c.execute(
                "UPDATE oculpm_journal SET evidence = 2, coercion_version = 4",
                [],
            )?;
            Ok::<_, tokio_rusqlite::Error>(())
        })
        .await
        .unwrap();

    // 본문은 한 글자도 안 바뀌었다 — 자기치유 경로만 탄다.
    JournalCache::new(&db)
        .reindex_incremental(1, &journal_root)
        .await
        .unwrap();

    let rows = JournalCache::new(&db)
        .range_entries(1, "20261123", "20261123")
        .await
        .unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(
        rows[0].evidence,
        crate::oculpm::evidence::SECTION,
        "스스로 안 봤다고 적은 일지가 회색 ✓ 로 남았다"
    );
}

/// 046 `evidence_gap` — 칸이 생기기 전에 캐시에 들어간 행(본문 그대로)도 이유를 채운다 (COERCION_VERSION 6).
/// 요약 · 상세가 같은 값을 싣는다 — 화면의 칩이 「명령 없음」 과 「안 봤다고 적음」 을 가르는 근거다.
#[tokio::test]
async fn evidence_gap_is_filled_for_rows_cached_before_the_column() {
    let dir = tempdir().unwrap();
    let db = Db::open(dir.path().join("test.db")).await.expect("open db");
    let journal_root = dir.path().join("journal");
    let said = "20261212/Features_to_add/0900_feature_said.md";
    let none = "20261212/Features_to_add/0910_feature_none.md";
    let fm = "schema_version: 1\ntype: feature\nslug: x\nstatus: done\n\
              created_at: \"2026-12-12T09:00:00+09:00\"\nsession_id: \"20261212-001\"\n\
              agent: { id: claude-code }\nlanguage: ko";
    for (rel, verify) in [
        (
            said,
            "`pnpm vitest run` Tests 25 passed. 설치본에서 눈으로 보지는 않았다.",
        ),
        (none, "눈으로 봤다."),
    ] {
        let abs = journal_root.join(rel);
        fs::create_dir_all(abs.parent().unwrap()).unwrap();
        let body = format!("[x] 화면: 무엇을 했다\n\n## 검증\n{verify}\n");
        fs::write(&abs, format!("---\n{fm}\n---\n{body}")).unwrap();
    }

    JournalCache::new(&db)
        .reindex_full(1, &journal_root)
        .await
        .unwrap();
    // 칸이 생기기 전의 행 — 기본값 0 · 옛 재투영 도장.
    db.conn()
        .call(|c| {
            c.execute(
                "UPDATE oculpm_journal SET evidence_gap = 0, coercion_version = 5",
                [],
            )?;
            Ok::<_, tokio_rusqlite::Error>(())
        })
        .await
        .unwrap();
    JournalCache::new(&db)
        .reindex_incremental(1, &journal_root)
        .await
        .unwrap();

    let cache = JournalCache::new(&db);
    let summary = cache.get_summary_by_path(1, said).await.unwrap().unwrap();
    assert_eq!(summary.evidence, crate::oculpm::evidence::SECTION);
    assert_eq!(
        summary.evidence_gap,
        Some(crate::oculpm::evidence::Gap::SelfReportedUnverified.code()),
        "명령은 있는데 안 봤다고 적은 일지가 「명령 없음」 으로 남았다"
    );
    let entry = cache.get_entry(1, said).await.unwrap().unwrap();
    assert_eq!(
        entry.evidence_gap, summary.evidence_gap,
        "상세와 요약이 같은 이유"
    );
    let plain = cache.get_summary_by_path(1, none).await.unwrap().unwrap();
    assert_eq!(
        plain.evidence_gap,
        Some(crate::oculpm::evidence::Gap::NoCommand.code())
    );
}
