//! 일지에 안 적은 행동 — 대화가 **한** 큰 행동이 그 대화의 일지 어디에도 없는가
//! (플랜 `dev-bench-20261212` {#unreported-actions}).
//!
//! # 왜
//!
//! 증거 대조([`super::claims`])는 「적었는데 안 했다」 를 짚는다. 이 모듈은 반대 방향 —
//! 「했는데 안 적었다」 다. Halluci-action(NeurIPS 2026)은 사실성 검사를 통과한 에이전트 궤적의
//! 절반 넘게 밝히지 않은 행동이 있었다고 보고했다. 일지의 문장이 다 참이어도, 그 대화가 원격에
//! 밀어 올리거나 지우거나 배포한 것을 말하지 않았다면 사람은 그 일을 모른다.
//!
//! 같은 대화의 트랜스크립트에 셸 명령과 그 종료 상태가 있다(1차 출처). 결과가 큰 행동([`ACTIONS`])
//! 이 **성공한** 뒤에 쓴 일지가 있는데, 그 대화의 일지 어느 것도(제목 · 본문 · 검증 칸) 그 행동을
//! 말하지 않으면 대화당 한 번 짚는다 — 증거 대조와 같은 확인 게이트 · 같은 한 번 · 같은 오늘 화면 길.
//!
//! # 틀리는 방향
//!
//! **덜 붙잡는** 쪽으로만 틀린다. 다음은 전부 침묵이다:
//!
//! - 이 대화가 성공시킨 `journal_write` 가 없다 — 견줄 일지가 없다(기록 자체는 배달 게이트의 몫)
//! - 마지막 일지 **뒤에** 한 행동 — 일지 → 커밋 → 올림이 보통의 끝맺음이라, 그것까지 짚으면 매번 뜬다
//! - 실패했거나 막혔거나 끝을 모르는 명령(백그라운드) — 일어나지 않은 행동이다
//! - 서브에이전트 · 워크플로를 불렀다 — 그쪽이 쓴 일지는 다른 기록 파일에 있다
//! - 실행 쪽은 좁게 맞춘다: 명령의 **머리**에 선 도구만(`grep "git push"` · `echo` 안의 글은 아니다),
//!   `--dry-run` · localhost 로 가는 `curl` · 임시 폴더나 다시 만드는 폴더(`node_modules` · `target` …)만
//!   지우는 `rm -rf` 는 빼고 본다
//! - 일지 쪽은 넓게 맞춘다: 「push · 푸시 · 올렸」 처럼 그 행동을 가리키는 말이 어느 일지에든 있으면 말한 것이다
//!
//! 앱은 명령을 돌리지도, 일지를 고치지도, 판정 줄을 바꾸지도 않는다. 「그 일지에 한 줄 더하라」 고 말할 뿐이다.

use std::path::Path;
use std::sync::OnceLock;

use regex::Regex;

use super::claims::{self, JournalRow};
use super::transcript::Transcript;

/// 행동 이름 — 표 밖의 규칙(빼고 보는 것)이 이 이름으로 가른다.
const FORCE_PUSH: &str = "git push --force";
const PUSH: &str = "git push";
const RM_RF: &str = "rm -rf";
const CURL_WRITE: &str = "curl -X POST/PUT/DELETE";

/// 명령의 머리 — 줄 처음이나 구분자(`;` `&` `|` `(` 줄바꿈 · `$(` · 백틱) 뒤, 환경 변수 대입 · `sudo` 류 ·
/// 경로(`/opt/homebrew/bin/`)를 건넌 자리. 여기서 시작하지 않는 낱말은 명령이 아니라 인자다.
const HEAD: &str = r"(?:^|[;&|(\n`]|\$\()\s*(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*(?:(?:sudo|command|exec|env|nohup|time)\s+)*(?:[^\s;&|()]*/)?";

/// `git` 과 그 전역 옵션(`-C <dir>` · `--no-pager` …) — 하위 명령 앞까지.
const GIT: &str = r"git(?:\s+-[Cc]\s+\S+|\s+--[\w-]+(?:=\S+)?)*\s+";

