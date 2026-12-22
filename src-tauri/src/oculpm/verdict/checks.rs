//! 확인 명령 — 이 셸 명령이 시험 · 타입 · 린트 · 빌드였나, 그리고 **무엇이 돌아왔나**
//! (플랜 `read-the-trail-20261222` {#ledger-v2}).
//!
//! 앱은 통과를 판정하지 않는다. 명령이 돌려준 것을 옮긴다. 그런데 종료 코드만 보면 틀리게 옮긴다 —
//! `cargo test | tail` 의 종료 코드는 `tail` 의 것이다. 그래서 순서가 있다:
//!
//! 1. Claude Code 가 스스로 적은 것 — `hiddenRunFailure`(파이프에 가려진 실패, 2.1.355 부터) · 종료 코드가 든 오류
//! 2. 확인 명령이 마지막 자리라 종료 코드가 그 명령의 것
//! 3. 가려졌으면 출력의 결과 줄(`test result: FAILED` · `3 failed` · `12 passed`)
//! 4. 그것도 없으면 **모름** — 통과라고 하지 않는다

use std::sync::OnceLock;

use regex::Regex;

use super::actions::HEAD;

/// 확인의 종류 — 화면 이름은 사전(`receipt.check.*`)이 정한다.
pub const KINDS: [&str; 4] = ["test", "types", "lint", "build"];

/// 도구 앞에 서는 실행기 (`npx` · `pnpm exec` · `uv run` …).
const RUNNER: &str = r"(?:(?:npx|bunx|uvx|(?:uv|poetry|hatch|pdm)\s+run|bundle\s+exec|(?:pnpm|npm|yarn|bun)(?:\s+(?:exec|dlx|x))?)\s+(?:-\S+\s+)*)?";

/// 패키지 스크립트 (`pnpm run <이름>`) — 이름 앞까지.
const SCRIPT: &str = r"(?:pnpm|npm|yarn|bun)\s+(?:-\S+\s+)*(?:run\s+)?";

fn patterns() -> &'static [Regex; 4] {
    static P: OnceLock<[Regex; 4]> = OnceLock::new();
    P.get_or_init(|| {
        let tools = [
            r"cargo\b[^;&|\n]*\s(?:nextest|test)\b|(?:vitest|jest|pytest|tox|nox|rspec|phpunit|ctest)\b|playwright\s+test\b|python3?\s+-m\s+(?:pytest|unittest)\b|(?:go|swift|dotnet|mix|deno|flutter|bun)\s+test\b|(?:\./)?(?:gradlew?|mvnw?)\b[^;&|\n]*\stest\b|make\s+(?:test|check)\b",
            r"(?:tsc|vue-tsc|svelte-check|mypy|pyright)\b|cargo\b[^;&|\n]*\scheck\b",
            r"(?:eslint|biome|oxlint|ruff|flake8|golangci-lint|rubocop|swiftlint)\b|cargo\b[^;&|\n]*\sclippy\b|make\s+lint\b",
            r"(?:vite|next|astro|nuxt|turbo|tauri)\s+build\b|(?:go|swift|dotnet)\s+build\b|cargo\b[^;&|\n]*\sbuild\b|xcodebuild\b|(?:\./)?gradlew?\b[^;&|\n]*\s(?:build|assemble\w*)\b|make\s+build\b",
        ];
        let scripts = [
            r"(?:test|e2e)[\w:-]*",
            r"(?:type-?check|types|tsc)[\w:-]*",
            r"lint[\w:-]*",
            r"build[\w:-]*",
        ];
        std::array::from_fn(|i| {
            Regex::new(&format!(
                r"{HEAD}(?:{RUNNER}(?:{})|{SCRIPT}{})",
                tools[i], scripts[i]
            ))
            .expect("regex")
        })
    })
}

/// 이 명령이 돌린 확인의 종류. 따옴표 안의 글과 heredoc 은 명령이 아니다.
pub fn kinds_of(command: &str) -> Vec<&'static str> {
    let bare = without_literals(command);
    patterns()
        .iter()
        .zip(KINDS)
        .filter(|(p, _)| p.is_match(&bare))
        .map(|(_, kind)| kind)
        .collect()
}

