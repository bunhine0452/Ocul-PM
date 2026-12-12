// 앱(Rust)과 같은 사례표 — `src-tauri/src/git/weakened_cases.json`. Rust 쪽은 `git/weakened_cases_tests.rs`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isTestPath, weakenedFiles, weakenedSection, weakenedTotals, type WeakenedFile, type WeakenedText } from "./weakened";

const table = JSON.parse(
  readFileSync(new URL("../../../src-tauri/src/git/weakened_cases.json", import.meta.url), "utf8"),
) as {
  cases: { name: string; patch: string; files: WeakenedFile[] }[];
  test_path: { path: string; test: boolean }[];
};

describe("weakened checks shared with the app", () => {
  it.each(table.cases)("$name", (c) => expect(weakenedFiles(c.patch)).toEqual(c.files));
  it.each(table.test_path)("test path $path", (c) => expect(isTestPath(c.path)).toBe(c.test));
});

const T: WeakenedText = {
  title: (n) => `검증을 약하게 만든 변경 ${n}곳`,
  kind: {
    skip: (n) => `건너뛰기 ${n}`,
    shrink: (n) => `시험 줄 −${n}`,
    deleted: (n) => `시험 파일 삭제 ${n}`,
    swallow: (n) => `실패 삼키기 ${n}`,
    coverage: (n) => `문턱 낮춤 ${n}`,
  },
  more: (n) => `외 ${n}곳`,
};

describe("receipt section", () => {
  it("sums kinds in table order and lists each file with its first line", () => {
    const files: WeakenedFile[] = [
      { path: "package.json", hits: [{ kind: "swallow", count: 1, line: 7 }, { kind: "coverage", count: 1, line: 20 }] },
      { path: "src/a.test.ts", hits: [{ kind: "skip", count: 2, line: 4 }] },
      { path: "src/b.test.ts", hits: [{ kind: "shrink", count: 14, line: null }] },
    ];
    expect(weakenedTotals(files)).toEqual([
      { kind: "skip", count: 2 },
      { kind: "shrink", count: 14 },
      { kind: "swallow", count: 1 },
      { kind: "coverage", count: 1 },
    ]);
    expect(weakenedSection(files, T)).toEqual([
      "**검증을 약하게 만든 변경 3곳** — 건너뛰기 2 · 시험 줄 −14 · 실패 삼키기 1 · 문턱 낮춤 1",
      "- `package.json:7` — 실패 삼키기 1 · 문턱 낮춤 1",
      "- `src/a.test.ts:4` — 건너뛰기 2",
      "- `src/b.test.ts` — 시험 줄 −14",
    ]);
  });

  it("is empty when nothing weakened", () => {
    expect(weakenedSection([], T)).toEqual([]);
  });
});
