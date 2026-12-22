// 검증을 약하게 만든 변경 (12-12, `#weakened-checks`) — 오늘 범위의 diff 에 시험 건너뛰기 · 시험 줄 순감소 · 실패
// 삼키기 · 문턱 낮춤이 있으면 먼저 볼 것에 한 줄. 실패 다음, 호박색 칩, 첫 동작은 그 파일로 가는 「변경 보기」.
// 규칙 자체는 Rust 와 PR 영수증이 함께 읽는 사례표(`src-tauri/src/git/weakened_cases.json`)가 본다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./todayFixture")).bindingsMock());

import { useWorkspace } from "@/contexts/WorkspaceContext";
import type { PlanVerdict, TodayDigest, WeakenedFile } from "@/lib/bindings";
import { buildExceptions, EXCEPTION_ORDER, splitExceptions, weakenedTotals } from "@/features/today/todayModel";
import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import { t } from "@/i18n";
import { fx, plan, resetFx } from "./todayFixture";
import { renderToday } from "./todayRender";

/** 백엔드가 주는 모양 — 경로 순, 종류는 표의 순서. */
const FILES: WeakenedFile[] = [
  { path: ".github/workflows/ci.yml", hits: [{ kind: "swallow", count: 1, line: 31 }] },
  {
    path: "src/__tests__/foo.test.ts",
    hits: [
      { kind: "skip", count: 2, line: 4 },
      { kind: "shrink", count: 14, line: null },
    ],
  },
];

const verdict = (passed: boolean): PlanVerdict => ({ passed, summary: passed ? "ok" : "2 failed", ts: "2026-12-12T10:00:00+09:00", agent_id: "claude-code", item_id: "x" });

const kinds = (weakened: WeakenedFile[] | null) => {
  const digest: TodayDigest = {
    plans: [plan("a", { last_verdict: verdict(false) }), plan("b", { last_verdict: verdict(true), stale_files: ["src/b.ts"] })],
    needs_user: [],
    blocked: [],
    journal_plan: [],
  };
  return buildExceptions({ entries: [], digest, unrecorded: ["src/c.ts"], silent: [], plugin: null, weakened }).map((e) => e.kind);
};

describe("weakened checks in the exception order", () => {
  it("stands right after the failed checks, before 'changed after a pass' and changes with no journal", () => {
    expect(kinds(FILES)).toEqual(["verdict", "weakened", "stale", "unrecorded"]);
    expect(EXCEPTION_ORDER.indexOf("weakened")).toBe(EXCEPTION_ORDER.indexOf("redEnd") + 1);
  });

  it("is one row however many files, and none when nothing weakened or unknown", () => {
    const digest: TodayDigest = { plans: [], needs_user: [], blocked: [], journal_plan: [] };
    const list = buildExceptions({ entries: [], digest, unrecorded: [], silent: [], plugin: null, weakened: FILES });
    expect(list).toHaveLength(1);
    expect(splitExceptions(list).first.map((e) => e.kind)).toEqual(["weakened"]);
    expect(kinds([])).not.toContain("weakened");
    expect(kinds(null)).not.toContain("weakened");
  });

  it("sums each kind in the table's order", () => {
    expect(weakenedTotals(FILES)).toEqual([
      { kind: "skip", count: 2 },
      { kind: "shrink", count: 14 },
      { kind: "swallow", count: 1 },
    ]);
  });
});

function DiffTarget() {
  const { state } = useWorkspace();
  return <output data-testid="diff-target">{state.diffActivePath ?? ""}</output>;
}

const checkCard = () => screen.getByRole("region", { name: t("today.check.title") });
const weakenedRow = () =>
  waitFor(() => {
    const el = checkCard().querySelector<HTMLElement>('[data-kind="weakened"]');
    if (!el) throw new Error("no weakened row yet");
    return el;
  });

beforeEach(() => resetFx());
afterEach(() => {
  cleanup();
  __resetTodayStoreForTests();
});

describe("the row on Today", () => {
  it("says what weakened in numbers and one file, amber, and opens that file in the diff", async () => {
    fx.weakened = FILES;
    const { onNavigate } = renderToday(<DiffTarget />);
    const row = await weakenedRow();
    const kind = row.querySelector(".tdy-kind");
    expect(kind?.textContent).toBe(t("today.check.kind.weakened"));
    expect(kind?.getAttribute("data-tone")).toBe("warn");
    expect(within(row).getByText(t("today.check.weakenedTitle"))).toBeInTheDocument();
    // 하나뿐이면 편 볼 것 — 메타는 머리의 출처 자리에 선다(12-13).
    const meta = row.querySelector(".tdy-meta, .tdy-f-src");
    const what = [t("today.weakened.skip", { n: 2 }), t("today.weakened.shrink", { n: 14 }), t("today.weakened.swallow", { n: 1 })];
    const files = t("today.check.moreFiles", { first: ".github/workflows/ci.yml", n: 1 });
    expect(meta?.textContent).toBe([kind?.textContent, ...what, files].join(" · "));
    // 경로만 고정폭(영수증 규칙 2) — 수와 낱말은 본문 서체.
    expect(meta?.querySelector(".mono")?.textContent).toBe(".github/workflows/ci.yml");
    // 툴팁은 파일마다 한 줄 — 처음 걸린 줄 번호와 함께.
    expect(meta?.getAttribute("title")).toBe(
      [
        [".github/workflows/ci.yml:31", t("today.weakened.swallow", { n: 1 })].join(" · "),
        ["src/__tests__/foo.test.ts:4", t("today.weakened.skip", { n: 2 }), t("today.weakened.shrink", { n: 14 })].join(" · "),
      ].join("\n"),
    );
    fireEvent.click(within(row).getByRole("button", { name: t("today.check.viewChanges") }));
    expect(onNavigate).toHaveBeenCalledWith("diff");
    expect(screen.getByTestId("diff-target").textContent).toBe(".github/workflows/ci.yml");
  });

  it("asks the backend and stays away when nothing weakened", async () => {
    fx.unrecorded = ["src/a.ts"];
    renderToday();
    await waitFor(() => expect(checkCard().querySelector('[data-kind="unrecorded"]')).not.toBeNull());
    expect(fx.calls.todayWeakened ?? 0).toBeGreaterThan(0);
    expect(checkCard().querySelector('[data-kind="weakened"]')).toBeNull();
  });
});
