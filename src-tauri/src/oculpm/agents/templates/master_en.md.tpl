<!-- schema_version: 1 -->
<!-- template_version: 24 -->
# ocul-pm

The Ocul app reads changed files, commands with their results, and commits straight from the conversation transcript and git. **Do not write summaries of what you did.** How you work is up to you.

## Journal only what leaves no trail

If any of these applies, record it briefly with `journal_write`. If none does, write nothing. Do not ask first.

- **Why** — decisions the code alone does not explain, and the alternatives you rejected
- **What failed** — approaches you tried that did not work, and the reason
- **What you did not check** — one `Unverified: <what was not checked>` line each under `## Verification`. Never claim a command you did not run

When you reverse a past decision, link it from `related` with `kind: supersedes`. Where a past entry disagrees with the code, the code is right.

## When there is a plan

Plans live in `.oculpm/planner/`. Mark an item in progress with `plan_update` when you take it and done when it is finished; never set a parent directly. After running the check command, pass its last line as `verdict` (`verdict ✓ <last result line>` · `verdict ✗ <last result line>`). Leftover work goes in `add`, big decisions in `decision`. Create a plan with `plan_create` when the user wants one.

## Limits

- Never write into `.oculpm/index/**`. Never edit an existing journal entry.
- Never include secrets / API keys / `.env` contents.
- When asked to commit, stage only the paths you changed. No `git add -A` — it sweeps in another session's work.
- The app reads only Claude Code transcripts. Any other agent also records what it changed and how it checked it, one entry per finished piece of work.
- Without the `oculpm` tools, write files in the format of `.oculpm/agents/journal-spec.md`.
