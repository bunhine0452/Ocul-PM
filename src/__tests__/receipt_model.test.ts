/**
 * Automatic receipts (12-22, plan `read-the-trail-20261222`): what a conversation that left no journal entry did,
 * read from its transcript. These are the rules the Today and Journal screens share.
 */
import { describe, expect, it } from "vitest";

import {
  checksState,
  conversationOfPath,
  receiptEntry,
  receiptPath,
  receiptTitle,
  redEnds,
  withReceipts,
} from "@/features/oculpm/receiptModel";
import type { CheckRun } from "@/lib/bindings";
import { entry } from "./journalHarness";
import { receipt } from "./receiptFixture";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const run = (over: Partial<CheckRun> = {}): CheckRun => ({ kinds: ["test"], command: "pnpm test", at: "2026-12-22T10:00:00Z", ok: true, ...over });

describe("the row a receipt becomes", () => {
  it("is found by its conversation, never mistaken for a journal path", () => {
    expect(conversationOfPath(receiptPath("abc"))).toBe("abc");
    expect(conversationOfPath("20261222/Bugs/0900_bug_x.md")).toBeNull();
    expect(conversationOfPath(null)).toBeNull();
  });

  it("is named by its title, then its last commit, then its first file", () => {
    const commits = [{ sha: "a", subject: "first" }, { sha: "b", subject: "last" }];
    expect(receiptTitle(receipt({ title: "Named", commits }), "-")).toBe("Named");
    expect(receiptTitle(receipt({ title: null, commits }), "-")).toBe("last");
    expect(receiptTitle(receipt({ title: null, files: ["src/a.ts"] }), "-")).toBe("src/a.ts");
    expect(receiptTitle(receipt({ title: null, files: [] }), "-")).toBe("-");
  });

  it("shows this machine's wall clock, like journal entries do", () => {
    const at = receiptEntry(receipt({ ended_at: "2026-12-22T10:05:09Z" }), "-").created_at;
    const d = new Date("2026-12-22T10:05:09Z");
    expect(at.slice(11, 16)).toBe(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    expect(Date.parse(at)).toBe(d.getTime());
  });
});

describe("placing receipts among the days", () => {
  const days = [{ workday: "20261222", entries: [entry({ relative_path: "20261222/F/1000_x.md", workday: "20261222", created_at: "2026-12-22T00:30:00Z" })] }];

  it("sorts by time inside the day and opens days that have no entry", () => {
    const rows = [
      receipt({ conversation: "late", ended_at: "2026-12-22T03:00:00Z" }),
      receipt({ conversation: "other-day", workday: "20261220", ended_at: "2026-12-20T03:00:00Z" }),
    ];
    const got = withReceipts(days, rows, "-");
    expect(got.map((d) => d.workday)).toEqual(["20261222", "20261220"]);
    expect(got[0].entries.map((e) => e.relative_path)).toEqual(["receipt:late", "20261222/F/1000_x.md"]);
  });

  it("leaves out a conversation that wrote a journal entry, and days not loaded yet", () => {
    const rows = [
      receipt({ conversation: "wrote", journals: ["20261222/F/1000_x.md"] }),
      receipt({ conversation: "older", workday: "20261201", ended_at: "2026-12-01T03:00:00Z" }),
    ];
    expect(withReceipts(days, rows, "-", "20261222")).toEqual(days);
  });
});

describe("what the checks say", () => {
  it.each([
    [[], "none"],
    [[run()], "pass"],
    [[run(), run({ ok: null })], "none"],
    [[run(), run({ ok: false })], "fail"],
  ] as Array<[CheckRun[], string]>)("%#", (checks, want) => {
    expect(checksState({ checks })).toBe(want);
  });
});

describe("conversations that ended while failing", () => {
  const red = receipt({ conversation: "red", ended_at: "2026-12-22T10:01:00Z", checks: [run({ ok: false }), run({ kinds: ["lint"], command: "pnpm lint" })] });
  const ids = (rows: Parameters<typeof redEnds>[0], now = NOW) => redEnds(rows, "20261222", now).map((x) => x.receipt.conversation);

  it("names only the failing command", () => {
    expect(redEnds([red], "20261222", NOW)[0].checks.map((c) => c.command)).toEqual(["pnpm test"]);
  });

  it("waits until the conversation has been quiet for ten minutes", () => {
    expect(ids([red], Date.parse("2026-12-22T10:05:00Z"))).toEqual([]);
    expect(ids([red], Date.parse("2026-12-22T10:11:00Z"))).toEqual(["red"]);
  });

  it("goes away once a later conversation passes the same kind of check", () => {
    const later = receipt({ conversation: "later", checks: [run({ at: "2026-12-22T11:00:00Z" })] });
    const earlier = receipt({ conversation: "earlier", checks: [run({ at: "2026-12-22T09:00:00Z" })] });
    const otherKind = receipt({ conversation: "other", checks: [run({ kinds: ["build"], at: "2026-12-22T11:00:00Z" })] });
    expect(ids([red, later])).toEqual([]);
    expect(ids([red, earlier, otherKind])).toEqual(["red"]);
  });

  it("does not call an unknown result a failure, and looks at today only", () => {
    expect(ids([receipt({ checks: [run({ ok: null })] })])).toEqual([]);
    expect(ids([{ ...red, workday: "20261221" }])).toEqual([]);
  });
});
