import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

// 12-12 — planner_focus 의 「done without a check」 시험이 CI 의 전체 실행에서만 흔들렸다(포커스가 body 에 남음). 상태 저장
// 응답이 첫 프레임보다 늦게 오는 순서를 여기서 일부러 만들어도 포커스는 같은 자리의 상자(Charlie)에 선다 — 이 시험은 그
// 순서를 지킨다. CI 의 흔들림 자체는 이 순서로는 재현되지 않았고, `refocusItem` 이 접힌 뒤 body 로 떨어진 포커스를 한 번
// 더 옮기게 한 것이 그쪽의 대비다.

vi.mock("@/lib/bindings", async () => (await import("./plannerHarness")).plannerBindings());
vi.mock("@/features/terminal/runPrompt", async () => (await import("./plannerHarness")).runPromptModule());

import { PlannerScreenV2 } from "@/features/planner/PlannerScreenV2";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { t } from "@/i18n";
import { detail, item, pfx, plan, resetPlanFixtures, stage } from "./plannerHarness";

function renderPlanner() {
  return render(
    <SettingsProvider>
      <WorkspaceProvider projectId={1}>
        <PlannerScreenV2 projectId={1} onNavigate={vi.fn()} onOpenJournal={vi.fn()} />
      </WorkspaceProvider>
    </SettingsProvider>,
  );
}

const frames = () => act(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
const box = (title: string, status: string) =>
  screen.getByRole("button", { name: t("plan.item.statusAria", { title, status: t(`plan.status.${status}` as "plan.status.todo") }) });

beforeEach(() => {
  resetPlanFixtures();
});
afterEach(() => cleanup());

describe("planner focus when the phase folds after the first frame (slow runner order)", () => {
  it("lands on the box in the same place, not on body", async () => {
    stage([
      detail(plan("g", { title: "Fold plan" }), [
        item("a", "done", 0, { title: "Alpha", phase: "One" }),
        item("b", "todo", 1, { title: "Bravo", phase: "One" }),
        item("c", "todo", 2, { title: "Charlie", phase: "Two" }),
      ]),
    ]);
    renderPlanner();
    await screen.findByRole("heading", { level: 2, name: "Fold plan" });
    const bravo = box("Bravo", "todo");
    bravo.focus();
    fireEvent.keyDown(bravo, { key: "Enter" });
    await screen.findByRole("menu");
    pfx.holdEdits = true;
    fireEvent.keyDown(document.activeElement!, { key: "3" });
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: t("plan.confirmDoneAction") }));
    await waitFor(() => expect(pfx.heldEdits).toHaveLength(1));
    // 첫 프레임이 지난다 — 아직 접히지 않았으니 포커스는 (미리 완료로 그려진) Bravo 의 상자로 간다.
    await frames();
    expect(document.activeElement).not.toBe(document.body);
    // 응답이 온다 → 단계 「One」 이 접히고 Bravo 의 상자가 사라진다.
    await act(async () => {
      pfx.heldEdits.splice(0).forEach((release) => release());
    });
    await waitFor(() => expect(document.activeElement).toBe(box("Charlie", "todo")), { timeout: 3000 });
  }, 15000);
});
