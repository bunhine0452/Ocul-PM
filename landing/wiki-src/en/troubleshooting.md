---
title: Troubleshooting
desc: When entries don't pile up, when you're looking for a screen 4.0 removed, when macOS asks for permission — common snags.
order: 14
updated: 2026-12-22
---

## No journal entries appear

Since 4.19 **a missing entry may not be a fault**: the rules ask for one only when something leaves no trail (why, what didn't work, what wasn't checked), and the app reads the rest from Claude Code's conversation record and shows it as "Auto". If even that line doesn't appear, check the list below.

Check these in order:

1. **Is the project tracked?** The project root needs a `.oculpm/` folder and an `AGENTS.md`. If not, press "Turn on recording" in Settings → This project.
2. **Is it terminal Claude Code?** A line appears on Today and in Journal within seconds of the conversation ending. If you see "Can't read Claude Code's conversation records", the record format changed: update the app. To have the next conversation inherit the plan, [install the plugin](/wiki/en/claude-code).
3. **Are the rules out of date?** When Settings → This project shows a newer version on the rules-file row, "Update" brings AGENTS.md to the latest spec.
4. **Another agent (Cursor etc.)?** The app reads conversations from Claude Code only, so other agents' work is kept through entries. Anything that reads AGENTS.md works as-is. For a dedicated rules file, add it to `[agents] active` in `.oculpm/config.toml` ([details](/wiki/en/agents)).

## I can't find Search, Discussions, Branch or Skills

4.0 removed them. The app has three tabs, Map · Plan · Terminal, and Today · Journal · Diff are panels on the map (Settings opens with ⌘,).

| You were looking for | Now |
|---|---|
| The Journal and Diff tabs (`⌘2` · `⌘4` up to 4.18) | panels on the map (`⌘1`) — click them, step with `⌃Tab`, or type the name in `⌘K` |
| Journal search | `/` in Journal |
| Code search | your agent's grep — the app's index is gone |
| Discussions | a plan's decision block. `.oculpm/discussion/` files are still there |
| A branch's recorded rate | "No entry" on Today and Diff |
| Managing skills and rules | the plugin and Claude Code itself |
| In-app AI · summaries · rollups | the agent in your terminal (`journal_search` · `journal_read`) |
| Tabs · menu-bar tray | one window = one project, ⌘O · ⇧⌘N |

## Not every file is on the map

When the place you picked has fewer buildings than your project has files, the files that change most get theirs first and the map says "M of N files". A denser neighbourhood holds more. You need the internet only while searching for or fetching a place; one you already have keeps working offline.

## The app's data shrank after updating

That's expected. The first launch after updating to 4.0 drops the 3.x code-index and embedding tables. It keeps an `ocul-pm.db.bak-v42` copy in the app data folder first, and Settings → App → Cache → "Compact" hands the freed space back to the disk. Entries and plans are markdown in your project and are not affected.

## macOS asks for access to files or other apps' data

That's normal. It helps to tell two gates apart.

- **Notarization** asks "may this app **run**?" Ocul is signed with an Apple Developer ID and notarized, so it passes.
- **A permission prompt** asks "may this app read **that data**?" — a separate gate, unrelated to notarization, and notarization doesn't make it go away.

It asks in roughly two cases.

**Your project is inside Desktop, Documents or Downloads.** macOS protects those, so reading files there needs one approval.

**A program the app launched reads a file.** When something the app ran for you — a program in the in-app terminal, or a custom command under "Open files in" — reads a protected folder, macOS attributes the access **to the app that launched it**, not the program.

**If it asked again after an update**, it does that once for a version whose signature changed. macOS ties approvals to the app's code signature, so a new signer voids the old approval.

You can revoke approvals any time in System Settings → Privacy & Security.

## Not listed here

Tell us in a [GitHub issue](https://github.com/bunhine0452/Ocul-PM/issues). Attaching `oculpm.log` from Settings → App → "Log folder" helps us catch it fast.
