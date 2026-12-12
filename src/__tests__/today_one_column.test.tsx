// 오늘 — 한 기둥 · 숫자 한 줄 (11-15 TD-01).
//
// 「먼저 볼 것」 밖에 한 줄이 넷까지 쌓이던 것(내 차례 · 닫을 계획 · 받아 온 일지 · 이 기기에만)을 날짜 줄
// 오른쪽의 수 한 줄로, 따로 카드였던 「다음」 을 먼저 볼 것 목록의 마지막 행으로, 오른쪽 칸에 있던 「검증
// 없이 끝난 일지」 를 왼쪽 기둥으로(5행 + N건 더) 옮겼다. 날짜 줄의 「기록 N건」 은 오늘 한 일 머리와 같은
// 수를 두 번 말해 걷었다. 12-13: 날짜 줄이 걷혔다 — 내 차례는 계획 묶음 머리로, 닫을 계획은 계획 화면 목록으로,
// 다른 기기와 주고받은 것은 머리 숫자 말 끝의 조용한 링크 하나로.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./todayFixture")).bindingsMock());
vi.mock("@/features/terminal/runPrompt", () => ({ runPromptInTerminal: async () => {} }));

import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import { t } from "@/i18n";
import { ko } from "@/i18n/ko";
import { digest, entry, fx, plan, resetFx } from "./todayFixture";
import { DATE_LABEL, renderToday } from "./todayRender";

const checkCard = () => screen.getByRole("region", { name: t("today.check.title") });
const unreadCard = () => screen.getByRole("region", { name: t("today.unread.title") });
const NEXT = { plan_id: "a", plan_title: "plan a", item_id: "ship", title: "ship it", status: "todo" };

beforeEach(() => resetFx());
afterEach(() => {
  cleanup();
  __resetTodayStoreForTests();
});

describe("one column on the left, only the day's work on the right", () => {
  // 12-06: 오른쪽 칸에 계획 선이 더해졌다 — 「오늘 한 일」 다음에 선다.
  it("puts the unverified journals under 'look first' in the main column, and 'done today' then plans in the side", async () => {
    fx.entries = [entry(1, { type: "bug", evidence: 0 }), entry(2)];
    fx.digest = digest({ plans: [plan("a", { next: NEXT })] });
    const { container } = renderToday();
    await waitFor(() => expect(unreadCard()).toBeInTheDocument());
    const main = container.querySelector(".tdy-main") as HTMLElement;
    const side = container.querySelector(".tdy-side") as HTMLElement;
    expect(within(main).getByRole("region", { name: t("today.unread.title") })).toBeInTheDocument();
    expect(within(main).getByRole("region", { name: t("today.check.title") })).toBeInTheDocument();
    expect(within(side).getAllByRole("region").map((r) => r.getAttribute("aria-labelledby"))).toEqual(["tdy-work-h", "tdy-plans-h"]);
  });

  it("keeps the keyboard hint outside both columns, at the very end", async () => {
    fx.entries = [entry(1, { type: "bug", evidence: 0 })];
    const { container } = renderToday();
    await waitFor(() => expect(container.querySelector(".tdy-keys")).not.toBeNull());
    const hint = container.querySelector(".tdy-keys") as HTMLElement;
    expect(hint.closest(".tdy-cols")).toBeNull();
    expect(hint.previousElementSibling?.classList.contains("tdy-cols")).toBe(true);
  });
});

