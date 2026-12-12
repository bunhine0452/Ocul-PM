// 터미널 탭 호버 카드 (12-12, #term-tab-card) — 잘린 탭에 올리면 전체 이름 · 폴더 · 상태가 카드로 뜨고, 옆 탭으로
// 옮기면 지연 없이 따라온다. 움직임은 짧은 전환뿐(애니메이션 아님 — 창이 뒤에 있으면 애니메이션이 첫 프레임에 멈춘다),
// 줄어든 움직임에서 0. OS 툴팁(`title`)을 갈음한다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { TermInfo } from "@/api/terminal";
import { SessionTabs } from "@/features/terminal/SessionTabs";
import { CARD_FOLLOW_MS, CARD_LEAVE_MS, CARD_OPEN_MS } from "@/features/terminal/TabCard";
import { __resetSessionNumbersForTests, noteTermActivity, sessionView } from "@/features/terminal/status";
import { t } from "@/i18n";

const LONG = "fix the planner's phase line so long titles are not clipped in the tab strip";

function info(id: number, extra: Partial<TermInfo & { title?: string | null }> = {}): TermInfo {
  return {
    id,
    project_id: 1,
    label: "claude",
    started_at: "2026-12-12T10:00:00Z",
    alive: true,
    exit_code: null,
    status: null,
    busy: true,
    unseen: false,
    ...extra,
  } as TermInfo;
}

const tabOf = (id: number) => document.querySelector<HTMLElement>(`.tm-tab[data-tab-id="${id}"]`)!;
const pickOf = (id: number) => tabOf(id).querySelector<HTMLElement>('[role="tab"]')!;

function renderTabs(sessions: TermInfo[]) {
  return render(
    <SessionTabs
      sessions={sessions}
      active={sessions[0].id}
      shown={new Set([sessions[0].id])}
      viewOf={(s) => sessionView(t, s, false, 0)}
      recordsOf={(s) => (s.id === 2 ? 3 : 0)}
      onPick={() => {}}
      onClose={() => {}}
      folderOf={(s) => (s.id === 2 ? "/Users/me/ai-pm/.races/1212-2" : "/Users/me/ai-pm")}
    />,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  __resetSessionNumbersForTests();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the tab card", () => {
  it("replaces the OS tooltip: the first hover waits a moment, then shows the full name, the folder and the state", () => {
    renderTabs([info(1, { title: LONG }), info(2)]);
    expect(pickOf(1).hasAttribute("title")).toBe(false);
    fireEvent.pointerEnter(tabOf(1));
    expect(screen.queryByRole("tooltip")).toBeNull(); // 지나가는 마우스에는 뜨지 않는다
    act(() => void vi.advanceTimersByTime(CARD_OPEN_MS));
    const card = screen.getByRole("tooltip");
    expect(card.textContent).toContain(LONG);
    expect(card.querySelector(".tm-card-dir")?.textContent).toBe("/Users/me/ai-pm");
    expect(card.textContent).toContain(t("terminal.running"));
    expect(pickOf(1).getAttribute("aria-describedby")).toBe(card.id);
  });

  it("follows to the next tab at once, and closes a moment after the pointer leaves the strip", () => {
    renderTabs([info(1, { title: LONG }), info(2)]);
    fireEvent.pointerEnter(tabOf(1));
    act(() => void vi.advanceTimersByTime(CARD_OPEN_MS));
    fireEvent.pointerLeave(tabOf(1));
    fireEvent.pointerEnter(tabOf(2));
    // 기다리지 않는다 — 같은 카드가 옆 탭의 것이 된다.
    const card = screen.getByRole("tooltip");
    expect(card.textContent).toContain(t("terminal.records", { n: 3 }));
    expect(card.querySelector(".tm-card-dir")?.textContent).toBe("/Users/me/ai-pm/.races/1212-2");
    expect(pickOf(2).getAttribute("aria-describedby")).toBe(card.id);
    expect(pickOf(1).hasAttribute("aria-describedby")).toBe(false);
    fireEvent.pointerLeave(tabOf(2));
    act(() => void vi.advanceTimersByTime(CARD_LEAVE_MS));
    expect(screen.queryByRole("tooltip")).toBeNull();
    // 막 닫힌 뒤 다시 올리면 곧장 — 닫힌 지 오래면 다시 기다린다.
    fireEvent.pointerEnter(tabOf(1));
    expect(screen.getByRole("tooltip")).toBeTruthy();
    fireEvent.pointerLeave(tabOf(1));
    act(() => void vi.advanceTimersByTime(CARD_LEAVE_MS + CARD_FOLLOW_MS));
    fireEvent.pointerEnter(tabOf(2));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("says the quiet word too, and a press on the tab puts it away", () => {
    vi.setSystemTime(new Date("2026-12-12T10:30:00Z"));
    const working = { state: "working", kind: null, msg: null, since: "2026-12-12T10:00:00Z" };
    noteTermActivity(1, Date.now() - 14 * 60_000);
    renderTabs([info(1, { status: working }), info(2)]);
    fireEvent.pointerEnter(tabOf(1));
    act(() => void vi.advanceTimersByTime(CARD_OPEN_MS));
    expect(screen.getByRole("tooltip").textContent).toContain(t("terminal.state.quiet", { n: 14 }));
    fireEvent.pointerDown(tabOf(1));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("terminal.css — the card moves only as a short transition", () => {
  const css = readFileSync(join(__dirname, "..", "features", "terminal", "terminal.css"), "utf8");
  const card = /\.tm-card \{([^}]*)\}/.exec(css)?.[1] ?? "";

  it("uses a transition with @starting-style, no animation, and does not catch the pointer", () => {
    expect(card).toMatch(/transition: opacity/);
    expect(card).not.toMatch(/animation/);
    expect(card).toMatch(/pointer-events: none/);
    expect(css).toMatch(/@starting-style \{ \.tm-card \{ opacity: 0;/);
  });

  it("drops to no motion under reduced motion", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.tm-card \{ transition: none; \} \}/);
  });
});
