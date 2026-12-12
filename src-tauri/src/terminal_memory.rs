//! 다시 켠 뒤 끊긴 세션 이어가기 (12-12, 계획 `dev-bench-20261212` #restart-resume).
//!
//! 업데이트 재시작은 창 스냅숏으로 잇는다(`TermResume` · `term_take_resume`). 그 밖의 끝 — ⌘Q · 마지막 창 닫기 ·
//! 앱이 죽음 — 뒤에는 Claude 가 어디서 일하고 있었는지 아무도 몰랐다. 그래서 세션의 프로그램 상태가 바뀔 때마다
//! Claude 가 일하던(working · blocked) 세션의 자리(프로젝트 · 레인)를 앱 데이터 폴더의 작은 파일에 적어 둔다
//! ([`FILE`]). 다시 켠 앱은 기동 때 그 파일을 읽어 들고 있다가, 그 프로젝트의 터미널 화면이 물으면 한 줄로 보이고,
//! 사람이 「모두 이어가기」 를 누르면 폴더마다 `claude --continue` 를 연다(웹뷰의 `CutOffLine.tsx`). 앱은 혼자 열지 않는다.
//!
//! - 하루 넘은 기억은 버린다(읽을 때). 자리가 그대로여도 [`REFRESH`] 마다 시각을 새로 적는다.
//! - 폴더(프로젝트 · 레인)마다 하나 — `claude --continue` 는 그 폴더의 가장 최근 대화를 연다.
//! - 앱이 끝나는 길(`close_all`)부터는 쓰지 않는다 — 세션을 거두는 동안의 사건이 기억을 비우지 않게.
//! - 창 · 세션 닫기는 기억을 건드리지 않는다 — 다음 상태 사건에 지금 표로 다시 적힌다. 마지막 창을 닫으면 앱이 끝나는
//!   OS(Windows · Linux)에서 그 닫기가 기억을 지웠다면 「평소대로 끄기」 뒤에 이을 것이 없었다. 맞바꾼 것: 사람이 닫은
//!   세션도 다른 세션의 상태가 바뀌기 전에 앱이 끝나면 다음 기동의 한 줄에 든다(× 로 지운다).
//! - 업데이트 경로가 맡은 자리는 여기서 뺀다(`set_pending_resume`) — 두 길이 한 폴더에 claude 를 둘 띄우지 않게.
//! - 지난 실행에서 들고 온 것(아직 잇지도 지우지도 않은 것)은 이번 실행이 쓸 때도 남긴다 — 다시 켠 앱이 또 죽어도
//!   잃지 않게.

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use super::{TermResume, TermSessions};

/// 기억 파일 — 앱 데이터 폴더 아래(패키징된 앱의 CWD 는 `/` 다).
pub const FILE: &str = "terminal-resume.json";
/// 이보다 오래된 기억은 버린다(초).
const MAX_AGE_SECS: i64 = 24 * 60 * 60;
/// 자리가 그대로여도 이만큼 지나면 다시 적는다 — 하루 넘게 일하는 세션의 기억이 읽을 때 버려지지 않게.
const REFRESH: Duration = Duration::from_secs(10 * 60);

/// 기억 한 줄 — 그 자리에서 Claude 가 일하던 것을 마지막으로 본 때.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Remembered {
    project_id: u32,
    /// 「여럿에서」 레인의 폴더(`term_open` 의 `cwd` 그대로). 프로젝트 루트면 없다.
    #[serde(default)]
    lane: Option<String>,
    /// RFC 3339.
    at: String,
}

impl Remembered {
    fn key(&self) -> Key {
        (self.project_id, self.lane.clone())
    }
}

/// 파일의 모양 — `{"sessions":[{"project_id":3,"lane":null,"at":"…"}]}`.
#[derive(Debug, Default, Serialize, Deserialize)]
struct Stored {
    #[serde(default)]
    sessions: Vec<Remembered>,
}

/// 자리 — 프로젝트와 레인.
type Key = (u32, Option<String>);

#[derive(Default)]
pub(super) struct Memory {
    file: Option<PathBuf>,
    /// 지난 실행에서 들고 온 것 — 아직 잇지도 지우지도 않았다.
    carried: Vec<Remembered>,
    /// 이번 실행에서 Claude 가 일하는 자리(마지막으로 적은 것).
    live: Vec<Remembered>,
    /// 마지막으로 적은 이번 실행의 자리와 그때.
    written: Option<(Vec<Key>, Instant)>,
    /// 앱이 끝나는 중 — 더 쓰지 않는다.
    frozen: bool,
}

