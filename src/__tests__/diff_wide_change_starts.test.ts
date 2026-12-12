import { describe, expect, it } from "vitest";
import { changeStarts } from "@/features/diff/useDiffKeys";

/** 맥락을 펼친 덩이 하나 — 줄 종류를 글자로: a 더함 · d 지움 · c 안 바뀜 · f 접힌 묶음 · m 메타 · s+ 나란히 더함. */
function hunk(spec: string[]): HTMLElement {
  const box = document.createElement("div");
  box.className = "dl-hunk";
  box.dataset.wide = "";
  spec.forEach((k, i) => {
    const el = document.createElement(k === "f" ? "button" : "div");
    if (k === "f") el.className = "dl-fold";
    else if (k === "s+") {
      el.className = "dl split";
      const x = document.createElement("span");
      x.className = "dl-x add";
      el.appendChild(x);
    } else el.className = "dl" + (k === "a" ? " add" : k === "d" ? " del" : k === "m" ? " meta" : "");
    el.dataset.i = String(i);
    box.appendChild(el);
  });
  return box;
}

const at = (els: HTMLElement[]) => els.map((e) => Number(e.dataset.i));

describe("changeStarts — where n · p stop in a widened hunk", () => {
  it("one stop at the first line of each changed run", () => {
    expect(at(changeStarts(hunk(["c", "d", "a", "c", "c", "a", "c"])))).toEqual([1, 5]);
  });

  it("a folded run between two changes splits them", () => {
    expect(at(changeStarts(hunk(["a", "f", "a"])))).toEqual([0, 2]);
  });

  it("a meta line does not split a run", () => {
    expect(at(changeStarts(hunk(["d", "m", "a", "c"])))).toEqual([0]);
  });

  it("a changed cell in split view counts as changed", () => {
    expect(at(changeStarts(hunk(["c", "s+", "s+", "c", "s+"])))).toEqual([1, 4]);
  });

  it("no changed lines, no stops", () => {
    expect(changeStarts(hunk(["c", "c", "f"]))).toEqual([]);
  });
});
