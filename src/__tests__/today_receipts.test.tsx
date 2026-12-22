/**
 * Today reads the trail by itself (12-22, plan `read-the-trail-20261222`): a conversation with no journal entry stands
 * under "today's work", one that ended on a failing check is the first thing to look at, unreadable records are said
 * out loud, and the rules check is a quiet row that is never counted.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";

const runPrompt = vi.hoisted(() => vi.fn((_p: number, _prompt: string) => Promise.resolve()));
vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn(), warning: vi.fn(), destructive: vi.fn() } }));
vi.mock("@/lib/bindings", async () => (await import("./todayFixture")).bindingsMock());
vi.mock("@/features/terminal/runPrompt", () => ({ runPromptInTerminal: runPrompt }));

import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import { t } from "@/i18n";
import type { RulesHealth } from "@/lib/bindings";
import { receipt } from "./receiptFixture";
import { fx, resetFx, WORKDAY } from "./todayFixture";
import { renderToday } from "./todayRender";

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
const today = (over: Parameters<typeof receipt>[0] = {}) => receipt({ workday: WORKDAY, started_at: minutesAgo(90), ended_at: minutesAgo(30), ...over });
const failing = { kinds: ["test"], command: "pnpm test", at: minutesAgo(31), ok: false };
const RULES: RulesHealth = {
  files: [{ path: "CLAUDE.md", bytes: 20_000, missing: ["src/gone.ts"] }],
  total: 20_000,
  reasons: ["heavy", "missing"],
  model: "claude-opus-5-6",
  reviewed_total: null,
};
const row = (kind: string) =>
  waitFor(() => {
    const el = document.querySelector<HTMLElement>(`[data-kind="${kind}"]`);
    if (!el) throw new Error(`no ${kind} row yet`);
    return el;
  });

beforeEach(() => {
  resetFx();
  runPrompt.mockClear();
});
afterEach(() => {
  cleanup();
  __resetTodayStoreForTests();
});

describe("today · what conversations did, without a journal entry", () => {
  it("stands under today's work even when no entry was written today", async () => {
    fx.receipts = { rows: [today({ checks: [{ ...failing, ok: true }] })], reading: "ok", latest_model: null };
    renderToday();
    expect(await screen.findByText("Fix the commit list")).toBeInTheDocument();
  });

  it("a failing end is a red row that hands the command and the conversation to Claude", async () => {
    fx.receipts = { rows: [today({ checks: [failing] })], reading: "ok", latest_model: null };
    renderToday();
    const el = await row("redEnd");
    expect(el.querySelector(".tdy-kind")?.getAttribute("data-tone")).toBe("danger");
    expect(el.querySelector(".pin")?.getAttribute("data-tone")).toBe("bad");
    expect(within(el).getByText(t("today.check.redEndTitle", { what: t("receipt.kind.test") }))).toBeInTheDocument();
    fireEvent.click(within(el).getByRole("button", { name: t("today.check.fix") }));
    await waitFor(() => expect(runPrompt).toHaveBeenCalledTimes(1));
    expect(runPrompt.mock.calls[0][1]).toBe(t("today.check.redEndPrompt", { command: "pnpm test", id: receipt().conversation }));
  });

  it("says that the records cannot be read instead of looking empty", async () => {
    fx.receipts = { rows: [], reading: "unreadable", latest_model: null };
    renderToday();
    expect(within(await row("unreadable")).getByText(t("today.check.unreadableTitle"))).toBeInTheDocument();
  });
});

describe("today · the rules every conversation loads", () => {
  it("is a neutral row; trimming goes to Claude with the files and the missing paths, then counts as reviewed", async () => {
    fx.rules = RULES;
    renderToday();
    const el = await row("rules");
    expect(el.querySelector(".tdy-kind")?.hasAttribute("data-tone")).toBe(false);
    expect(el.querySelector(".pin")?.getAttribute("data-tone")).toBe("plain");
    expect(within(el).getByText(t("today.rules.missing", { n: 1 }))).toBeInTheDocument();
    fireEvent.click(within(el).getByRole("button", { name: t("today.rules.trim") }));
    await waitFor(() => expect(fx.reviewed).toEqual(["claude-opus-5-6"]));
    expect(runPrompt.mock.calls[0][1]).toContain("CLAUDE.md");
    expect(runPrompt.mock.calls[0][1]).toContain("src/gone.ts");
    await waitFor(() => expect(document.querySelector('[data-kind="rules"]')).toBeNull());
  });

  it("keeps reminding when the terminal could not be opened", async () => {
    fx.rules = RULES;
    runPrompt.mockRejectedValueOnce(new Error("no pty"));
    renderToday();
    fireEvent.click(within(await row("rules")).getByRole("button", { name: t("today.rules.trim") }));
    await waitFor(() => expect(runPrompt).toHaveBeenCalled());
    await waitFor(() => expect(within(document.querySelector<HTMLElement>('[data-kind="rules"]')!).getByRole("button", { name: t("today.rules.trim") })).toBeEnabled());
    expect(fx.reviewed).toEqual([]);
  });
});