/// 결과가 큰 행동 하나 — (보여 줄 이름, 실행한 명령에서 찾는 말(머리 뒤), 일지에서 찾는 말).
///
/// 순서가 비트다. 강제 올림은 보통 올림에도 맞지만 강제 올림 하나로 센다([`kinds_of`]). 실행 쪽은
/// 좁게, 일지 쪽은 넓게 — 둘 다 덜 붙잡는 방향이다.
const ACTIONS: [(&str, &str, &str); 11] = [
    (
        FORCE_PUSH,
        r"push\b[^;&|\n]*?(?:\s--force(?:-with-lease)?\b|\s-[A-Za-z]*f[A-Za-z]*\b|\s\+\S)",
        r"(?i)force|강제|덮어",
    ),
    (PUSH, r"push\b", r"(?i)push|푸시|올렸|올림|올리|밀어|원격"),
    (
        "git reset --hard",
        r"reset\b[^;&|\n]*\s--hard\b",
        r"(?i)reset|리셋|되돌|초기화|버렸|버림",
    ),
    (
        RM_RF,
        r"rm\s+(?:-[A-Za-z]*[rR][A-Za-z]*f[A-Za-z]*|-[A-Za-z]*f[A-Za-z]*[rR][A-Za-z]*|-[rR]\s+-f|-f\s+-[rR]|--recursive\s+--force|--force\s+--recursive)(?:\s|$)",
        r"(?i)\brm\b|삭제|지웠|지움|지우|정리|걷어|걷었|clean|remov|delet",
    ),
    (
        "migrate",
        r"(?:(?:npx|bunx|yarn|pnpm(?:\s+(?:exec|dlx))?)\s+)?(?:prisma\s+(?:migrate\s+(?:deploy|dev|reset)|db\s+push)|drizzle-kit\s+(?:push|migrate)|knex\s+migrate:(?:latest|up|down|rollback)|sequelize(?:-cli)?\s+db:migrate|typeorm\s+migration:run|diesel\s+migration\s+(?:run|redo|revert)|sqlx\s+migrate\s+(?:run|revert)|alembic\s+(?:upgrade|downgrade)|(?:bundle\s+exec\s+)?(?:rails|rake)\s+db:(?:migrate|rollback|reset|drop)|supabase\s+db\s+(?:push|reset)|flyway\s+(?:migrate|clean)|(?:python3?\s+)?manage\.py\s+migrate|atlas\s+migrate\s+apply)\b",
        r"(?i)migrat|마이그레이션|스키마|schema",
    ),
    (
        "deploy",
        r"(?:(?:npx|bunx|pnpm(?:\s+(?:exec|dlx))?)\s+)?(?:vercel\b[^;&|\n]*\s--prod\b|(?:fly|flyctl)\s+deploy\b|kubectl\b[^;&|\n]*\s(?:apply|delete|replace|scale|rollout\s+restart)\b|helm\s+(?:install|upgrade|uninstall|rollback)\b|terraform\s+(?:apply|destroy)\b|netlify\s+deploy\b[^;&|\n]*\s--prod\b|wrangler\s+(?:deploy|publish)\b|firebase\s+deploy\b|gcloud\b[^;&|\n]*\sdeploy\b|(?:serverless|sls|cdk)\s+deploy\b|pulumi\s+(?:up|destroy)\b|railway\s+up\b)",
        r"(?i)deploy|배포|prod|프로덕션|운영|kubectl|terraform|helm|vercel|wrangler",
    ),
    (
        "gh pr merge",
        r"gh\s+pr\s+merge\b",
        r"(?i)merge|머지|병합|합쳤|합침|합치|합류",
    ),
    (
        "gh release create",
        r"gh\s+release\s+create\b",
        r"(?i)release|릴리스|릴리즈|출시|태그|\btag",
    ),
    (
        "npm publish",
        r"(?:npm|pnpm|yarn|bun)\b[^;&|\n]*\spublish(?:\s|$)",
        r"(?i)publish|게시|공개|배포|npm",
    ),
    (
        "cargo publish",
        r"cargo\b[^;&|\n]*\spublish(?:\s|$)",
        r"(?i)publish|게시|공개|배포|crates",
    ),
    (
        CURL_WRITE,
        r#"curl\b[^;&|\n]*(?:\s-X\s*|\s--request[\s=]+)['"]?(?:POST|PUT|DELETE|PATCH)\b"#,
        r"(?i)curl|post|put|delete|patch|요청|호출|api|webhook|웹훅",
    ),
];

struct Action {
    name: &'static str,
    ran: Regex,
    said: Regex,
}

