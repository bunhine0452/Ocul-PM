//! 「겹침 경고」 (플랜 `trend-gap-20261205` {#lane-overlap}) — 같은 작업 폴더에서 **지금 살아 있는
//! 다른 대화**가 고친 파일을 고치기 직전, 에이전트에게 그 사실을 들려준다.
//!
//! 병렬 세션이 이 도구의 주 사용 방식인데, 한 폴더의 두 대화는 서로의 편집을 모른다. 옆 대화가 반쯤
//! 고친 파일을 옛 내용 기준으로 덮어쓰거나, `git add -A` · `reset` 으로 남의 변경을 쓸어 가는 사고가
//! 거기서 난다. 바깥의 병렬 도구들이 worktree 사이의 충돌을 감시하는 것과 같은 자리를, worktree 를
//! 가르지 않은 대화들 사이에 둔다.
//!
//! 재수정 경고([`crate::oculpm::refix`])와 같은 훅(PreToolUse)에 얹혀 같은 계약을 따른다: 디스크만
//! 읽는다 · 네트워크 0 · LLM 0 · 모든 실패는 무해 · **막지 않는다**(짚기만). 한 대화에서 같은 파일은 한 번.
//!
//! 근거는 1차 출처다 — 편집 도구를 부르기 직전마다 그 대화가 자기 이름으로 적어 둔 파일 목록
//! (`.oculpm/hooks/.edits-<대화>`). 다른 worktree 의 대화는 보이지 않는다(훅 폴더가 worktree 마다 따로다).

use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

/// 대화가 편집하려 한 파일 목록 — 한 줄에 프로젝트 기준 경로 하나.
const EDITS_PREFIX: &str = ".edits-";
/// 이 대화가 이미 겹침 경고를 받은 파일 목록.
const WARNED_PREFIX: &str = ".overlap-";
/// 생존 흔적 — Stop 훅이 매 턴 다시 찍는다 (`verdict::collect::LIVE_MARKER_PREFIX` 와 같은 파일).
const LIVE_PREFIX: &str = ".session-live-";

/// 옆 대화를 「지금 일하는 중」 으로 볼 창. 배달 게이트의 창(6시간)보다 짧다 — 저쪽은 길수록 덜
/// 붙잡지만, 여기서는 길수록 오래전에 끝난 대화를 들먹인다.
const LIVE_WINDOW: Duration = Duration::from_secs(2 * 3600);
/// 이보다 오래된 목록 파일은 지운다 (게이트 플래그 청소와 같은 7일).
const STALE: Duration = Duration::from_secs(7 * 24 * 3600);
/// 목록 하나에 적는 파일 수의 상한 — 넘으면 더 적지 않는다(그 뒤의 겹침은 놓친다).
const MAX_LINES: usize = 4000;

/// 이 파일을 고친 살아 있는 옆 대화 하나.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Peer {
    pub conversation: String,
    /// 그 대화가 마지막으로 편집 도구를 부른 뒤 지난 분.
    pub minutes_ago: u64,
}

fn safe_id(id: &str) -> bool {
    !id.is_empty()
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
}

fn age(path: &Path, now: SystemTime) -> Option<Duration> {
    let modified = std::fs::metadata(path).ok()?.modified().ok()?;
    Some(now.duration_since(modified).unwrap_or_default())
}

fn hooks_dir(root: &Path) -> Option<PathBuf> {
    let dir = root.join(".oculpm").join("hooks");
    (!dir.is_symlink() && std::fs::create_dir_all(&dir).is_ok()).then_some(dir)
}

/// `dir/<prefix><conversation>` 에 `rel` 한 줄을 더한다. 이미 있었으면 `false`.
fn add_line(dir: &Path, prefix: &str, conversation: &str, rel: &str) -> bool {
    let path = dir.join(format!("{prefix}{conversation}"));
    if path.is_symlink() {
        return true;
    }
    let seen = std::fs::read_to_string(&path).unwrap_or_default();
    if seen.lines().any(|l| l == rel) {
        // 다시 고친다 — 「마지막 편집」 시각만 새로 한다.
        let _ = std::fs::OpenOptions::new()
            .append(true)
            .open(&path)
            .and_then(|f| f.set_modified(SystemTime::now()));
        return false;
    }
    if seen.lines().count() >= MAX_LINES {
        return true;
    }
    if let Ok(mut f) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
    {
        let _ = writeln!(f, "{rel}");
    }
    true
}

