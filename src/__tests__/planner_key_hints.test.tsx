// 계획 화면의 키 안내 (12-12 #key-hints-all) — 변경 · 일지와 같은 자리(목록 칸 = 레인 끝) · 같은 컴포넌트(`KeyHints`)이고,
// 안내한 키는 화면이 실제로 받는다(keydown 이 기본 동작을 막는다 = 그 키를 가져갔다).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./plannerHarness")).plannerBindings());
vi.mock("@/features/terminal/runPrompt", async () => (await import("./plannerHarness")).runPromptModule());

import { parseKeyHints } from "@/components/KeyHints";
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

beforeEach(() => {
  resetPlanFixtures();
  const a = plan("a", { title: "First plan", updated_at: "2026-11-03" });
  const b = plan("b", { title: "Second plan", updated_at: "2026-11-02" });
  stage([detail(a, [item("x", "todo", 0, { title: "Next up" })]), detail(b, [item("y", "todo", 0)])]);
});
afterEach(() => cleanup());

describe("planner key hints", () => {
  it("stand at the end of the plan rail as keycaps, the whole line readable once", async () => {
    const { container } = renderPlanner();
    await screen.findByRole("heading", { level: 2, name: "First plan" });
    const hints = container.querySelector(".plv-rail > .key-hints.plv-keys") as HTMLElement;
    expect(hints).not.toBeNull();
    expect(hints.parentElement?.lastElementChild).toBe(hints);
    expect([...hints.querySelectorAll("kbd.kbd")].map((k) => k.textContent)).toEqual(["j", "k", "[", "]", "r"]);
    expect(hints.querySelector(".sr-only")?.textContent).toBe(t("plan.keysHint"));
  });

  it("every hinted key is taken by the screen", async () => {
    const { container } = renderPlanner();
    await screen.findByRole("heading", { level: 2, name: "First plan" });
    const body = container.querySelector(".plv-body") as HTMLElement;
    // 계획을 옮기는 [ ] 는 끝에 — 옮긴 뒤엔 새 문서를 읽는 동안 r 이 쉬어 간다(그 동안은 돌릴 다음이 없다).
    const keys = parseKeyHints(t("plan.keysHint")).flatMap((g) => g.keys);
    const moves = (k: string) => (k === "[" || k === "]" ? 1 : 0);
    for (const key of [...keys].sort((a, b) => moves(a) - moves(b))) {
      expect(fireEvent.keyDown(document.activeElement ?? body, { key }), key).toBe(false);
    }
    await waitFor(() => expect(pfx.dispatch.length).toBeGreaterThan(0));
  });
});
