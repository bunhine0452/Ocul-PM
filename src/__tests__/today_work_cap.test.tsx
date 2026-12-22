// 오늘 「오늘 지나간 길」 — 한 번에 그리는 줄 수에 상한이 있다 (11-22).
//
// 하루 300건인 날 한 번이 300줄 · DOM 3,009개였다. `WORK_LIMIT` 줄까지 그리고 「N건 더 보기」 가 그만큼씩 더 그린다.
// 머리의 수는 늘 전부다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { TodayRoute, WORK_LIMIT } from "@/features/today/TodayRoute";
import { t } from "@/i18n";
import type { JournalEntrySummary } from "@/lib/bindings";

afterEach(cleanup);

function entry(i: number, over: Partial<JournalEntrySummary> = {}): JournalEntrySummary {
  const hh = String(Math.floor(i / 60)).padStart(2, "0");
  const mm = String(i % 60).padStart(2, "0");
  return {
    relative_path: `20261122/Features_to_add/${hh}${mm}_feature_e${i}.md`,
    workday: "20261122",
    type: "feature",
    slug: `e${i}`,
    status: "done",
    difficulty: null,
    title: `entry ${i}`,
    checkbox: null,
    session_id: "20261122-001",
    agent_id: "claude-code",
    agent_version: null,
    verified_by_user: false,
    verified_stale: false,
    evidence: 2,
    created_at: `2026-11-22T${hh}:${mm}:00+09:00`,
    updated_at: null,
    tags: [],
    files_count: 2,
    parse_ok: true,
    parse_warnings: [],
    ...over,
  };
}

const NONE = new Map();
const ents = (el: HTMLElement) => el.querySelectorAll(".tdy-ent");
const more = (n: number) => screen.getByRole("button", { name: t("journal.rowMore", { n }) });

describe("Where today went — 300 entries in a day", () => {
  const all = Array.from({ length: 300 }, (_, i) => entry(i));

  it("draws up to the limit and Show more adds a page — DOM does not grow with the day", () => {
    const { container } = render(<TodayRoute entries={all} receipts={NONE} onOpenEntry={vi.fn()} />);
    const card = screen.getByRole("region", { name: t("today.trail.title") });
    expect(ents(container)).toHaveLength(WORK_LIMIT); // 예전엔 300
    expect(container.querySelectorAll("*").length).toBeLessThan(500); // 예전엔 3,009
    expect(card.querySelector(".tdy-cnt")?.textContent).toBe("300");
    fireEvent.click(more(WORK_LIMIT));
    expect(ents(container)).toHaveLength(WORK_LIMIT * 2);
  });

  it("names what is left when it is less than a page, then the handle goes and focus lands on the first new row", () => {
    const { container } = render(<TodayRoute entries={all.slice(0, WORK_LIMIT + 3)} receipts={NONE} onOpenEntry={vi.fn()} />);
    more(3).focus();
    fireEvent.click(more(3));
    expect(ents(container)).toHaveLength(WORK_LIMIT + 3);
    expect(container.querySelector(".tdy-more")).toBeNull();
    expect(document.activeElement).toBe(ents(container)[WORK_LIMIT]);
  });

  it("a row opens its entry — rows drawn later too", () => {
    const onOpen = vi.fn();
    const { container } = render(<TodayRoute entries={all} receipts={NONE} onOpenEntry={onOpen} />);
    fireEvent.click(more(WORK_LIMIT));
    fireEvent.click(ents(container)[WORK_LIMIT + 1]);
    expect(onOpen).toHaveBeenCalledWith(all[WORK_LIMIT + 1]);
  });
});

describe("a row says when, whose and how it ended", () => {
  const sub = (el: HTMLElement) => el.querySelector(".tdy-ent-sub")?.textContent ?? "";

  it("puts the file count in the pin and the meaning in hidden text", () => {
    const { container } = render(<TodayRoute entries={[entry(1, { files_count: 12 })]} receipts={NONE} onOpenEntry={vi.fn()} />);
    expect(container.querySelector(".pin-n")?.textContent).toBe("12");
    expect(container.querySelector(".tdy-ent .tdy-sr")?.textContent).toContain(t("today.work.files", { n: 12 }));
  });

  it("names the teammate who pushed it", () => {
    const e = entry(1);
    const { container } = render(<TodayRoute entries={[e]} receipts={NONE} teammates={new Map([[e.relative_path, "Mina"]])} onOpenEntry={vi.fn()} />);
    expect(sub(container)).toContain(t("today.check.teammate", { name: "Mina" }));
  });

  it("colours only what did not end well — a missing check in amber, a proven one in plain text", () => {
    const { container } = render(
      <TodayRoute entries={[entry(1, { type: "bug", evidence: 0 }), entry(2, { type: "bug", evidence: 2 })]} receipts={NONE} onOpenEntry={vi.fn()} />,
    );
    const [missing, proven] = [...ents(container)];
    expect(missing.querySelector("[data-tone]:not(.pin)")?.getAttribute("data-tone")).toBe("warn");
    expect(proven.querySelector("[data-tone]:not(.pin)")).toBeNull();
    expect(proven.textContent).toContain(t("entry.evidence.command"));
  });
});
