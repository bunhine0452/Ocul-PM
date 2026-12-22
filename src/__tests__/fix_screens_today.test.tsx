// 최종 검수 고침 (11-15 fix-screens) — 오늘 화면. 「올리기 맡기기」 는 수 밖의 조용한 단추(V-01, 12-13 머리 끝), 「읽음 표시」 는
// 일지 · 변경과 같은 모양 · 같은 이름(V-06)이다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./todayFixture")).bindingsMock());
vi.mock("@/features/terminal/runPrompt", () => ({ runPromptInTerminal: async () => {} }));

import { TodaySync } from "@/features/today/TodaySide";
import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import { t } from "@/i18n";
import { ko } from "@/i18n/ko";
import { entry, fx, resetFx } from "./todayFixture";
import { renderToday } from "./todayRender";

beforeEach(() => resetFx());
afterEach(() => {
  cleanup();
  __resetTodayStoreForTests();
});

describe("V-01 — 'ask Claude to push' is an action outside the number line", () => {
  it("the number stays a link that moves screens; the hand-off is a quiet button with the terminal icon after it", () => {
    const onHandOff = vi.fn();
    const { container } = render(
      <header className="tdy-head">
        <TodaySync
          arrived={null}
          local={{ uncommitted: 5, records: 2, unpushed: 3, unpushed_records: 1 }}
          now={Date.now()}
          opening={false}
          onOpenEntry={vi.fn()}
          onOpenDiff={vi.fn()}
          onHandOff={onHandOff}
        />
      </header>,
    );
    const group = screen.getByRole("group", { name: t("today.nums.aria") });
    const handoff = screen.getByRole("button", { name: t("today.local.handoff") });
    expect(group.contains(handoff)).toBe(false);
    expect(group.textContent).not.toContain(t("today.local.handoff"));
    expect(handoff.className).toContain("btn");
    expect(handoff.className).toContain("sm");
    expect(handoff.querySelector("svg")).not.toBeNull();
    expect(handoff.closest(".tdy-head")).toBe(container.firstElementChild);
    // 수 줄의 단추는 화면을 옮기는 수뿐이다.
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual([t("today.nums.local", { n: 3 })]);
    fireEvent.click(handoff);
    expect(onHandOff).toHaveBeenCalledTimes(1);
  });

  it("while the terminal opens the button says so and does not take a second press", () => {
    render(
      <TodaySync
        arrived={null}
        local={{ uncommitted: 0, records: 0, unpushed: 2, unpushed_records: 2 }}
        now={Date.now()}
        opening
        onOpenEntry={vi.fn()}
        onOpenDiff={vi.fn()}
        onHandOff={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: t("today.busy.opening") })).toBeDisabled();
  });
});

describe("V-06 — 'mark read' looks and reads the same as in the journal and the diff", () => {
  it("a bordered small button 「mark read」 + v, no check mark before it is pressed", async () => {
    fx.entries = [entry(1, { type: "bug", evidence: 0, title: "solo" })];
    renderToday();
    const btn = await screen.findByRole("button", { name: t("today.check.verifyAria", { title: "solo" }) });
    expect(btn.className.split(" ")).toEqual(expect.arrayContaining(["btn", "sm"]));
    expect(btn.className).not.toContain("ghost");
    expect(btn.querySelector("svg")).toBeNull();
    expect(btn.querySelector(".kbd")?.textContent).toBe("v");
    expect(btn.textContent).toBe(`${t("entry.verify")}v`);
    // 오늘만 따로 갖던 낱말(「읽음」)은 걷었다 — 세 곳이 같은 키를 쓴다.
    expect("today.check.verify" in ko).toBe(false);
    fireEvent.click(btn);
    await waitFor(() => expect(fx.verifyCalls).toEqual([[fx.entries[0].relative_path, true]]));
  });
});
