---
title: Claude Code
desc: The three places terminal Claude Code meets Ocul — the rules file, the plugin (hooks · MCP tools · commands), and the app's screens.
order: 9
updated: 2026-12-22
---

In Ocul, Claude Code runs **in your own terminal**. The app's place is to receive what the terminal `claude` does as **record · evidence · plan**, and to unfold only what a person must see. The app calls no LLM.

| Place | What it does | Install |
|---|---|---|
| **Rules file** `AGENTS.md` | Tells the agent to write an entry only for what leaves no trail (why, what didn't work, what wasn't checked). It never asks for what the app can read (template v24) | Automatic when you turn recording on |
| **Plugin** `oculpm` | Hooks (session start · right before an edit · end) · MCP recording tools · commands — memory arrives **when it matters** | The two lines below |
| **App** | When a conversation ends it reads what was done from the conversation record on this machine and from git and shows it on one line, and puts conversations that ended while failing, failed check commands and entries without evidence on Today | Just download it |

## Install the plugin

You don't need the plugin to keep what was done — the app reads the conversation record. What the plugin adds is **the other direction**: plans and memory reach the next conversation. A new conversation inherits the plan and its last result, and right before it edits a file it gets that file's past bugs, the reasons on record and what didn't work.

Two lines inside the terminal `claude`:

```
/plugin marketplace add bunhine0452/Ocul-PM
/plugin install oculpm@oculpm
```

:::tip
The same commands sit in the app under **Settings → Agents** with copy buttons. When projects are on an older version than the app, "Update all" there and in Today brings their rules and plugin up to date in one click; the plugin command runs in the in-app terminal.
:::

Once installed:

- **Start hook** — for each recently updated plan: done condition · check command · **last result** · open items, plus the last three entries, go into the starting context. You don't explain yesterday again
- **Before-edit hook** — when this conversation is about to edit a file for the first time, it hands over that file's recent bugs, the reasons in earlier entries and what didn't work. It never blocks
- **End hook** — speaks up once if a plan item was closed without running its check command. A conversation the app could read is not held back for lacking an entry; only when the record can't be read does it ask for one, once
- **Notification hook** — when Claude waits for you (Notification), a "Waiting" row ("Outside terminal") appears under "To check" on Today in the app, plus an OS notification if the window is in the background
- **8 MCP tools** — `journal_search` · `journal_read` · `journal_write` · `plan_status` · `plan_update` · `plan_create` · `project_init` · `ask_user` (asks for your decision on Today in the app and waits for the answer, up to 25 minutes)
- **Commands** — `/oculpm:inception` (what happens next → four depth questions → the field's methods → a hard numeric goal → a plan whose first item is a check command that is red now) · `/oculpm:next` (claim the item as `[~]` → implement → check command → entry → plan; with `until-done`, until the check command passes) · `/oculpm:help`

It is all configured globally under `~/.claude`, so it works in **every project** (it records only where `.oculpm/` exists). The `.oculpm/` folder exists once you turn recording on in the app, and the recording tools (MCP) ship inside it, so the app is needed once. You also need Claude Code and git (Git Bash on Windows); if entries don't arrive, see “Journal entries not arriving” in Settings → Agents. More on the [plugin page](/en/plugin).

## The result line

An agent that ran the check command logs the result as a `plan_update` note, one line: `verdict ✓|✗ <last line of output>` (`판정` in Korean). The start hook and the Plan screen read that line by the same rule and show it as the "last result". More in [Plan](/wiki/en/planner).

## What the app hands to your terminal

- **[Run in terminal]** (Plan screen · `r` on Today) — opens a new session in the in-app terminal and starts `claude` with a prompt that picks up the next item. If the `claude` command isn't found, it says so.
- **[To the end (/goal)]** — starts `claude` and, once it waits for input, hands the plan's done condition and check command to Claude Code's `/goal`. It keeps going until the condition holds.
- **"Send to Claude"** (entries · plan items · changed files · diff notes · terminal output selected with `⌘L`) — puts text carrying that context into an in-app claude session, opening a new one if there is none; while Claude is working it waits in line and goes in when Claude stops.
- **Diff [Ask for an entry]** — asks for an entry covering the files no entry mentions.
- **Today's hand-off buttons** — "Check again" (rerun a check command and log the result to the plan) · "Ask for an entry" (a conversation that ended without one and that the app couldn't read) · "Have Claude fix it" (one that ended while failing) · "Ask Claude to push" (commit and push) · "Hand off in terminal" before the first entry (a first task) start `claude` in a new session with a prompt for that job. With no plan at all, the Plan screen's [Plan it in the terminal] hands over `/oculpm:inception` the same way.
- **The Plan's [Run in shell]** — shows the full check command in a confirm dialog and only then runs that one line in a new shell session. Writing the result line is still Claude's job.

The app writes into a terminal only when you press a button like these, and never into a terminal outside the app. The other direction — Claude asking you — is the `ask_user` tool: the question shows up on Today, and the answer you pick or type goes straight back to Claude.

## Summary — what should I install?

- **You use Claude Code in a terminal** → install the plugin with the two lines above. Without it the work is still kept, but the next conversation doesn't inherit it.
- **Codex · Cursor · Gemini CLI** → [Other agents](/wiki/en/agents).
