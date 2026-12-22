// 오늘 — 한 기둥 · 숫자 한 줄 (11-15 TD-01).
//
// 「먼저 볼 것」 밖에 한 줄이 넷까지 쌓이던 것(내 차례 · 닫을 계획 · 받아 온 일지 · 이 기기에만)을 날짜 줄
// 오른쪽의 수 한 줄로, 따로 카드였던 「다음」 을 먼저 볼 것 목록의 마지막 행으로, 오른쪽 칸에 있던 「검증
// 없이 끝난 일지」 를 왼쪽 기둥으로(5행 + N건 더) 옮겼다. 날짜 줄의 「기록 N건」 은 오늘 한 일 머리와 같은
// 수를 두 번 말해 걷었다. 12-13: 날짜 줄이 걷혔다 — 내 차례는 계획 묶음 머리로, 닫을 계획은 계획 화면 목록으로,
// 다른 기기와 주고받은 것은 머리 숫자 말 끝의 조용한 링크 하나로. 12-22: 지도 위의 판 한 칸이 됐다 — 두 칸 · 지난 7일 ·
// 계획 선이 걷혔고(지도와 계획 화면이 말한다) 내 차례는 머리의 수로 왔다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./todayFixture")).bindingsMock());
vi.mock("@/features/terminal/runPrompt", () => ({ runPromptInTerminal: async () => {} }));

import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import { t } from "@/i18n";
import { ko } from "@/i18n/ko";
import { digest, entry, fx, plan, resetFx } from "./todayFixture";
import { renderToday } from "./todayRender";

const checkCard = () => screen.getByRole("region", { name: t("today.check.title") });
const unreadCard = () => screen.getByRole("region", { name: t("today.unread.title") });
const NEXT = { plan_id: "a", plan_title: "plan a", item_id: "ship", title: "ship it", status: "todo" };

beforeEach(() => resetFx());
afterEach(() => {
  cleanup();
  __resetTodayStoreForTests();
});

describe("one column on the map's sheet (12-22)", () => {
  it("goes down in one order — what needs a look, unverified journals, then where today went", async () => {
    fx.entries = [entry(1, { type: "bug", evidence: 0 }), entry(2)];
    fx.digest = digest({ plans: [plan("a", { next: NEXT })] });
    const { container } = renderToday();
    await waitFor(() => expect(unreadCard()).toBeInTheDocument());
    expect(within(container).getAllByRole("region").map((r) => r.getAttribute("aria-labelledby"))).toEqual(["tdy-check-h", "tdy-unread-h", "tdy-work-h"]);
    expect(checkCard()).toBeInTheDocument();
  });

  it("keeps the keyboard hint at the very end", async () => {
    fx.entries = [entry(1, { type: "bug", evidence: 0 })];
    const { container } = renderToday();
    await waitFor(() => expect(container.querySelector(".tdy-keys")).not.toBeNull());
    const hint = container.querySelector(".tdy-keys") as HTMLElement;
    expect(hint.parentElement?.lastElementChild).toBe(hint);
  });
});

describe("numbers that are not exceptions live where they belong (12-13)", () => {
  it("my turn is a number in the head that opens its plan, plans to close are left to the plan list, and one sync link follows", async () => {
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
    expect(mine.closest("header")?.classList.contains("tdy-head")).toBe(true);
    // 「이 기기에만」 은 다른 기기에 없는 기록 파일 — 커밋했지만 안 올린 일지도 센다. 커밋 안 한 코드(12)는 세지 않는다.
    // 받아 온 일지는 이 기기에만 있는 것이 있으면 그 자리를 내준다 — 숫자 말 끝의 링크는 하나다.
    expect(container.querySelectorAll(".tdy-sync:not(.tdy-mine)")).toHaveLength(1);
    const sync = container.querySelector(".tdy-sync:not(.tdy-mine)") as HTMLElement;
    expect(within(sync).getAllByRole("button").map((b) => b.textContent)).toEqual([t("today.nums.local", { n: 1 })]);
    expect(container.textContent).not.toContain(ko["plan.list.groupClosable"]);
    fireEvent.click(mine);
    expect(onNavigate).toHaveBeenCalledWith("planner");
  });

  it("has no date line — the head is its name, with a count only when there is something", async () => {
    fx.entries = [entry(1), entry(2), entry(3)];
    const { container } = renderToday();
    await screen.findByRole("region", { name: t("today.trail.title") });
    expect(container.querySelector(".tdy-head h1")?.textContent?.trim()).toBe(t("today.hero.title"));
  });
});

describe("'next' is the last row of 'look first'", () => {
  it("stands in the same list, named in its line, and is not counted in the head", async () => {
    fx.unrecorded = ["src/a.ts"];
    fx.digest = digest({ plans: [plan("a", { next: NEXT })] });
    renderToday();
    await waitFor(() => expect(within(checkCard()).getAllByRole("listitem")).toHaveLength(2));
    const rows = within(checkCard()).getAllByRole("listitem");
    const last = rows[rows.length - 1];
    expect(last.dataset.kind).toBe("next");
    expect(last.querySelector(".tdy-meta")?.textContent).toBe(`${t("today.nextUp.title")} · plan a`);
    expect(within(last).getByRole("button", { name: t("today.nextUp.run") })).toBeInTheDocument();
    expect(last.parentElement).toBe(rows[0].parentElement);
    // 볼 것의 수는 머리의 큰 수다(12-13) — 「다음」 은 세지 않는다.
    expect(document.querySelector(".tdy-head-n")?.textContent).toBe("1");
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
