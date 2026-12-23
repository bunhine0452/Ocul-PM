<div align="center">

<img src="landing/banner-en.png" alt="Ocul: Not “all done” — a receipt. The app on the right: the project on a map of Seongsu-dong, Seoul." width="100%" />

<img src="landing/demo-en.gif" alt="Ocul demo: answer Claude's question on the map's Today panel, Claude receives it in the terminal and records an entry and a result, then Journal, Diff and Plan" width="100%" />

<sub>Real screens, filled with this repository's journal; only Claude's question is demo data. Running the agent in your own terminal leaves the same records.</sub>

<h3>Not “all done” — a receipt.</h3>

<p>When Claude Code or Codex says “done”, see what changed and which command proved it — and trust it, or push back, in three minutes. Local Markdown, no account. Every time a coding agent finishes, <b>what it changed and the command that checked it</b> are kept in your project folder as Markdown. Ocul puts <b>only what isn't proven</b> in front of you — failed check commands, entries without command evidence, changes no entry mentions.<br/>
With Claude Code, turn recording on in the desktop app and add two plugin lines. Codex · Cursor · Gemini CLI record through one rules file. No server, no account, and the app never calls an LLM.</p>

[![CI](https://github.com/bunhine0452/Ocul-PM/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bunhine0452/Ocul-PM/actions/workflows/ci.yml)
[![Latest release](https://badgen.net/github/tag/bunhine0452/Ocul-PM?icon=github&label=download&color=12a06b)](https://github.com/bunhine0452/Ocul-PM/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/bunhine0452/Ocul-PM/total?color=12a06b&label=downloads&cacheSeconds=3600)](https://github.com/bunhine0452/Ocul-PM/releases)
[![Platform](https://img.shields.io/badge/macOS-Apple%20Silicon-111?logo=apple)](https://github.com/bunhine0452/Ocul-PM/releases/latest)
[![Windows beta](https://img.shields.io/badge/Windows-x64%20beta-111?logo=windows)](https://github.com/bunhine0452/Ocul-PM/releases/latest)
[![Linux beta](https://img.shields.io/badge/Linux-x64%20beta-111?logo=linux&logoColor=white)](https://github.com/bunhine0452/Ocul-PM/releases/latest)
[![Built with Tauri 2](https://img.shields.io/badge/Tauri-2-24C8A0?logo=tauri&logoColor=white)](https://tauri.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-support-FF5E5B?logo=kofi&logoColor=white)](https://ko-fi.com/beachcombers)

<a href="https://www.producthunt.com/products/ocul-pm?embed=true&amp;utm_source=badge-featured&amp;utm_medium=badge&amp;utm_campaign=badge-ocul-pm" target="_blank"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1237239&amp;theme=dark"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1237239&amp;theme=light" alt="Ocul — find us on Product Hunt" width="250" height="54" /></picture></a>

[oculpm.com](https://oculpm.com/en) · [Wiki](https://oculpm.com/wiki/en) · [Download](https://github.com/bunhine0452/Ocul-PM/releases/latest) · [Changelog](CHANGELOG.md) · [Issues](https://github.com/bunhine0452/Ocul-PM/issues)

[한국어](README.md) · English

</div>

---

When an agent finishes, it says "all done". Whether the tests really passed, which files it changed and why, what it skipped — none of that is in the sentence. To check, you reread the diff and the logs from the top, and tomorrow's new conversation doesn't even have that context.

Starting takes three steps. ① [Download the app](https://github.com/bunhine0452/Ocul-PM/releases/latest) (macOS; Windows · Linux in beta), open your project folder and turn recording on — that creates `.oculpm/` and the rules file, and the plugin's recording tools ship inside the app. ② Run the two plugin lines in a terminal (inside Claude Code: `/plugin marketplace add …` · `/plugin install …`). ③ Restart any Claude that was open.

```text
claude plugin marketplace add bunhine0452/Ocul-PM
claude plugin install oculpm@oculpm
```

What you need: the [Claude Code](https://code.claude.com) CLI (`claude` runs in your terminal) · `git` (to match changes against entries) · on Windows, Git for Windows (Git Bash). The plugin only acts in projects that have `.oculpm/`, and without the app nothing creates that folder.

**If entries don't arrive**, check in this order — Settings → Agents shows "To fix" and a "Journal entries not arriving" row that point at the same things. ① Is the plugin on for this project (`/plugin` inside Claude)? ② Is the app where it was installed, e.g. in Applications (the plugin finds the app's recording tool there)? ③ Is the app's live refresh still on? ④ Does the project have `.oculpm/` (without it hooks and tools do nothing — turn recording on in the app)? ⑤ Does `claude` open from your PATH?

Ocul leaves a receipt instead of that sentence. Plant a single rules file (`AGENTS.md`) in your project folder and the agent writes a markdown journal entry to `.oculpm/journal/` for what leaves no trail (why, what didn't work, what wasn't checked). Changed files, checks with the results that came back, and commits are read by the app straight from Claude Code's conversation record and git. The next conversation receives those entries and the remaining plan — done condition · check command · last result — as its starting context and carries on. From that record the app unfolds **only what a person needs to look at**: failed check commands, conversations that ended while failing, entries without command evidence, changes no entry mentions, blocked items, decisions that are yours to make. Work that has its evidence stays on one line. Because the source of truth is plain markdown, it commits alongside your code and stays readable without the app.

There is no server. Your data lives in the project's `.oculpm/` folder and a local SQLite cache, **the app calls no LLM, and its screens (the webview) reach no outside host.** The only things that leave your machine are the ones you start — the update check, links you click (your OS browser opens them), and, when you search for or pick a place for the map, the name you typed and the tile numbers around it (OpenStreetMap · OpenFreeMap). One more exists only if you turn on Outside weather in settings: the latitude and longitude of the place you pick go to a weather server (open-meteo.com). It is off by default. The full list, countable for yourself, is at [oculpm.com/privacy](https://oculpm.com/privacy), and the build keeps it honest (`src-tauri/tests/egress_inventory.rs`).

> **The promise is eleven sentences** — [docs/PROMISE.md](docs/PROMISE.md) (Korean). What a conversation did is kept even when the agent writes nothing, it shows up in seconds, a diff is attached, Today unfolds only what you need to look at, the next conversation inherits the done condition · check command · last result, and the data never leaves your machine. The app has three tabs — **Map · Plan · Terminal** — and Today, Journal and Diff are three panels on the map (Settings opens with ⌘,; a start window shows when no project is open). One principle: **show only the exceptions** — the screen grows with what a person must see, not with how much the agent did, so someone with 3 entries a day and someone with 60 use the same screen with no modes. What was removed, and the measurements behind it, are in that document too.

## One round trip — work · entry and result · resume

This one round trip matters more than any feature list. Try it in the project you actually work in.

1. **Work** — ask Claude Code in your terminal for something, the way you always do. Pick the folder in the app and turn recording on to plant `AGENTS.md`; [two lines in `/plugin`](#the-claude-code-plugin) add the hooks and the recording tools.
2. **Entry and result** — when the work is done the agent writes its entry, and with the app open it appears in Journal and Today within seconds. An entry whose verification section has no command and last result line lands in Today's "Finished without verification". Running the plan's check command leaves one line, `판정 ✓|✗ <last line of output>` (`verdict ✓|✗` in English; the app shows it as “Check passed / failed”), which becomes the "last result" right under the plan's title.
3. **Resume** — open a new conversation the next day and the plugin's SessionStart hook loads the recent plans' done condition · check command · last result · open items and the last three entries into the starting context. [Run in terminal] on Today and Plan (`r` on Today) has `claude` pick up the next item in a new session of the in-app terminal, and [To the end (/goal)] hands the plan's done condition and check command to Claude Code's `/goal`, so it keeps going until the check command passes. You don't explain yesterday again.

This round trip is checked by a person on every release, on the **terminal Claude Code + oculpm plugin** path. Other agents (Codex · Cursor · Gemini CLI …) do steps 1–2 from the rules file alone (Codex has hooks too) — the tier table under [Supported agents](#supported-agents) spells out the difference.

## Why results get better — a place for the five principles of using agents

How to use a coding agent well is close to settled. [Anthropic's Claude Code guide](https://code.claude.com/docs/en/best-practices), [Simon Willison's agentic engineering patterns](https://simonwillison.net/2026/Feb/23/agentic-engineering-patterns/), [Sonar's 2026 developer survey](https://www.sonarsource.com/company/press-releases/sonar-data-reveals-critical-verification-gap-in-ai-coding/) and [METR's productivity measurements](https://metr.org/blog/2026-02-24-uplift-update/) say the same five lines. The problem is that all five vanish on `/clear`, and Ocul is where those five questions survive the session boundary ([Rieseberg's altitude, depth and range](https://felixrieseberg.com/how-to-be-more-ambitious-a-tutorial-for-humans-with-models/), as is).

| Principle | Source | Where it lives in Ocul |
|---|---|---|
| ① Write a **done condition** as an outcome before code | Anthropic "write the spec first" | One `**Done when:**` line per plan — not a to-do, but "what must be true to be done, and what should happen next". The session-start hook ships it before the items, and the Plan screen shows it right under the title |
| ② Give the agent **something that passes or fails** | Anthropic "something it can run that comes back pass or fail" · Willison "first run the tests" | The plan's `**Check:**` command. Its result is logged as `verdict ✓|✗ <last line>` and the start hook and the Plan screen read the "last result" by the same rule — all items closed is not done until the check command passes. `/oculpm:inception` makes that command in the first item and shows it red now |
| ③ Take **the command and its output**, not a claim, as evidence | Anthropic "'All tests pass' tells you very little" | The entry's verification section. An entry with no command evidence lands in Today's "Finished without verification", and the verification box in Journal calls it "a claim" |
| ④ Green tests are not a running program — **run it** | Willison "passing tests don't mean the server boots" | What the app reads from the conversation record is the result the command returned, not the words "it passed". When it can't read one it says "Result unknown" rather than counting a pass, and what wasn't checked stays in the entry as an `Unverified:` line |
| ⑤ An **outside judge** decides | Sonar: 96% distrust, 48% always check · METR: feeling ≠ measurement | The app reads check commands and their results straight from the conversation record: what was run, not what was claimed. A conversation that ended on a failing check is first on Today. The target for the share of entries with outside-judge evidence is a number in [PROMISE.md](docs/PROMISE.md) (97%) |

What it doesn't give is written down too. Ambition itself is the human's job — Ocul doesn't write the done condition for you and doesn't decide pass or fail for you. It asks and points; it never blocks.

## 🚀 v4.20 — Bring every project up to the new rules in one click

Updating the app never changed the rules (`AGENTS.md`) or the plugin in your other projects: each kept its older copy. Now, when a project falls behind, Today shows one row, and a single **[Update all]** brings the rules and the plugin up to date everywhere.

- **It runs where you can see it** — the app replaces the rules itself, and `claude plugin update` runs for each project in the in-app terminal. The "All projects" row in Settings names what is behind and where.
- **Rules you edited are never overwritten** — if they differ from what we shipped, they stay, and the app says so.

## v4.19 — Your project becomes a map of a real neighbourhood

Open a window and a real neighbourhood appears. A folder is a district and a file is one real building. Buildings your agent changed today light up, and whatever needs your eyes stands there as a pin.

- **You pick the place** — click the place name under the map and search for a neighbourhood, park or station. Each project has its own; until you pick one, it sits in Seongsu-dong, Seoul, which ships with the app.
- **Three tabs** — Map (⌘1) · Plan (⌘2) · Terminal (⌘3). Today, Journal and Diff are now three panels on the map. "Changed often" colours the last 30 days, and clicking a building shows the work and commits that touched it.
- **It's kept even when the agent writes nothing** — a Claude Code conversation that ends without an entry still gets its line. The app reads the title, changed files, checks with the results that came back, and commits from the conversation record and git. One that ended while failing comes first.
- **Short rules, timely memory** — rules template v24 no longer asks an agent to write down what the app can read. Right before it first edits a file, the agent gets that file's recent bugs, the reasons on record and what didn't work.
- **One more thing that leaves** — only when you search for or pick a place: the name you typed and the map tile numbers around it. Never change the place and nothing goes out.

## Earlier releases at a glance

The per-release narrative is in the [web changelog](https://oculpm.com/changelog) and [CHANGELOG](CHANGELOG.md). Below, one line per theme — many of these screens were removed on 2026-10-28 and in 4.0; the reasons are in [PROMISE.md](docs/PROMISE.md).

- **Says when claude is installed twice** (4.18) — when Ocul's terminal starts Claude and finds two or more installs with different versions, it names the path and version this terminal runs and the install that differs, once. It reads files only: no command, no network.
- **Old journal entries no longer read as today's truth** (4.17) — `.oculpm/.ignore` keeps past journals out of code search (give the path and they are still found), an entry marked `supersedes` makes `journal_search` send the reversed entry to the back and `journal_read` say so before the body, rules template v23: where a journal and the code disagree, the code is right.
- **Flags weakened checks, and a keyboard-first new look** (4.15 · 4.16) — a "Weakened" row for skipped tests and swallowed failures, unreported actions and a command ledger, the `Unverified:` line and the `Ocul-Journal:` commit trailer, ⌘E to the next thing to look at, a pre-merge line in Diff, "Continue this conversation" from a journal, and a new look with a 15px body, one ground and keycap hints. 4.16 fixed four small defects; 4.16.1 fixed 78 across the terminal, locks and agent tools.
- **Words checked against deeds, and a new Today** (4.14) — written commands compared with what the conversation ran, a PR receipt GitHub Action, a heads-up when a sibling conversation touched the file, a Today that opens with the count · the last 7 days · a corner sky, outside weather (off by default), a cooler light theme.
- **Something developers and AI users can love** (4.13) — "connected" only when this project has an enabled install, `plan_update` for items · decisions · check results, MCP registration for Cursor · Gemini CLI, "since I last looked", keep-awake, five screens that show exceptions first. 4.13.1 cleans up on ⌘Q; 4.13.2 stops the terminal image preview from stuttering.
- **Keeping up when agents run ahead** (4.12) — the plugin's MCP tools on Windows too, one nudge when an item closes without running the check, actions auto mode denied · new kinds of waiting, files you only pulled are not "changed since the pass", screens that stay quiet at volume. 4.12.1 keeps Windows updates from stopping at "couldn't close Ocul-PM".
- **More exact, quieter, faster** (4.11) — a terminal built for Claude Code (Shift+Enter newline · sessions named after their conversation · no freeze on big output · cleaned pastes), ⌘J to the waiting session, Today in one column, an exact diff with "viewed", "Run in shell" for the check command, a Claude Code theme file
- **A smoother Windows install and update** (4.11.2) — a % bar while downloading and "Updating Ocul" while it swaps, waiting for a running claude in the terminal before swapping, updates no longer logging sessions as crashes, and an installer that looks like Ocul (art · welcome text · "Open Ocul now").
- **Working across a Mac and a Windows PC** (4.10) — a ✓ pulled in from another machine reads "Not checked here" (the result line ends with the OS it ran on), "Only on this machine" on Today (uncommitted changes · unpushed commits), the project colour follows the repository through `.oculpm/config.toml`, and an older app no longer writes the journaling-spec file (`journal-spec.md`) back.
- **Windows: Korean typed twice in the terminal, SessionEnd hook cut off** (4.9.3) — the pane where you pressed Alt+V entered every Korean syllable twice, and the plugin hook cut off with "Hook cancelled" when Claude Code exits (it now ends in 0.24s and writes the result and record after).
- **Queue messages while Claude works** (4.9) — "Send to Claude" waits while Claude is working or asking, then goes in ("Send now" ⇧⌘↩), nested repositories' `.gitignore` are followed, and one update check for the whole app.
- **Lighter on Windows: terminal · git · plugin hooks** (4.9.2) — a terminal that keeps up during builds, git usually started 0–1 times, the plugin's session-start hook from 20s+ to under 2s, and an installer without the Visual C++ Redistributable.
- **Windows: one title bar with the app, PowerShell 7 in the terminal** (4.9.1) — minimize · maximize · close in the top bar's corner, PowerShell 7 when `pwsh` is installed, a running terminal asks before it closes, and records that failed with "Access is denied".
- **Arrange 2–6 windows, pick your app icon** (4.8) — layout buttons in the ⌘O list arrange your 2–6 most recent windows (⌥⌘T does six), nine app icons (macOS), the start window as a table whose columns line up, previews for terminal image paths that wrap, and a narrow-window top bar that measures and folds one step at a time.
- **Switch windows with ⌥Tab, each window in its own colour** (4.7) — the ⌥Tab window switcher (a tap goes to the previous window), the whole top bar in the project colour, and a fix for uncoloured projects' dots following the current window's colour.
- **Windows side by side, screens like a receipt** (4.6) — ⌥⌘T tiles project windows at the same width, VS Code opens per project, the project colour tints the whole window, colour only for exceptions (the "receipt" rule, DESIGN.md), and a fix for background windows showing blank.
- **Ocul and VS Code, as a pair** (4.5) — project colours on the VS Code title bar, open an entry's changed files in VS Code, "Open in Ocul" from the extension, the Ocul VS Code extension 0.3.0 (panel · one status-bar item · a waiting notification), and finding updates as soon as you're back online (4.5.1).
- **Many windows, many terminals, at your fingertips** (4.4) — project colours (a band across the top · a dot before the name · the ⌘O list), ⌘W closes the terminal session first, a working session asks before it closes, ⇧⌘[ ] between sessions, ⌘= ⌘- ⌘0 text size, type to filter ⌘O.
- **Stale passes flagged, the terminal in many panes** (4.3) — Today flags files saved again after a ✓ check, plus the re-fix warning (plugin) · PR receipt · teammates' entries · the result line, terminal split panes · find, Open in VS Code · the waiting window · the Ocul VS Code extension 0.2.0 (4.3.1 · 4.3.2).
- **Pick from several, comment per line** (4.2) — run one task in 2–4 worktrees of claude and pick by evidence, line notes → Claude (Fixed · Open on their own), drag from Finder · image previews, windows down to 480pt, entry titles as "Area: what was done".
- **Talking with Claude, and the name is Ocul** (4.1) — the visible name Ocul (the install name stays), one line on Today plus an OS notification when Claude waits, answering Claude in the app through the MCP tool `ask_user`, "Send to Claude" · `/goal`, ⌃Tab · ⌥⌘1–9, a first-run guide.
- **Five screens, exceptions only** (4.0) — Today · Journal · Plan · Diff · Terminal (Settings is ⌘,) remain, and Today unfolds only failed check commands · entries without evidence · unrecorded changes · blocked items · decisions that are yours. A plan ends at its **last result** (the check command's last result line), not its items. The app calls no LLM (summaries · rollups · automation · semantic code search are gone), one window = one project, rules template v20.
- **Records you can trust** (3.2 → 3.17) — a review is bound to the content it saw (3.2), two processes can no longer overwrite the same entry (3.2), an "evidence" grade on every entry and a plugin-version check (3.15.1), done condition → check command at the head of every plan (3.16), a start hook that hands the last entries to the next session (3.4), and finding and linking at 700 entries (3.4).
- **Safe to open someone else's repository** (3.8 → 3.11) — repository settings alone never start background work, secret masking is always on, symlinks can't reach outside the project, a CSP on the screens, and repository-chosen commands run only after you trust the project.
- **Windows · Linux beta** (3.6 → 3.13.7) — only OSes whose build passes install → launch → real-app E2E on CI runners ship. Releases go CI-green tag commit → draft → signature, notarization and updater-signature checks → public (3.2).
- **Shrinking** (3.7 → 3.13.6) — the Sessions (A2A) screen (3.7), Notion (3.13), the mobile beta · debugger · Code Map · remote theme gallery · VS Code extension (3.13.6).
- **v2.5 → v2.48** — the Claude Code plugin (2.5), English UI (2.8), Chrome-style tabs (2.9), in-app editor · LSP · debugger · terminal · in-app agents (2.10 → 2.47), theme files (2.28), a web changelog and privacy ledger (2.31), removing the "made by AI" look (2.33), the repository counting its own outbound connections (2.43), signed and notarised builds (2.45). Most of that era's side screens were removed in later releases.

## Screens

The app has three tabs (Map · Plan · Terminal), with Settings behind the gear at the end of the top bar. Three panels sit on the map — Today · Journal · Diff. One principle — **show only the exceptions.** On first launch, the four-page "Getting started" guide walks through this briefly; reopen it from the Help menu or ⌘K.

<p>
<img src="landing/shots/v4/en/today.webp" alt="Map: the project on Seongsu-dong, Seoul, with today's changed buildings and pins, and the Today panel listing what to check (Claude's question and wait, a failed check command)" width="49%" />
<img src="landing/shots/v4/en/journal.webp" alt="Journal: an entry's verification and body in the panel, and a dotted line on the map joining the files it touched" width="49%" />
<img src="landing/shots/v4/en/planner.webp" alt="Plan: done condition, last result, items by phase" width="49%" />
<img src="landing/shots/v4/en/diff.webp" alt="Diff: files with no entry first, Ask for an entry, line-by-line diff" width="49%" />
</p>

- **Map** (⌘1) — your project on a real neighbourhood. Folders are districts, files are buildings. Colour it by **Changed today** or **Changed often** (how many times in the last 30 days); anything to check that points at a file stands as a pin. Drag and zoom in until file names appear, and click a building for the work that touched it, its recent commits and [View changes]. Click the place name under the map to move somewhere else. Three panels sit on it:
  - **Today** — **"To check N"** comes first: Claude asks (answer it right there) · a waiting session · failed check commands · conversations that ended while failing · changed after pass · a ✓ from another machine · changes with no journal · weakened checks · blocked items · rules due for a second look · projects still on older rules or an older plugin (updated in one click), ending with the next item and [Run in terminal]. The numbers at the top are Your turn (the human-owned share of plans) · From other machines · Not on other machines; a zero isn't shown. Then "Finished without verification" (Read · Mark all read) and "Today's route" — the work that ended today in time order, both the entries and the conversations the app read. Point at a row and its files light up on the map. `j`/`k` move · `↩` first action · `⌘↩` second action · `v` read · `r` run next.
  - **Journal** — click a row in the by-date list and the detail opens in the same panel, while a dotted line on the map joins the files that work touched. The detail starts with verification (the command that ran and its last result line, or "a claim" when there's none), then the body, an inline diff per recorded file, related entries. A Claude Code conversation that ended without an entry stands as "Auto": changed files · checks with the results that came back · commits, and "Continue this conversation". The "Plan … #item" in the header jumps to that plan item. Journal search (`/`) lives here — titles · files · tags · body, with entries about code that is gone ranked last.
  - **Diff** — uncommitted / last-commit diffs, offline, line by line, across the full window. **"No entry"** (files no entry mentions) comes first, the rest grouped by entry. "Copy receipt" in the top bar copies this branch's work and check results as Markdown for a PR description (or saves it as one HTML page). A file with no journal gets [Ask for an entry] and [Write it myself]. Unified / split, changed words highlighted · ignore whitespace · generated files folded, "Viewed" per file (`v` — it opens back up if it changes after), and a cut diff says how much in numbers ("64 KB / 212 KB shown"). Leave notes with a line's "+", hand them to Claude in one go, and each shows on its own whether its line changed (Applied · Not yet).
- **Plan** (⌘2) — `.oculpm/planner/*.md` is the source. Right under the title: done condition · check command · **last result** (the same four states as Today — passed · failed · changed after pass · passed on another machine; "Not run yet" when there is none), the next item with [Run in terminal] · [To the end (/goal)], and items by phase. [Run in shell] beside the check command shows the full command in a confirm dialog and only then runs it in a new shell session (writing the result line stays Claude's job). Click an item's box to change its status; every item has "Send to Claude". A plan with nothing left gets "Close plan" (the notification's "Undo" reopens it). `j`/`k` items · `[` `]` plans · `↩` status · `r` run next. Creating and editing plans is the agent's job (`plan_create` · `plan_update`).
- **Terminal** (⌘3) — in-app sessions started in the project folder. They end with the window or the app, and closing while something runs asks first. One session is just the terminal; two or more get a tab row on top. Claude Code's status signal tells it working · waiting · done, and a session is named after the conversation title Claude Code sends. Tabs show only the name and exceptions (waiting · no journal · ended), and a band above the pane flags waiting · ended without an entry · "Reopen" for an ended session. In Claude · Codex input Shift+Enter is a newline (Enter in a shell or vim), ⌘L sends the selected output to Claude, pastes go in with control characters stripped, and an image-only clipboard reaches Claude as a picture. ⌘D · ⇧⌘D split panes as often as you like (⌥⌘ + arrows to move, ⇧⌘↩ to expand one, ⌘F to find), "Run side by side" runs one task in 2–4 worktrees for you to pick from, dragging from Finder types the path, and hovering an image path shows the picture.
- **Settings** (⌘,) — one status table: "To fix N" on top, then four sections — Agents (Claude Code plugin · Claude Code theme · Codex · Direct MCP registration) · This project (rules file · location · rebuild the cache) · Appearance (theme · text size · app icon) · App (language · open files in · updates · log folder · compact the cache). The Claude Code theme row is the app keeping a file (`~/.claude/themes/ocul.json`) that matches Claude Code's colours to the Ocul terminal; you pick it with `/theme` inside Claude. The Agents section also shows whether the plugin is really attached to this project (off · only in other projects · app not found), a "Journal entries not arriving" diagnosis, and one-click recording-tool (MCP) registration for Cursor and Gemini CLI; "Keep awake" in the App section stops the machine sleeping only while Claude works (macOS · Windows).
- **Start window** — a window with no project: recent projects and Open folder — pick a folder and that window becomes the project. Removing a project (×) can also move its record folder (.oculpm) to the Trash.

One window is one project. ⌘1–⌘3 switch tabs, ⌃Tab · ⌃⇧Tab also step through the panels on the map, ⌘E goes to the next thing to check, ⌘K finds terminal sessions (waiting first) · screens · actions (all shortcuts · open folder · open in editor · arrange windows) · projects · plans · entries (Hangul initial consonants work too — ㅇㅈ → 작업 일지), and ⌘J jumps to the waiting session (longest-waiting first, press again for the next — if none is in this window, it brings forward a project window that has one). ⌘[ / ⌘] or a two-finger swipe go back and forward. ⌘O opens recent projects, ⌥⌘1–9 jumps to a project window in most-recent order (the current project has no number · Alt+1–9 on Windows · Linux), ⇧⌘N opens a new (start) window, ⌘W closes the window. One-letter keys like j · k · v work with a Korean keyboard layout on. Click the project name (▾) in the top bar to see each project's most urgent state as one chip (N waiting · Check failed · New · N running · Open). Pick your UI language — **한국어 · English** — in Settings → App.

## Supported agents

"Supported" hides three different promises, so we split them into tiers. The tiers are read from code, not from marketing copy — the rules-file adapter table (`src-tauri/src/oculpm/agents/`), the MCP registrars (`oculpm/mcp/register.rs` · `mcp/codex.rs`), the hooks (`plugin/*/hooks/`).

| Tier | What it means |
|---|---|
| **1 · Rules-compatible** | Ocul only writes the rules file that agent reads (`AGENTS.md`, a `.claude/CLAUDE.md` block, `.cursor/rules/*.mdc`, `GEMINI.md` …). Journals get written only as far as the model obeys the rules. |
| **2 · Structured journaling** | The agent can call the `oculpm` MCP server's tools (`journal_write` · `plan_update` …). The plugin registers the server (Claude Code), walks you through it (Codex), or Settings writes it for you (Cursor · Gemini CLI). |
| **3 · Session observation** | Ocul receives session start/stop through hooks and can tell when a conversation ended without a journal (the Stop delivery gate · `sessions.json`). |

| Agent | Tier | What Ocul does | Verified |
|---|---|---|---|
| **Claude Code** | 3 Session observation | the oculpm plugin (hooks · MCP tools · skills) · `AGENTS.md` + `.claude/CLAUDE.md` block | v3.0.0 · 2026-09-11 |
| **Codex** | 3 Session observation | the Codex plugin (hooks · guidance for the `~/.codex/config.toml` MCP registration) · `AGENTS.md` (native, no dedicated file) | v2.37.0 · 2026-09-03 |
| **Gemini CLI** | 2 Structured recording | `AGENTS.md` + `GEMINI.md` block · Settings registers the recording tool (MCP) in `.gemini/settings.json` | — (added in v4.13.0) |
| **Cursor** | 2 Structured recording | `.cursor/rules/ocul-pm.mdc` · Settings registers the recording tool (MCP) in `.cursor/mcp.json` | — (added in v4.13.0) |
| **GitHub Copilot** | 1 Rules-compatible | `.github/copilot-instructions.md` block · Copilot also reads the `.mcp.json` that Settings → “Direct MCP registration” writes (per the VS Code docs; not yet measured with Ocul) | — (shipped v2.0.0) |
| **Windsurf** | 1 Rules-compatible | `.windsurf/rules/ocul-pm.md` | — (shipped v2.0.0) |
| **Cline** | 1 Rules-compatible | `.clinerules/ocul-pm.md` | — (shipped v2.0.0) |
| **aider** | 1 Rules-compatible | `CONVENTIONS.md` block | — (shipped v2.0.0) |
| **Zed** | 1 Rules-compatible | `.rules` block | — (shipped v2.0.0) |
| **Antigravity** | 1 Rules-compatible | `.agent/rules/ocul-pm.md` | — (shipped v1.11.0) |
| **pi** | 1 Rules-compatible | `AGENTS.md` only (no dedicated file) | — (shipped v1.11.0) |

How to read it:

- **Verified** is the latest evidence in this repository's own `CHANGELOG.md` and `.oculpm/journal/` that the tier **actually ran** (app version · date). `—` means the code exists but there is no on-device record; "shipped" in parentheses is the version the CHANGELOG lists the feature under. No dates or versions were invented.
- `AGENTS.md` is always planted when you turn recording on. If you're on a tier-1 agent, glance at Today's "No entry" rows now and then — files edited without a journal show up there.
- One-click MCP registration for Claude Desktop was removed in 4.0 (it never had a single live-connection record).
- **Platform**: official builds are macOS Apple Silicon plus Windows x64 and Linux x64 as a **beta** (see [Install](#install)). The evidence in the table comes from the macOS build — every Windows/Linux release has passed an install smoke test and a real-app E2E run on CI runners, but reports from real users' PCs are still accumulating, so they stay beta. There is no Intel Mac build yet.

Git backfill tells agents apart by commit signatures.

## The Claude Code plugin

Two lines in a terminal and recording begins (inside Claude Code, the same lines as `/plugin …`):

```
claude plugin marketplace add bunhine0452/Ocul-PM
claude plugin install oculpm@oculpm
```

To update, run `claude plugin update oculpm@oculpm`, then restart any open Claude. The app's Settings and Today screens copy the line that matches what this project is missing (install · turn on · update). With the plugin in several projects, one **[Update all]** in Today or Settings brings the rules and the plugin up to date in all of them; rules you edited are left alone.

For Codex, two lines in a terminal:

```
codex plugin marketplace add bunhine0452/Ocul-PM
codex plugin add oculpm-codex@oculpm
```

One plugin configures, across all your projects:

- **A hooks bridge** — session start/end and the moment Claude waits for you (Notification) as real-time signals (one local file append, no network). The app turns that signal into a "Waiting" row under "To check" on Today. The start hook ships the recent plans' done condition · check command · last result · open items and the last three entries.
- **8 MCP tools** — `journal_search` · `journal_read` · `journal_write` · `plan_status` · `plan_update` · `plan_create` · `project_init` (starts tracking a new project once the user confirms) · `ask_user` (asks for your decision on the app's Today screen and waits for the answer, up to 25 minutes). Agents record through structured tools instead of imitating markdown, eliminating frontmatter errors, and search the hundreds of accumulated entries *before* starting work — one query tells you why that file was touched before.
- **3 commands + 1 skill** — `/oculpm:inception` (what happens next → four depth questions → the field's methods → a hard numeric goal → a plan whose first item is a red check command) · `/oculpm:next` (claim the item as `[~]` → implement → check command → entry → plan; with `until-done`, until the check command passes) · `/oculpm:help`, plus the recording-spec skill for when the tools are absent. The seven that overlapped (self-audit · run-evals · tdd-workflow · standup · board · project_init · project-inception) were removed on 2026-10-28.
- It only acts in `.oculpm`-tracked projects and never touches untracked repos — see the [full read/write contract](docs/claude-integration/06-plugin-contract.md).
- The 4.0 app has no per-project hook settings — the plugin is the way, and the "Agents" section of Settings shows whether it's installed along with the install/update command. Its "Direct MCP registration" row is a workaround for running without the plugin or with a plugin older than 4.12 (since 4.12 the plugin's MCP server starts on Windows too, so with both on every tool shows up twice): it writes this project's `.mcp.json`.


## Install

Grab the file for your OS from the [latest release](https://github.com/bunhine0452/Ocul-PM/releases/latest). The name you see inside the app is Ocul; the install files and the installed app keep the name `Ocul-PM`.

On macOS it also installs with Homebrew (Homebrew 7 asks you to trust a third-party tap once):

```sh
brew tap bunhine0452/tap
brew trust bunhine0452/tap
brew install --cask ocul-pm
```

`winget install KimHyunbin.Ocul` on Windows works once winget-pkgs review is done ([PR #487242](https://github.com/microsoft/winget-pkgs/pull/487242)).

| OS | File | Requirements | Updates |
| --- | --- | --- | --- |
| **macOS** (Apple Silicon) | `Ocul-PM_x.y.z_aarch64.dmg` | — | in-app, automatic |
| **Windows** x64 — beta | `Ocul-PM_x.y.z_x64-setup.exe` | Windows 10 2004 (build 19041) or later · 11 | in-app, automatic |
| **Linux** x64 — beta | `Ocul-PM_x.y.z_amd64.AppImage` | glibc 2.35+ (Ubuntu 22.04 · Debian 12 or later) · libEGL · libGLESv2 · FUSE 2 | in-app, automatic |
| **Linux** x64 — beta (Debian · Ubuntu) | `Ocul-PM_x.y.z_amd64.deb` | same as above (no FUSE needed) | your package manager |

**macOS** — open the `.dmg` and drag the app into `Applications`. It's signed with an Apple Developer ID and notarized, so it opens straight from the download — no `xattr` quarantine workaround needed.

**Windows (beta)** — the installer puts the app in your user folder without admin rights. The beta isn't code-signed, so on first launch SmartScreen shows "Windows protected your PC" — click **More info → Run anyway**. On Windows older than 10 2004 the installer explains why and stops.

- Since 4.12 the Claude Code plugin brings its recording tools (MCP) up on Windows too. The hooks need Git for Windows (Git Bash).

**Linux (beta)** — for the AppImage, `chmod +x Ocul-PM_*_amd64.AppImage` and run it; it auto-updates in-app. It needs FUSE 2 (`sudo apt install libfuse2` on Ubuntu 22.04, `libfuse2t64` on 24.04). Install the deb with `sudo apt install ./Ocul-PM_*_amd64.deb` and update it the same way with the next `.deb` — it isn't updated in-app.

Only Windows/Linux builds that pass install → launch → real-app E2E on CI runners are published for each release. A version that didn't pass has no file for that OS, and its release notes say so. Please report what you hit on a real PC as an [issue](https://github.com/bunhine0452/Ocul-PM/issues) — the app's logs are in Settings → App → "Log folder". That's what graduates the beta.

macOS may still ask for **access to files or to other apps' data**. That's a separate gate from notarization and doesn't go away because an app is notarized — [Troubleshooting](https://oculpm.com/wiki/en/troubleshooting) explains why and how to revoke it.

The app is where recording is switched on, and the screen. If a repository already has `.oculpm/` (a teammate turned it on, or a cloud session), the plugin's hooks run without the app, but the recording tools (MCP) use the executable inside the app (or whatever `OCULPM_MCP_BIN` points to).

Stuck on something? The [wiki](https://oculpm.com/wiki/en) collects common problems and fixes.

## Where your data lives

```text
your-project/
├── AGENTS.md          # journaling rules agents read (planted & versioned by the app)
└── .oculpm/
    ├── journal/       # work journals — the source of truth
    ├── planner/       # plan documents
    ├── agents/        # the rules master and the entry spec (journal-spec.md)
    └── index/         # app-managed cache · diff archive
```

SQLite is only a derived cache for fast rendering — it can always be rebuilt from the files (Settings → This project → Cache → "Rebuild from scratch"). The `discussion/` · `rollups/` · `automation/` folders 3.x created are no longer read by the app, and never deleted. API keys, tokens, private keys and connection strings that accidentally land in journals or diffs are masked before saving (`[REDACTED]`). Only known shapes are caught, so this is not a guarantee for every secret — add patterns with `auto_redact_patterns` in `.oculpm/config.toml`.

## Tech

A Tauri 2 native app — not Electron — so the dmg stays under 60MB and cold start under 1.5s. The backend is Rust (tokio · rusqlite), the frontend React 19 + TypeScript. There is no LLM client, no embedding model and no API-key store in the app — the screens are drawn deterministically from the files.

## Build from source

```bash
git clone https://github.com/bunhine0452/Ocul-PM
cd Ocul-PM
pnpm install
pnpm tauri dev      # run in dev
pnpm tauri build    # your OS's bundle (.dmg · NSIS .exe · AppImage/.deb)
```

Requires Node 18+, pnpm, Rust stable, plus Xcode Command Line Tools on macOS, the MSVC build tools and WebView2 on Windows, and [Tauri's system dependencies](https://v2.tauri.app/start/prerequisites/#linux) (`libwebkit2gtk-4.1-dev` etc.) and `libdbus-1-dev` on Linux.

## Roadmap

- [x] Windows · Linux x64 builds — beta
- [ ] Graduate the Windows · Linux beta (E2E green for three releases in a row + zero P0 user reports)
- [ ] macOS (Intel) — the embedding runtime (ONNX) that blocked it left in 4.0; adding the build and signing pipeline remains
- [ ] Team sync (opt-in)

## One more thing

This repository is itself tracked by Ocul. Open `.oculpm/journal/` and you'll find the actual journals agents wrote while building this app. Bugs and ideas go to [issues](https://github.com/bunhine0452/Ocul-PM/issues) — and if you like it, a star helps more than you'd think.

## Support

Ocul is built and maintained by one person. The app stays free, but building it costs time and money. If it has been useful, you can [buy me a coffee on Ko-fi](https://ko-fi.com/beachcombers) — one-off or monthly.

Supporting changes nothing about what you get. The promise below holds either way.

## License & promise

[MIT](LICENSE) © 2026 Kim Hyunbin

**Everything in this repository today stays free and MIT, forever.** Individual use is free forever — at work or at home. Paid plans will only ever apply to upcoming team features (sync server · team view — a separate module). Core features will never move behind a paywall.

Contributions are accepted under the [DCO (sign-off)](CONTRIBUTING.md), no CLA — the core stays MIT forever, so there is no reason to pool copyright.
