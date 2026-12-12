// 일지 화면의 키 안내 (12-12 #key-hints-all) — 변경 화면과 같은 자리(목록 칸 끝) · 같은 컴포넌트(`KeyHints`)이고, 안내한
// 키는 화면이 실제로 받는다(keydown 이 기본 동작을 막는다 = 그 키를 가져갔다).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";

vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn(), warning: vi.fn(), destructive: vi.fn() } }));
vi.mock("@/api/oculpm", async () => (await import("./journalHarness")).oculpmModule());
vi.mock("@/api/plan", async () => (await import("./journalHarness")).planModule());
vi.mock("@/lib/bindings", async (importOriginal) =>
  (await import("./journalHarness")).bindingsModule(await importOriginal<typeof import("@/lib/bindings")>()),
);
vi.mock("@/components/Markdown", () => ({ Markdown: ({ children }: { children: string }) => children }));

import { parseKeyHints } from "@/components/KeyHints";
import { JournalScreenV2, __resetJournalMemory } from "@/features/oculpm/JournalScreenV2";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { t } from "@/i18n";
import { entry, jfx, resetJournalFixtures } from "./journalHarness";

function renderJournal() {
  return render(
    <WorkspaceProvider projectId={1}>
      <JournalScreenV2 projectId={1} todayKey="20260531" oculpmReady onOpenDiff={vi.fn()} focusPath={null} onFocusConsumed={vi.fn()} />
    </WorkspaceProvider>,
  );
}

beforeEach(() => {
  __resetJournalMemory();
  resetJournalFixtures();
  jfx.byWorkday["20260531"] = [
    entry({ relative_path: "20260531/F/1200_a.md", title: "Alpha", created_at: "2026-05-31T12:00:00+09:00" }),
    entry({ relative_path: "20260531/F/1000_c.md", title: "Charlie", created_at: "2026-05-31T10:00:00+09:00" }),
  ];
});
afterEach(() => cleanup());

describe("journal key hints", () => {
  it("stand at the end of the list column as keycaps, the whole line readable once", async () => {
    const { container } = renderJournal();
    await waitFor(() => expect(container.querySelector(".jl-item")).not.toBeNull());
    const hints = container.querySelector(".jl-col > .key-hints.jl-keys") as HTMLElement;
    expect(hints).not.toBeNull();
    expect(hints.parentElement?.lastElementChild).toBe(hints);
    expect([...hints.querySelectorAll("kbd.kbd")].map((k) => k.textContent)).toEqual(["j", "k", "/", "v", "u", "[", "]", "R"]);
    expect(hints.querySelector(".sr-only")?.textContent).toBe(t("journal.keysHint"));
  });

  it("every hinted key is taken by the screen", async () => {
    const { container } = renderJournal();
    await waitFor(() => expect(container.querySelector('.jl-item[aria-selected="true"]')).not.toBeNull());
    const split = container.querySelector(".jl-split") as HTMLElement;
    for (const key of parseKeyHints(t("journal.keysHint")).flatMap((g) => g.keys)) {
      split.focus();
      expect(fireEvent.keyDown(split, { key }), key).toBe(false);
    }
  });
});