impl Memory {
    /// 기억 파일을 정하고 지난 실행의 것을 읽어 든다 — 하루 넘은 것 · 겹친 자리 · 못 읽는 줄은 버린다.
    fn open(&mut self, file: PathBuf, now: i64) {
        self.carried = load(&file, now);
        self.file = Some(file);
    }

    /// 이번 실행의 일하는 자리 — 바뀌었거나 [`REFRESH`] 가 지났으면 적는다.
    fn record(&mut self, mut keys: Vec<Key>, at: &str) {
        if self.frozen || self.file.is_none() {
            return;
        }
        keys.sort();
        keys.dedup();
        let same = self
            .written
            .as_ref()
            .is_some_and(|(k, when)| *k == keys && when.elapsed() < REFRESH);
        if same {
            return;
        }
        self.live = keys
            .iter()
            .map(|(project_id, lane)| Remembered {
                project_id: *project_id,
                lane: lane.clone(),
                at: at.to_string(),
            })
            .collect();
        self.write();
        self.written = Some((keys, Instant::now()));
    }

    /// 그 프로젝트의 들고 온 자리 — `take` 면 기억에서 뺀다.
    fn carried_for(&mut self, project_id: u32, take: bool) -> Vec<TermResume> {
        let found: Vec<TermResume> = self
            .carried
            .iter()
            .filter(|r| r.project_id == project_id)
            .map(|r| TermResume {
                project_id: r.project_id,
                lane: r.lane.clone(),
            })
            .collect();
        if take && !found.is_empty() {
            self.carried.retain(|r| r.project_id != project_id);
            self.write();
        }
        found
    }

    /// 업데이트 경로가 맡은 자리를 뺀다.
    fn drop_keys(&mut self, keys: &[Key]) {
        let before = self.carried.len();
        self.carried.retain(|r| !keys.contains(&r.key()));
        if self.carried.len() != before {
            self.write();
        }
    }

    /// 이번 실행의 자리 ∪ 들고 온 자리를 파일에 — 쓸 것이 없고 파일도 없으면 만들지 않는다. 실패는 로그만.
    fn write(&self) {
        let Some(file) = self.file.as_deref() else {
            return;
        };
        if self.frozen {
            return;
        }
        let mut sessions = self.live.clone();
        for r in &self.carried {
            if !sessions.iter().any(|s| s.key() == r.key()) {
                sessions.push(r.clone());
            }
        }
        if sessions.is_empty() && !file.exists() {
            return;
        }
        let Ok(json) = serde_json::to_vec_pretty(&Stored { sessions }) else {
            return;
        };
        if let Err(e) = crate::oculpm::atomic_io::write_atomic(file, &json) {
            tracing::warn!(target: "terminal", error = %e, "끊긴 세션 기억을 쓰지 못했다");
        }
    }
}

/// 파일을 읽는다 — 없거나 못 읽으면 빈 목록. `now` 는 유닉스 초.
fn load(file: &Path, now: i64) -> Vec<Remembered> {
    let Ok(raw) = std::fs::read(file) else {
        return Vec::new();
    };
    let Ok(stored) = serde_json::from_slice::<Stored>(&raw) else {
        return Vec::new();
    };
    let mut out: Vec<Remembered> = Vec::new();
    for r in stored.sessions {
        let Some(at) = crate::clock::parse_rfc3339(&r.at) else {
            continue;
        };
        if now - at.as_second() > MAX_AGE_SECS || out.iter().any(|o| o.key() == r.key()) {
            continue;
        }
        out.push(r);
    }
    out
}

impl TermSessions {
    /// 기동 때 한 번 — 기억 파일을 앱 데이터 폴더에 두고 지난 실행의 것을 읽어 든다.
    pub fn remember_in(&self, app_data: &Path) {
        if let Ok(mut m) = self.memory.lock() {
            m.open(app_data.join(FILE), crate::clock::now().as_second());
        }
    }