/// 확인을 돌린 토막만 — `cd a; cat > x <<EOF … ; pnpm test 2>&1 | tail` 에서 `pnpm test`. 화면에 세울 글이다.
pub fn segments_of(command: &str) -> String {
    const LEAD: [char; 9] = [';', '&', '|', '(', '`', '$', ' ', '\t', '\n'];
    const END: [char; 7] = [';', '&', '|', '\n', ')', '>', '`'];
    let bare = without_literals(command);
    let mut found: Vec<(usize, String)> = patterns()
        .iter()
        .flat_map(|p| p.find_iter(&bare))
        .map(|m| {
            // 머리의 구분자 · 빈칸을 건너, 그 토막이 끝나는 자리(구분자 · 방향 바꿈)까지.
            let text = m.as_str();
            let start = m.start() + text.len() - text.trim_start_matches(LEAD).len();
            let rest = &bare[start..];
            let end = rest.find(END).unwrap_or(rest.len());
            // `2>&1` 의 `2` 는 명령의 것이 아니다.
            let shown = rest[..end].trim_end();
            let shown = shown.strip_suffix(" 2").unwrap_or(shown).trim_end();
            (start, assignment().replace(shown, "").into_owned())
        })
        .collect();
    found.sort_unstable();
    found.dedup();
    let parts: Vec<String> = found.into_iter().map(|(_, s)| s).collect();
    parts.join(" && ")
}

/// 명령 앞의 환경 변수 대입 (`CI=1 `) — 무엇을 돌렸는지 말하는 데 필요 없다.
fn assignment() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r"^(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)+").expect("regex"))
}

/// 따옴표 안의 글과 heredoc 본문을 뺀 명령 — `grep "cargo test"` 는 시험을 돌린 것이 아니다.
fn without_literals(command: &str) -> String {
    static HEREDOC: OnceLock<Regex> = OnceLock::new();
    let open = HEREDOC.get_or_init(|| Regex::new(r#"<<-?\s*['"]?(\w+)['"]?"#).expect("regex"));
    let mut text = String::with_capacity(command.len());
    let mut rest = command;
    while let Some(m) = open.captures(rest) {
        let (whole, tag) = (m.get(0).expect("match"), &m[1]);
        text.push_str(&rest[..whole.start()]);
        let after = &rest[whole.end()..];
        // 본문은 다음 줄부터 닫는 낱말만 있는 줄까지. 안 닫혔으면(잘린 글) 끝까지 본문이다.
        let line_end = after.find('\n').unwrap_or(after.len());
        text.push_str(&after[..line_end]);
        let mut at = line_end;
        let mut closed = after.len();
        for line in after[line_end..].split_inclusive('\n') {
            at += line.len();
            if line.trim() == tag {
                closed = at;
                break;
            }
        }
        text.push('\n');
        rest = &after[closed..];
    }
    text.push_str(rest);

    let mut out = String::with_capacity(text.len());
    let mut quote: Option<char> = None;
    let mut escaped = false;
    for c in text.chars() {
        match quote {
            Some(_) if escaped => escaped = false,
            Some('"') if c == '\\' => escaped = true,
            Some(q) if c == q => quote = None,
            Some(_) => {}
            None if c == '\'' || c == '"' => {
                quote = Some(c);
                out.push('_');
            }
            None => out.push(c),
        }
    }
    out
}

/// 오류 없이 끝난 확인 명령에서 돌아온 것 — 통과 · 실패 · 모름(`None`).
///
/// `hidden` 은 Claude Code 가 가려진 실패라고 적었나, `output` 은 명령의 출력(읽고 버린다).
pub fn outcome(command: &str, hidden: bool, output: &str) -> Option<bool> {
    if hidden {
        return Some(false);
    }
    if !status_is_masked(command) {
        return Some(true);
    }
    if fail_line().is_match(output) {
        return Some(false);
    }
    // 여럿을 한 줄에 묶었으면 하나의 「통과」 가 나머지를 말해 주지 않는다.
    if kinds_of(command).len() > 1 {
        return None;
    }
    pass_line().is_match(output).then_some(true)
}

/// 종료 코드가 확인 명령의 것이 아닐 수 있는가 — 확인 뒤에 `|` · `;` · `||` · 줄바꿈으로 다른 명령이 선다.
fn status_is_masked(command: &str) -> bool {
    let bare = without_literals(command);
    let Some(last) = patterns()
        .iter()
        .flat_map(|p| p.find_iter(&bare).map(|m| m.end()))
        .max()
    else {
        return false;
    };
    // 확인을 담은 명령 앞에 이미 이어 붙인 것이 `;` 여도 끝이 확인이면 종료 코드는 그 확인의 것이다. 다만 앞선
    // 확인이 `;` 로 끊겨 있으면 그 실패는 가려진다.
    let first = patterns()
        .iter()
        .filter_map(|p| p.find(&bare).map(|m| m.end()))
        .min()
        .unwrap_or(last);
    let tail = bare[first..]
        .replace("2>&1", "")
        .replace("&>", "")
        .replace("&&", "");
    tail.trim_end().contains(['|', ';', '&', '\n'])
}

fn fail_line() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| {
        Regex::new(
            r"(?m)test result: FAILED|error: test failed|error: could not compile|\b[1-9]\d* (?:tests? )?fail(?:ed|ures?|ing)\b|^FAILED\b|^FAIL\b|ELIFECYCLE|error TS\d+|^error\[E\d+\]|✖ \d+ problem|\b(?:exit|EXIT)(?: code)?[ =:]+[1-9]|^\W*(?:type-?check|tsc|tests?|lint|build|fmt|clippy|rc|status)\s?(?:exit|rc)?\s?[=: ]\s?[1-9]\d{0,2}\s*$",
        )
        .expect("regex")
    })
}