/// `rel` 을 고친, 지금 살아 있는 **다른** 대화들 — 최근에 편집한 순. 오래된 목록 파일은 지나가며 지운다.
pub fn peers_editing(dir: &Path, conversation: &str, rel: &str, now: SystemTime) -> Vec<Peer> {
    let Ok(read) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut peers = Vec::new();
    for entry in read.flatten() {
        let Ok(name) = entry.file_name().into_string() else {
            continue;
        };
        let path = entry.path();
        let Some(id) = name.strip_prefix(EDITS_PREFIX) else {
            if name.starts_with(WARNED_PREFIX) && age(&path, now).is_some_and(|a| a > STALE) {
                let _ = std::fs::remove_file(&path);
            }
            continue;
        };
        let Some(edited) = age(&path, now) else {
            continue;
        };
        if edited > STALE {
            let _ = std::fs::remove_file(&path);
            continue;
        }
        if id == conversation || !safe_id(id) || path.is_symlink() {
            continue;
        }
        // 살아 있는가 — 그 대화의 턴이 창 안에 끝났거나(생존 흔적), 창 안에 편집 도구를 불렀다(첫 턴이
        // 아직 안 끝난 대화는 생존 흔적이 없다).
        let live = age(&dir.join(format!("{LIVE_PREFIX}{id}")), now)
            .is_some_and(|a| a <= LIVE_WINDOW)
            || edited <= LIVE_WINDOW;
        if !live {
            continue;
        }
        let listed = std::fs::read_to_string(&path)
            .map(|s| s.lines().any(|l| l == rel))
            .unwrap_or(false);
        if listed {
            peers.push(Peer {
                conversation: id.to_string(),
                minutes_ago: edited.as_secs() / 60,
            });
        }
    }
    peers.sort_by(|a, b| {
        a.minutes_ago
            .cmp(&b.minutes_ago)
            .then_with(|| a.conversation.cmp(&b.conversation))
    });
    peers
}

/// 에이전트에게 들려줄 전문.
pub fn message(rel: &str, peers: &[Peer]) -> String {
    const SHOWN: usize = 3;
    let who: Vec<String> = peers
        .iter()
        .take(SHOWN)
        .map(|p| {
            let short: String = p.conversation.chars().take(8).collect();
            if p.minutes_ago == 0 {
                format!("{short}(방금)")
            } else {
                format!("{short}({}분 전)", p.minutes_ago)
            }
        })
        .collect();
    let more = if peers.len() > SHOWN {
        format!(" 외 {}개", peers.len() - SHOWN)
    } else {
        String::new()
    };
    format!(
        "oculpm 겹침 경고: {rel} 은 이 작업 폴더에서 지금 일하는 다른 대화가 고친 파일입니다 — {}{more}.\n\
         - 고치기 전에 파일을 다시 읽으세요. 네가 아는 내용이 옛것일 수 있습니다 (`git diff -- {rel}` 로 그 대화의 변경이 보입니다).\n\
         - 그 대화의 변경을 되돌리거나 덮어쓰지 마세요. 같은 줄을 고쳐야 하면 사용자에게 알리세요.\n\
         - 이 폴더에서 `git add -A` · `git reset` · `git checkout -- .` · `git stash` 는 그 대화의 일까지 쓸어 갑니다 — 네 파일만 경로로 집으세요.",
        who.join(" · ")
    )
}

