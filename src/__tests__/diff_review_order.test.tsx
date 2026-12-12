// 변경 화면의 검토 순서 (12-12 dev-bench #review-order).
//
// 시험 · CI 설정 파일(「통과」 를 정하는 파일) → 일지 없는 변경 → 확인 명령이 실패한 계획에 걸린 일지 → 검증 없는 일지 →
// 나머지 → 검증 선 일지(끝의 접힌 한 줄). 규칙은 `reviewOrder.ts` 의 표 하나이고, 목록 · 처음 고르기 · j/k · [ ] 가
// 같은 차례를 지난다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, waitFor } from "@testing-library/react";

const plan = vi.hoisted(() => ({ digest: null as unknown }));

vi.mock("@/lib/bindings", async () => {
  const base = (await import("./helpers/diffFx")).bindingsMock();
  return {
    ...base,
    commands: new Proxy(base.commands, {
      get: (target, prop) => {
        if (prop === "todayDigest") return () => Promise.resolve({ status: "ok", data: plan.digest });
        return (target as Record<string | symbol, unknown>)[prop];
      },
    }),
  };
});
vi.mock("@/features/terminal/sendToClaude", async () => (await import("./helpers/diffFx")).sendMock());

import { firstPick, groupRank, splitChanges, visiblePaths } from "@/features/diff/changeGroups";
import { reviewFirstKind, reviewFirstSet } from "@/features/diff/reviewOrder";
import { t } from "@/i18n";
import type { ChangeGroup, JournalEntrySummary } from "@/lib/bindings";
import type { RecentChange } from "@/lib/recentChangesStore";
import { activeName, entryGroup, fx, looseGroup, renderDiffScreen, resetFx, seed, summaryOf } from "./helpers/diffScreenFx";

