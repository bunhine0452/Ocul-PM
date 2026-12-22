---
title: Shortcuts
desc: Screens, windows, and the keys on Today, Journal and Terminal.
order: 16
updated: 2026-12-22
---

`⌘` numbers come from the top-bar tab order automatically — what each screen does is in the [Screens tour](/wiki/en/screens). On Windows · Linux, `Ctrl` replaces `⌘`. Press `⌘/` in the app for the full table — the keys inside the Plan and Diff screens are there too.

## Anywhere

| Key | Action |
|---|---|
| `⌘K` | Command palette — finds terminal sessions (waiting first) · screens · actions (all shortcuts · open folder · open in your editor · project color …) · projects · plans · entries and opens them. Korean initial consonants work too (`ㅇㅈ` → Journal) |
| `⌘J` | Jump to the waiting session — the one that has waited longest first, again for the next. If none is in this window, it brings forward another project window that has one (`Ctrl+Shift+J` inside the terminal on Windows · Linux) |
| `⌘E` | Jump to the next thing to check — in Today's order, again for the one after (`Ctrl+Shift+E` inside the terminal on Windows · Linux) |
| `⌘1` – `⌘3` | Jump to a tab — `⌘1` Map · `⌘2` Plan · `⌘3` Terminal |
| `⌘,` | Settings |
| `⌘[` / `⌘]` | Back / forward between screens — like a browser |
| `⌘/` | Shortcut cheatsheet |
| `?` | Keys for this screen — only the current screen's keys in a small sheet (a plain character inside text fields and the terminal). Press again to close; "All shortcuts" opens the full table |
| `⇧⌘C` | Copy receipt — on Today, an entry's detail, and Diff (`Ctrl+Shift+C` on Windows · Linux). On an entry's detail it copies that one entry |
| `⌃Tab` / `⌃⇧Tab` | Next / previous screen — Today → Journal → Diff → Plan → Terminal |
| Two-finger swipe | Back / forward between screens (trackpad) |

## Windows

One window is one project — there are no tabs.

| Key | Action |
|---|---|
| `⌘O` | Recent projects — type to filter; if it is already open, its window comes forward |
| `⇧⌘N` | New window (start window) |
| `⌘W` | Close window — in the terminal with several sessions, the selected session first. On macOS the app stays alive after the last window; a Dock click reopens |
| `⌥Tab` | Recent window — tap for the previous one, hold for the list in most-recent order (Ctrl+backtick on Windows · Linux) |
| `⌥⌘1` – `⌥⌘9` | Project windows in most-recent order — without opening a list. The current window has no number (`Alt+1` – `Alt+9` on Windows · Linux) |

## Today · Journal

These are panels on the map. The keys listen only inside that panel.

| Key | Action |
|---|---|
| `j` / `k` | Next / previous item |
| `Enter` | Today — the row's first button (Check again · Open plan · View changes …; a question opens its answer box) · Journal — open the detail |
| `⌘↩` | Today — the row's second button |
| `v` | Mark read — on Today the unverified entry row, on Journal the selected entry (again to unmark) |
| `r` | Today — run the next item in the terminal |
| `/` · `⌘F` | Journal — journal search |

## Map

| Key | Action |
|---|---|
| Arrow keys | Move the map |
| `+` / `−` | Zoom in / out |

## Terminal

| Key | Action |
|---|---|
| `⌘T` | New session |
| `⌘D` / `⇧⌘D` | Split the selected pane right / down — as often as you like |
| `⌥⌘` + arrows | Move between panes |
| `⇧⌘↩` | Expand the selected pane · restore |
| `⌘F` | Find in output |
| `⌘L` | Send the selected output to Claude |
| `⇧↩` | New line in Claude · Codex input — plain `Enter` in a shell or vim |
| `⇧⌘[` / `⇧⌘]` | Previous · next session |
| `⌘=` / `⌘-` / `⌘0` | Larger · smaller · default text |
| `⌘W` | Close session (when there are several) |

On Windows · Linux the shell owns `Ctrl+letter`, so terminal keys add one more `Shift` — `⌘T` is `Ctrl+Shift+T`, `⌘D` is `Ctrl+Shift+D`, `⇧⌘D` is `Ctrl+Alt+Shift+D`. Moving between panes is `Ctrl+Alt+arrows`, switching sessions `Ctrl+PageUp` / `PageDown`, text size `Ctrl+=` · `Ctrl+-` · `Ctrl+0`, and copy · paste `Ctrl+Shift+C` / `V`.

:::note
The in-app terminal was removed on 2026-10-28 and came back, smaller, on 10-29 — sessions live inside the app and end when the window closes. `r` on Today and the Plan screen's [Run in terminal] · [To the end (/goal)] open `claude` in a new session. The editor and agent chat screens did not come back.
:::