/// 판단 한 자리 — PreToolUse 훅(`mcp::hook`)이 부른다. 이 대화의 편집을 적어 두고, 살아 있는 옆 대화가
/// 같은 파일을 고친 적이 있으면 (이 대화에서 그 파일로는 처음일 때) 전문을 돌려준다.
pub fn warning(root: &Path, file: &str, conversation: &str) -> Option<String> {
    let conversation = conversation.trim();
    if !root.join(".oculpm").is_dir() || !safe_id(conversation) {
        return None;
    }
    let rel = crate::oculpm::refix::project_rel(root, file)?;
    if rel.contains('\n') || rel.contains('\r') {
        return None;
    }
    let dir = hooks_dir(root)?;
    add_line(&dir, EDITS_PREFIX, conversation, &rel);
    let peers = peers_editing(&dir, conversation, &rel, SystemTime::now());
    if peers.is_empty() || !add_line(&dir, WARNED_PREFIX, conversation, &rel) {
        return None;
    }
    Some(message(&rel, &peers))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project() -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(dir.path().join(".oculpm/hooks")).unwrap();
        std::fs::create_dir_all(dir.path().join("src")).unwrap();
        dir
    }

    fn backdate(path: &Path, secs: u64) {
        let f = std::fs::OpenOptions::new().append(true).open(path).unwrap();
        f.set_modified(SystemTime::now() - Duration::from_secs(secs))
            .unwrap();
    }

    #[test]
    fn a_file_a_live_peer_edited_is_flagged_once_per_conversation() {
        let dir = project();
        let r = dir.path();
        // 혼자일 때는 조용하다 — 자기 편집은 겹침이 아니다.
        assert_eq!(warning(r, "src/a.ts", "one"), None);
        assert_eq!(warning(r, "src/a.ts", "one"), None);
        // 옆 대화가 같은 파일을 잡으면 듣는다, 한 번만.
        let msg = warning(r, "src/a.ts", "two").expect("겹침");
        assert!(
            msg.contains("src/a.ts") && msg.contains("one(방금)"),
            "{msg}"
        );
        assert!(msg.contains("git add -A"), "{msg}");
        assert_eq!(warning(r, "src/a.ts", "two"), None);
        // 다른 파일은 겹치지 않는다. 먼저 잡은 쪽도 다음 편집 때 듣는다.
        assert_eq!(warning(r, "src/b.ts", "two"), None);
        assert!(warning(r, "src/a.ts", "one").is_some());
    }

    #[test]
    fn a_peer_that_stopped_long_ago_is_not_named() {
        let dir = project();
        let r = dir.path();
        assert_eq!(warning(r, "src/a.ts", "old"), None);
        let hooks = r.join(".oculpm/hooks");
        // 편집도 생존 흔적도 창 밖이다 — 끝난 대화다.
        backdate(&hooks.join(".edits-old"), 3 * 3600);
        std::fs::write(hooks.join(".session-live-old"), "").unwrap();
        backdate(&hooks.join(".session-live-old"), 3 * 3600);
        assert_eq!(warning(r, "src/a.ts", "new"), None);
        // 편집은 오래됐어도 턴이 방금 끝났으면 아직 일하는 중이다.
        backdate(&hooks.join(".session-live-old"), 60);
        let msg = warning(r, "src/a.ts", "newer").expect("겹침");
        assert!(msg.contains("old(180분 전)"), "{msg}");
    }

    #[test]
    fn week_old_lists_are_swept_and_bad_input_is_harmless() {
        let dir = project();
        let r = dir.path();
        assert_eq!(warning(r, "src/a.ts", "gone"), None);
        let hooks = r.join(".oculpm/hooks");
        backdate(&hooks.join(".edits-gone"), 8 * 24 * 3600);
        assert_eq!(warning(r, "src/a.ts", "here"), None);
        assert!(!hooks.join(".edits-gone").exists());
        // 프로젝트 밖 · 기록 폴더 · 이상한 대화 id · 추적 안 되는 폴더는 아무것도 하지 않는다.
        assert_eq!(warning(r, "/etc/hosts", "here"), None);
        assert_eq!(warning(r, ".oculpm/planner/x.md", "here"), None);
        assert_eq!(warning(r, "src/a.ts", "../evil"), None);
        assert!(!r.join(".oculpm/evil").exists());
        let bare = tempfile::tempdir().unwrap();
        assert_eq!(warning(bare.path(), "src/a.ts", "here"), None);
    }
}
