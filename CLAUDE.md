# CLAUDE.md

**Ocul-PM** (users see **Ocul**; the bundle id, data folder, plugin `oculpm` and `.oculpm/` keep the old name) is a Tauri 2 desktop app (Rust + system webview). It shows a person what their coding agents did and only what needs their eyes. UI strings, journals and commit messages are **Korean**.

This file holds only what the code cannot tell you. It has a byte budget (`pnpm lint:rules`): to add a line, remove one. History goes to `docs/scope-history.md` or a journal, never here.

## Direction (2026-12-22)

**Agents work; Ocul reads.** The app takes facts — files changed, commands run and their results, commits, model — from the conversation transcript and git (`src-tauri/src/oculpm/verdict/`). Never add a rule that asks an agent to write down something the app can read. A journal is for what no trail holds: why, what failed, what was not checked.

- Hand the agent knowledge at the moment it matters (hooks), not as standing instructions. Agents were told to search the journal and did it 0 times in 30 days; the pre-edit hook reached them 52 times.
- Don't rebuild what the agent already does (memory, review, planning mode, resuming). The terminal gets defect fixes only.
- When the transcript format changes and reading fails, say so and fall back to asking for a journal. Never show an empty screen as "nothing happened".

## Scope

- Surfaces: the project map with three sheets on it (Today · Journal · Diff; view ids `today` · `journal` · `diff`), Planner, Terminal, Settings, plus the start window. A new screen, external integration, long-lived process or listener needs the user's explicit go **and** a named surface it retires.
- A replacement ends by deleting the old path. Before rebuilding anything that looks missing, check `docs/scope-history.md`: it was probably removed for a measured reason.
- Every screen shows **only the exceptions**; work with evidence folds to one line. No density modes.
- `docs/PROMISE.md` is what the app promises. Change behaviour and promise in the same PR.

## Hard limits (tests enforce these)

- **The app calls no LLM and the webview reaches no outside host.** What leaves the machine: the update check, links the user opens, finding and picking the map's neighbourhood, opt-in weather. A new outbound call or child process must be listed in `src-tauri/tests/egress_inventory.rs` or `src-tauri/tests/egress_spawn_ledger.rs`.
- Outside the project the app writes only `~/.claude/themes/ocul.json`. It reads `~/.claude/projects/` for this project's own transcripts and keeps no prompt, reply or command output from them.
- The app puts a command into the user's shell only on a click, through an environment variable (`src/features/terminal/runPrompt.ts`).
- The app never decides pass or fail. It shows what a command returned.
- Disk markdown under `.oculpm/` is the source of truth; SQLite is a cache rebuilt from it. Changing the on-disk layout or frontmatter means bumping `schema_version`.
- The VS Code extension (`extension/`) is read-only and has no network. Rules it shares with the app live in case tables (`src-tauri/src/git/receipt_cases.json`, `src-tauri/src/oculpm/waiting_cases.json`): change one side and both tests go red.
- Verdict lines match `^(판정|verdict) (✓|✗)` in both `src-tauri/src/oculpm/planner/judge.rs` and `plugin/oculpm/hooks/plan-context.sh`.

## Commands

```bash
pnpm tauri dev      # full app. Not while the installed app runs: they share app data and locks
pnpm typecheck && pnpm test && pnpm lint && pnpm build
pnpm harness        # whole app over mocked IPC with this repo's .oculpm; harness:shots for screenshots
pnpm vitest run src/__tests__/today_v4.test.tsx
cd src-tauri && cargo test --test oculpm_migration   # one suite; plain `cargo test` also rewrites bindings.ts
```

Before committing, see each gate exit 0 yourself. Releasing: `docs/RELEASE.md` is the checklist (version files, CHANGELOG, both READMEs, both landings).

## Traps

- **Adding a command**: write the handler in `src-tauri/src/commands/`, add it to both the `use` and `collect_commands![]` in `src-tauri/src/lib.rs`, run `cargo test`. `src/lib/bindings.ts` is generated, never hand-edited. `.oculpm` calls go through `src/api/oculpm.ts`.
- **Adding a migration**: write `src-tauri/migrations/0NN_*.sql` **and** register it in `MIGRATIONS` in `src-tauri/src/db/mod.rs`; `ADD COLUMN` also goes in `ADDITIVE_COLUMNS`. Never reuse a number or a dropped table name.
- **localStorage** only through `src/contexts/WorkspaceContext.tsx`; settings go through `src/contexts/SettingsContext.tsx` to SQLite.
- The packaged app runs with CWD `/`. Build paths from the app-data folder.
- git runs through `src-tauri/src/git/safe.rs`, always.
- One window = one project. Tabs, palette and ⌘-numbers derive from `src/lib/navRegistry.ts`. Entry point is `src/main.tsx`; there is no App.tsx.
- Text taken from a transcript or a diff is masked by `src-tauri/src/oculpm/redact.rs` **before** it is cut or stored.
- `landing/` pages are generated by `landing/wiki-src/build.mjs`; edit the source.

Most of `docs/` is history. `docs/README.md` lists the few living documents, and the code wins over all of them.
