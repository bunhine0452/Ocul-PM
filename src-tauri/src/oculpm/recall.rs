//! 고치기 직전에 건네는 기억 — 이 파일에 관해 앞서 정한 것과 안 된 것
//! (플랜 `read-the-trail-20261222` {#push-memory}).
//!
//! 일지를 먼저 검색하라는 규칙은 30일 동안 한 번도 지켜지지 않았고, 고치기 직전 훅은 같은 기간 52번 닿았다
//! (12-22 실측). 그래서 찾아보라고 하지 않고, 그 파일을 처음 고치는 순간에 건넨다. 코드가 말해 주지 않는 두
//! 가지뿐이다 — 왜 이렇게 했는가(`## 왜` · `## 결정`)와 무엇이 안 됐는가(`## 안 된 것`).
//!
//! 덜 말하는 쪽으로 틀린다: 뒤집힌 일지([`superseded_by`])와 파일을 [`FOCUSED`] 보다 많이 건드린 일지(그 이유는 이
//! 파일의 이유가 아니다)는 건네지 않는다.

use std::path::Path;

use crate::oculpm::frontmatter::parse_frontmatter_and_body;
use crate::oculpm::refix::{markdown_files, title_of};
use crate::oculpm::supersede::superseded_by;

/// 이보다 오래된 이유는 건네지 않는다.
const DAYS: i64 = 60;
/// 파일을 이보다 많이 건드린 일지의 이유는 이 파일의 것이 아니다.
const FOCUSED: usize = 12;
const SHOWN: usize = 2;
/// 칸 하나에서 옮기는 글자 수.
const MAX_CHARS: usize = 220;

/// 옮길 칸 — 앞의 것이 먼저다. (제목의 머리, 에이전트에게 부르는 이름)
///
/// 앞의 이름이 지금 규격(24판)의 것이고, 뒤의 것들은 그 전 일지가 쓰던 이름이다. 옛 규격은 이유를 「발생 원인」 ·
/// 「동기」 에 적게 했다 — 새 이름만 보면 쌓인 일지가 전부 입을 다문다(12-22 이 저장소 252건으로 확인).
const SECTIONS: [(&[&str], &str); 2] = [
    (
        &[
            "안 된 것",
            "막힌 길",
            "막다른 길",
            "함정",
            "하지 않은 것",
            "보류한 것",
            "what didn't work",
            "dead end",
            "pitfall",
        ],
        "안 된 것",
    ),
    (
        &[
            "왜",
            "결정",
            "동기",
            "발생 원인",
            "원인",
            "why",
            "decision",
            "motivation",
            "root cause",
        ],
        "왜",
    ),
];

/// 이 파일에 관해 건넬 글. 없으면 `None`.
pub fn text(root: &Path, rel: &str, today: crate::clock::civil::Date) -> Option<String> {
    let journal = root.join(".oculpm").join("journal");
    let mut days: Vec<String> = std::fs::read_dir(&journal)
        .ok()?
        .flatten()
        .map(|d| d.file_name().to_string_lossy().to_string())
        .filter(|name| {
            crate::clock::parse_ymd(name)
                .is_some_and(|d| (0..DAYS).contains(&crate::clock::days_between(today, d)))
        })
        .collect();
    days.sort_unstable_by(|a, b| b.cmp(a));
    let mut out = Vec::new();
    for day in days {
        let mut files = markdown_files(&journal.join(&day));
        // 파일 이름이 `HHMM_…` 라 이름 역순이 곧 새것부터다 (폴더는 종류라 이름만 본다).
        files.sort_unstable_by(|a, b| b.file_name().cmp(&a.file_name()));
        for md in files {
            let Some(found) = std::fs::read_to_string(&md)
                .ok()
                .and_then(|text| from_journal(&text, rel))
            else {
                continue;
            };
            let (title, notes) = found;
            let path = md
                .strip_prefix(&journal)
                .map(|p| p.to_string_lossy().replace('\\', "/"))
                .unwrap_or_default();
            out.push(format!(
                "- {}-{} {title} (.oculpm/journal/{path})\n{notes}",
                &day[4..6],
                &day[6..8]
            ));
            if out.len() == SHOWN {
                return Some(message(rel, &out));
            }
        }
    }
    (!out.is_empty()).then(|| message(rel, &out))
}

fn message(rel: &str, items: &[String]) -> String {
    format!(
        "oculpm 앞선 기록: {rel} 에 관해 앞서 적어 둔 이유와 안 된 것입니다. 지금 코드와 다르면 코드가 맞습니다.\n{}",
        items.join("\n")
    )
}

/// 이 일지가 이 파일에 관해 할 말 — (제목, 들여쓴 줄들).
fn from_journal(text: &str, rel: &str) -> Option<(String, String)> {
    // frontmatter 를 푸는 것보다 훨씬 싸다 — 대부분의 일지는 여기서 끝난다.
    if !text.contains(rel) {
        return None;
    }
    let (fm, body) = parse_frontmatter_and_body(text);
    let fm = fm.parsed?;
    let about = fm.files_touched.len() <= FOCUSED && fm.files_touched.iter().any(|f| f.path == rel);
    if !about || superseded_by(&fm.related).is_some() {
        return None;
    }
    let notes: Vec<String> = SECTIONS
        .iter()
        .filter_map(|(heads, name)| Some(format!("  - {name}: {}", section(&body, heads)?)))
        .collect();
    (!notes.is_empty()).then(|| {
        (
            title_of(&body).unwrap_or_else(|| fm.slug.clone()),
            notes.join("\n"),
        )
    })
}

