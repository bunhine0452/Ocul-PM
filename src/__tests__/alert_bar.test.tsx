// 특보 띠 (12-13 시안 2판, `components/AlertBar`) — 살아 있는 계획의 확인 명령 ✗ · 막힌 항목이 있을 때만 서는 한 줄.
// 실패가 먼저 자리를 말하고, 수는 실패(계획마다) · 막힘(항목마다)으로 센다. 그 밖의 볼 것(질문 · 기다림 · 검증 없는 일지)은
// 띠를 세우지 않는다 — 탭의 수가 말한다. 셸 배선(어느 화면에서 서는가 · ⌘E 와 이어지는가)은 next_exception_key 시험에.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";

import { AlertBar, alertOf } from "@/components/AlertBar";
import type { TodayException } from "@/features/today/todayModel";
import { t } from "@/i18n";
import { keyCaps } from "@/components/KeyHints";
import { nextExceptionShortcutLabel } from "@/lib/navRegistry";

const ex = (kind: string, key: string, rest: Record<string, unknown> = {}) => ({ kind, key, ...rest }) as unknown as TodayException;

const FAILED = ex("verdict", "verdict:sky", {
  plan: { plan_id: "sky", title: "Redraw the screens" },
  verdict: { passed: false, summary: "Tests 2 failed | 2291 passed (2293)", ts: new Date().toISOString() },
});
const BLOCKED = ex("blocked", "blocked:dev", {
  planId: "dev",
  planTitle: "dev-bench",
  items: [{ title: "Eyes on the installed app" }, { title: "Windows runner" }],
});
const QUESTION = ex("question", "question:q1", { item: { id: "q1" } });
const EVIDENCE = ex("evidence", "evidence:a.md", { entry: { relative_path: "a.md" } });

afterEach(() => cleanup());

describe("alertOf — only failures and blocks raise the bar", () => {
  it("is null with nothing, with an unknown list, and with only non-red rows", () => {
    expect(alertOf(null)).toBeNull();
    expect(alertOf([])).toBeNull();
    expect(alertOf([QUESTION, EVIDENCE])).toBeNull();
  });

  it("leads with the failure, counts plans that failed and items that are blocked", () => {
    const a = alertOf([QUESTION, BLOCKED, FAILED])!;
    expect(a.lead).toBe(FAILED);
    expect(a.failed).toHaveLength(1);
    expect(a.blockedItems).toBe(2);
    expect(alertOf([BLOCKED])!.lead).toBe(BLOCKED);
  });
});

describe("AlertBar", () => {
  it("draws nothing when there is no failure or block", () => {
    const { container } = render(<AlertBar exceptions={[QUESTION]} onGo={() => {}} />);
    expect(container.querySelector(".alert-bar")).toBeNull();
  });

  it("says the count, the plan, the result's last line and the time, then goes there on click", () => {
    const onGo = vi.fn();
    const { container } = render(<AlertBar exceptions={[FAILED, BLOCKED]} onGo={onGo} />);
    const bar = container.querySelector(".alert-bar") as HTMLElement;
    expect(bar.getAttribute("aria-label")).toBe(t("alertBar.label"));
    expect(bar.querySelector(".alert-bar-mark")?.textContent).toBe(
      `${t("alertBar.failed", { n: 1 })} · ${t("alertBar.blocked", { n: 2 })}`,
    );
    const src = bar.querySelector(".alert-bar-src")?.textContent ?? "";
    expect(src).toContain(t("alertBar.verdict", { plan: "Redraw the screens" }));
    expect(src).toContain("2291 passed");
    expect(src).toMatch(/\d\d:\d\d$/);
    const go = bar.querySelector("button.alert-bar-go") as HTMLButtonElement;
    expect(go.className).toContain("btn quiet");
    expect([...go.querySelectorAll("kbd.kbd")].map((k) => k.textContent)).toEqual(keyCaps(nextExceptionShortcutLabel()));
    fireEvent.click(go);
    expect(onGo).toHaveBeenCalledWith(FAILED);
  });

  it("names the blocked item when nothing failed", () => {
    const { container } = render(<AlertBar exceptions={[BLOCKED]} onGo={() => {}} />);
    expect(container.querySelector(".alert-bar-src")?.textContent).toBe(
      t("alertBar.blockedItem", { plan: "dev-bench", item: "Eyes on the installed app" }),
    );
  });
});