    /// 세션의 프로그램 상태가 바뀌었다 — Claude 가 일하는(working · blocked) 자리를 적는다. 「도는 중」 이 아닌 칸(셸이
    /// 다시 앞 — claude 가 `state=clear` 없이 죽었다)의 낡은 상태는 세지 않는다.
    pub fn remember(&self) {
        let rows: Vec<super::Row> = self
            .rows(None)
            .into_iter()
            .filter(|r| {
                r.info
                    .status
                    .as_ref()
                    .is_some_and(|s| matches!(s.state.as_str(), "working" | "blocked"))
            })
            .collect();
        let parents = if rows.is_empty() {
            None
        } else {
            self.parents(&rows)
        };
        let keys: Vec<Key> = rows
            .into_iter()
            .filter(|r| r.runs_claude(parents.as_deref()))
            .map(|r| (r.info.project_id, r.lane))
            .collect();
        let at = crate::clock::rfc3339(crate::clock::now());
        if let Ok(mut m) = self.memory.lock() {
            m.record(keys, &at);
        }
    }

    /// 지난 실행에서 그 프로젝트의 Claude 가 일하다 끊긴 자리 — `take` 면 가져가고 기억에서 지운다(이어가기 · 지우기).
    pub fn cut_off(&self, project_id: u32, take: bool) -> Vec<TermResume> {
        self.memory
            .lock()
            .map(|mut m| m.carried_for(project_id, take))
            .unwrap_or_default()
    }

    /// 업데이트 재시작이 이을 자리 — 끊긴 세션 기억에서 뺀다(같은 폴더에 claude 를 둘 띄우지 않게).
    pub(super) fn forget_cut_off(&self, resume: &[TermResume]) {
        let keys: Vec<Key> = resume
            .iter()
            .map(|r| (r.project_id, r.lane.clone()))
            .collect();
        if let Ok(mut m) = self.memory.lock() {
            m.drop_keys(&keys);
        }
    }

    /// 앱이 끝난다 — 세션을 거두는 동안의 사건이 기억을 다시 쓰지 않게 닫는다.
    pub(super) fn freeze_memory(&self) {
        if let Ok(mut m) = self.memory.lock() {
            m.frozen = true;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: i64 = 24 * 60 * 60;
    /// 2026-12-12T00:00:00Z.
    const NOW: i64 = 1_765_497_600;

    fn at(secs: i64) -> String {
        crate::clock::rfc3339(jiff::Timestamp::from_second(secs).unwrap())
    }

    fn row(project_id: u32, lane: Option<&str>, secs: i64) -> Remembered {
        Remembered {
            project_id,
            lane: lane.map(str::to_string),
            at: at(secs),
        }
    }

    fn write_stored(file: &Path, sessions: Vec<Remembered>) {
        std::fs::write(file, serde_json::to_vec(&Stored { sessions }).unwrap()).unwrap();
    }

    fn stored(file: &Path) -> Vec<Remembered> {
        serde_json::from_slice::<Stored>(&std::fs::read(file).unwrap())
            .unwrap()
            .sessions
    }

    fn keys_of(file: &Path) -> Vec<Key> {
        stored(file).iter().map(Remembered::key).collect()
    }

    fn opened(file: &Path) -> Memory {
        let mut m = Memory::default();
        m.open(file.to_path_buf(), NOW);
        m
    }

    /// 읽을 때 하루 넘은 것 · 같은 자리의 둘째 · 못 읽는 시각을 버린다. 파일이 없거나 깨졌으면 빈 기억이다.
    #[test]
    fn loading_drops_old_duplicate_and_unreadable_rows() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join(FILE);
        assert!(opened(&file).carried.is_empty(), "파일이 없으면 빈 기억");
        let mut bad = row(4, None, NOW);
        bad.at = "어제".into();
        write_stored(
            &file,
            vec![
                row(3, None, NOW - 60),
                row(3, None, NOW - 30),
                row(3, Some("/lanes/1213-1"), NOW - DAY + 60),
                row(5, None, NOW - DAY - 60),
                bad,
            ],
        );
        let m = opened(&file);
        assert_eq!(
            m.carried,
            vec![
                row(3, None, NOW - 60),
                row(3, Some("/lanes/1213-1"), NOW - DAY + 60)
            ]
        );
        std::fs::write(&file, b"{not json").unwrap();
        assert!(opened(&file).carried.is_empty(), "깨진 파일은 빈 기억");
    }

    /// 이번 실행의 일하는 자리를 적되 지난 실행의 것을 남긴다 — 다시 켠 앱이 또 죽어도 잃지 않게. 같은 자리면
    /// [`REFRESH`] 안에서는 다시 쓰지 않는다. 앱이 끝나는 중이면 쓰지 않는다.
    #[test]
    fn recording_keeps_what_was_carried_and_skips_repeats_and_stops_when_frozen() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join(FILE);
        write_stored(&file, vec![row(3, None, NOW - 60)]);
        let mut m = opened(&file);
        m.record(vec![(7, None), (7, None), (8, Some("/l".into()))], &at(NOW));
        let want: Vec<Key> = vec![(7, None), (8, Some("/l".into())), (3, None)];
        assert_eq!(keys_of(&file), want);
        // 같은 자리 — 다시 쓰지 않는다(지워 둔 파일이 그대로 없다).
        std::fs::remove_file(&file).unwrap();
        m.record(vec![(8, Some("/l".into())), (7, None)], &at(NOW + 5));
        assert!(!file.exists());
        // 자리가 바뀌면 쓴다 — 일하던 7 이 손을 놓았다.
        m.record(vec![(8, Some("/l".into()))], &at(NOW + 9));
        let want: Vec<Key> = vec![(8, Some("/l".into())), (3, None)];
        assert_eq!(keys_of(&file), want);
        m.frozen = true;
        m.record(vec![], &at(NOW + 20));
        assert_eq!(stored(&file).len(), 2, "끝나는 중에는 쓰지 않는다");
    }

