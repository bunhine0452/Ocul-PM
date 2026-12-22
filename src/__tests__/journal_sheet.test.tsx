// The journal is a sheet on the map (12-22) — one column that is the list or the entry, the map told where the picked
// work went, and a way back that names where you came from.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn(), warning: vi.fn(), destructive: vi.fn() } }));
vi.mock("@/api/oculpm", async () => (await import("./journalHarness")).oculpmModule());
vi.mock("@/api/plan", async () => (await import("./journalHarness")).planModule());
vi.mock("@/lib/bindings", async (importOriginal) =>
  (await import("./journalHarness")).bindingsModule(await importOriginal<typeof import("@/lib/bindings")>()),
);
vi.mock("@/components/Markdown", () => ({ Markdown: ({ children }: { children: string }) => children }));
vi.mock("@/api/map", () => ({
  mapApi: { day: async () => [{ entry: "20260531/F/1000_b.md", files: ["src/a.ts", "src/b.ts"] }] },
}));

import { JournalScreenV2, __resetJournalMemory } from "@/features/oculpm/JournalScreenV2";
import { mapFocus } from "@/features/map/mapFocus";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { t } from "@/i18n";
import { entry, jfx, resetJournalFixtures } from "./journalHarness";

const B = "20260531/F/1000_b.md";

function renderJournal(over: Partial<React.ComponentProps<typeof JournalScreenV2>> = {}) {
  return render(
    <WorkspaceProvider projectId={1}>
      <JournalScreenV2 projectId={1} todayKey="20260531" oculpmReady active onOpenDiff={vi.fn()} {...over} />
    </WorkspaceProvider>,
  );
}
const reading = () => document.querySelector(".jl-split")?.hasAttribute("data-reading");
const row = async (title: string) => (await screen.findByText(title, { selector: ".jl-ti" })).closest<HTMLElement>(".jl-item")!;

beforeEach(() => {
  __resetJournalMemory();
  resetJournalFixtures();
  mapFocus.set(null);
  jfx.byWorkday["20260531"] = [
    entry({ relative_path: "20260531/F/1200_a.md", title: "Alpha", created_at: "2026-05-31T12:00:00+09:00" }),
    entry({ relative_path: B, title: "Bravo", created_at: "2026-05-31T10:00:00+09:00" }),
  ];
});
afterEach(() => cleanup());

describe("one column", () => {
  it("opens on the list, a press turns it into the entry, and the way back lands on the same row", async () => {
    renderJournal();
    const bravo = await row("Bravo");
    expect(reading()).toBe(false);
    fireEvent.click(bravo);
    expect(reading()).toBe(true);
    await waitFor(() => expect(document.querySelector(".jd-title")?.textContent).toBe("Bravo"));
    fireEvent.click(screen.getByRole("button", { name: t("journal.backToList") }));
    expect(reading()).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(bravo));
  });

  it("a row pressed the moment the list appears stays picked — the automatic first row does not take it back", async () => {
    // 되돌리면 깨진다: 첫 줄을 저절로 고르는 effect 가 그새 사람이 고른 줄을 덮어쓰기(12-22, Windows CI 에서 드물게).
    // 줄이 DOM 에 선 바로 그때(커밋 뒤, effect 전) 누른다.
    let pressed = false;
    const seen = new MutationObserver(() => {
      const bravo = document.querySelector<HTMLElement>(`.jl-item[data-path="${B}"]`);
      if (!bravo || pressed) return;
      pressed = true;
      bravo.click();
    });
    seen.observe(document.body, { childList: true, subtree: true });
    renderJournal();
    await waitFor(() => expect(pressed).toBe(true));
    seen.disconnect();
    await waitFor(() => expect(document.querySelector(".jd-title")).not.toBeNull());
    expect(reading()).toBe(true);
    expect(document.querySelector(".jd-title")?.textContent).toBe("Bravo");
  });

  it("walking the list with j stays on the list; Enter opens and Escape comes back", async () => {
    renderJournal();
    const picked = () => document.querySelector('.jl-item[aria-selected="true"] .jl-ti')?.textContent;
    // 첫 줄이 골라진 다음에야 j 가 둘째 줄로 간다.
    await waitFor(() => expect(picked()).toBe("Alpha"));
    const split = document.querySelector(".jl-split")!;
    fireEvent.keyDown(split, { key: "j" });
    await waitFor(() => expect(picked()).toBe("Bravo"));
    expect(reading()).toBe(false);
    // 포커스는 한 프레임 뒤에 줄을 따라온다 — 그 전에 Enter 를 누르면 늦게 온 포커스가 상세의 것을 가져간다(jsdom 은
    // 감춘 줄에도 포커스를 준다. 앱에서는 읽는 동안 목록이 display: none 이다).
    const bravo = await row("Bravo");
    await waitFor(() => expect(document.activeElement).toBe(bravo));
    fireEvent.keyDown(bravo, { key: "Enter" });
    expect(reading()).toBe(true);
    await waitFor(() => expect(document.activeElement?.classList.contains("jd")).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(reading()).toBe(false);
  });

  it("opened from another screen it shows the entry at once, and the way back names that screen", async () => {
    const onReturnToOrigin = vi.fn();
    renderJournal({ openEntryPath: B, onOpenEntryConsumed: vi.fn(), onReturnToOrigin, returnLabel: t("journal.back.today") });
    await waitFor(() => expect(reading()).toBe(true));
    fireEvent.click(await screen.findByRole("button", { name: t("journal.back.today") }));
    expect(onReturnToOrigin).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: t("journal.backToList") })).toBeNull();
  });
});

describe("the map follows", () => {
  it("is told the files the picked work touched, and let go when the sheet leaves", async () => {
    const { unmount } = renderJournal();
    fireEvent.click(await row("Bravo"));
    await waitFor(() => expect(mapFocus.get()).toMatchObject({ key: B, paths: ["src/a.ts", "src/b.ts"], route: true, fly: true }));
    unmount();
    expect(mapFocus.get()).toBeNull();
  });
});