beforeEach(() => {
  resetFx();
  plan.digest = { plans: [], needs_user: [], blocked: [], journal_plan: [] };
  Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("the rule table", () => {
  it.each([
    ["src/__tests__/diff_v2.test.tsx", "test"],
    ["src-tauri/tests/egress_inventory.rs", "test"],
    ["e2e/specs/today.ts", "test"],
    ["src/lib/kbd.spec.ts", "test"],
    ["src-tauri/src/git/receipt_cases_tests.rs", "test"],
    ["pkg/server_test.go", "test"],
    [".github/workflows/ci.yml", "ci"],
    [".gitlab-ci.yml", "ci"],
    [".circleci/config.yml", "ci"],
    ["vitest.config.ts", "ci"],
    ["extension/jest.config.js", "ci"],
    ["playwright.config.ts", "ci"],
  ])("%s → %s", (path, kind) => {
    expect(reviewFirstKind(path)).toBe(kind);
  });

  it.each(["src/features/diff/changeGroups.ts", "src/latest.ts", "src/contest/a.ts", "docs/testing.md", "Cargo.toml", "vite.config.ts"])(
    "%s is not a test or CI file",
    (path) => {
      expect(reviewFirstKind(path)).toBeNull();
    },
  );
});

const ch = (paths: string[]): RecentChange[] => paths.map((path, i) => ({ path, op: "M", ts: i + 1, read: true }));
const grp = (path: string, files: string[], planIds: string[] = []): ChangeGroup => ({
  ...(entryGroup(path, path, files) as ChangeGroup),
  plan_refs: planIds.map((plan_id) => ({ plan_id, plan_title: plan_id, item_title: "x" })),
});
const sum = (path: string, evidence: number, extra: Partial<JournalEntrySummary> = {}) =>
  ({ ...summaryOf(path, evidence), ...extra }) as unknown as JournalEntrySummary;

describe("the order model", () => {
  it("ranks a journal on a failed plan first, then no verification, the rest, and proven last", () => {
    const failed = new Set(["p1"]);
    expect(groupRank(grp("a", [], ["p1"]), sum("a", 2), failed)).toBe(0);
    expect(groupRank(grp("b", []), sum("b", 0), failed)).toBe(1);
    expect(groupRank(grp("c", []), sum("c", 0, { type: "chore" }), failed)).toBe(2);
    expect(groupRank(grp("d", []), sum("d", 2), failed)).toBe(3);
    expect(groupRank(grp("e", []), sum("e", 0, { verified_by_user: true }), failed)).toBe(3);
  });

  it("lists tests · CI first, then unrecorded, then open groups, and skips the folded proven ones", () => {
    const changes = ch(["src/x.ts", "src/__tests__/x.test.ts", ".github/workflows/ci.yml", "src/loose.ts", "src/p.ts"]);
    const groups = [grp("j1", ["src/x.ts", "src/__tests__/x.test.ts"]), grp("j2", ["src/p.ts"]), looseGroup(["src/loose.ts", ".github/workflows/ci.yml"]) as ChangeGroup];
    const b = splitChanges(groups, changes);
    const lead = reviewFirstSet(changes.map((c) => c.path));
    const open = new Set(["j1", "j2"]);
    expect(visiblePaths(b, changes, open, { lead, proven: new Set(["j2"]) })).toEqual([
      ".github/workflows/ci.yml",
      "src/__tests__/x.test.ts",
      "src/loose.ts",
      "src/x.ts",
    ]);
    expect(visiblePaths(b, changes, open, { lead, proven: new Set(["j2"]), provenOpen: true }).slice(-1)).toEqual(["src/p.ts"]);
    expect(firstPick(b, new Set(), new Set(), changes, [".github/workflows/ci.yml"])).toBe(".github/workflows/ci.yml");
  });
});

describe("review order on the diff screen", () => {
  function seedMixed() {
    fx.groups = [
      entryGroup("20260820/Features_to_add/0900_feature_ok.md", "proven work", ["src/ok.ts"]),
      entryGroup("20260820/Bugs/1000_bug_miss.md", "no verification", ["src/miss.ts", "src/__tests__/miss.test.ts"]),
      { ...entryGroup("20260820/Bugs/1100_bug_fail.md", "on a failed plan", ["src/fail.ts"]), plan_refs: [{ plan_id: "p1", plan_title: "p1", item_title: "x" }] },
      looseGroup(["src/loose.ts", ".github/workflows/ci.yml"]),
    ];
    fx.brief = [
      summaryOf("20260820/Features_to_add/0900_feature_ok.md", 2),
      summaryOf("20260820/Bugs/1000_bug_miss.md", 0),
      summaryOf("20260820/Bugs/1100_bug_fail.md", 2),
    ];
    plan.digest = {
      plans: [
        {
          plan_id: "p1",
          title: "p1",
          progress: null,
          done_count: 0,
          item_count: 1,
          closable: false,
          updated_at: "2026-12-12T10:00:00+09:00",
          done_when: null,
          check: "pnpm test",
          last_verdict: { passed: false, summary: "1 failed", ts: "2026-12-12T10:00:00+09:00", agent_id: "claude-code", item_id: "x" },
          stale_files: [],
          next: null,
        },
      ],
      needs_user: [],
      blocked: [],
      journal_plan: [],
    };
    seed(
      ["src/ok.ts", "src/miss.ts", "src/__tests__/miss.test.ts", "src/fail.ts", "src/loose.ts", ".github/workflows/ci.yml"].map((path) => ({
        path,
        op: "M" as const,
      })),
    );
  }

  it("puts tests · CI on top, the failed-plan journal before the unverified one, and folds the proven one", async () => {
    seedMixed();
    const { container } = renderDiffScreen();
    await waitFor(() => expect(container.querySelector(".chg-proven")).not.toBeNull());
    const sections = [...container.querySelectorAll(".chg-list section")];
    expect(sections[0].getAttribute("aria-label")).toBe(t("diff.lead.label"));
    expect([...sections[0].querySelectorAll(".chg-name")].map((n) => n.textContent)).toEqual([
      ".github/workflows/ci.yml",
      "src/__tests__/miss.test.ts",
    ]);
    // 일지 없음 칸에는 시험 · CI 로 간 파일이 다시 서지 않는다.
    expect([...sections[1].querySelectorAll(".chg-name")].map((n) => n.textContent)).toEqual(["src/loose.ts"]);
    const titles = [...container.querySelectorAll(".chg-grp .chg-ti")].map((n) => n.textContent);
    expect(titles).toEqual(["on a failed plan", "no verification", t("diff.provenHead")]);
    // 예외 묶음 둘은 처음부터 펼쳐져 있다.
    await waitFor(() =>
      expect([...container.querySelectorAll(".chg-item.nested .chg-name")].map((n) => n.textContent)).toEqual(["src/fail.ts", "src/miss.ts"]),
    );
  });

  it("first picks the top of the list, and j · ] walk the same order", async () => {
    seedMixed();
    const { container } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe(".github/workflows/ci.yml"));
    const split = container.querySelector(".chg-split")!;
    fireEvent.keyDown(split, { key: "j" });
    await waitFor(() => expect(activeName(container)).toBe("src/__tests__/miss.test.ts"));
    fireEvent.keyDown(split, { key: "]" });
    await waitFor(() => expect(activeName(container)).toBe("src/loose.ts"));
    fireEvent.keyDown(split, { key: "]" });
    await waitFor(() => expect(activeName(container)).toBe("src/fail.ts"));
    fireEvent.keyDown(split, { key: "]" });
    await waitFor(() => expect(activeName(container)).toBe("src/miss.ts"));
    // 접힌 검증 선 일지는 건너뛴다 — 마지막 멈춤에 머문다.
    fireEvent.keyDown(split, { key: "]" });
    await waitFor(() => expect(activeName(container)).toBe("src/miss.ts"));
  });
});
