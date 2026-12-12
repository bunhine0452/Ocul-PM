// 맥락 펼치기 (12-12 #fold-context) — 접기 규칙(순수) · 접힌 줄 · 메모가 든 묶음 · 파일 머리의 토글과 c 키.
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./helpers/diffFx")).bindingsMock());
vi.mock("@/features/terminal/sendToClaude", async () => (await import("./helpers/diffFx")).sendMock());

import { FOLD_MIN, FOLD_NEAR, WIDE_CONTEXT, foldPieces, foldRuns } from "@/features/diff/contextFold";
import { cancelNote, saveNote, startNote } from "@/features/diff/diffNoteStore";
import { PatchView } from "@/features/diff/PatchView";
import { t } from "@/i18n";
import { fx, renderDiffScreen, resetFx, seed } from "./helpers/diffScreenFx";

beforeEach(resetFx);
afterEach(cleanup);

type Kind = "context" | "addition" | "deletion" | "meta";
const ctx = (n: number): Kind[] => Array<Kind>(n).fill("context");

describe("fold rules", () => {
  it("keeps three lines on each side of a change and folds the long stretch beyond", () => {
    const kinds: Kind[] = [...ctx(20), "addition", ...ctx(20)];
    expect(foldRuns(kinds)).toEqual([
      { start: 0, end: 20 - FOLD_NEAR },
      { start: 21 + FOLD_NEAR, end: 41 },
    ]);
  });

  it("leaves a gap of eight far lines open and folds nine", () => {
    const eight: Kind[] = ["deletion", ...ctx(FOLD_NEAR * 2 + FOLD_MIN), "addition"];
    expect(foldRuns(eight)).toEqual([]);
    const nine: Kind[] = ["deletion", ...ctx(FOLD_NEAR * 2 + FOLD_MIN + 1), "addition"];
    expect(foldRuns(nine)).toEqual([{ start: 1 + FOLD_NEAR, end: 1 + FOLD_NEAR + FOLD_MIN + 1 }]);
  });

  it("does not fold a stretch that holds a note", () => {
    const kinds: Kind[] = [...ctx(20), "addition"];
    expect(foldRuns(kinds)).toEqual([{ start: 0, end: 17 }]);
    expect(foldRuns(kinds, (i) => i === 5)).toEqual([]);
    // 바뀐 곳 둘레(늘 보이는 줄)의 메모는 묶음과 상관없다.
    expect(foldRuns(kinds, (i) => i === 18)).toEqual([{ start: 0, end: 17 }]);
  });

  it("stops a stretch at a marker line and folds a hunk with no change (a cut patch's tail)", () => {
    expect(foldRuns(["addition", ...ctx(12), "meta"])).toEqual([{ start: 4, end: 13 }]);
    expect(foldRuns(ctx(12))).toEqual([{ start: 0, end: 12 }]);
  });

  it("splits lines around the folds and keeps each line's index", () => {
    const lines = ["a", "b", "c", "d", "e"];
    expect(foldPieces(lines, [{ start: 1, end: 3 }])).toEqual([
      { from: 0, lines: ["a"] },
      { fold: { start: 1, end: 3 } },
      { from: 3, lines: ["d", "e"] },
    ]);
    expect(foldPieces(lines, [{ start: 0, end: 5 }])).toEqual([{ fold: { start: 0, end: 5 } }]);
    expect(foldPieces(lines, [])).toEqual([{ from: 0, lines }]);
  });
});

/** 40줄 파일의 20번째 줄을 바꾼, 맥락을 펼친(파일 전체) 패치. */
function widePatch(): string {
  const out = ["diff --git a/src/a.ts b/src/a.ts", "--- a/src/a.ts", "+++ b/src/a.ts", "@@ -1,40 +1,40 @@"];
  for (let i = 1; i <= 40; i++) out.push(i === 20 ? "-line 20\n+line twenty" : ` line ${i}`);
  return out.join("\n");
}

const NARROW = "diff --git a/src/a.ts b/src/a.ts\n@@ -17,7 +17,7 @@\n line 17\n line 18\n line 19\n-line 20\n+line twenty\n line 21\n line 22\n line 23\n";

