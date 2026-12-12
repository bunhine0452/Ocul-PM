// 머리 끝의 조용한 링크 (11-13 두 기기 → 11-15 날짜 줄의 수 → 12-13 숫자 말 끝 하나) — 이 기기에만 · 받아 온 것을 수로만
// 말하고, 0 이면 그리지 않는다. 둘 다 있으면 이 기기에만 있는 것이 그 자리를 갖는다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { TodaySync } from "@/features/today/TodaySide";
import type { Arrived, LocalOnly } from "@/lib/bindings";

afterEach(cleanup);

const NOW = 1_800_000_000_000;
const daysAgo = (n: number) => Math.floor(NOW / 1000) - n * 86_400;
const fns = () => ({ onOpenEntry: vi.fn(), onOpenDiff: vi.fn(), onHandOff: vi.fn() });
const nums = (local: LocalOnly | null, arrived: Arrived | null, on = fns()) =>
  render(<TodaySync arrived={arrived} local={local} now={NOW} opening={false} {...on} />);

describe("다른 기기에 없는 것", () => {
  it("다른 기기에 없는 일지 · 계획 파일(커밋 안 한 것 + 안 올린 커밋 안의 것)을 세고, 누르면 변경 화면 · 곁의 「올리기 맡기기」 는 Claude 에게", () => {
    const on = fns();
    nums({ uncommitted: 5, records: 2, unpushed: 3, unpushed_records: 1 }, null, on);
    const n = screen.getByRole("button", { name: "다른 기기에 없는 일지와 계획 3" });
    expect(n.title).toContain("커밋 안 한 파일 5 · 그중 일지와 계획 2 · 다른 기기에 안 올린 커밋 3 · 그 안의 일지와 계획 1");
    fireEvent.click(n);
    expect(on.onOpenDiff).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "올리기 맡기기" }));
    expect(on.onHandOff).toHaveBeenCalledTimes(1);
  });

  it("일지를 커밋하고 아직 안 올렸으면(커밋 안 한 기록 0) 그 일지를 센다 — 올리기 맡기기도 곁에 선다", () => {
    nums({ uncommitted: 0, records: 0, unpushed: 2, unpushed_records: 2 }, null);
    expect(screen.getByRole("button", { name: "다른 기기에 없는 일지와 계획 2" }).title).toContain("다른 기기에 안 올린 커밋 2 · 그 안의 일지와 계획 2");
    expect(screen.getByRole("button", { name: "올리기 맡기기" })).toBeInTheDocument();
  });

  it("기록 없이 안 올린 커밋만 있으면 그 커밋 수를 말한다 — 다른 기기에 없는 것은 같다", () => {
    nums({ uncommitted: 3, records: 0, unpushed: 1, unpushed_records: 0 }, null);
    expect(screen.getByRole("button", { name: "다른 기기에 안 올린 커밋 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "올리기 맡기기" })).toBeInTheDocument();
  });

  it("커밋 안 한 코드만으로는 서지 않는다 — 일하는 내내 서 있던 줄이었다", () => {
    expect(nums({ uncommitted: 4, records: 0, unpushed: 0, unpushed_records: 0 }, null).container.textContent).toBe("");
  });

  it("리모트가 없으면(null) 그리지 않는다", () => {
    expect(nums(null, null).container.textContent).toBe("");
  });
});

describe("다른 기기에서 온 것", () => {
  it("오늘 받아 온 일지 수를 말하고, 누르면 가장 최근 것을 연다", () => {
    const on = fns();
    nums(null, { journals: ["20261112/Bugs/b.md", "20261111/Chores/a.md"], synced_at: daysAgo(0) }, on);
    fireEvent.click(screen.getByRole("button", { name: "다른 기기에서 온 일지 2" }));
    expect(on.onOpenEntry).toHaveBeenCalledWith("20261112/Bugs/b.md");
  });

  it("받아 온 일지가 없으면, 주고받은 지 하루가 넘었을 때만 날수를 말한다(누를 곳은 없다)", () => {
    const { container, rerender } = nums(null, { journals: [], synced_at: daysAgo(3) });
    expect(container.textContent).toBe("다른 기기와 주고받은 지 3일");
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<TodaySync arrived={{ journals: [], synced_at: daysAgo(0) - 3600 * 20 }} local={null} now={NOW} opening={false} {...fns()} />);
    expect(container.textContent).toBe("");
  });

  it("다른 곳의 기록을 받은 적이 없는 저장소(synced_at 없음)와 모름(null)은 그리지 않는다", () => {
    expect(nums(null, { journals: [], synced_at: null }).container.textContent).toBe("");
    cleanup();
    expect(nums(null, null).container.textContent).toBe("");
  });
});

describe("한 자리", () => {
  it("이 기기에만 있는 것과 받아 온 일지가 함께 있으면 이 기기에만 있는 것 하나만 선다", () => {
    nums({ uncommitted: 1, records: 1, unpushed: 0, unpushed_records: 0 }, { journals: ["20261112/Bugs/b.md"], synced_at: daysAgo(0) });
    expect(screen.getByRole("group").querySelectorAll("button")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "다른 기기에서 온 일지 1" })).toBeNull();
  });
});
