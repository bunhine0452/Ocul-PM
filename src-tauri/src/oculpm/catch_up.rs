//! 새 앱의 변경이 아직 안 간 프로젝트를 한 번에 맞춘다 (사용자 요청 2026-12-23).
//!
//! 규칙(`_template.md` → AGENTS.md)과 플러그인은 **프로젝트마다** 따로 산다. 앱을 올려도 그것들은 그대로라, 규칙을
//! 33KB 에서 8KB 로 덜어낸 판이 나가도 옛 프로젝트의 에이전트는 옛 규칙을 읽었다 — 재 보니 열 곳 가운데 아홉이
//! 뒤처져 있었다(v14 ~ v23). 올리는 단추는 프로젝트를 하나씩 열어 설정까지 가야 있었다.
//!
//! 여기서는 프로젝트 하나의 일만 한다 — 규칙이 뒤처졌는가, 우리가 흘린 임시 파일이 있는가. 여러 곳을 모아 세고
//! 맞추는 것은 `commands/catch_up.rs` 다. 사람이 고친 규칙은 덮지 않고 그렇다고만 말한다.

use std::path::Path;
use std::sync::OnceLock;
use std::time::{Duration, SystemTime};

use regex::Regex;

use super::agents::{self, MasterUpgrade};

/// 방금 쓰는 중인 것을 지우지 않게 — 원자적 쓰기의 임시 파일은 몇 밀리초를 산다.
const STRAY_AGE: Duration = Duration::from_secs(60 * 60);

/// 앱보다 낮은 규칙.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, specta::Type)]
pub struct RulesLag {
    pub from_version: u32,
    pub to_version: u32,
    /// 우리가 배포한 원본이 아니다 — 사람이 고쳤으니 한꺼번에 맞출 때는 두고, 그 프로젝트의 설정에서 하나씩 올린다.
    pub edited: bool,
}

/// 이 프로젝트의 규칙이 앱보다 낮은가. 같거나 높으면(다른 기기의 더 새 앱이 썼다) `None`.
pub fn rules_lag(root: &Path) -> Option<RulesLag> {
    let MasterUpgrade {
        from_version,
        to_version,
    } = agents::master_upgrade_available(root)?;
    let master = std::fs::read_to_string(agents::master_path(root)).ok()?;
    Some(RulesLag {
        from_version,
        to_version,
        edited: !agents::is_shipped_master(&master),
    })
}

/// `.oculpm/` 바로 아래에 남은 잠금 임시 파일(`.lock.<uuid>.tmp`)을 걷고 그 수를 돌려준다. 쓰다가 앱이 꺼지면
/// 남는다 — 실측 2026-12-23: 세 프로젝트에 520개씩. 이름이 우리 것과 꼭 맞고 [`STRAY_AGE`] 보다 오래된 보통 파일만.
pub fn sweep_strays(root: &Path, now: SystemTime) -> u32 {
    let Ok(entries) = std::fs::read_dir(root.join(".oculpm")) else {
        return 0;
    };
    let mut n = 0;
    for entry in entries.flatten() {
        let name = entry.file_name();
        if !name.to_str().is_some_and(|s| stray_name().is_match(s)) {
            continue;
        }
        let old = entry
            .metadata()
            .ok()
            .filter(|m| m.is_file())
            .and_then(|m| m.modified().ok())
            .and_then(|t| now.duration_since(t).ok())
            .is_some_and(|age| age > STRAY_AGE);
        if old && std::fs::remove_file(entry.path()).is_ok() {
            n += 1;
        }
    }
    n
}

fn stray_name() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"^\.lock\.[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.tmp$")
            .expect("고정 정규식")
    })
}

#[cfg(test)]
#[path = "catch_up_tests.rs"]
mod tests;
