// PR 영수증의 「검증을 약하게 만든 변경」 칸 (12-12) — 리뷰어가 가장 먼저 볼 것이라 머리 바로 아래, 있을 때만.
import { describe, expect, it } from "vitest";
import { build, type Branch } from "../../../action/src/core";

const PATCH = [
  "diff --git a/src/a.test.ts b/src/a.test.ts",
  "--- a/src/a.test.ts",
  "+++ b/src/a.test.ts",
  "@@ -3,0 +4 @@",
  '+  it.skip("x", () => {});',
  "diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml",
  "--- a/.github/workflows/ci.yml",
  "+++ b/.github/workflows/ci.yml",
  "@@ -30,0 +31 @@",
  "+        continue-on-error: true",
  "",
].join("\n");

const branch = (patch?: string): Branch => ({
  branch: "feat/x",
  baseLabel: "main",
  commits: 1,
  changed: [".github/workflows/ci.yml", "src/a.test.ts"],
  planFiles: [],
  read: () => null,
  patch,
});

describe("PR receipt — weakened checks", () => {
  it("puts the section right under the head line, files with their first line", () => {
    const r = build(branch(PATCH), "ko");
    expect(r.weakened).toBe(2);
    const lines = r.markdown.split("\n");
    expect(lines.slice(2, 7)).toEqual([
      "커밋 1개 · 바뀐 파일 2개",
      "",
      "**검증을 약하게 만든 변경 2곳** — 건너뛰기 1 · 실패 삼키기 1",
      "- `.github/workflows/ci.yml:31` — 실패 삼키기 1",
      "- `src/a.test.ts:4` — 건너뛰기 1",
    ]);
  });

  it("speaks English too", () => {
    const md = build(branch(PATCH), "en").markdown;
    expect(md).toContain("**2 files weaken the checks** — 1 skipped · 1 failure swallowed");
  });

  it("leaves the section out when nothing weakened or the diff could not be read", () => {
    for (const r of [build(branch(undefined), "ko"), build(branch("diff --git a/x.md b/x.md\n+it.skip(\n"), "ko")]) {
      expect(r.weakened).toBe(0);
      expect(r.markdown).not.toContain("검증을 약하게");
    }
  });
});
