//! 「뒤집힌 결정」 — 새 일지가 옛 일지의 결정을 대체했다는 표시 (12-16).
//!
//! 일지는 지우지 않으니 번복된 결정도 그대로 남는다. 건드린 파일이 남아 있으면 「남은 파일」
//! 셈([`crate::oculpm::journal_search::alive`])은 그 일지를 살아 있다고 하고, 검색은 옛 결정을
//! 지금의 사실과 같은 얼굴로 내놓는다 — 규칙(§0 「과거를 먼저 찾는다」)을 잘 따르는 에이전트일수록
//! 뒤집힌 결정을 따른다.
//!
//! 표시는 기존 `related` 칸의 **짝 둘**이다 (`blocks` ↔ `blocked_by` 와 같은 모양):
//!
//! * `supersedes` — 새 일지가 적는다. 「이 일지가 저 일지의 결정을 뒤집었다」.
//! * `superseded_by` — 옛 일지에 **도구가** 적는다 ([`insert_superseded_by`]). 에이전트는 옛 일지를
//!   고치지 않는다는 규칙(§4)은 그대로다.
//!
//! 새 키도 새 `schema_version` 도 없다 — `related[].kind` 는 처음부터 문자열이고, 모르는 값을
//! 옛 판은 그대로 들고 다닌다.
//!
//! 옛 일지에 적는 일은 **글자 단위**다. frontmatter 를 구조체에서 다시 그리면
//! ([`crate::oculpm::frontmatter::write_frontmatter_and_body`]) 손으로 쓴 옛 일지의 모르는 키·
//! 따옴표 모양이 바뀌는데, 여기는 사람이 누른 단추가 아니라 도구가 남의 일지에 하는 일이라 한
//! 줄만 더하고 나머지 바이트는 그대로 둔다. 모양을 못 알아보면 적지 않는다.

use crate::oculpm::frontmatter::parse_frontmatter_and_body;
use crate::oculpm::related::normalize_journal_ref;
use crate::oculpm::spec::RelatedRef;

/// 새 일지 쪽 — 「이 일지가 저 일지를 뒤집었다」.
pub const KIND_SUPERSEDES: &str = "supersedes";
/// 옛 일지 쪽 — 도구가 적는다.
pub const KIND_SUPERSEDED_BY: &str = "superseded_by";

/// 이 일지를 뒤집은 일지 (`.oculpm/journal/` 기준 경로). 여럿이면 가장 나중 것 — 경로가
/// `YYYYMMDD/…/HHMM_…` 라 문자열 순서가 곧 시간 순서다.
pub fn superseded_by(related: &[RelatedRef]) -> Option<String> {
    related
        .iter()
        .filter(|r| r.kind == KIND_SUPERSEDED_BY)
        .map(|r| normalize_journal_ref(&r.ref_path))
        .filter(|r| !r.is_empty())
        .max()
}

