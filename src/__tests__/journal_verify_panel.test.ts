import { describe, expect, it } from "vitest";

import { markOf, unverifiedLines, verificationLines, verificationPanel } from "@/features/oculpm/verification";

// 검증 판 (12-13 시안 2판 #journal-screen) — 검증 칸을 「명령마다 한 줄」 로 가른다. 확신할 때만 행이 되고, 명령으로
// 읽지 못한 조각은 사람 글로 남는다(잃지 않는다). 표시는 결과 끝 줄이 말하는 대로 — 실패가 먼저, 토큰이 없으면 없음.

// i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
const body = (lines: string[]) => ["## 원인", "", "본문", "", "## 검증", "", ...lines, "", "## 해결", "", "끝"].join("\n");

describe("verificationPanel — one row per command", () => {
  it("splits the 12-06 entry into four rows and keeps the result's last piece", () => {
    const p = verificationPanel(
      body([
        // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
        "- `cargo test --offline --lib spawn_count_tests -- --nocapture` → `capture 6 files committed together: 5` · `capture 6 committed files: 10` · `baseline save: first 3`(고치기 전 6 · 11 · 7 · 4) · test result: ok. 4 passed",
        // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
        "- `cargo test --offline` → 묶음 전체 passed=1377 failed=0",
        // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
        "- `cargo fmt --check` → exit 0 · `cargo clippy --all-targets -- -D warnings` → 경고 0",
        // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
        "- 미확인: Windows 러너에서의 결과는 아직이다",
      ]),
    );
    expect(p.rows.map((r) => [r.command, r.result, r.mark])).toEqual([
      ["cargo test --offline --lib spawn_count_tests -- --nocapture", "test result: ok. 4 passed", "pass"],
      // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
      ["cargo test --offline", "묶음 전체 passed=1377 failed=0", "pass"],
      ["cargo fmt --check", "exit 0", "pass"],
      // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
      ["cargo clippy --all-targets -- -D warnings", "경고 0", "pass"],
    ]);
    // 앞 조각은 툴팁에 — 끝 줄만 보여도 적힌 것은 잃지 않는다.
    expect(p.rows[0].full).toContain("capture 6 files committed together: 5");
    expect(p.rest).toEqual([]);
  });

  it("keeps a line label on the first row and leaves what is not a command as prose", () => {
    const p = verificationPanel(
      // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
      body(["- 레인: `pnpm typecheck` exit 0 · `pnpm lint` exit 0 · vitest 52 파일 `Tests 603 passed` · 하네스 4장 이상 없음"]),
    );
    expect(p.rows.map((r) => [r.label ?? null, r.command, r.result])).toEqual([
      // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
      ["레인", "pnpm typecheck", "exit 0"],
      [null, "pnpm lint", "exit 0"],
      // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
      [null, "vitest", "52 파일 Tests 603 passed"],
    ]);
    // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
    expect(p.rest).toEqual(["레인: 하네스 4장 이상 없음"]);
  });

  it("the result ends where the command's own output ends — another job's note goes to prose", () => {
    const p = verificationPanel(
      // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
      body(["- PR #193 CI ea810ff2: cargo test 시험 묶음 40 개 `test result: ok` · 프런트 잡 success · bindings 신선도만 실패"]),
    );
    expect(p.rows.map((r) => [r.label ?? null, r.command, r.mark])).toEqual([["PR #193 CI ea810ff2", "cargo test", "pass"]]);
    expect(p.rows[0].result).toContain("test result: ok");
    // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
    expect(p.rest).toEqual(["PR #193 CI ea810ff2: 프런트 잡 success · bindings 신선도만 실패"]);
  });

  it("does not invent rows from prose — a sentence without a command at its head stays whole", () => {
    // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
    const line = "- 조사 노트 다섯과 하네스 사진은 scratchpad 의 research/ 에 두었다(`shoot.sh` 다시 돌려 7장)";
    const p = verificationPanel(body([line]));
    expect(p.rows).toEqual([]);
    expect(p.rest).toEqual([line.slice(2)]);
  });

  it("reads a `$` line and the tool output under it, the last output line being the result", () => {
    const p = verificationPanel(body(["```", "$ pnpm test", "Test Files 3 passed (3)", "Tests 25 passed (25)", "```"]));
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0]).toMatchObject({ command: "pnpm test", result: "Tests 25 passed (25)", mark: "pass" });
  });

  it("a failing result is marked fail before anything that looks like a pass", () => {
    const p = verificationPanel(body(["- `pnpm test` → Tests 2 failed | 2291 passed (2293)"]));
    expect(p.rows[0].mark).toBe("fail");
  });

  it("an ambiguous word is not a command (make sure …)", () => {
    const p = verificationPanel(body(["- make sure the window opens"]));
    expect(p.rows).toEqual([]);
  });
});