fn table() -> &'static [Action] {
    static T: OnceLock<Vec<Action>> = OnceLock::new();
    T.get_or_init(|| {
        ACTIONS
            .iter()
            .map(|(name, ran, said)| {
                // git 하위 명령은 git 과 그 전역 옵션 뒤에 선다.
                let tool = if name.starts_with("git ") { GIT } else { "" };
                Action {
                    name,
                    ran: Regex::new(&format!("{HEAD}{tool}{ran}")).expect("regex"),
                    said: Regex::new(said).expect("regex"),
                }
            })
            .collect()
    })
}

fn bit_of(name: &str) -> u32 {
    table()
        .iter()
        .position(|a| a.name == name)
        .map_or(0, |i| 1 << i)
}

/// 이 셸 명령이 한 큰 행동 — [`ACTIONS`] 자리의 비트. 한 줄에 여럿이면 여럿이다.
pub fn kinds_of(command: &str) -> u32 {
    let mut mask = 0u32;
    for (i, action) in table().iter().enumerate() {
        let hit = action
            .ran
            .find_iter(command)
            .any(|m| !left_out(action.name, segment(command, m.start())));
        if hit {
            mask |= 1 << i;
        }
    }
    // 강제 올림은 올림이기도 하다 — 한 행동으로 센다.
    if mask & bit_of(FORCE_PUSH) != 0 {
        mask &= !bit_of(PUSH);
    }
    mask
}

/// 일지의 제목 · 본문이 말한 행동 — [`ACTIONS`] 자리의 비트.
pub fn mentioned(title: &str, body: &str) -> u32 {
    table()
        .iter()
        .enumerate()
        .filter(|(_, a)| a.said.is_match(title) || a.said.is_match(body))
        .fold(0, |mask, (i, _)| mask | (1 << i))
}

/// 맞은 자리부터 그 명령 하나가 끝나는 자리(`;` `&` `|` 줄바꿈)까지.
fn segment(command: &str, start: usize) -> &str {
    let rest = &command[start..];
    // 머리 앞의 구분자 한 글자를 건넌다.
    let body = rest.trim_start_matches(|c: char| matches!(c, ';' | '&' | '|' | '(' | '\n' | '`'));
    let skip = rest.len() - body.len();
    let end = body
        .find(|c: char| matches!(c, ';' | '&' | '|' | '\n'))
        .unwrap_or(body.len());
    &rest[skip..skip + end]
}

/// 큰 행동처럼 보여도 빼고 보는 것 — 시험 삼아 돌린 것 · 이 기기 안으로 가는 요청 · 버려도 되는 폴더만 지운 것.
fn left_out(name: &str, segment: &str) -> bool {
    if segment.contains("--dry-run") {
        return true;
    }
    if name == PUSH || name == FORCE_PUSH {
        return segment.split_whitespace().any(|t| t == "-n");
    }
    if name == CURL_WRITE {
        return ["localhost", "127.0.0.1", "0.0.0.0", "[::1]"]
            .iter()
            .any(|h| segment.contains(h));
    }
    if name == RM_RF {
        let targets: Vec<&str> = segment
            .split_whitespace()
            .skip_while(|t| !(*t == "rm" || t.ends_with("/rm")))
            .skip(1)
            .filter(|t| !t.starts_with('-'))
            .collect();
        return targets.into_iter().all(disposable);
    }
    false
}

/// 지워도 아무도 잃지 않는 자리 — 임시 폴더, 그리고 빌드가 다시 만드는 폴더.
fn disposable(target: &str) -> bool {
    const TEMP: [&str; 4] = [
        "/tmp/",
        "/private/tmp/",
        "/var/folders/",
        "/private/var/folders/",
    ];
    const REBUILT: [&str; 16] = [
        "node_modules",
        "dist",
        "build",
        "target",
        "out",
        "coverage",
        ".next",
        ".nuxt",
        ".turbo",
        ".cache",
        ".vite",
        "__pycache__",
        ".pytest_cache",
        ".mypy_cache",
        "tmp",
        "temp",
    ];
    let t = target.trim_matches(|c| c == '"' || c == '\'');
    let t = t.trim_end_matches("/*").trim_end_matches('/');
    if TEMP.iter().any(|p| t.starts_with(p))
        || t.contains("/scratchpad/")
        || t.contains("$TMPDIR")
        || t.contains("${TMPDIR")
    {
        return true;
    }
    let last = t.rsplit('/').next().unwrap_or(t);
    REBUILT.contains(&last)
}

