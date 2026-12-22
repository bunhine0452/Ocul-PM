---
title: Getting started
desc: From installing Ocul to your first work-journal entry — five minutes of setup.
order: 1
updated: 2026-12-22
---

## Install

1. Grab the file for your OS from [GitHub Releases](https://github.com/bunhine0452/Ocul-PM/releases/latest) — the macOS (Apple Silicon) `.dmg`, or the Windows x64 · Linux x64 beta.
2. The macOS build is signed with an Apple Developer ID and notarized, so it **opens without warnings**. If the one-time "downloaded from the internet" prompt appears, click Open.
3. Later versions update from inside the app (Settings → App → Updates → "Check for updates" checks by hand).

No account to create — the app opens straight into the **start window**.

## Pick a folder and turn recording on

On first launch a four-page "Getting started" guide appears (the map · three screens · connecting an agent · everyday shortcuts). Close it and you're in the start window — recent projects and **Open folder**. Pick a folder and turn recording on, and two things appear in the project:

- `.oculpm/` — the folder where entries and plans accumulate (all markdown)
- `AGENTS.md` — short recording rules that tell your agent "write an entry only for what leaves no trail: why, what didn't work, what wasn't checked"

Pick a project in the start window and **that window becomes the project** (one window = one project).

:::note
`AGENTS.md` is read natively by most agents — Claude Code, Codex, Gemini CLI and more. In a project that has it, an agent starts writing entries with no extra setup. A Claude Code conversation gets its line even without an entry, because the app reads it.
:::

## Pick a place

Open a window and your project stands on a [map](/wiki/en/screens) of Seongsu-dong, Seoul — folders are districts, files are buildings. Click the place name under the map, search for somewhere you like, and it moves there.

## Check the first record

Ask your agent in the terminal to do anything. Within seconds of it finishing:

- the buildings of the changed files light up on the map
- the work shows up under "Today's route" on the **Today** panel — and if it left an entry whose verification section has no command evidence, it also lands in "Finished without verification"
- the **Journal** panel opens that entry or, when there is none, the "Auto" record the app read
- the **Diff** panel shows the change line by line

If nothing appears, see the first item in [Troubleshooting](/wiki/en/troubleshooting).

## Next steps

- Mostly terminal Claude Code? → install the plugin from [Claude Code](/wiki/en/claude-code). The next conversation inherits the plan and its last result, and right before it edits a file the agent gets that file's past bugs and the reasons on record.
- Starting a new feature area? → run `/oculpm:inception` in the terminal — it builds a plan whose first item is a check command that is red right now.
- Curious where data lives? → [Data & file layout](/wiki/en/data)
