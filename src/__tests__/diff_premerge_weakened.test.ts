// 합치기 전 점검의 「약화」 칸 (12-12 dev-bench #weakened-checks × #premerge-line).
//
// 커밋 전 보기에서만 선다(최근 커밋 보기는 칸이 없다). 못 읽었으면 ✓ 라고 하지 않고, 걸리면 warn 칩으로 판정 다음에 선다.
import { describe, expect, it } from "vitest";

import { buildPremergeChecks, premergeProblems, premergeState } from "@/features/diff/premerge";
import { t } from "@/i18n";
import type { TodayDigest } from "@/lib/bindings";

const clean: TodayDigest = { plans: [], needs_user: [], blocked: [], journal_plan: [] };
const base = { digest: clean, unrecorded: 0, asked: false, noEvidence: 0 };

describe("premerge — the weakened check", () => {
  it("is absent where it does not apply (last-commit view)", () => {
    const checks = buildPremergeChecks({ ...base }, t);
    expect(checks.some((c) => c.id === "weakened")).toBe(false);
    expect(premergeState(checks)).toBe("clear");
  });

  it("keeps the line from saying ✓ while unknown", () => {
    const checks = buildPremergeChecks({ ...base, weakened: null }, t);
    expect(checks.find((c) => c.id === "weakened")?.count).toBeNull();
    expect(premergeState(checks)).toBe("unknown");
  });

  it("passes quietly with no weakened file", () => {
    const checks = buildPremergeChecks({ ...base, weakened: [] }, t);
    expect(premergeState(checks)).toBe("clear");
  });

  it("stands as a warn chip right after the verdict checks, naming the files", () => {
    const checks = buildPremergeChecks({ ...base, weakened: ["src/__tests__/a.test.ts", ".github/workflows/ci.yml"] }, t);
    const ids = checks.map((c) => c.id);
    expect(ids.indexOf("weakened")).toBe(ids.indexOf("stale") + 1);
    const [hit] = premergeProblems(checks);
    expect(hit).toMatchObject({ id: "weakened", tone: "warn", count: 2 });
    expect(hit.title).toContain("src/__tests__/a.test.ts");
    expect(premergeState(checks)).toBe("problems");
  });
});
