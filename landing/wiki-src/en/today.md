---
title: Today
desc: The first panel on the map when you open the app — "To check N", entries finished without verification, and "Today's route".
order: 4
updated: 2026-12-22
---

The first panel on the [map](/wiki/en/screens) when you open the app (`⌘1`). The principle is **show only the exceptions** — what a person must see comes first, and everything else stays one line each. 3 entries a day or 60, it's the same screen.

## Layout

It runs top to bottom: **To check N** → **Finished without verification** → **Today's route**. Each row starts with the same pin the map shows, and pointing at a row lights up its files on the map. The number next to the Map tab in the top bar is the number to check. From anywhere, `⌘E` goes to the next one.

## Numbers at the top

Under "To check N" they read like "Your turn 3 · From other machines 2 · Not on other machines 4". A zero isn't shown, and each number takes you to what it counts.

- **Your turn** — human-owned (`[user]`) items in your plans. Opens that plan
- **From other machines** — entries written on another machine or by a teammate, among the commits pulled today. Opens the newest. With none, in a repository that has received records from elsewhere before, it shows how many days since the last pull or push once that is more than a day — the app never fetches
- **Not on other machines** — journal and plan files not committed or not pushed yet. Opens Diff, and "Ask Claude to push" beside it asks Claude in the in-app terminal to commit and push — the app itself never pushes

## To check

Most urgent first, each row with its state in a word. When it is empty, one calm paragraph remains — but if something couldn't be read, it doesn't claim there is nothing.

| State | When it shows | Buttons |
|---|---|---|
| **Question** | Claude asks for your decision through the plugin's `ask_user` tool | the answers to pick · an answer box — it goes straight back to that Claude |
| **Waiting** | Claude in the in-app terminal waits for you, or Claude in an outside terminal does ("Outside terminal", via the plugin's Notification hook) | Open in terminal (in-app) · Dismiss (outside) |
| **Failed** | A plan's last result is `✗` | Check again · Have Claude fix it · Open plan |
| **Ended while failing** | A Claude Code conversation ended with a failing check | Have Claude fix it · See what it did |
| **Edited** | The last result is `✓`, but a file that plan covers was saved again after it | Check again · Open plan |
| **Other OS** | The newest `✓` ran on another OS and hasn't run on this machine yet | Check again · Open plan |
| **No entry** | A file changed today that no entry mentions, or a conversation that ended without an entry and that the app couldn't read | View changes (files) · Ask for an entry (conversations) |
| **Blocked** | A plan item is `[!]` | Open plan |
| **Weakened** | Today's changes weaken the checks, by removing or skipping tests | View changes |
| **Denied** | Claude Code's auto mode denied an action | Dismiss |
| **Unreported** | A big action the conversation took (a push, say) is in none of its entries | Open entry |
| **Rules** | The rule files loaded into every conversation are heavy, have grown, name missing files, or a model you haven't used here before starts working | Have Claude trim them · Keep as is |
| **Unreadable** | Claude Code's conversation record changed format and the app can't read it — until it catches up, Claude is asked for entries | Check for updates |
| **Older** | Some projects, this one or others, are on older rules or an older plugin than the app | Update all |
| **Plugin** | This project's plugin is newer than the app | Check for app update |
| **Next** | The last row — the plan's next item | Run in terminal |

"Check again" has Claude, in a new session of the in-app terminal, rerun that plan's check command on this machine against the current code and log the result to the plan — the app never writes the ✓ itself.

If Claude starts waiting while the window is in the background, an OS notification arrives too (macOS asks for notification permission the first time).

## Next

The last row of "To check" is the plan's next item (the first `[ ]` that isn't human-owned) with one "Run in terminal" button — `claude` picks it up in a new session on the [Terminal](/wiki/en/screens) tab. `r` does it too. To hand off to the end, use "To the end (/goal)" on the Plan screen.

## Finished without verification

Bug · feature · refactor entries with no command under Verification, or whose content changed after you read them, in one group. **Mark read** (`v`) on each row, **Mark all read** on the group header. Click a title to open the entry. Past five rows, "N more" opens Journal filtered to "Unverified only".

## Today's route

The work that ended today, in time order. Each row's pin holds the number of files it changed, with the check result in a word beside it. Work that left an entry and **conversations that ended without one, read by the app from their record**, share one line. Click a row to open the entry, or what that conversation did.

## Keys

Only inside the panel — `j`/`k` move · `↩` first action · `⌘↩` second action · `v` read · `r` run the next item in the terminal · `Esc` leave the list.

:::note
Before the first entry, three steps to your first record show here — connect an agent · hand off a first task · first entry. The corner sky, seven-day bars and the by-plan / by-time switch that 4.18 still had were removed in 4.19. Outside weather, if you turned it on, stays in a corner of the map.
:::

## Next steps

- How entries pile up and what the verification box reads → [Journal](/wiki/en/journal)
- Where check results and "Next" come from → [Plan](/wiki/en/planner)