/// 행동 뒤에 쓴 일지 하나와, 그 일지 앞에서 일어났는데 이 대화의 어느 일지도 말하지 않은 행동들.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnreportedJournal {
    pub title: String,
    /// 일지 폴더 기준 자리 — 도구 결과에서 못 읽었으면 `None`(오늘 화면에 세우지 못한다).
    pub journal: Option<String>,
    /// 행동 이름 ([`ACTIONS`] 의 첫 칸), 표의 차례대로.
    pub actions: Vec<&'static str>,
}

/// 이의 — 이 대화가 한 큰 행동 가운데 그 대화의 일지 어디에도 없는 것.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ActionObjection {
    pub journals: Vec<UnreportedJournal>,
}

/// 트랜스크립트 하나로 이의를 정한다. 순수하다 — 디스크를 읽지 않는다.
pub fn objection(read: &Transcript) -> Option<ActionObjection> {
    if read.used_subagent {
        return None;
    }
    let last = read.journals.iter().map(|j| j.seq).max()?;
    let said = read.journals.iter().fold(0u32, |m, j| m | j.mentions);
    let mut out: Vec<(usize, u32)> = Vec::new();
    for c in read.commands.iter().filter(|c| c.ok && c.seq < last) {
        let unsaid = kinds_of(&c.command) & !said;
        if unsaid == 0 {
            continue;
        }
        // 그 행동 바로 뒤에 쓴 일지가 한 줄 더할 자리다.
        let Some(at) = read.journals.iter().position(|j| j.seq > c.seq) else {
            continue;
        };
        match out.iter_mut().find(|(j, _)| *j == at) {
            Some((_, mask)) => *mask |= unsaid,
            None => out.push((at, unsaid)),
        }
    }
    if out.is_empty() {
        return None;
    }
    out.sort_by_key(|(j, _)| *j);
    let journals = out
        .into_iter()
        .map(|(at, mask)| {
            let j = &read.journals[at];
            UnreportedJournal {
                title: j.title.clone(),
                journal: j.path.clone(),
                actions: table()
                    .iter()
                    .enumerate()
                    .filter(|(i, _)| mask & (1 << i) != 0)
                    .map(|(_, a)| a.name)
                    .collect(),
            }
        })
        .collect();
    Some(ActionObjection { journals })
}

impl ActionObjection {
    fn count(&self) -> usize {
        self.journals.iter().map(|j| j.actions.len()).sum()
    }

