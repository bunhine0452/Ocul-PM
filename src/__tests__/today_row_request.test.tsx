// ⌘E 가 고른 볼 것이 오늘 화면 자신의 줄일 때(질문의 답 칸 · 바깥 기다림 …) — 오늘 화면은 그 줄에 포커스를 둔다
// (12-12 #next-exception-key). 화면이 서기 전에 온 요청은 설 때 회수하고, 서 있으면 바로 옮긴다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, waitFor } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./todayFixture")).bindingsMock());
vi.mock("@/features/terminal/runPrompt", () => ({ runPromptInTerminal: async () => {} }));

import { requestTodayRow, resetTodayRow } from "@/features/today/rowRequest";
import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import { entry, fx, resetFx } from "./todayFixture";
import { renderToday } from "./todayRender";

const QUESTION = { id: "q1", question: "ship it?", options: ["yes"], asked_at: new Date().toISOString() };

beforeEach(() => {
  resetFx();
  fx.unrecorded = ["src/a.ts"];
  fx.questions = [QUESTION];
  fx.entries = [entry(1, { type: "bug", evidence: 0, title: "unread 1" })];
});
afterEach(() => {
  cleanup();
  resetTodayRow();
  __resetTodayStoreForTests();
});

const rowOf = (kind: string) => document.querySelector<HTMLElement>(`.tdy-row[data-kind="${kind}"]`);

describe("Today takes the row ⌘E asked for", () => {
  it("a request made before the screen stood is taken when it stands", async () => {
    requestTodayRow("unrecorded");
    renderToday();
    await waitFor(() => expect(rowOf("unrecorded")).not.toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(rowOf("unrecorded")));
  });

  it("a request while the screen stands moves the focus at once", async () => {
    renderToday();
    await waitFor(() => expect(rowOf("question")).not.toBeNull());
    act(() => requestTodayRow("question:q1"));
    await waitFor(() => expect(document.activeElement).toBe(rowOf("question")));
    act(() => requestTodayRow("unrecorded"));
    await waitFor(() => expect(document.activeElement).toBe(rowOf("unrecorded")));
  });

  it("a row that went away is dropped quietly — the focus stays where it was", async () => {
    const { container } = renderToday();
    await waitFor(() => expect(rowOf("question")).not.toBeNull());
    const before = document.activeElement;
    act(() => requestTodayRow("question:gone"));
    await act(async () => {});
    expect(document.activeElement).toBe(before);
    expect(container.querySelector(".tdy-row[data-active]")).toBeNull();
  });
});
