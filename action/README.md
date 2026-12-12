# Ocul receipt — GitHub Action

Shows a pull request's **Ocul receipt** as one comment (kept up to date) and in the job summary:

- which changed files are in **no journal entry**
- which journal entries **ran a command** in their verification section, with the result line
- each plan's **last check command result**
- changes that **weaken the checks** — a test newly skipped (`.skip` · `.only` · `#[ignore]` · `pytest.mark.skip` …),
  fewer test lines, a deleted test file, a CI failure swallowed (`|| true` · `continue-on-error: true` · `set +e` ·
  `--passWithNoTests`), a lowered coverage threshold. Read from the diff's added and removed lines with the same rule
  table the app uses (`src-tauri/src/git/weakened_rules.json`); shown right under the head line, only when present.
- what the agents wrote they **could not check** (`Unverified:` / `미확인:` lines in a verification section), gathered as one *for a person to check* group

It reads the repository's `.oculpm/` records. No LLM, no Ocul app, no account — the same
deterministic receipt the app's 「영수증 복사」 and the VS Code extension's *Copy PR receipt* build.

```yaml
name: Ocul receipt
on: pull_request

permissions:
  contents: read
  pull-requests: write # for the one comment

jobs:
  receipt:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 0 # the receipt compares with where the branch left its base
      - uses: bunhine0452/Ocul-PM/action@main
```

## Linking commits to journals

Ocul never commits. When an agent commits for you, the journal rules (template v22) ask it to end the commit
message's trailer block with one line per entry:

```text
Ocul-Journal: .oculpm/journal/20261212/Bugs/0900_bug_fix-paste.md
```

The receipt adds every entry named this way to the entries this branch added or changed, so a change whose
entry was committed on another branch still counts as recorded. Only paths inside `.oculpm/journal/` are read.

## Inputs

| Input | Default | |
|---|---|---|
| `comment` | `true` | Write one PR comment and keep updating it. `false` leaves the receipt in the job summary only. |
| `fail-on` | *(empty)* | Comma-separated reasons to fail the job: `unrecorded` · `failed-check` · `no-journal`. Empty by default — the receipt points things out and blocks nothing. |
| `lang` | `en` | `en` or `ko`. |
| `base` | the PR's base | Ref to compare against. |
| `path` | `.` | Folder that holds `.oculpm/`. |
| `token` | `github.token` | Used only to write the comment. |

Outputs: `journals` · `proven` · `unrecorded` · `failing` · `weakened` (counts).

## What it touches

- Runs `git merge-base` · `git diff --name-only` · `git diff -U0` · `git rev-list --count` · `git log --format=%(trailers:key=Ocul-Journal,valueonly)` in the checkout.
- Reads `.oculpm/journal/**` and `.oculpm/planner/*.md`.
- Calls this repository's GitHub API to list and write **one** issue comment. Nothing else leaves the runner.
- On pull requests from forks the token is read-only: the comment is skipped with a warning and the receipt stays in the job summary.
- Text that comes from the repository (journal titles, result lines) is made inert before it becomes a comment — no mentions, no HTML.

## Developing

Source is `action/src/`; it reuses the extension's parsers (`extension/src/model/`), which share one
case table with the app (`src-tauri/src/git/receipt_cases.json`). The runner executes the committed
bundle `action/index.cjs`:

```bash
cd extension
pnpm test      # includes src/model/action.spec.ts
pnpm package   # type-checks and rebuilds action/index.cjs — commit it with the source
```

CI fails when the committed bundle differs from a fresh build.