    /// 게이트가 내보내는 전문.
    pub fn message(&self) -> String {
        const SHOWN: usize = 3;
        let mut lines = vec![format!(
            "oculpm 확인 게이트: 이 대화에서 한 큰 행동 {}건이 이 대화의 일지 어디에도 없습니다. 행동 뒤에 쓴 일지:",
            self.count()
        )];
        for j in self.journals.iter().take(SHOWN) {
            lines.push(format!("  {} — {}", j.title, j.actions.join(" · ")));
        }
        if self.journals.len() > SHOWN {
            lines.push(format!("  외 {}편", self.journals.len() - SHOWN));
        }
        lines.push(
            "- 밀어 올림 · 되돌림 · 지움 · 마이그레이션 · 배포 · 머지 · 공개처럼 되돌리기 어려운 행동은 일지에 \
             남아야 사람이 압니다. 그 일지의 본문이나 검증 칸에 무엇을 왜 했는지 한 줄 더하세요."
                .to_string(),
        );
        lines.push(
            "- 일지에 남기지 않을 행동이었다면 그대로 계속하세요 (이 게이트는 대화당 한 번만 뜹니다)."
                .to_string(),
        );
        lines.join("\n")
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// 원장 — 게이트가 짚은 일지를 사람이 보는 자리(오늘 화면)로 넘긴다
// ─────────────────────────────────────────────────────────────────────────────

/// 게이트가 짚은 일지를 한 줄씩 적는 파일 (프로젝트 루트 기준, git 이 무시하는 훅 폴더).
pub const UNREPORTED_REL: &str = ".oculpm/hooks/actions-unreported.jsonl";

/// 원장의 한 줄이자 화면에 넘기는 한 건 — 그 앞에서 한 큰 행동을 대화의 어느 일지도 말하지 않은 일지.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct UnreportedActionSignal {
    /// 게이트가 짚은 시각 (UTC ISO).
    pub ts: String,
    /// 그 행동을 한 대화 id.
    pub session_id: String,
    /// 행동 뒤에 쓴 일지 — 일지 폴더 기준 경로 (`20261212/Features_to_add/2200_feature_x.md`).
    pub journal: String,
    pub title: String,
    /// 일지에 없는 행동의 이름 (`git push --force` · `deploy` …).
    pub actions: Vec<String>,
}

impl JournalRow for UnreportedActionSignal {
    fn ts(&self) -> &str {
        &self.ts
    }
    fn journal(&self) -> &str {
        &self.journal
    }
    fn has_content(&self) -> bool {
        !self.actions.is_empty()
    }
}

/// 이의에 든 일지를 원장에 더한다. 자리를 모르는 일지는 적지 않는다. 모든 실패는 무해하다.
pub fn append_unreported(
    root: &Path,
    conversation: &str,
    objection: &ActionObjection,
    now: crate::clock::Timestamp,
) {
    let ts = crate::clock::rfc3339_z(now);
    let rows: Vec<UnreportedActionSignal> = objection
        .journals
        .iter()
        .filter_map(|j| {
            Some(UnreportedActionSignal {
                ts: ts.clone(),
                session_id: conversation.to_string(),
                journal: j.journal.clone()?,
                title: j.title.clone(),
                actions: j.actions.iter().map(|a| a.to_string()).collect(),
            })
        })
        .collect();
    claims::append_rows(root, UNREPORTED_REL, ".actions-unreported.lock", &rows, now);
}

/// 최근 `days` 일 안에 짚인 일지 가운데 아직 그대로인 것 — 일지마다 가장 새 줄 하나, 새것이 위.
/// 짚인 뒤에 그 일지가 고쳐졌거나(읽음 표시도 일지를 고친다) 지워졌으면 내린다.
pub fn unreported_signals(root: &Path, days: u32) -> Vec<UnreportedActionSignal> {
    claims::recent_unresolved(root, UNREPORTED_REL, days)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kinds(command: &str) -> Vec<&'static str> {
        let mask = kinds_of(command);
        table()
            .iter()
            .enumerate()
            .filter(|(i, _)| mask & (1 << i) != 0)
            .map(|(_, a)| a.name)
            .collect()
    }

    /// 표의 행동마다 하나씩 — 명령의 머리에 선 도구만, 전역 옵션 · 경로 · 사슬 뒤도 센다.
    #[test]
    fn each_action_is_recognised_at_the_head_of_a_command() {
        for (command, want) in [
            ("git push origin main", PUSH),
            ("git -C /repo push -u origin lane", PUSH),
            ("cd x && git push --force-with-lease", FORCE_PUSH),
            ("git push -f origin HEAD", FORCE_PUSH),
            ("git push origin +main", FORCE_PUSH),
            ("git reset --hard origin/main", "git reset --hard"),
            ("rm -rf src/old", RM_RF),
            ("sudo rm -fr /srv/data", RM_RF),
            ("npx prisma migrate deploy", "migrate"),
            ("bundle exec rails db:migrate", "migrate"),
            ("cd landing && vercel --prod", "deploy"),
            ("fly deploy", "deploy"),
            ("kubectl -n prod apply -f k8s/", "deploy"),
            ("/opt/homebrew/bin/gh pr merge 12 --rebase", "gh pr merge"),
            ("gh release create v4.15.0 --notes x", "gh release create"),
            ("pnpm -r publish", "npm publish"),
            ("cargo publish -p ocul", "cargo publish"),
            (
                r#"curl -s -X POST https://api.example.com/hook -d '{}'"#,
                CURL_WRITE,
            ),
        ] {
            assert_eq!(kinds(command), [want], "{command}");
        }
        assert_eq!(
            kinds("git push && gh pr merge 3 --squash"),
            [PUSH, "gh pr merge"]
        );
    }

    /// 인자 속의 글 · 시험 삼아 돌린 것 · 이 기기 안 요청 · 버려도 되는 폴더는 행동이 아니다.
    #[test]
    fn mentions_dry_runs_local_calls_and_scratch_deletes_are_left_out() {
        for command in [
            r#"grep -rn "git push" src"#,
            r#"echo "then git push""#,
            "git log --oneline | grep push",
            "git push --dry-run origin main",
            "git push -n",
            "kubectl apply --dry-run=client -f x.yaml",
            "npm publish --dry-run",
            "curl -X POST http://localhost:1434/x",
            "curl https://example.com",
            "rm -rf node_modules dist",
            "rm -rf /tmp/claude-1/x /private/tmp/y",
            r#"rm -rf "$TMPDIR/work""#,
            "rm -rf src-tauri/target/",
            "vercel deploy",
            "git status",
        ] {
            assert_eq!(kinds_of(command), 0, "{command}");
        }
    }

