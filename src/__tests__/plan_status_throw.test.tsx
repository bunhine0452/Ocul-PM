import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

// 12-13 — 상태 바꾸기 명령이 오류 봉투가 아니라 **던질** 때(IPC 가 끊김 · 창이 닫히는 중). 읽기 쪽(`planList` ·
// `planGet`)은 잡는데 `setStatus` 만 안 잡아, 기록되지 않은 상태가 상자에 그대로 남고 알림도 없었다.

vi.mock("@/lib/bindings", async () => (await import("./plannerHarness")).plannerBindings());
vi.mock("@/features/terminal/runPrompt", async () => (await import("./plannerHarness")).runPromptModule());

import { PlannerScreenV2 } from "@/features/planner/PlannerScreenV2";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { t } from "@/i18n";
import { dismissToast, getToasts } from "@/lib/toast";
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

const box = (title: string, status: string) =>
  screen.getByRole("button", { name: t("plan.item.statusAria", { title, status: t(`plan.status.${status}` as "plan.status.todo") }) });

beforeEach(() => {
  resetPlanFixtures();
  for (const toast of getToasts()) dismissToast(toast.id);
});
afterEach(() => cleanup());

describe("planner status change when the command throws", () => {
  it("puts the box back and says so — the unwritten status does not stay on screen", async () => {
    stage([detail(plan("t", { title: "Throw plan" }), [item("a", "todo", 0, { title: "Alpha" }), item("b", "todo", 1, { title: "Bravo" })])]);
    renderPlanner();
    await screen.findByRole("heading", { level: 2, name: "Throw plan" });
    pfx.throwEdits = 1;
    const alpha = box("Alpha", "todo");
    alpha.focus();
    fireEvent.keyDown(alpha, { key: "Enter" });
    await screen.findByRole("menu");
    // 2 = 진행 중 — 확인 상자 없이 바로 쓴다.
    fireEvent.keyDown(document.activeElement!, { key: "2" });
    await waitFor(() => expect(getToasts().some((x) => x.message.startsWith(t("plan.statusFailed", { error: "" })))).toBe(true));
    // 그 항목만 되돌아왔다 — 디스크에 남지 않은 「진행 중」 이 상자에 없다.
    await waitFor(() => expect(box("Alpha", "todo")).toBeTruthy());
    expect(screen.queryByRole("button", { name: t("plan.item.statusAria", { title: "Alpha", status: t("plan.status.in_progress") }) })).toBeNull();
    expect(pfx.edits).toEqual([]);
  });
});