describe("folded rows", () => {
  const view = (props: Record<string, unknown> = {}) =>
    render(createElement(PatchView, { patch: widePatch(), mode: "unified", fold: "src/a.ts", ...props })).container;
  const folds = (el: Element) => [...el.querySelectorAll(".dl-fold")].map((b) => b.textContent);
  const nums = (el: Element) => [...el.querySelectorAll(".dl .dl-gut")].map((g) => g.textContent);

  it("folds the far stretches into a counted line and opens only the one pressed", () => {
    const el = view();
    expect(folds(el)).toEqual([t("diff.foldUnchanged", { n: 16 }), t("diff.foldUnchanged", { n: 17 })]);
    // 바뀐 곳 둘레 3줄은 평소 보기와 같다.
    expect(nums(el)).toEqual(["17", "18", "19", "20", "20", "21", "22", "23"]);
    fireEvent.click(el.querySelector(".dl-fold")!);
    expect(folds(el)).toEqual([t("diff.foldUnchanged", { n: 17 })]);
    expect(nums(el).slice(0, 4)).toEqual(["1", "2", "3", "4"]);
  });

  it("draws every line when not folding, and the same rows side by side", () => {
    expect(view({ fold: null }).querySelectorAll(".dl-fold")).toHaveLength(0);
    const split = view({ mode: "split" });
    expect(split.querySelectorAll(".dl-fold")).toHaveLength(2);
    // 17 · 18 · 19 · (20 | 20) · 21 · 22 · 23
    expect(split.querySelectorAll(".dl.split")).toHaveLength(7);
  });

  it("forgets the opened stretches once it stops folding", () => {
    const props = { patch: widePatch(), mode: "unified" as const };
    const { container, rerender } = render(createElement(PatchView, { ...props, fold: "src/a.ts" }));
    fireEvent.click(container.querySelector(".dl-fold")!);
    expect(container.querySelectorAll(".dl-fold")).toHaveLength(1);
    rerender(createElement(PatchView, { ...props, fold: null }));
    rerender(createElement(PatchView, { ...props, fold: "src/a.ts" }));
    expect(container.querySelectorAll(".dl-fold")).toHaveLength(2);
  });

  it("keeps the cut receipt under a cut patch", () => {
    const el = view({ cut: { shown: 1024, total: 4096 } });
    expect(el.querySelectorAll(".dl-fold")).toHaveLength(2);
    expect(el.querySelector(".diff-cut")?.textContent).toContain(t("diff.cutShown"));
  });

  // 메모는 줄 번호 · 줄 글자로 걸린다 — 펼친 보기에서도 같은 줄에 붙고, 그 줄이 든 묶음은 접지 않는다.
  it("never hides a note, or the line a note is being written on, inside a fold", () => {
    act(() => {
      startNote(1, { file: "src/a.ts", side: "new", line: 5, code: "line 5" });
      saveNote(1, "why is this here");
    });
    const el = view({ notes: { projectId: 1, file: "src/a.ts" } });
    expect(folds(el)).toEqual([t("diff.foldUnchanged", { n: 17 })]);
    expect(el.querySelector(".dl-note")?.textContent).toContain("why is this here");
    act(() => startNote(1, { file: "src/a.ts", side: "new", line: 30, code: "line 30" }));
    expect(folds(el)).toEqual([]);
    act(() => cancelNote(1));
    expect(folds(el)).toEqual([t("diff.foldUnchanged", { n: 17 })]);
  });
});

describe("the toggle on the file head and the c key", () => {
  const narrow = { path: "src/a.ts", source: { source: "git", patch: NARROW }, truncated: null };
  const wide = { path: "src/a.ts", source: { source: "git", patch: widePatch() }, truncated: null };
  const lastContext = () => fx.computeCalls[fx.computeCalls.length - 1]?.[5];

  it("asks the whole file, folds the far lines, and goes back to the usual view", async () => {
    seed([{ path: "src/a.ts", op: "M" }]);
    fx.diffByPath["src/a.ts"] = narrow;
    const { container, getByRole } = renderDiffScreen();
    await waitFor(() => expect(container.textContent).toContain("line twenty"));
    expect(lastContext()).toBe(null);
    const toggle = getByRole("button", { name: t("diff.wide") });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fx.diffByPath["src/a.ts"] = wide;
    fireEvent.click(toggle);
    await waitFor(() => expect(container.querySelectorAll(".dl-fold")).toHaveLength(2));
    expect(lastContext()).toBe(WIDE_CONTEXT);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    // 두벌식 ㅊ 자리도 c 다.
    fx.diffByPath["src/a.ts"] = narrow;
    fireEvent.keyDown(container.querySelector(".chg-split")!, { key: "ㅊ", code: "KeyC" });
    await waitFor(() => expect(lastContext()).toBe(null));
    await waitFor(() => expect(container.querySelectorAll(".dl-fold")).toHaveLength(0));
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("is blocked with a reason on a new file, and the key does nothing there", async () => {
    seed([{ path: "src/new.ts", op: "A" }]);
    const patch = "diff --git a/src/new.ts b/src/new.ts\n--- /dev/null\n+++ b/src/new.ts\n@@ -0,0 +1 @@\n+x\n";
    fx.diffByPath["src/new.ts"] = { path: "src/new.ts", source: { source: "new_file", patch }, truncated: null };
    const { container, getByRole } = renderDiffScreen();
    await waitFor(() => expect(container.querySelector(".dl.add")).not.toBeNull());
    const toggle = getByRole("button", { name: t("diff.wide") });
    expect(toggle.getAttribute("aria-disabled")).toBe("true");
    expect(toggle.title).toBe(t("diff.wideNoLines"));
    const calls = fx.computeCalls.length;
    fireEvent.click(toggle);
    fireEvent.keyDown(container.querySelector(".chg-split")!, { key: "c" });
    await new Promise((r) => setTimeout(r, 30));
    expect(fx.computeCalls.length).toBe(calls);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
  });
});
