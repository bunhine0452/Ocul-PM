//! `receipts` 의 시험 — 대화 기록 폴더에서 화면에 넘길 영수증까지, 디스크로.
use super::*;
use serde_json::json;

const NOW: &str = "2026-12-22T03:00:00.000Z";

fn now() -> i64 {
    epoch(NOW).unwrap()
}

struct World {
    dir: tempfile::TempDir,
}

impl World {
    fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join("repo/.oculpm")).unwrap();
        Self { dir }
    }

    fn root(&self) -> PathBuf {
        self.dir.path().join("repo")
    }

    fn home(&self) -> PathBuf {
        self.dir.path().join("claude")
    }

    fn transcript(&self, conversation: &str, lines: &[String]) {
        let dir = transcripts_dir(&self.home(), &self.root());
        std::fs::create_dir_all(&dir).unwrap();
        // 형식을 가늠할 만큼 크게 — 실제 기록에는 긴 첨부 줄이 있다.
        let pad = format!(r#"{{"type":"attachment","x":"{}"}}"#, "x".repeat(21 * 1024));
        let text = format!("{pad}\n{}\n", lines.join("\n"));
        let file = dir.join(format!("{conversation}.jsonl"));
        std::fs::write(&file, text).unwrap();
        written_at(&file, now());
    }

    fn recent(&self) -> ConversationReceipts {
        recent(&self.root(), Some(&self.home()), 7, now())
    }
}

/// 파일의 날짜도 [`NOW`] 의 것으로 — 진짜 오늘로 두면 `NOW` 하루 뒤부터 「미래의 기록」 이라 가늠에서 빠진다.
fn written_at(file: &Path, at: i64) {
    let at = std::time::UNIX_EPOCH + std::time::Duration::from_secs(at as u64);
    let f = std::fs::File::options().write(true).open(file).unwrap();
    f.set_modified(at).unwrap();
}

fn edit(at: &str, path: &Path) -> Vec<String> {
    vec![
        json!({"type":"assistant","timestamp":at,"message":{"model":"claude-opus-5-6","content":[
            {"type":"tool_use","id":"e1","name":"Edit","input":{"file_path":path}}]}})
        .to_string(),
        json!({"type":"user","timestamp":at,"message":{"content":[
            {"type":"tool_result","tool_use_id":"e1","is_error":false}]}})
        .to_string(),
    ]
}

/// 플러그인도 일지도 없이 — 대화 기록만으로 영수증이 서고, 기록이 지워진 뒤에도 남는다.
#[test]
fn a_receipt_stands_without_plugin_or_journal_and_outlives_the_transcript() {
    let w = World::new();
    let mut lines = vec![json!({"type":"ai-title","aiTitle":"캐시를 고친다"}).to_string()];
    lines.extend(edit("2026-12-22T01:00:00.000Z", &w.root().join("src/a.rs")));
    w.transcript("c1", &lines);

    let got = w.recent();
    assert_eq!(got.reading, TrailReading::Ok);
    assert_eq!(got.latest_model.as_deref(), Some("Opus 5.6"));
    assert_eq!(got.rows.len(), 1);
    assert_eq!(got.rows[0].title.as_deref(), Some("캐시를 고친다"));
    assert_eq!(got.rows[0].files, ["src/a.rs"]);

    std::fs::remove_dir_all(w.home()).unwrap();
    let later = w.recent();
    assert_eq!(later.reading, TrailReading::None);
    assert_eq!(later.rows, got.rows);
}

/// 형식이 바뀌어 아무것도 못 알아보면 그렇게 말한다. 옛 기록은 읽혀도 **가장 새 것**이 기준이다.
#[test]
fn an_unknown_format_is_said_out_loud() {
    let w = World::new();
    w.transcript(
        "old",
        &edit("2026-12-21T01:00:00.000Z", &w.root().join("a.rs")),
    );
    let old = transcripts_dir(&w.home(), &w.root()).join("old.jsonl");
    written_at(&old, now() - DAY_SECS);
    w.transcript(
        "new",
        &[json!({"kind":"turn","calls":[{"tool":"Edit"}]}).to_string()],
    );
    let got = w.recent();
    assert_eq!(got.reading, TrailReading::Unreadable);
    assert_eq!(got.rows.len(), 1, "옛 기록의 영수증은 그대로 선다");
}

