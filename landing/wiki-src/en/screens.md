---
title: Screens tour
desc: Three tabs — Map · Plan · Terminal — and the three panels on the map (Today · Journal · Diff), plus Settings and the start window, on one page.
order: 3
updated: 2026-12-22
---

Ocul has three tabs — **Map · Plan · Terminal** — and three panels on the map: **Today · Journal · Diff**. One principle — **show only the exceptions.** A panel grows with what a person must see, not with how much the agent did, so someone with 3 entries a day and someone with 60 use the same screen, with no modes. Run the agent in the in-app **Terminal** tab or in your own terminal — the records come out the same.

Top-bar tab order = `⌘` number order (`⌘1` – `⌘3`). `⌃Tab` · `⌃⇧Tab` step through Today → Journal → Diff → Plan → Terminal, and a two-finger trackpad swipe goes back · forward. Settings is the gear at the end of the top bar (`⌘,`). On first launch a four-page "Getting started" guide shows these screens briefly; reopen it from the Help menu or `⌘K`.

| Screen | Key | What it does |
|---|---|---|
| **Map** | `⌘1` | Your project stands on a real neighbourhood you pick. The three panels below sit on it |
| **Today** | on the map | "To check N" — Claude's questions (answer right there) · a waiting session · failed check commands · conversations that ended while failing · changed after pass · changes with no journal · blocked …, ending with the next item. Below it, entries finished without verification and today's route |
| **Journal** | on the map | Pick an entry in the by-date list and its detail opens in the same panel (evidence first — verification box · body · inline diff per file · related entries), while a dotted line on the map joins the files that work touched. A Claude Code conversation that ended without an entry stands as "Auto". Journal search (`/`) lives here |
| **Diff** | on the map | Uncommitted / last-commit diffs across the full window. Files that change tests or CI settings and changes with no journal come first, and [Ask for an entry] asks for one |
| **Plan** | `⌘2` | Done condition · check command · last result right under the title, the next item run in the terminal or taken to the end (`/goal`). "Run in shell" beside the check command runs it in a new shell session after a confirm dialog. "Send to Claude" on every item. Finished phases fold to one line, and a plan with nothing left gets "Close plan" |
| **Terminal** | `⌘3` | A shell in this project folder. One session is just the terminal; two or more get a tab row on top — a session is named after the conversation title Claude Code sends. Claude Code's status signal tells it working · waiting · done. In Claude · Codex input `⇧↩` is a newline (Enter in a shell or vim), and `⌘L` sends the selected output to Claude. "Next" on Today and Plan opens `claude` here. Sessions end when the window closes, and closing while something runs asks first |
| **Settings** | `⌘,` | "To fix" on top, then agents · this project · appearance · app, on one page |

A window with no project is the **start window** — recent projects and Open folder. Pick a folder and that window becomes the project.

## The map

A folder is a **district** and a file is one real **building**. To draw the map, the app looks only at file names and sizes.

- **Changed today** — buildings that changed today light up. Anything to check that points at a file stands there as a pin
- **Changed often** — the more a building changed in the last 30 days, the deeper its colour. You see where the work keeps going
- **Moving around** — drag and zoom (arrow keys and `+` · `−` work too). As you get closer, outer folder names give way to inner ones, then to file names
- **Click a building** — how many times it changed in the last 30 days, the work that touched it, its recent commits, and "View changes" for the diff

### Picking a place

Click the place name under the map and search for a neighbourhood, park or station. Your project moves onto that place's real streets, rivers, parks and buildings. Each project has its own; until you pick one, it sits in Seongsu-dong, Seoul, which ships with the app.

When you search, the name you typed goes to OpenStreetMap's search server; when you pick, the map tile numbers around that place go to OpenFreeMap. No project or file name is sent, and a place once fetched stays on this machine. Never change the place and nothing goes out ([details](/wiki/en/data)).

:::note
A large project in a sparsely built place may not fit. Then the files that change most get their buildings first, and the map says "M of N files". A denser neighbourhood holds more.
:::

The journal and the plan are the app's two pillars — see [Journal](/wiki/en/journal) and [Plan](/wiki/en/planner).

:::tip
"Open" in an entry's detail and on Diff hands the file to the editor chosen under **Open files in** in Settings → App (Auto · VS Code · Cursor · Default app · Custom). There is no editor inside the app.
:::

## Screens that were removed

| Removed | Instead |
|---|---|
| Search (semantic · symbol · text) | Journal search is in Journal (`/`); code search is your agent's grep |
| Discussions | A plan's decision block. `.oculpm/discussion/` files are never deleted |
| Branch · Skills & Rules | "No entry" on Today and Diff; skills live in the plugin |
| Menu-bar tray · Chrome-style tabs | One window = one project, switched by your OS |
| Simple / Pro density | One screen that shows only the exceptions |
| Today's sky · seven-day bars · grouping by plan (4.19) | "Changed often" on the map, and "Today's route" |

The measured reasons are in [PROMISE.md](https://github.com/bunhine0452/Ocul-PM/blob/main/docs/PROMISE.md) (Korean).

## Next steps

- What Today unfolds and folds → [Today](/wiki/en/today)
- What the last result is → [Plan](/wiki/en/planner)
- Every shortcut → [Shortcuts](/wiki/en/shortcuts)