    /// 들고 온 자리는 그 프로젝트의 것만 보이고, 가져가면(이어가기 · 지우기) 기억에서도 빠진다. 보기만 하면 남는다.
    #[test]
    fn carried_rows_are_shown_per_project_and_taking_them_forgets_them() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join(FILE);
        write_stored(
            &file,
            vec![
                row(3, None, NOW - 60),
                row(3, Some("/l2"), NOW - 60),
                row(4, None, NOW - 60),
            ],
        );
        let mut m = opened(&file);
        assert_eq!(m.carried_for(3, false).len(), 2);
        assert_eq!(m.carried_for(3, false).len(), 2, "보기만 하면 남는다");
        let taken = m.carried_for(3, true);
        assert_eq!(
            taken,
            vec![
                TermResume {
                    project_id: 3,
                    lane: None
                },
                TermResume {
                    project_id: 3,
                    lane: Some("/l2".into())
                },
            ]
        );
        assert!(m.carried_for(3, false).is_empty());
        let want: Vec<Key> = vec![(4, None)];
        assert_eq!(keys_of(&file), want);
    }

    /// 업데이트 경로가 맡은 자리는 빠진다 — 같은 폴더에 claude 가 둘 뜨지 않게.
    #[test]
    fn the_update_path_takes_its_rows_out() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join(FILE);
        write_stored(&file, vec![row(3, None, NOW - 60), row(4, None, NOW - 60)]);
        let sessions = TermSessions::default();
        if let Ok(mut m) = sessions.memory.lock() {
            m.open(file.clone(), NOW);
        }
        sessions.set_pending_resume(
            "main",
            vec![TermResume {
                project_id: 3,
                lane: None,
            }],
        );
        assert!(sessions.cut_off(3, false).is_empty());
        assert_eq!(sessions.cut_off(4, false).len(), 1);
        let want: Vec<Key> = vec![(4, None)];
        assert_eq!(keys_of(&file), want);
    }

    /// 세션이 없는 표에서 적으면 이번 실행의 자리는 비고 들고 온 자리만 남는다. 앱이 끝나면(`close_all`) 더 쓰지 않는다.
    #[test]
    fn remembering_an_empty_table_keeps_the_carried_rows_and_close_all_freezes() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join(FILE);
        write_stored(
            &file,
            vec![row(3, None, crate::clock::now().as_second() - 60)],
        );
        let sessions = TermSessions::default();
        sessions.remember_in(dir.path());
        sessions.remember();
        assert_eq!(stored(&file).len(), 1);
        sessions.close_all();
        let _ = sessions.cut_off(3, true);
        assert_eq!(stored(&file).len(), 1, "끝난 뒤에는 쓰지 않는다");
    }
}