/// 읽기만 한 대화는 영수증이 없다. 창 밖의 대화도 싣지 않는다.
#[test]
fn reading_only_and_old_conversations_are_left_out() {
    let w = World::new();
    let read = vec![
        json!({"type":"assistant","timestamp":"2026-12-22T01:00:00.000Z","message":{"content":[
            {"type":"tool_use","id":"r1","name":"Read","input":{"file_path":"/x"}}]}})
        .to_string(),
    ];
    w.transcript("reader", &read);
    w.transcript(
        "old",
        &edit("2026-11-01T01:00:00.000Z", &w.root().join("a.rs")),
    );
    assert!(w.recent().rows.is_empty());
}

#[test]
fn the_folder_name_is_claude_codes_own() {
    assert_eq!(
        transcripts_dir(Path::new("/h"), Path::new("/Users/a_b/git/ai-pm.x/한글")),
        Path::new("/h/projects/-Users-a-b-git-ai-pm-x---")
    );
}

fn git(root: &Path, args: &[&str], at: &str) {
    let out = crate::proc::std_cmd("git")
        .args([
            "-c",
            "user.name=t",
            "-c",
            "user.email=t@t",
            "-c",
            "commit.gpgsign=false",
        ])
        .args(args)
        .env("GIT_AUTHOR_DATE", at)
        .env("GIT_COMMITTER_DATE", at)
        .current_dir(root)
        .output()
        .unwrap();
    assert!(out.status.success(), "{out:?}");
}

/// 해시를 안 적은 커밋도 명령이 돈 시각으로 찾는다. 그 사이에 없던 커밋은 싣지 않는다.
#[test]
fn commits_are_found_by_when_the_command_ran() {
    let w = World::new();
    let root = w.root();
    git(&root, &["init", "-q"], NOW);
    git(
        &root,
        &["commit", "-q", "--allow-empty", "-m", "chore: 남의 것"],
        "2026-12-22T00:30:00Z",
    );
    git(
        &root,
        &["commit", "-q", "--allow-empty", "-m", "feat: 내 것"],
        "2026-12-22T01:00:05Z",
    );
    let line = |kind: &str, at: &str, block: serde_json::Value, extra: serde_json::Value| {
        json!({"type":kind,"timestamp":at,"toolUseResult":extra,"message":{"content":[block]}})
            .to_string()
    };
    w.transcript("c1", &[
        line("assistant", "2026-12-22T01:00:00.000Z",
            json!({"type":"tool_use","id":"b1","name":"Bash","input":{"command":"git add a && git commit -q -m x"}}), json!(null)),
        line("user", "2026-12-22T01:00:06.000Z",
            json!({"type":"tool_result","tool_use_id":"b1","is_error":false,"content":""}), json!({"stdout":""})),
    ]);
    let got = w.recent();
    let subjects: Vec<&str> = got.rows[0]
        .commits
        .iter()
        .map(|c| c.subject.as_str())
        .collect();
    assert_eq!(subjects, ["feat: 내 것"]);
}

/// 링크로 연 프로젝트 — Claude Code 의 폴더 이름은 진짜 경로에서 나온다.
#[cfg(unix)]
#[test]
fn a_project_opened_through_a_link_still_finds_its_records() {
    let w = World::new();
    let link = w.dir.path().join("link");
    std::os::unix::fs::symlink(w.root(), &link).unwrap();
    let real = std::fs::canonicalize(w.root()).unwrap();
    let dir = transcripts_dir(&w.home(), &real);
    std::fs::create_dir_all(&dir).unwrap();
    let lines = edit("2026-12-22T01:00:00.000Z", &real.join("src/a.rs"));
    std::fs::write(dir.join("c1.jsonl"), lines.join("\n")).unwrap();
    let got = recent(&link, Some(&w.home()), 7, now());
    assert_eq!(got.rows.len(), 1, "{got:?}");
}