describe("numbers that are not exceptions live where they belong (12-13)", () => {
  it("my turn heads the plans section, plans to close are left to the plan list, and one sync link ends the tally", async () => {
    fx.digest = digest({
      plans: [plan("a"), plan("b", { closable: true })],
      needs_user: [
        { plan_id: "a", plan_title: "plan a", item_id: "x", title: "[user] tag", status: "todo" },
        { plan_id: "a", plan_title: "plan a", item_id: "y", title: "[user] call", status: "todo" },
      ],
    });
    fx.arrived = { journals: ["20261112/Bugs/b.md"], synced_at: 1 };
    fx.localOnly = { uncommitted: 12, records: 0, unpushed: 2, unpushed_records: 1 };
    const { container, onNavigate } = renderToday();
    const mine = await screen.findByRole("button", { name: t("today.nums.mine", { n: 2 }) });
    expect(container.querySelectorAll(".tdy-mine")).toHaveLength(0);
    expect(mine.closest("section")?.getAttribute("aria-labelledby")).toBe("tdy-plans-h");
    // 「이 기기에만」 은 다른 기기에 없는 기록 파일 — 커밋했지만 안 올린 일지도 센다. 커밋 안 한 코드(12)는 세지 않는다.
    // 받아 온 일지는 이 기기에만 있는 것이 있으면 그 자리를 내준다 — 숫자 말 끝의 링크는 하나다.
    expect(container.querySelectorAll(".tdy-sync")).toHaveLength(1);
    const sync = container.querySelector(".tdy-sync") as HTMLElement;
    expect(sync.closest(".tdy-tally")).not.toBeNull();
    expect(within(sync).getAllByRole("button").map((b) => b.textContent)).toEqual([t("today.nums.local", { n: 1 })]);
    expect(container.textContent).not.toContain(ko["plan.list.groupClosable"]);
    fireEvent.click(mine);
    expect(onNavigate).toHaveBeenCalledWith("planner");
  });

  it("draws the last seven days without a box — a head line, then day · mark · confirmed/needed; today carries the date", async () => {
    fx.entries = [entry(1), entry(2), entry(3)];
    const { container } = renderToday();
    await waitFor(() => expect(container.querySelectorAll(".tdy-week-day")).toHaveLength(7));
    expect(container.querySelector(".tdy-week-h")?.textContent).toBe(t("today.week.head"));
    const today = container.querySelector('.tdy-week-day[aria-current="date"]') as HTMLElement;
    expect(today.getAttribute("aria-label")).toContain(`${t("today.week.today")} ${DATE_LABEL}`);
    expect(today.querySelector(".tdy-week-n")?.textContent).toMatch(/^\d+\/\d+$/);
    expect(container.querySelector(".tdy-week svg.lucide-cloud, .tdy-week svg.lucide-sun")).toBeNull();
  });

  it("draws plan lines in one grey — no colour per plan; only a failed plan's stop is red, the next stop a thick ring", async () => {
    const failed = { passed: false, summary: "1 failed", ts: new Date().toISOString(), agent_id: "claude-code", item_id: "x" };
    fx.digest = digest({ plans: [plan("a", { title: "plan a", last_verdict: failed }), plan("b", { title: "plan b" }), plan("c", { title: "plan c" })] });
    const { container } = renderToday();
    await waitFor(() => expect(container.querySelectorAll(".tdy-plan")).toHaveLength(3));
    expect(container.querySelector(".tdy-plan[data-accent]")).toBeNull();
    const [a, b] = [...container.querySelectorAll<HTMLElement>(".tdy-plan")];
    expect(a.querySelectorAll(".tdy-track .is-fail")).toHaveLength(1);
    expect(a.querySelector(".tdy-track .is-here")).toBeNull();
    expect(a.querySelector(".tdy-plan-bad")?.textContent).toBe(t("today.plans.failed"));
    expect(b.querySelectorAll(".tdy-track .is-here")).toHaveLength(1);
    expect(b.querySelector(".is-fail, .tdy-plan-bad")).toBeNull();
  });

  it("has no date line — the head is the count, its name and the tally", async () => {
    fx.entries = [entry(1), entry(2), entry(3)];
    const { container } = renderToday();
    await screen.findByRole("region", { name: t("today.work.title") });
    expect(container.querySelector(".tdy-day")).toBeNull();
    expect(container.querySelector(".tdy-body")?.textContent).not.toContain(DATE_LABEL);
    expect(container.querySelector(".tdy-hero h1")?.textContent).toBe(t("today.hero.title"));
  });
});

describe("'next' is the last row of 'look first'", () => {
  it("stands in the same list, with a hairline chip, and is not counted in the badge", async () => {
    fx.unrecorded = ["src/a.ts"];
    fx.digest = digest({ plans: [plan("a", { next: NEXT })] });
    renderToday();
    await waitFor(() => expect(within(checkCard()).getAllByRole("listitem")).toHaveLength(2));
    const rows = within(checkCard()).getAllByRole("listitem");
    const last = rows[rows.length - 1];
    expect(last.dataset.kind).toBe("next");
    expect(last.querySelector(".chip.hairline")?.textContent).toBe(t("today.nextUp.title"));
    expect(within(last).getByRole("button", { name: t("today.nextUp.run") })).toBeInTheDocument();
    // 칩 칸은 한 목록(subgrid) — 「다음」 이 따로 카드가 아니다.
    expect(last.parentElement).toBe(rows[0].parentElement);
    // 볼 것의 수는 머리의 큰 수다(12-13) — 「다음」 은 세지 않는다.
    expect(document.querySelector(".tdy-hero-n")?.textContent).toBe("1");
  });
});

describe("unverified journals: five rows, then a number", () => {
  it("shows 5 of 8 and says '3 more'; pressing it goes to the journal instead of growing here", async () => {
    fx.entries = Array.from({ length: 8 }, (_, i) => entry(i + 1, { type: "bug", evidence: 0 }));
    const { onNavigate } = renderToday();
    await waitFor(() => expect(within(unreadCard()).getAllByRole("listitem")).toHaveLength(5));
    expect(unreadCard().querySelector(".tdy-cnt")?.textContent).toBe("8");
    fireEvent.click(screen.getByRole("button", { name: t("today.unread.more", { n: 3 }) }));
    expect(onNavigate).toHaveBeenCalledWith("journal");
    expect(within(unreadCard()).getAllByRole("listitem")).toHaveLength(5);
  });
});
