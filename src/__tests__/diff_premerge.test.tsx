// 합치기 전 점검 한 줄 (12-12 dev-bench #premerge-line).
//
// 변경 화면 맨 위가 「이거 합쳐도 되나」 에 답한다: 확인 명령 결과 · 일지 없는 변경 · 검증 없는 일지 · 내 차례 · 막힘.
// 걸린 것만 danger · warn 칩으로, 다 괜찮으면 접힌 회색 ✓ 한 줄. 모르는 것이 있으면 ✓ 라고 하지 않는다. 일지 없음 띠는
// 이 줄로 들어와 띠가 하나이고, 채운 단추도 하나(「일지 맡기기」)다. 항목은 목록이라 다른 갈래가 하나 더할 수 있다.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, waitFor } from "@testing-library/react";

const plan = vi.hoisted(() => ({ digest: null as unknown, fail: false }));

vi.mock("@/lib/bindings", async () => {
  const base = (await import("./helpers/diffFx")).bindingsMock();
  return {
    ...base,
    commands: new Proxy(base.commands, {
      get: (target, prop) => {
        if (prop === "todayDigest")
          return () =>
            Promise.resolve(plan.fail ? { status: "error", error: "boom" } : { status: "ok", data: plan.digest });
        return (target as Record<string | symbol, unknown>)[prop];
      },
    }),
  };
});
vi.mock("@/features/terminal/sendToClaude", async () => (await import("./helpers/diffFx")).sendMock());

import { buildPremergeChecks, premergeProblems, premergeState, type PremergeCheck } from "@/features/diff/premerge";
import { t } from "@/i18n";
import type { DigestPlan, TodayDigest } from "@/lib/bindings";
import { entryGroup, fx, looseGroup, renderDiffScreen, resetFx, seed, summaryOf } from "./helpers/diffScreenFx";

const J = "20260820/Bugs/1000_bug_a.md";

function planOf(id: string, passed: boolean | null, stale: string[] = []): DigestPlan {
  return {
    plan_id: id,
    title: `plan ${id}`,
    progress: null,
    done_count: 0,
    item_count: 1,
    closable: false,
    updated_at: "2026-12-12T10:00:00+09:00",
    done_when: null,
    check: "pnpm test",
    last_verdict:
      passed == null ? null : { passed, summary: passed ? "3 passed" : "1 failed", ts: "2026-12-12T10:00:00+09:00", agent_id: "claude-code", item_id: "x" },
    stale_files: stale,
    next: null,
  };
}
const item = (title: string) => ({ plan_id: "p", plan_title: "plan p", item_id: title, title, status: "todo" });
const digestOf = (d: Partial<TodayDigest>): TodayDigest => ({ plans: [], needs_user: [], blocked: [], journal_plan: [], ...d });

beforeEach(() => {
  resetFx();
  plan.digest = digestOf({});
  plan.fail = false;
});
afterEach(cleanup);

const chips = (el: HTMLElement) =>
  // 칩은 이름만, 수는 칩 뒤의 기계 글씨다(12-13 시안 2판) — 줄 하나(`.chg-pre-item`)의 글이 「이름 수」.
  [...el.querySelectorAll(".chg-pre .chip")].map((c) => ({
    id: c.getAttribute("data-check"),
    tone: c.className,
    text: c.closest(".chg-pre-item")?.textContent,
  }));
const primaries = (el: HTMLElement) => [...el.querySelectorAll(".btn.primary")].map((b) => b.textContent);

describe("premerge model", () => {
  const known = { unrecorded: 0, asked: false, noEvidence: 0 };

  it("says nothing while the plan digest is unknown, and ✓ only when every check is known and zero", () => {
    expect(premergeState(buildPremergeChecks({ ...known, digest: null }, t))).toBe("unknown");
    expect(premergeState(buildPremergeChecks({ ...known, digest: digestOf({}), noEvidence: null }, t))).toBe("unknown");
    expect(premergeState(buildPremergeChecks({ ...known, digest: digestOf({}) }, t))).toBe("clear");
  });

  it("a known problem shows even when another check is still unknown", () => {
    const checks = buildPremergeChecks({ digest: null, unrecorded: 2, asked: false, noEvidence: null }, t);
    expect(premergeState(checks)).toBe("problems");
    expect(premergeProblems(checks).map((c) => c.id)).toEqual(["unrecorded"]);
  });

  it("counts failed plans (danger), passes changed after (warn), your turn and blocked from the plan digest", () => {
    const digest = digestOf({
      plans: [planOf("a", false), planOf("b", true, ["src/x.ts"]), planOf("c", true), planOf("d", null)],
      needs_user: [item("decide")],
      blocked: [item("stuck"), item("stuck 2")],
    });
    const checks = buildPremergeChecks({ ...known, digest }, t);
    expect(premergeProblems(checks).map((c) => [c.id, c.tone, c.count])).toEqual([
      ["verdict", "danger", 1],
      ["stale", "warn", 1],
      ["mine", "warn", 1],
      ["blocked", "danger", 2],
    ]);
    expect(checks.find((c) => c.id === "verdict")?.title).toBe("plan a");
  });

  it("takes a list — another lane's check joins the line without touching the line", () => {
    const extra: PremergeCheck = { id: "weakened", tone: "warn", count: 2, label: "weakened" };
    const checks = [...buildPremergeChecks({ ...known, digest: digestOf({}) }, t), extra];
    expect(premergeState(checks)).toBe("problems");
    expect(premergeProblems(checks).map((c) => c.id)).toEqual(["weakened"]);
  });
});