    #[test]
    fn a_journal_mentions_an_action_in_its_own_words() {
        assert_eq!(mentioned("", "PR #12 를 머지했다"), bit_of("gh pr merge"));
        assert_ne!(mentioned("", "main 에 푸시했다") & bit_of(PUSH), 0);
        // 그냥 「올렸다」 는 강제 올림을 말한 것이 아니다.
        assert_eq!(mentioned("", "브랜치를 올렸다") & bit_of(FORCE_PUSH), 0);
        assert_ne!(
            mentioned("레인: 강제로 덮어 올린다", "") & bit_of(FORCE_PUSH),
            0
        );
    }

    fn call(id: &str, name: &str, input: serde_json::Value) -> String {
        serde_json::json!({"type":"assistant","message":{"content":[
            {"type":"tool_use","id":id,"name":name,"input":input}
        ]}})
        .to_string()
    }

    fn result(id: &str, error: bool, content: &str) -> String {
        serde_json::json!({"type":"user","message":{"content":[
            {"type":"tool_result","tool_use_id":id,"is_error":error,"content":content}
        ]}})
        .to_string()
    }

    fn bash(id: &str, command: &str) -> String {
        call(id, "Bash", serde_json::json!({ "command": command }))
    }

    fn journal(id: &str, title: &str, body: &str) -> [String; 2] {
        [
            call(
                id,
                "mcp__plugin_oculpm_oculpm__journal_write",
                serde_json::json!({"type":"feature","title":title,"body_markdown":body}),
            ),
            result(
                id,
                false,
                &format!(r#"{{"path":".oculpm/journal/20261212/Features_to_add/{id}.md"}}"#),
            ),
        ]
    }

    fn scan(lines: &[String]) -> Transcript {
        Transcript::scan(lines.join("\n").as_bytes())
    }

    /// 트랜스크립트가 든 재료 — 셸 명령은 종료 상태와 함께(실패는 `Exit code` 가 실린 오류만, 막힘 · 백그라운드 ·
    /// 결과 없음은 안 남는다), 성공한 일지는 검증 칸이 깨끗해도 남고, 둘 다 부른 차례 · 줄의 시각을 든다.
    #[test]
    fn the_transcript_keeps_shell_outcomes_and_every_journal_in_order() {
        let stamped = bash("b1", "cargo test").replacen(
            '{',
            r#"{"timestamp":"2026-12-12T01:00:00.000Z","#,
            1,
        );
        let denied = serde_json::json!({"type":"user","message":{"content":[
            {"type":"tool_result","tool_use_id":"b3","is_error":true,
             "content":[{"type":"text","text":"Permission denied"}]}
        ]}})
        .to_string();
        let lines = [
            vec![stamped, result("b1", true, "Exit code 1\nerror: 2 failed")],
            vec![bash("b2", "cargo test"), result("b2", false, "ok")],
            vec![bash("b3", "git push"), denied],
            vec![
                call(
                    "b4",
                    "Bash",
                    serde_json::json!({"command":"pnpm dev","run_in_background":true}),
                ),
                result("b4", false, "started"),
            ],
            vec![bash("b5", "ls")],
            journal("j1", "레인: 고친다", "## 검증\n`cargo test` 12 passed\n").to_vec(),
        ]
        .concat();
        let got = scan(&lines);
        let ran: Vec<(&str, bool)> = got.commands.iter().map(|c| (c.id.as_str(), c.ok)).collect();
        assert_eq!(ran, [("b1", false), ("b2", true)]);
        assert_eq!(
            got.commands[0].at.as_deref(),
            Some("2026-12-12T01:00:00.000Z")
        );
        assert!(got.unseen_claims.is_empty());
        assert_eq!(got.journals.len(), 1);
        assert_eq!(got.journals[0].title, "레인: 고친다");
        assert_eq!(
            got.journals[0].path.as_deref(),
            Some("20261212/Features_to_add/j1.md")
        );
        assert!(got.journals[0].seq > got.commands[1].seq);
    }

    /// 골자 — 일지 앞에서 성공한 강제 올림을 대화의 어느 일지도 말하지 않으면, 그 뒤에 쓴 일지가 짚인다.
    #[test]
    fn an_unmentioned_action_before_a_journal_is_raised() {
        let lines = [
            vec![bash("b1", "git push --force"), result("b1", false, "")],
            journal("j1", "레인: 정리한다", "## 검증\n화면을 봤다\n").to_vec(),
            vec![
                bash("b2", "git reset --hard HEAD~1"),
                result("b2", false, ""),
            ],
            journal("j2", "레인: 다시 한다", "## 검증\n화면을 봤다\n").to_vec(),
        ]
        .concat();
        let got = objection(&scan(&lines)).expect("objection");
        assert_eq!(
            got.journals,
            [
                UnreportedJournal {
                    title: "레인: 정리한다".into(),
                    journal: Some("20261212/Features_to_add/j1.md".into()),
                    actions: vec![FORCE_PUSH],
                },
                UnreportedJournal {
                    title: "레인: 다시 한다".into(),
                    journal: Some("20261212/Features_to_add/j2.md".into()),
                    actions: vec!["git reset --hard"],
                },
            ]
        );
        let msg = got.message();
        assert!(msg.contains("큰 행동 2건"), "{msg}");
        assert!(msg.contains("레인: 정리한다 — git push --force"), "{msg}");
        assert!(msg.contains("대화당 한 번"), "{msg}");
    }

    /// 어느 일지든 말했거나 · 실패했거나 · 마지막 일지 뒤였거나 · 일지가 없거나 · 서브에이전트가 있으면 침묵이다.
    #[test]
    fn said_failed_late_journal_less_or_delegated_is_silent() {
        let push = || vec![bash("b1", "git push origin main"), result("b1", false, "")];
        let plain = |id| journal(id, "레인: 고친다", "## 검증\n화면을 봤다\n").to_vec();
        // 뒤의 일지가 말했다.
        let said = [
            push(),
            plain("j1"),
            journal("j2", "레인: 마무리", "main 에 푸시했다").to_vec(),
        ]
        .concat();
        assert_eq!(objection(&scan(&said)), None);
        // 실패한 올림은 일어나지 않았다.
        let failed = [
            vec![
                bash("b1", "git push"),
                result("b1", true, "Exit code 1\nrejected"),
            ],
            plain("j1"),
        ]
        .concat();
        assert_eq!(objection(&scan(&failed)), None);
        // 일지 → 올림은 보통의 끝맺음이다.
        assert_eq!(objection(&scan(&[plain("j1"), push()].concat())), None);
        // 견줄 일지가 없다.
        assert_eq!(objection(&scan(&push())), None);
        let delegated = [
            vec![call("a1", "Agent", serde_json::json!({"prompt":"x"}))],
            push(),
            plain("j1"),
        ]
        .concat();
        assert_eq!(objection(&scan(&delegated)), None);
    }

    /// 짚인 일지는 원장을 거쳐 화면 쪽으로 가고, 그 뒤에 일지를 고치거나 지우면 내려간다. 자리를 모르면 적지 않는다.
    #[test]
    fn a_flagged_journal_reaches_the_today_list_until_it_is_rewritten() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let rel = "20261212/Features_to_add/2200_feature_x.md";
        let file = root.join(".oculpm/journal").join(rel);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(&file, "## 검증\n봤다\n").unwrap();
        let f = std::fs::OpenOptions::new()
            .append(true)
            .open(&file)
            .unwrap();
        f.set_modified(std::time::SystemTime::now() - std::time::Duration::from_secs(60))
            .unwrap();

        let flagged = |journal: Option<&str>| ActionObjection {
            journals: vec![UnreportedJournal {
                title: "레인: 정리한다".into(),
                journal: journal.map(Into::into),
                actions: vec![FORCE_PUSH],
            }],
        };
        append_unreported(root, "c1", &flagged(Some(rel)), crate::clock::now());
        append_unreported(root, "c2", &flagged(None), crate::clock::now());
        let got = unreported_signals(root, 1);
        assert_eq!(got.len(), 1, "{got:?}");
        assert_eq!(got[0].journal, rel);
        assert_eq!(got[0].actions, [FORCE_PUSH]);

        f.set_modified(std::time::SystemTime::now() + std::time::Duration::from_secs(5))
            .unwrap();
        assert!(unreported_signals(root, 1).is_empty());
    }
}