fn pass_line() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| {
        Regex::new(
            r"(?m)test result: ok|\b[1-9]\d* (?:tests? )?pass(?:ed|ing)\b|^OK\b|^PASS\b|Finished `|✓ built in|\b(?:exit|EXIT)(?: code)?[ =:]+0\b",
        )
        .expect("regex")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_are_recognised_at_the_head_of_a_command() {
        for (command, want) in [
            ("cargo test --locked --lib", vec!["test"]),
            ("cd src-tauri && cargo +nightly nextest run", vec!["test"]),
            ("CI=1 pnpm vitest run src/a.test.ts", vec!["test"]),
            ("npx tsc --noEmit", vec!["types"]),
            (
                "pnpm typecheck && pnpm test && pnpm lint && pnpm build",
                vec!["test", "types", "lint", "build"],
            ),
            ("npm run test:unit", vec!["test"]),
            ("uv run pytest -q", vec!["test"]),
            ("cargo clippy --all-targets", vec!["lint"]),
            ("go build ./...", vec!["build"]),
            ("make check", vec!["test"]),
        ] {
            assert_eq!(kinds_of(command), want, "{command}");
        }
    }

    /// 글 속의 명령은 돌린 것이 아니다 — 검색 · 커밋 문구 · 스크립트 본문.
    #[test]
    fn mentions_are_not_runs() {
        for command in [
            "grep -rn 'cargo test' docs",
            r#"git commit -m "test: pnpm test 를 고친다; cargo test""#,
            "cat <<'EOF' > run.sh\ncargo test\nEOF\nls",
            "ls src/__tests__",
            "pnpm install",
            "echo cargo test",
        ] {
            assert!(kinds_of(command).is_empty(), "{command}");
        }
    }

    #[test]
    fn only_the_part_that_ran_a_check_is_shown() {
        for (command, want) in [
            (
                "cd /x; cat > a.ts <<'EOF'\nbody\nEOF\npnpm test 2>&1 | tail -3",
                "pnpm test",
            ),
            (
                "(pnpm typecheck > /tmp/a.log 2>&1; echo $?) & pnpm lint",
                "pnpm typecheck && pnpm lint",
            ),
            (
                "RUST_LOG=x A=/tmp/b cargo test --lib -- a::b",
                "cargo test --lib -- a::b",
            ),
        ] {
            assert_eq!(segments_of(command), want, "{command}");
        }
    }

    /// 여럿을 묶어 돌리고 종료 코드가 가려졌으면, 하나의 통과로 전부를 통과라 하지 않는다.
    #[test]
    fn one_pass_does_not_speak_for_a_bundle() {
        let bundle = r#"pnpm typecheck | tail; echo "typecheck=$?"; pnpm test | tail"#;
        assert_eq!(outcome(bundle, false, "typecheck=0\n 5 passed"), None);
        assert_eq!(
            outcome(bundle, false, "typecheck=2\n 5 passed"),
            Some(false)
        );
        assert_eq!(
            outcome("pnpm typecheck && pnpm test", false, ""),
            Some(true)
        );
    }

    /// 파이프가 가린 실패는 통과가 아니다. 출력도 말하지 않으면 모름이다.
    #[test]
    fn a_masked_exit_code_is_never_read_as_a_pass() {
        let piped = "cargo test 2>&1 | tail -5";
        assert_eq!(outcome("cargo test", false, ""), Some(true));
        assert_eq!(outcome("cd a && cargo test 2>&1", false, ""), Some(true));
        assert_eq!(outcome(piped, true, ""), Some(false));
        assert_eq!(
            outcome(piped, false, "test result: FAILED. 3 passed; 1 failed;"),
            Some(false)
        );
        assert_eq!(
            outcome(piped, false, "test result: ok. 3 passed; 0 failed;"),
            Some(true)
        );
        assert_eq!(outcome(piped, false, "warning: unused"), None);
        assert_eq!(outcome("pnpm lint; echo done", false, "done"), None);
        assert_eq!(
            outcome(
                "pnpm lint > l.log; echo \"lint $?\"",
                false,
                "lint 1\nexit 1"
            ),
            Some(false)
        );
        assert_eq!(
            outcome(
                "pnpm test || true",
                false,
                " Tests  2 failed | 5 passed (7)"
            ),
            Some(false)
        );
    }
}
