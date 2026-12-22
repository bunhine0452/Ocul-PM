// 오늘 — 질문은 편지처럼 · 채운 단추 하나 · 굵기 세 단계 (11-15 TD-04).
//
// 앱 안에서 Claude 의 질문을 읽고 답하는 곳은 여기뿐인데 한 줄로 잘렸고, 「보내기」 는 늘 45% 흐린 채운
// 단추라 「터미널에서 실행」 과 채운 단추가 둘이었다(영수증 규칙 3). 가장 급한 질문이 가장 가벼운 글자였다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

vi.mock("@/lib/bindings", async () => (await import("./todayFixture")).bindingsMock());
vi.mock("@/features/terminal/runPrompt", () => ({ runPromptInTerminal: async () => {} }));

import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import { t } from "@/i18n";
import { digest, fx, plan, resetFx } from "./todayFixture";
import { renderToday } from "./todayRender";

const css = readFileSync(join(__dirname, "..", "features", "today", "today.css"), "utf8");
const LONG = "Should the v4.11.0 release notes mention folding journals of removed code, or should that wait for the next version so the notes stay short?";

beforeEach(() => {
  resetFx();
  fx.questions = [{ id: "q1", question: LONG, options: ["Put it in this release", "Next version"], asked_at: new Date().toISOString() }];
  fx.digest = digest({ plans: [plan("a", { next: { plan_id: "a", plan_title: "plan a", item_id: "ship", title: "ship it", status: "todo" } })] });
});
afterEach(() => {
  cleanup();
  __resetTodayStoreForTests();
});

async function questionRow() {
  renderToday();
  return (await screen.findByText(LONG)).closest("li") as HTMLElement;
}

describe("a question reads like a letter", () => {
  it("wraps the whole question instead of cutting it, and its content runs into the action column", async () => {
    const row = await questionRow();
    expect(row.dataset.kind).toBe("question");
    const title = within(row).getByText(LONG);
    // 맨 위 볼 것의 제목은 접힌다(자르지 않는다) — 다음 줄부터의 질문은 `.tdy-wrap`.
    expect(title.classList.contains("tdy-f-t")).toBe(true);
    expect(css).toMatch(/\.tdy-f-t \{[^}]*overflow-wrap: anywhere; text-wrap: pretty/);
    expect(title.getAttribute("title")).toBeNull();
    expect(css).toMatch(/\.tdy-row:not\(\.tdy-unread\) > \.tdy-row-t \{ grid-column: 2 \/ -1; \}/);
    expect(css).toMatch(/\.tdy-row \.tdy-wrap \{[^}]*white-space: normal;[^}]*text-wrap: pretty/);
    // 고를 답이 길면 단추 안에서 줄을 바꾼다 — 단추가 칸 밖으로 나가지 않게. `.btn.sm`(높이 26 고정)을 이기는 명시도로.
    expect(css).toMatch(/\.btn\.sm\.tdy-option \{[^}]*height: auto;[^}]*max-width: 100%;[^}]*white-space: normal;[^}]*text-align: start/);
  });
});

describe("one filled button on the screen", () => {
  it("shows only a return hint while the answer box is empty, and a regular send button once typed", async () => {
    const row = await questionRow();
    expect(within(row).queryByRole("button", { name: t("send.submit") })).toBeNull();
    expect(row.querySelector(".tdy-answer-hint")?.textContent).toBe("↩");
    fireEvent.change(within(row).getByRole("textbox"), { target: { value: "later" } });
    const send = within(row).getByRole("button", { name: t("send.submit") });
    expect(send.classList.contains("primary")).toBe(false);
    expect(row.querySelector(".tdy-answer-hint")).toBeNull();
  });

  // 12-06 사용자 결정: 채운 단추는 여전히 화면에 하나지만, 볼 것이 있으면 맨 위 볼 것의 것이다(질문이면 첫 고를 답,
  // 고를 답이 없으면 채운 단추가 없다). 「터미널에서 실행」 은 볼 것이 없을 때만 채워진다.
  it("keeps at most one .btn.primary on the whole screen, and it is not Run in terminal while something waits", async () => {
    const row = await questionRow();
    fireEvent.change(within(row).getByRole("textbox"), { target: { value: "later" } });
    const primaries = [...document.querySelectorAll(".btn.primary")];
    expect(primaries.length).toBeLessThanOrEqual(1);
    for (const p of primaries) {
      expect(row.contains(p)).toBe(true);
      expect(p.textContent).not.toContain(t("today.nextUp.run"));
    }
  });

  it("clears the box after sending and says when it was sent", async () => {
    const row = await questionRow();
    const box = within(row).getByRole("textbox") as HTMLInputElement;
    fireEvent.change(box, { target: { value: "next version please" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(box.value).toBe(""));
    expect(fx.answers).toEqual([["q1", "next version please"]]);
    await waitFor(() => expect(row.querySelector(".tdy-sent")?.textContent).toContain(t("today.check.sent")));
    expect(row.querySelector(".tdy-sent .mono")?.textContent).toMatch(/^\d{2}:\d{2}$/);
  });

  it("keeps what was typed when the answer could not be sent", async () => {
    fx.fail.add("claudeQuestionAnswer");
    const row = await questionRow();
    const box = within(row).getByRole("textbox") as HTMLInputElement;
    fireEvent.change(box, { target: { value: "next version please" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(fx.calls.claudeQuestionAnswer).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(box.value).toBe("next version please");
    expect(row.querySelector(".tdy-sent")).toBeNull();
  });
});

describe("three weights", () => {
  // 12-13 시안 2판: 묶음 머리는 한 모양(15 굵게 · 본문 잉크) — 작고 회색인 이름표는 묶음의 시작이 안 읽혔다.
  it("section heads are one shape, row titles take the strong weight, meta stays body weight", () => {
    expect(css).toMatch(/\.tdy-h, \.tdy-ch h2 \{[^}]*font-size: var\(--fs-6\);[^}]*font-weight: var\(--fw-bold\);[^}]*color: var\(--text\)/);
    expect(css).toMatch(/\.tdy-row-title \{[^}]*font-weight: var\(--fw-strong\)/);
    expect(css).toMatch(/\.tdy-meta \{[^}]*font-weight: var\(--fw-body\)/);
  });

  it("gives cut row titles and meta lines a tooltip with the full text", async () => {
    fx.questions = [];
    fx.unrecorded = ["src/a.ts", "src/b.ts", "src/c.ts"];
    // 맨 위 볼 것은 자르지 않는다 — 둘째 줄부터가 한 줄로 잘린다.
    fx.terms = [{ id: 3, project_id: 1, label: "claude", started_at: new Date().toISOString(), alive: true, exit_code: null, busy: true, status: { state: "blocked", kind: "permission", msg: "approve Bash", since: new Date().toISOString() } }];
    renderToday();
    const title = await screen.findByText(t("today.check.unrecordedTitle", { n: 3 }));
    expect(title.getAttribute("title")).toBe(t("today.check.unrecordedTitle", { n: 3 }));
    const row = title.closest("li") as HTMLElement;
    expect((row.querySelector(".tdy-meta") as HTMLElement).title).toBe("src/a.ts\nsrc/b.ts\nsrc/c.ts");
  });
});
