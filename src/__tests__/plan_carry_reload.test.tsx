import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";

// 12-13 — 닫힌 계획에 남은 항목(받은함)은 디스크가 바뀔 때마다 다시 읽는다. 그 읽기가 한 번 실패하면 목록을 빈 것으로
// 바꿔 받은함이 통째로 사라졌다 — 남은 항목이 있는데 「없다」 로 보였다. 못 읽으면 보이던 목록을 그대로 둔다.

vi.mock("@/lib/bindings", async () => (await import("./plannerHarness")).plannerBindings());
vi.mock("@/features/terminal/runPrompt", async () => (await import("./plannerHarness")).runPromptModule());

import { PlannerScreenV2 } from "@/features/planner/PlannerScreenV2";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { t } from "@/i18n";
import { detail, item, pemit, pfx, plan, resetPlanFixtures, stage } from "./plannerHarness";

function renderPlanner() {
  return render(
    <SettingsProvider>
      <WorkspaceProvider projectId={1}>
        <PlannerScreenV2 projectId={1} onNavigate={vi.fn()} onOpenJournal={vi.fn()} />
      </WorkspaceProvider>
    </SettingsProvider>,
  );
}

const diskChanged = () => pemit("oculpmDataChanged", { project_id: 1, area: "planner" });
const left = (id: string) => ({ plan_id: "old", plan_title: "Old plan", plan_status: "done", item_id: id, title: `Left ${id}`, status: "todo" });

beforeEach(() => {
  resetPlanFixtures();
});
afterEach(() => cleanup());

describe("carry inbox when a re-read fails", () => {
  it("keeps the rows it was showing, and takes the next good read", async () => {
    stage([detail(plan("c", { title: "Carry plan" }), [item("a", "todo", 0, { title: "Alpha" })])]);
    pfx.lockedOpen = [left("x")];
    renderPlanner();
    await screen.findByRole("heading", { level: 2, name: "Carry plan" });
    expect(await screen.findByText(t("plan.carry.title"))).toBeInTheDocument();

    // 디스크가 바뀌었는데 이번 읽기는 실패한다 — 받은함은 그대로 선다.
    pfx.failLockedOpen = 1;
    act(() => diskChanged());
    await waitFor(() => expect(pfx.failLockedOpen).toBe(0));
    await act(async () => {});
    expect(screen.getByText(t("plan.carry.title"))).toBeInTheDocument();

    // 다음 읽기가 성공하면 그 값으로 — 다 옮겨졌으면 그때 사라진다.
    pfx.lockedOpen = [];
    act(() => diskChanged());
    await waitFor(() => expect(screen.queryByText(t("plan.carry.title"))).toBeNull());
  });
});
