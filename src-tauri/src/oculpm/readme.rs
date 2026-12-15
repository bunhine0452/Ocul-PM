//! `.oculpm/README.md` 자동 생성 (#a2-skills-activation — 퍼널 활성화 배선 ①).
//!
//! journal/planner 가 git 에 커밋되면 저장소를 보는 팀원·방문자가 `.oculpm/` 을
//! 처음 만난다 — 이 디렉터리의 정체를 설명하는 README 가 곧 발견 채널이다
//! ("이게 뭐지, 지워도 되나" 를 "아, 작업 기록이구나" 로). **이미 있으면 절대
//! 덮어쓰지 않는다** — 한 번 생성된 뒤에는 사용자 소유 파일이다.

use std::path::Path;

use crate::oculpm::atomic_io::write_atomic;

/// 생성 마커 — 향후 내용 개정 시 구버전 자동 생성본만 식별하기 위한 표식
/// (덮어쓰기에 쓰지는 않는다 — 존재하면 무조건 불변).
///
/// v2: `rollups/` 행 추가 (journal-scale-round `{#rollup-weekly}`). 이미 v1
/// README 를 가진 프로젝트는 그대로 둔다 — 마커는 "이 파일이 어느 판에서
/// 났는가"를 말할 뿐 재생성 신호가 아니다.
pub const README_MARKER: &str = "<!-- oculpm:readme v2 -->";

const README_BODY: &str = "\
# .oculpm — 이 폴더는 뭔가요?

