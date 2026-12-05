/**
 * 계획의 선은 단계마다 역을 세운다 (12-06 `features/planner/PlanLine`). 닫은 것 · 다음에 잡을 것 · 사람 몫 · 막힌 것이
 * 다른 역이고, 이월 · 폐기 · 부모 항목은 역이 아니다. 「다음」 역은 계획 전체에서 하나뿐이다.
 */
import { describe, expect, it } from "vitest";

import { planLine } from "@/features/planner/PlanLine";
import type { PlanItemDto } from "@/lib/bindings";

let n = 0;
const item = (phase: string, status: string, title = "do", parent: string | null = null): PlanItemDto => ({
  item_id: `i${(n += 1)}`,
  phase,
  title,
  status,
  order_idx: n,
  parent_item: parent,
  note: null,
  last_agent: null,
  last_update: null,
  journal_refs: [],
});

describe("plan line", () => {
  it("marks done, the one next item, user-owned, blocked and the rest", () => {
    const items = [
      item("A", "done"),
      item("A", "todo", "[user] look"),
      item("A", "todo"),
      item("B", "blocked"),
      item("B", "todo"),
      item("B", "deferred"),
    ];
    expect(planLine(items)).toEqual([
      { name: "A", stops: ["done", "mine", "here"], done: 1 },
      { name: "B", stops: ["blocked", "todo"], done: 0 },
    ]);
  });

  it("does not count a parent item as a stop, and drops a phase with nothing to show", () => {
    const parent = item("A", "todo");
    const items = [parent, item("A", "done", "child", parent.item_id), item("C", "dropped")];
    const line = planLine(items);
    expect(line).toHaveLength(1);
    expect(line[0].stops).toEqual(["done"]);
  });
});