/// 머리가 `heads` 중 하나로 시작하는 첫 칸의 글 — 한 줄로 잇고 [`MAX_CHARS`] 에서 자른다.
fn section(body: &str, heads: &[&str]) -> Option<String> {
    let mut inside = false;
    let mut words = String::new();
    for line in body.lines() {
        if let Some(head) = line.strip_prefix("## ") {
            if inside {
                break;
            }
            let head = head.trim().to_lowercase();
            inside = heads.iter().any(|h| head.starts_with(h));
            continue;
        }
        let line = line.trim().trim_start_matches("- ").trim();
        if inside && !line.is_empty() {
            if !words.is_empty() {
                words.push(' ');
            }
            words.push_str(line);
        }
    }
    if words.is_empty() {
        return None;
    }
    let cut: String = words.chars().take(MAX_CHARS).collect();
    Some(if cut.len() < words.len() {
        format!("{}…", cut.trim_end())
    } else {
        cut
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn journal(root: &Path, day: &str, name: &str, files: usize, related: &str, body: &str) {
        let dir = root.join(".oculpm/journal").join(day).join("Refactors");
        std::fs::create_dir_all(&dir).unwrap();
        let touched: String = (0..files)
            .map(|i| match i {
                0 => "  - { path: \"src/a.ts\", op: update }\n".to_string(),
                _ => format!("  - {{ path: \"src/other{i}.ts\", op: update }}\n"),
            })
            .collect();
        let md = format!(
            "---\nschema_version: 1\ntype: refactor\nslug: \"{name}\"\nstatus: done\n\
             created_at: \"2026-12-20T10:00:00+09:00\"\nsession_id: \"20261220-001\"\n\
             agent:\n  id: \"claude-code\"\nlanguage: \"ko\"\nverified_by_user: false\n\
             files_touched:\n{touched}related: {related}\n---\n[x] {name}\n\n{body}"
        );
        std::fs::write(dir.join(format!("{name}.md")), md).unwrap();
    }

    fn today() -> crate::clock::civil::Date {
        crate::clock::parse_ymd("20261222").unwrap()
    }

    /// 안 된 것이 먼저, 이유가 다음. 새 일지부터 둘까지.
    #[test]
    fn what_failed_and_why_are_handed_over() {
        let dir = tempfile::tempdir().unwrap();
        let why = "## 왜\n\n- 캐시가 두 벌이라 어긋났다\n\n## 안 된 것\n- 잠금을 늘려 봤지만 멈췄다\n\n## 검증\n- x\n";
        journal(dir.path(), "20261220", "1000_new", 2, "[]", why);
        journal(
            dir.path(),
            "20261218",
            "1000_mid",
            1,
            "[]",
            "## 결정\n한 벌로 둔다\n",
        );
        journal(dir.path(), "20261217", "1000_old", 1, "[]", why);
        let got = text(dir.path(), "src/a.ts", today()).unwrap();
        assert!(got.contains("- 12-20 1000_new (.oculpm/journal/20261220/Refactors/1000_new.md)\n  - 안 된 것: 잠금을 늘려 봤지만 멈췄다\n  - 왜: 캐시가 두 벌이라 어긋났다"), "{got}");
        assert!(got.contains("왜: 한 벌로 둔다"), "{got}");
        assert!(!got.contains("1000_old"), "{got}");
        assert!(text(dir.path(), "src/b.ts", today()).is_none());
    }

    /// 23판까지의 규격이 쓰게 한 이름도 이유다 — 쌓인 일지가 말하게.
    #[test]
    fn journals_written_under_the_older_headings_speak_too() {
        let dir = tempfile::tempdir().unwrap();
        journal(
            dir.path(),
            "20261220",
            "1000_bug",
            1,
            "[]",
            "## 발생 원인\n두 번 붙었다\n\n## 해결 방법\n한 번만\n",
        );
        journal(
            dir.path(),
            "20261219",
            "1000_ref",
            1,
            "[]",
            "## 동기\n파일이 컸다\n\n## 함정\n순서를 바꾸면 깨진다\n",
        );
        let got = text(dir.path(), "src/a.ts", today()).unwrap();
        for want in [
            "왜: 두 번 붙었다",
            "안 된 것: 순서를 바꾸면 깨진다",
            "왜: 파일이 컸다",
        ] {
            assert!(got.contains(want), "{got}");
        }
        assert!(!got.contains("한 번만"), "{got}");
    }

    /// 뒤집힌 결정 · 넓게 건드린 일지 · 이유를 안 적은 일지 · 오래된 일지는 건네지 않는다.
    #[test]
    fn stale_wide_and_silent_journals_are_not_handed_over() {
        let dir = tempfile::tempdir().unwrap();
        let why = "## 왜\n- 그때의 이유\n";
        let turned = "\n  - { ref: \"20261221/Refactors/x.md\", kind: superseded_by }";
        journal(dir.path(), "20261220", "1000_turned", 1, turned, why);
        journal(dir.path(), "20261220", "1100_wide", FOCUSED + 1, "[]", why);
        journal(
            dir.path(),
            "20261220",
            "1200_silent",
            1,
            "[]",
            "## 검증\n- `pnpm test`\n",
        );
        journal(dir.path(), "20260901", "1000_ancient", 1, "[]", why);
        assert_eq!(text(dir.path(), "src/a.ts", today()), None);
    }

    #[test]
    fn long_reasons_are_cut() {
        let long = format!("## 왜\n{}\n", "가".repeat(400));
        let got = section(&long, &["왜"]).unwrap();
        assert_eq!(got.chars().count(), MAX_CHARS + 1);
        assert!(got.ends_with('…'));
    }
}