이 프로젝트는 [ocul-pm](https://oculpm.com) 으로 추적됩니다 — AI 코딩 에이전트가
무엇을 했는지를 **사람이 읽는 마크다운**으로 남기는 로컬-퍼스트 작업 기록입니다.

| 경로 | 내용 |
|---|---|
| `journal/` | 작업 일지 — 버그/기능/리팩토링 단위의 회고 기록 |
| `planner/` | 살아있는 계획 문서 — 항목별 진행 글리프와 갱신 로그 |
| `rollups/` | 주간 요약 (`YYYY-Www.md`) — 일지 위에 얹은 한 층 |
| `discussion/` | 결정 전 문제 정의·옵션 비교 문서 |
| `agents/` | 에이전트 기록 규칙 템플릿 |
| `index/` · `hooks/` | 앱 관리 영역 (gitignore — 커밋되지 않음) |

모든 파일은 평범한 마크다운입니다 — 앱 없이 그대로 읽을 수 있고, 저장소와 함께
버전됩니다. 세션 타임라인·diff 대조·회고·정직성 감사는 ocul-pm 앱에서 봅니다.

*This directory is created by [ocul-pm](https://oculpm.com), a local-first work
journal for AI coding agents. Everything here is plain Markdown — readable
without the app.*
";

/// `.oculpm/.ignore` — 코드 검색이 지난 일지를 코드와 섞어 내지 않게 한다 (12-16).
///
/// 일지는 git 에 올라가고 수백 건씩 쌓인다. 숨김 폴더까지 뒤지는 검색(`rg --hidden` 을 쓰는
/// 에이전트 도구 · 편집기의 전체 검색)에 함수 이름을 넣으면 그 이름을 적은 옛 일지가 코드와
/// 나란히 나오고, 이미 지운 코드를 설명하는 일지가 지금의 구조로 읽힌다. `.ignore` 는 ripgrep
/// 계열(rg · fd · ag · VS Code 검색)이 읽는 파일이고, **경로를 직접 주면**
/// (`rg … .oculpm/journal`) 그대로 찾는다 — 도구가 없을 때 일지를 grep 하라는 규칙(§0)과
/// 부딪히지 않는다. 계획(`planner/`)은 지금의 사실이라 빼지 않는다.
///
/// 사용자 설정이 아니라 `.oculpm/` 안의 파일 하나다. 한 번 만든 뒤에는 사용자 소유 — 내용을
/// 비우거나 고치면 그대로 둔다 (끄는 법이 곧 「비워 두기」).
const SEARCH_IGNORE_BODY: &str = "\
# Ocul keeps past work journals out of code search (ripgrep, fd, editor search).
# 지난 작업 일지가 코드 검색에 섞이지 않게 한다 - 일지는 기록이고, 지금의 구조는 코드에 있다.
# Search them on purpose with the journal_search tool, or by path: rg <words> .oculpm/journal
# Empty this file to turn it off; Ocul never rewrites it once it exists.
journal/
";

/// `.oculpm/.ignore` 가 없으면 만든다. 있으면 불변, 실패는 삼킨다 (README 와 같은 약속).
fn ensure_search_ignore(dir: &Path) {
    let path = dir.join(".ignore");
    if path.exists() {
        return;
    }
    let _ = write_atomic(&path, SEARCH_IGNORE_BODY.as_bytes());
}

/// `.oculpm/README.md` 가 없으면 만든다. 있으면 무조건 불변 (내용 비교조차
/// 하지 않는다). 실패는 삼킨다 — README 는 최선 노력이지 기록 경로의 일부가
/// 아니며, 호출측(init/journal_write)의 본 작업을 막으면 안 된다.
///
/// 같은 자리(앱의 프로젝트 초기화 · `project_init` · `journal_write`)에서 `.oculpm/.ignore` 도
/// 챙긴다 — 이미 추적 중인 프로젝트에도 다음 기록 때 생긴다.
pub fn ensure_oculpm_readme(root: &Path) {
    let dir = root.join(".oculpm");
    if !dir.is_dir() {
        return;
    }
    ensure_search_ignore(&dir);
    let path = dir.join("README.md");
    if path.exists() {
        return;
    }
    let content = format!("{README_BODY}\n{README_MARKER}\n");
    let _ = write_atomic(&path, content.as_bytes());
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn creates_readme_once_and_never_overwrites() {
        let dir = tempdir().unwrap();
        let root = dir.path();

        // .oculpm 이 없으면 아무것도 하지 않는다 (비추적 가드와 같은 정신).
        ensure_oculpm_readme(root);
        assert!(!root.join(".oculpm/README.md").exists());

        std::fs::create_dir_all(root.join(".oculpm")).unwrap();
        ensure_oculpm_readme(root);
        let text = std::fs::read_to_string(root.join(".oculpm/README.md")).unwrap();
        assert!(text.contains("oculpm.com"), "{text}");
        assert!(text.trim_end().ends_with(README_MARKER));

        // 사용자가 고친 내용은 절대 되돌리지 않는다.
        std::fs::write(root.join(".oculpm/README.md"), "사용자 수정본").unwrap();
        ensure_oculpm_readme(root);
        assert_eq!(
            std::fs::read_to_string(root.join(".oculpm/README.md")).unwrap(),
            "사용자 수정본"
        );
    }

    #[test]
    fn search_ignore_hides_journals_only_and_is_never_rewritten() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        ensure_oculpm_readme(root);
        assert!(
            !root.join(".oculpm/.ignore").exists(),
            "비추적 폴더에 만들지 않는다"
        );

        std::fs::create_dir_all(root.join(".oculpm")).unwrap();
        // README 가 이미 있는 (= 이미 추적 중인) 프로젝트에도 생긴다.
        std::fs::write(root.join(".oculpm/README.md"), "기존").unwrap();
        ensure_oculpm_readme(root);
        let text = std::fs::read_to_string(root.join(".oculpm/.ignore")).unwrap();
        let rules: Vec<&str> = text
            .lines()
            .filter(|l| !l.starts_with('#') && !l.trim().is_empty())
            .collect();
        // 계획은 지금의 사실이다 — 일지만 뺀다.
        assert_eq!(rules, ["journal/"]);

        // 비워 두면 꺼진 것이다 — 다시 채우지 않는다.
        std::fs::write(root.join(".oculpm/.ignore"), "").unwrap();
        ensure_oculpm_readme(root);
        assert_eq!(
            std::fs::read_to_string(root.join(".oculpm/.ignore")).unwrap(),
            ""
        );
    }
}