/// 일지 전문 `text` 의 frontmatter `related` 에 `{ref: new_ref, kind: superseded_by}` 한 건을 더한
/// 새 전문. 본문과 나머지 frontmatter 는 한 바이트도 바꾸지 않는다.
///
/// `None` 인 경우: frontmatter 가 없거나 깨졌다 · `related` 가 못 알아볼 모양이다(한 줄 흐름 꼴에
/// 값이 든 것) · 이미 같은 표시가 있다 · 더한 뒤 다시 읽어 보니 표시가 안 읽히거나 본문이 달라졌다.
pub fn insert_superseded_by(text: &str, new_ref: &str) -> Option<String> {
    // 경로에 따옴표·역슬래시·줄바꿈이 있으면 YAML 문자열을 깨뜨린다 — 일지 경로에는 없어야 한다.
    if new_ref.is_empty() || new_ref.contains(['"', '\\', '\n', '\r']) {
        return None;
    }
    let (before, body_before) = parse_frontmatter_and_body(text);
    let fm = before.parsed?;
    if fm
        .related
        .iter()
        .any(|r| r.kind == KIND_SUPERSEDED_BY && normalize_journal_ref(&r.ref_path) == new_ref)
    {
        return None;
    }

    let lines: Vec<&str> = text.split_inclusive('\n').collect();
    let eol = if lines.first()?.ends_with("\r\n") {
        "\r\n"
    } else {
        "\n"
    };
    // 닫는 울타리 — 여는 울타리(0번 줄) 뒤 첫 `---` 줄.
    let close = lines
        .iter()
        .enumerate()
        .skip(1)
        .find(|(_, l)| l.trim_end_matches(['\r', '\n']) == "---")
        .map(|(i, _)| i)?;
    let item = |indent: &str| {
        format!("{indent}- ref: \"{new_ref}\"{eol}{indent}  kind: \"{KIND_SUPERSEDED_BY}\"{eol}")
    };

    let key = lines[1..close]
        .iter()
        .position(|l| l.starts_with("related:"))
        .map(|i| i + 1);
    let mut out = String::with_capacity(text.len() + 96);
    match key {
        Some(i) => {
            let value = lines[i]["related:".len()..].trim();
            let (replacement, keep_line) = match value {
                // 빈 목록 — 줄을 블록 꼴로 바꾼다.
                "[]" => (format!("related:{eol}{}", item("  ")), false),
                // 블록 꼴 — 첫 항목의 들여쓰기를 따라 맨 앞에 끼운다.
                "" => {
                    let indent = match lines.get(i + 1) {
                        Some(next) if next.starts_with("- ") => "",
                        _ => "  ",
                    };
                    (item(indent), true)
                }
                _ => return None,
            };
            for (n, l) in lines.iter().enumerate() {
                if n == i {
                    if keep_line {
                        out.push_str(l);
                    }
                    out.push_str(&replacement);
                } else {
                    out.push_str(l);
                }
            }
        }
        // `related` 키가 없다 — 닫는 울타리 바로 앞에 블록을 더한다.
        None => {
            for (n, l) in lines.iter().enumerate() {
                if n == close {
                    // 앞줄이 줄바꿈 없이 끝났을 리는 없다 (울타리가 제 줄에 있다).
                    out.push_str(&format!("related:{eol}{}", item("  ")));
                }
                out.push_str(l);
            }
        }
    }

    // 믿지 말고 다시 읽는다 — 표시가 읽히고, 본문이 그대로이고, 다른 연결이 그대로여야 쓴다.
    let (after, body_after) = parse_frontmatter_and_body(&out);
    let after = after.parsed?;
    let marked = after
        .related
        .iter()
        .any(|r| r.kind == KIND_SUPERSEDED_BY && r.ref_path == new_ref);
    let rest_kept = after.related.len() == fm.related.len() + 1
        && fm.related.iter().all(|r| after.related.contains(r));
    (marked && rest_kept && body_after == body_before).then_some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    const NEW: &str = "20261216/Features_to_add/0900_feature_new.md";

    fn entry(related_yaml: &str) -> String {
        format!(
            "---\nschema_version: 1\ntype: bug\nslug: \"old\"\nstatus: done\n\
             created_at: \"2026-12-01T09:00:00+09:00\"\nsession_id: \"s\"\n\
             agent:\n  id: \"claude-code\"\nlanguage: \"ko\"\nx_unknown_key: keep me\n\
             {related_yaml}tags: []\n---\n[x] 영역: 옛 결정\n\n본문 --- 그대로\n"
        )
    }

    fn marks(text: &str) -> Vec<RelatedRef> {
        parse_frontmatter_and_body(text).0.parsed.unwrap().related
    }

    #[test]
    fn empty_list_becomes_a_block_and_every_other_byte_stays() {
        let old = entry("related: []\n");
        let new = insert_superseded_by(&old, NEW).unwrap();
        assert_eq!(superseded_by(&marks(&new)).as_deref(), Some(NEW));
        // 더해진 두 줄을 빼면 원문과 같다 — 모르는 키도 그대로다.
        assert!(new.contains("x_unknown_key: keep me\n"));
        assert_eq!(
            new.replace(
                &format!("related:\n  - ref: \"{NEW}\"\n    kind: \"superseded_by\"\n"),
                "related: []\n"
            ),
            old
        );
    }

    #[test]
    fn existing_links_are_kept_in_both_indent_styles() {
        for (yaml, indent) in [
            (
                "related:\n  - ref: \"a/B/1.md\"\n    kind: \"followup\"\n",
                "  ",
            ),
            ("related:\n- ref: a/B/1.md\n  kind: followup\n", ""),
        ] {
            let new = insert_superseded_by(&entry(yaml), NEW).unwrap();
            let r = marks(&new);
            assert_eq!(r.len(), 2, "{new}");
            assert!(r
                .iter()
                .any(|x| x.ref_path == "a/B/1.md" && x.kind == "followup"));
            assert!(
                new.contains(&format!("related:\n{indent}- ref: \"{NEW}\"\n")),
                "{new}"
            );
        }
    }

    #[test]
    fn a_missing_key_is_added_before_the_closing_fence() {
        let old = entry("");
        let new = insert_superseded_by(&old, NEW).unwrap();
        assert_eq!(superseded_by(&marks(&new)).as_deref(), Some(NEW));
        assert!(new.ends_with("---\n[x] 영역: 옛 결정\n\n본문 --- 그대로\n"));
    }

    #[test]
    fn refuses_what_it_cannot_read_and_what_is_already_there() {
        // 이미 표시됨 — 두 번 적지 않는다.
        let once = insert_superseded_by(&entry("related: []\n"), NEW).unwrap();
        assert_eq!(insert_superseded_by(&once, NEW), None);
        // 값이 든 한 줄 흐름 꼴 · frontmatter 없음 · 경로에 따옴표.
        let flow = entry("related: [{ref: a/B/1.md, kind: followup}]\n");
        assert_eq!(insert_superseded_by(&flow, NEW), None);
        assert_eq!(insert_superseded_by("본문뿐\n", NEW), None);
        assert_eq!(
            insert_superseded_by(&entry("related: []\n"), "a\"b.md"),
            None
        );
    }

    #[test]
    fn crlf_entries_keep_their_line_endings() {
        let old = entry("related: []\n").replace('\n', "\r\n");
        let new = insert_superseded_by(&old, NEW).unwrap();
        assert!(!new.replace("\r\n", "").contains('\n'), "LF 가 섞였다");
        assert_eq!(superseded_by(&marks(&new)).as_deref(), Some(NEW));
    }

    #[test]
    fn the_latest_superseder_wins() {
        let r = |p: &str, k: &str| RelatedRef {
            ref_path: p.to_string(),
            kind: k.to_string(),
        };
        let related = vec![
            r("20261201/Bugs/0900_bug_a.md", KIND_SUPERSEDED_BY),
            r(
                ".oculpm/journal/20261210/Bugs/0900_bug_b.md",
                KIND_SUPERSEDED_BY,
            ),
            r("20261215/Bugs/0900_bug_c.md", "followup"),
        ];
        assert_eq!(
            superseded_by(&related).as_deref(),
            Some("20261210/Bugs/0900_bug_b.md")
        );
        assert_eq!(superseded_by(&related[2..]), None);
    }
}