describe("verification section — the heading's own words are not a line", () => {
  // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
  const titled = (head: string, lines: string[]) => ["## 원인", "", "본문", "", head, ...lines, "", "## 해결", "", "끝"].join("\n");

  it("a titled heading ('Verification (local)') does not leave a stray first line under the panel", () => {
    // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
    const ko = verificationPanel(titled("## 검증 결과", ["- `pnpm test` → Tests 12 passed", "- 미확인: 설치본"]));
    expect(ko.rows.map((r) => [r.command, r.result])).toEqual([["pnpm test", "Tests 12 passed"]]);
    expect(ko.rest).toEqual([]);
    const en = titled("## Verification (local)\r", ["- `pnpm lint` → exit 0\r"]);
    expect(verificationPanel(en).rest).toEqual([]);
    expect(verificationLines(en)).toEqual(["pnpm lint → exit 0"]);
    // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
    expect(unverifiedLines(titled("## 검증 결과", ["- 미확인: 설치본"]))).toEqual(["설치본"]);
  });

  it("what follows a joiner on the heading line is kept as a line", () => {
    // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
    const p = verificationPanel(titled("## 검증: `pnpm test` → Tests 3 passed", []));
    expect(p.rows.map((r) => [r.command, r.result, r.mark])).toEqual([["pnpm test", "Tests 3 passed", "pass"]]);
  });

  it("a heading with nothing under it is an empty section", () => {
    // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
    expect(verificationLines("## 검증")).toEqual([]);
    // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
    expect(verificationLines("## 검증\n## 해결\n끝")).toEqual([]);
  });
});

describe("verification lines — every list marker is stripped", () => {
  it("numbered, '+' and task-list items still become command rows", () => {
    const p = verificationPanel(
      body(["1. `pnpm typecheck` → exit 0", "2) `pnpm lint` → exit 0", "+ `pnpm test` → Tests 12 passed", "- [x] `cargo fmt --check` → exit 0"]),
    );
    expect(p.rows.map((r) => [r.command, r.result, r.mark])).toEqual([
      ["pnpm typecheck", "exit 0", "pass"],
      ["pnpm lint", "exit 0", "pass"],
      ["pnpm test", "Tests 12 passed", "pass"],
      ["cargo fmt --check", "exit 0", "pass"],
    ]);
    expect(p.rest).toEqual([]);
  });

  it("a result line that starts with a number is left alone", () => {
    expect(verificationLines(body(["$ pnpm test", "12 passed (12)", "1.2 s"]))).toEqual(["$ pnpm test", "12 passed (12)", "1.2 s"]);
  });
});

describe("markOf", () => {
  it.each([
    ["exit 0", "pass"],
    ["Tests 114 passed (114)", "pass"],
    ["cargo test 1162 passed 0 failed", "pass"],
    // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
    ["오류 없음", "pass"],
    ["exit 1", "fail"],
    ["3 failed, 418 passed", "fail"],
    ["error[E0308]: mismatched types", "fail"],
    // i18n-ignore-next-line -- 일지 검증 칸 재료 (표시 문자열 아님)
    ["적용", null],
    ["", null],
  ])("%s → %s", (result, mark) => {
    expect(markOf(result)).toBe(mark);
  });
});
