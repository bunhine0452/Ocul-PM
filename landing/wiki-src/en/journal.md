---
title: Journal
desc: When and how entries accumulate, the file layout, the verification box and change diffs, journal search, and unrecorded changes.
order: 5
updated: 2026-12-22
---

The work journal is why this app exists. It records what an agent did and why, as **markdown a human reads**. Longer than a commit message, shorter than meeting minutes.

## When entries happen

Records pile up in two ways.

**What the app reads.** When a Claude Code conversation ends, the app reads the title, changed files, checks with the results that came back, and commits from the conversation record on this machine and from git, and shows them as one "Auto" line. The agent doesn't have to write anything. A result it can't read is never counted as a pass; it says "Result unknown". Prompts, replies and command output are not copied.

**What the agent writes.** An entry only when something leaves no trail (rules template v24):

| What | Why it's needed |
|---|---|
| **Why** | Decisions and discarded options the code can't show |
| **What didn't work** | Approaches that failed, and the reason |
| **What wasn't checked** | One `Unverified:` line in the verification section |

When a conversation left an entry, the list shows the entry and not a second "Auto" line. The app can't read conversations from Codex · Cursor · Gemini CLI, so those agents also write down what changed and what checked it each time they finish something.

:::note
Keeping what didn't work is the point. Right before the next agent edits that file, the plugin hands it those reasons and dead ends, so it doesn't walk into the same wall.
:::

## File layout

```
.oculpm/journal/20260821/Bugs/0010_bug_session-attribution.md
                └ workday  └ category └ time └ type └ name
```

There are five category folders — `Bugs` · `Features_to_add` · `Errors` · `Refactors` · `Chores`.

## What's in an entry

Frontmatter holds facts a machine reads; the body holds prose a human reads.

```
---
type: bug
status: done
difficulty: high
created_at: "2026-08-21T00:10:14+09:00"
session_id: "20260821-002"
agent:
  id: claude-code
  version: claude-opus-5
files_touched:
  - path: "src/cache.rs"
    op: update
related: []
tags: [cache, dogfooding]
---

[x] cache: fix late invalidation

## Root cause
…
## Fix
…
## Verification
1–3 lines on how it was confirmed
```

- **Title** — `area: what changed`, one sentence, area included, within 40 characters. The area (1–12 characters) reuses a word the project already uses (e.g. terminal · MCP · CI · landing) and is kept as the first tag too, so the tag filter doubles as a per-area view. Don't join two phrases with a dash. The recording tool (`journal_write`) refuses any other shape and says how to fix it
- **status** — `planned` · `in_progress` · `done` · `abandoned`
- **difficulty** — `verylow` through `superhigh` (optional)
- **Body headings are fixed per type**: bug and error use root cause → fix; refactor uses motivation → summary of changes; feature uses what was added → how it flows. All of them end with a required **Verification** section.

:::tip
Verification is mandatory for one reason — the credibility gap between "I fixed it" and "I fixed it and here's how I checked." The result is not the agent's word but **the command that ran and its last line of output**.
:::

## The Journal screen

On the left, one row per entry under date headers — an entry with evidence (a command, or read) is a single line of title and time, and only exceptions (no verification · open · abandoned · parse warning) get a second line with a reason chip. Entries whose touched files are all gone from the project fold into "Entries about code that is gone" at the end of that day. On the right, the selected entry's detail, evidence first — verification box → body → inline diff per file → related entries. Above the list sit the search box and the filters: type (All · Bugs · Features · Refactors · Chores) · "Unverified only" · period (Last 14 days · All time).

- **Verification box** — pulls the command that ran and its last result line out of the Verification section. With no command evidence it shows a "No command" chip and calls the entry only a claim; when a human has read it and agrees, press **Mark read** (`v`)
- **Journal search** (`/` · `⌘F`) — titles · files · tags · body, by relevance (or newest first), each row with a line showing why it matched. Entries whose touched files are all gone sink to the end. 4.0 removed the Search screen; journal search lives here
- Keys listen only inside the screen — `j`/`k` move · `Enter` open · `v` mark read · `/` search

## Change diff — what actually changed at the time

Every entry **keeps the git diff from that moment**. In an entry's detail, each recorded file's line-level diff unfolds inline.

However many times that file changes later, **the diff attached to the entry stays as it was**. Changes spread across several commits are gathered into one entry.

:::note
If you see "no recorded changes for this entry," it's usually one of two things — it isn't a git repository, or the recorded paths weren't found in git history. In that case you can inspect current changes from the panel below.
:::

## Sessions — how entries are grouped

The app watches file changes and **opens a session** when an agent starts working, closing it after things go quiet. A session is roughly "one sitting" and is named by date and sequence, like `20260821-002`.

Entries are grouped by which session produced them. Even when an agent can't know the session number (writing the file directly from a terminal, say), the app **attributes it by write time**, so there's nothing for you to manage.

## Unrecorded changes

The app reconciles the file changes it observed against `files_touched` in entries and points at **changes no entry anywhere records** — as a pin under "To check" on Today, and as the "No entry" group in Diff.

- If everything changed today is recorded somewhere, **nothing shows** — no noise on clean days
- Temp files, editor artifacts, and agent internal state are never counted
- On Diff, **[Ask for an entry]** hands that file list to the in-app terminal's claude to record, and **[Write it myself]** opens the composer pre-filled with those files

Today also counts files changed by a Claude Code conversation the app read as recorded, so what shows up there is usually something edited by hand or by another agent.

## Working with entries

- **Mark read** — a human's read mark is stored with a fingerprint of the body at that moment; if an agent edits the body later, it stops counting as read and the button turns into "Read again"
- **Edit directly** — it's plain markdown; save and the app re-reads it

:::warn
`.oculpm/index/` is an app-managed cache — don't edit it. Everything else (`journal/`, `planner/`, the `discussion/` 3.x created …) is yours, and the app never deletes it.
:::

## Next steps

- How the planning side works → [Plan](/wiki/en/planner)
- Nothing being recorded → [Troubleshooting](/wiki/en/troubleshooting)
