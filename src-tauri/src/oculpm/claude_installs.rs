//! 셸의 PATH 에 `claude` 가 몇 벌 깔려 있고 각각 무슨 판인가 — 터미널이 claude 를 띄울 때 「두 곳에 깔려 있고
//! 판이 달라요」 를 말하는 재료 (2026-12-22, 사용자 요청).
//!
//! 겪은 일: `~/.local/bin/claude`(2.1.330)와 fnm 의 npm 전역(2.1.355)이 함께 있었고, `claude update` 는 한쪽만
//! 올렸다 — 올린 줄 알았는데 터미널은 옛 판을 띄웠고, 새 모델은 「이 판에서는 못 쓴다」 로 막혀 있었다.
//!
//! 자식 프로세스도 네트워크도 없다(`claude --version` 을 돌리지 않는다) — PATH 의 칸마다 실행 파일이 있는가를
//! 보고, 링크를 따라간 자리의 `package.json`(npm 판) 이나 파일 · 폴더 이름(네이티브판 · Homebrew)에서 판을 읽는다.
//! 그래서 「최신 판이 나왔다」 는 모른다. 아는 것은 「이 기기에 여럿이고 서로 다르다」 뿐이다.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use specta::Type;

use super::agent_link::CLAUDE_NAMES;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct ClaudeInstall {
    /// PATH 에서 보이는 자리(홈은 `~`) — 사람이 `which -a claude` 로 보는 그 경로.
    pub path: String,
    /// 읽어 낸 판. 못 읽었으면 `None` — 화면은 모르는 판을 「다르다」 로 세지 않는다.
    pub version: Option<String>,
}

/// 웹뷰가 터미널 출력에서 집어 건네는 글이라 길이와 칸 수를 묶는다.
const MAX_PATH_LEN: usize = 32 * 1024;
const MAX_DIRS: usize = 256;
const MAX_PACKAGE_JSON: u64 = 1024 * 1024;
const PACKAGE: &str = "@anthropic-ai/claude-code";

/// PATH 순서대로의 설치본 — 첫 것이 셸이 띄우는 것이다. 같은 파일로 이어지는 칸(fnm 의 셸별 링크 폴더 등)은 한 번만.
pub fn installs_in(path_env: &str, home: Option<&Path>) -> Vec<ClaudeInstall> {
    if path_env.len() > MAX_PATH_LEN {
        return Vec::new();
    }
    let mut seen: Vec<PathBuf> = Vec::new();
    let mut out = Vec::new();
    for dir in std::env::split_paths(path_env).take(MAX_DIRS) {
        if !dir.is_absolute() {
            continue;
        }
        let found = CLAUDE_NAMES
            .iter()
            .map(|name| dir.join(name))
            .find(|p| p.is_file());
        let Some(found) = found else { continue };
        let Ok(real) = std::fs::canonicalize(&found) else {
            continue;
        };
        if seen.contains(&real) {
            continue;
        }
        out.push(ClaudeInstall {
            path: shown(&found, home),
            version: version_of(&dir, &real),
        });
        seen.push(real);
    }
    out
}

fn shown(path: &Path, home: Option<&Path>) -> String {
    match home.and_then(|h| path.strip_prefix(h).ok()) {
        Some(rest) => format!("~/{}", rest.display()),
        None => path.display().to_string(),
    }
}

/// npm 판은 링크 끝의 위쪽 `package.json`, Windows 의 npm 판(`claude.cmd` — 링크가 아니다)은 그 칸의
/// `node_modules`, 네이티브판(`…/versions/2.1.138`)과 Homebrew(`…/Caskroom/claude-code/2.1.138/claude`)는 이름.
/// `package.json` 이 먼저다 — asdf 는 Node 의 판(`…/nodejs/22.1.0/…`)이 경로에 있어 이름부터 보면 그것을 읽는다.
fn version_of(dir: &Path, real: &Path) -> Option<String> {
    real.ancestors()
        .skip(1)
        .take(4)
        .find_map(package_version)
        .or_else(|| package_version(&dir.join("node_modules").join(PACKAGE)))
        .or_else(|| {
            real.ancestors()
                .take(2)
                .filter_map(|p| p.file_name()?.to_str())
                .find(|name| is_version(name))
                .map(str::to_string)
        })
}

fn package_version(dir: &Path) -> Option<String> {
    let file = dir.join("package.json");
    if std::fs::metadata(&file).ok()?.len() > MAX_PACKAGE_JSON {
        return None;
    }
    let json: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(file).ok()?).ok()?;
    if json.get("name")?.as_str()? != PACKAGE {
        return None;
    }
    let version = json.get("version")?.as_str()?;
    is_version(version).then(|| version.to_string())
}

/// 판처럼 생겼는가 — 숫자로 시작하고 점이 있고 짧다(`2.1.355` · `2.2.0-beta.1`). 화면에 그대로 나가는 글이라 글자도 묶는다.
fn is_version(s: &str) -> bool {
    s.len() <= 32
        && s.starts_with(|c: char| c.is_ascii_digit())
        && s.contains('.')
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '+'))
}

#[cfg(test)]
#[path = "claude_installs_tests.rs"]
mod tests;
