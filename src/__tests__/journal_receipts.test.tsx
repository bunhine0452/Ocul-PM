/**
 * The journal list shows what conversations did even when they wrote nothing (12-22, plan `read-the-trail-20261222`):
 * one row per conversation, marked as read by the app, opening the facts instead of a body.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const api = vi.hoisted(() => ({ rows: [] as unknown[] }));
vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn(), warning: vi.fn(), destructive: vi.fn() } }));
vi.mock("@/api/oculpm", async () => (await import("./journalHarness")).oculpmModule());
vi.mock("@/api/plan", async () => (await import("./journalHarness")).planModule());
vi.mock("@/api/receipts", () => ({
  receiptsApi: { recent: () => Promise.resolve({ rows: api.rows, reading: "ok", latest_model: null }) },
}));
vi.mock("@/lib/bindings", async (importOriginal) =>
  (await import("./journalHarness")).bindingsModule(await importOriginal<typeof import("@/lib/bindings")>()),
);
vi.mock("@/components/Markdown", () => ({ Markdown: ({ children }: { children: string }) => children }));

import { JournalScreenV2, __resetJournalMemory } from "@/features/oculpm/JournalScreenV2";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { t } from "@/i18n";
import { entry, jfx, resetJournalFixtures } from "./journalHarness";
import { receipt } from "./receiptFixture";

const WROTE = "20260531/Features_to_add/1000_feature_x.md";
const day = { workday: "20260531", started_at: "2026-05-31T00:00:00Z", ended_at: "2026-05-31T00:30:00Z" };

function renderJournal(focusPath: string | null = null) {
  return render(
    <WorkspaceProvider projectId={1}>
      <JournalScreenV2 projectId={1} todayKey="20260531" oculpmReady onOpenDiff={vi.fn()} focusPath={focusPath} onFocusConsumed={vi.fn()} />
    </WorkspaceProvider>,
  );
}
const rowOf = async (title: string) => (await screen.findByText(title, { selector: ".jl-ti" })).closest<HTMLElement>(".jl-item")!;

beforeEach(() => {
  __resetJournalMemory();
  resetJournalFixtures();
  api.rows = [];
});
afterEach(() => cleanup());

describe("journal · automatic receipts", () => {
  it("lists a conversation that wrote nothing, and opens its facts", async () => {
    jfx.byWorkday["20260531"] = [entry()];
    api.rows = [
      receipt({
        ...day,
        title: "Move to the new bundler",
        files: ["src/b.ts"],
        files_more: 3,
        commits: [{ sha: "a1b2c3d", subject: "chore: move" }],
        prs: [198],
        checks: [
          { kinds: ["build"], command: "pnpm build", at: day.ended_at, ok: false },
          { kinds: ["lint"], command: "pnpm lint", at: day.ended_at, ok: null },
        ],
      }),
    ];
    renderJournal();
    const row = await rowOf("Move to the new bundler");
    expect(row.textContent).toContain(t("receipt.auto"));
    expect(row.textContent).toContain(t("receipt.fail"));
    fireEvent.click(row);
    const facts = await screen.findByRole("region", { name: t("receipt.facts") });
    for (const text of ["pnpm build", "a1b2c3d", "PR #198", "src/b.ts", t("receipt.more", { n: 3 })]) expect(facts.textContent).toContain(text);
    // The app never guesses: a result it could not see is said to be unknown, not passed.
    expect(within(facts).getByText("pnpm lint").closest("li")?.textContent).toContain(t("receipt.unknown"));
    expect(screen.getByText(t("receipt.note"))).toBeInTheDocument();
  });

  it("does not list a conversation twice: its entry carries the facts", async () => {
    jfx.byWorkday["20260531"] = [entry()];
    api.rows = [receipt({ ...day, title: "Never a row", journals: [WROTE], files: ["src/only-in-receipt.ts"] })];
    renderJournal();
    fireEvent.click(await rowOf("Sample work"));
    const facts = await screen.findByRole("region", { name: t("receipt.thisConversation") });
    expect(facts.textContent).toContain("src/only-in-receipt.ts");
    expect(screen.queryByText("Never a row")).toBeNull();
  });

  it("shows the list, not the empty screen, when only receipts exist; Today can open one", async () => {
    api.rows = [receipt({ ...day, title: "Only a receipt" })];
    renderJournal(`receipt:${receipt().conversation}`);
    await rowOf("Only a receipt");
    await waitFor(() => expect(screen.getByRole("article", { name: "Only a receipt" })).toBeInTheDocument());
  });
});
