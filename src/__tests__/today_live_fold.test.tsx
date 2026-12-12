// 오늘 — 오래 조용한 작업 세션은 볼 것 목록 끝의 한 줄 (11-22 접힘 → 12-13 묶음을 걷고 한 줄).
//
// 세션마다 한 줄이라 40개가 도는 날 40줄이 섰고(11-22 접힘), 12-13 에는 「지금 일하는 중」 묶음이 통째로 걷혔다 —
// 잘 돌고 있는 세션은 예외가 아니고 터미널 탭 · ⌘K 가 보인다. 그 묶음만 말하던 「N시간째 일지 없음」 은 몇 개든 한
// 줄이다: 가장 오래 조용한 것 + 「외 N」, 칩은 머리카락 선의 상태 이름(수에 들지 않는다), 조용한 시간만 호박색 글.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";

import { QuietRow, quietSessions } from "@/features/today/TodaySide";
import type { RowNav } from "@/features/today/todayRowText";
import type { LiveSession } from "@/features/today/useLiveSessions";
import { t } from "@/i18n";

afterEach(cleanup);

const AXE_OPTIONS = { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } } as const;
const MIN = 60_000;
const NOW = 10 * 60 * MIN;
const NAV: RowNav = { index: 0, active: false, tabIndex: 0, rowRef: () => {} };

/** `quietMin` 분 전에 마지막으로 기록한 세션. */
function live(i: number, quietMin: number): LiveSession {
  return { id: `s${i}`, agentId: "claude-code", conversations: 1, lastRecordAt: NOW - quietMin * MIN, startedAt: 0 };
}

const row = (sessions: LiveSession[], term: { id: number } | null = null, onShow = vi.fn()) =>
  render(
    <ul>
      <QuietRow sessions={quietSessions(sessions, NOW)} now={NOW} nav={NAV} term={term as never} onShowTerminal={onShow} />
    </ul>,
  );

describe("quiet sessions — 40 sessions", () => {
  it("keeps only the quiet ones, the longest first", () => {
    // 37개는 방금 기록했고 셋만 30분 넘게 조용하다 — 그 셋이 목록 한가운데 흩어져 있다.
    const sessions = Array.from({ length: 40 }, (_, i) => live(i, i === 9 ? 95 : i === 21 ? 41 : i === 33 ? 200 : 3));
    expect(quietSessions(sessions, NOW).map((s) => s.id)).toEqual(["s33", "s9", "s21"]);
    expect(quietSessions(Array.from({ length: 40 }, (_, i) => live(i, i % 20)), NOW)).toEqual([]);
  });

  it("is one row however many — the longest quiet one, then 'and N more'; the hours are amber, the chip is a state name", async () => {
    const sessions = Array.from({ length: 40 }, (_, i) => live(i, i === 9 ? 95 : i === 21 ? 41 : i === 33 ? 200 : 3));
    const { container } = row(sessions);
    expect(container.querySelectorAll("li")).toHaveLength(1);
    const li = container.querySelector("li") as HTMLElement;
    expect(li.dataset.kind).toBe("live");
    expect(li.querySelector(".chip")?.className).toBe("chip hairline");
    expect(li.querySelector(".chip")?.textContent).toBe(t("today.live.chip"));
    expect(li.querySelector(".tdy-warn")?.textContent).toBe(t("today.live.quietHours", { n: 3 }));
    expect(li.textContent).toContain(t("today.focus.more", { n: 2 }));
    // 셋 다 툴팁에 — 가장 오래 조용한 것부터.
    expect(li.querySelector(".tdy-row-title")?.getAttribute("title")?.split("\n")).toHaveLength(3);
    expect((await axe(container, AXE_OPTIONS)).violations).toEqual([]);
  });

  it("says minutes under an hour", () => {
    const { container } = row([live(1, 2), live(2, 45), live(3, 5)]);
    expect(container.querySelector(".tdy-warn")?.textContent).toBe(t("today.live.quiet", { n: 45 }));
    expect(container.textContent).not.toContain(t("today.focus.more", { n: 1 }));
  });

  it("offers the one terminal session running something, and nothing when it would guess", () => {
    const onShow = vi.fn();
    row([live(1, 90)], { id: 7 }, onShow);
    fireEvent.click(screen.getByRole("button", { name: t("today.check.openTerminal") }));
    expect(onShow).toHaveBeenCalledWith(7);
    cleanup();
    row([live(1, 90)], null);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