describe("premerge line on the diff screen", () => {
  it("shows only what is wrong, as danger · warn chips, and keeps one filled button", async () => {
    plan.digest = digestOf({ plans: [planOf("a", false)], needs_user: [item("decide"), item("pick")], blocked: [item("stuck")] });
    fx.groups = [entryGroup(J, "one", ["src/w1.ts"]), looseGroup(["src/a.ts"])];
    fx.brief = [summaryOf(J, 0)];
    seed(["src/w1.ts", "src/a.ts"].map((path) => ({ path, op: "M" as const })));
    const { container } = renderDiffScreen();
    await waitFor(() => expect(chips(container).map((c) => c.id)).toEqual(["verdict", "unrecorded", "evidence", "mine", "blocked"]));
    const byId = Object.fromEntries(chips(container).map((c) => [c.id, c]));
    expect(byId.verdict.tone).toContain("danger");
    expect(byId.verdict.text).toBe(`${t("diff.pre.verdict")} 1`);
    expect(byId.unrecorded.tone).toContain("warn");
    expect(byId.mine.text).toBe(`${t("plan.item.user")} 2`);
    expect(byId.blocked.tone).toContain("danger");
    // 통과한 것은 걸린 것 뒤 회색 ✓ 한 줄에 수와 함께 — 무엇을 봤는지가 숫자로 남는다(12-13).
    expect(container.querySelector(".chg-pre-pass")?.textContent).toContain(`${t("diff.pre.stale")} 0`);
    expect(primaries(container)).toEqual([t("diff.unrecorded.ask")]);
    // 띠는 하나 — 예전의 diff 위 「일지 없음」 띠는 없다.
    expect(container.querySelectorAll(".chg-pre")).toHaveLength(1);
    expect(container.querySelector(".chg-banner")).toBeNull();
  });

  it("folds to a grey ✓ line when nothing is wrong, and unfolds into the numbers it checked", async () => {
    fx.groups = [entryGroup(J, "one", ["src/a.ts"])];
    fx.brief = [summaryOf(J, 2)];
    seed([{ path: "src/a.ts", op: "M" }]);
    const { container } = renderDiffScreen();
    await waitFor(() => expect(container.querySelector(".chg-pre.is-clear")).not.toBeNull());
    expect(chips(container)).toEqual([]);
    expect(primaries(container)).toEqual([]);
    const fold = container.querySelector(".chg-pre-fold") as HTMLButtonElement;
    expect(fold.textContent).toBe(t("diff.pre.title"));
    expect(fold.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(fold);
    expect(fold.getAttribute("aria-expanded")).toBe("true");
    const all = container.querySelector(".chg-pre-all")?.textContent ?? "";
    expect(all).toContain(`${t("diff.pre.verdict")} 0`);
    expect(all).toContain(`${t("diff.unrecorded.label")} 0`);
    expect(all).toContain(`${t("today.check.kind.blocked")} 0`);
  });

  it("never says ✓ when the plan digest could not be read", async () => {
    plan.fail = true;
    fx.groups = [entryGroup(J, "one", ["src/a.ts"])];
    fx.brief = [summaryOf(J, 2)];
    seed([{ path: "src/a.ts", op: "M" }]);
    const { container } = renderDiffScreen();
    await waitFor(() => expect(container.querySelector(".chg-clear")).not.toBeNull());
    expect(container.querySelector(".chg-pre")).toBeNull();
  });

  it("the old band component is gone — one place asks for an entry", () => {
    const dir = join(__dirname, "..", "features", "diff");
    expect(() => readFileSync(join(dir, "UnrecordedBanner.tsx"), "utf8")).toThrow();
    expect(readFileSync(join(dir, "DiffScreenV2.tsx"), "utf8")).not.toMatch(/UnrecordedBanner/);
  });
});
