import { describe, expect, it } from "vitest";
import {
  build,
  failures,
  inert,
  journalTrailerPath,
  MARKER,
  parseTrailerLog,
  receiptJournalPaths,
  type Branch,
} from "../../../action/src/core";

const journal = (title: string, files: string[], verification: string) =>
  [
    "---",
    "type: bug",
    "created_at: 2026-12-05T10:00:00+09:00",
    "files_touched:",
    ...files.map((f) => `  - path: ${f}\n    op: update`),
    "---",
    `# ${title}`,
    "",
    "## 검증",
    verification,
    "",
  ].join("\n");

const plan = (status: string, note: string, journalRef: string) =>
  [
    "---",
    "oculpm_plan: v1",
    "id: round",
    'title: "라운드"',
    `status: ${status}`,
    "---",
    "",
    "**확인 명령:** pnpm test",
    "",
    "## 단계 {#p}",
    "- [x] 하나 {#a}",
    "",
    "<!-- oculpm:plan-log begin v1 -->",
    "| 시각 | 항목 | 에이전트 | 변화 | 일지 | 메모 |",
    "|---|---|---|---|---|---|",
    `| 2026-12-05T10:05:00+09:00 | #a | claude-code | ~→x | ${journalRef} | ${note} |`,
    "<!-- oculpm:plan-log end -->",
    "",
  ].join("\n");

function branch(files: Record<string, string>, changed: string[]): Branch {
  return {
    branch: "feat/x",
    baseLabel: "main",
    commits: 2,
    changed,
    planFiles: Object.keys(files)
      .filter((f) => f.startsWith(".oculpm/planner/"))
      .map((f) => f.slice(".oculpm/planner/".length)),
    read: (p) => files[p] ?? null,
  };
}

const J1 = ".oculpm/journal/20261205/Bugs/1000_bug_a.md";
const J2 = ".oculpm/journal/20261205/Bugs/1010_bug_b.md";

describe("PR receipt", () => {
  it("lists journals, their proof, the plan's last check and changes in no journal", () => {
    const files = {
      [J1]: journal("터미널: 붙여넣기를 고친다", ["src/a.ts"], "`pnpm test` 12 passed"),
      [J2]: journal("오늘: 줄을 접는다", ["src/b.ts"], "눈으로 봤다"),
      ".oculpm/planner/round.md": plan("active", "판정 ✗ 2 failed", `journal/20261205/Bugs/1000_bug_a.md`),
    };
    const r = build(branch(files, [J1, J2, "src/a.ts", "src/b.ts", "src/c.ts", ".oculpm/planner/round.md"]), "ko");
    expect(r.markdown.startsWith(MARKER)).toBe(true);
    expect(r).toMatchObject({ journals: 2, proven: 1, unrecorded: ["src/c.ts"], failing: ["라운드"] });
    expect(r.markdown).toContain("커밋 2개 · 바뀐 파일 3개");
    expect(r.markdown).toContain("- ✓ 터미널: 붙여넣기를 고친다 — pnpm test 12 passed");
    expect(r.markdown).toContain("- · 오늘: 줄을 접는다 — 검증 칸에 돌린 명령 없음");
    expect(r.markdown).toContain("- ✗ 「라운드」 — `pnpm test` → 2 failed");
    expect(r.markdown).toContain("**어느 일지에도 없는 변경 1개**\n- `src/c.ts`");
  });

  it("does not call a journal that ran a command but says it did not check something 「no command」", () => {
    const files = {
      [J1]: journal("일지: 이유를 가른다", ["src/a.ts"], "`pnpm vitest run` Tests 25 passed. 설치본에서 눈으로 보지는 않았다."),
      [J2]: journal("오늘: 줄을 접는다", ["src/b.ts"], "눈으로 봤다"),
    };
    const md = build(branch(files, [J1, J2, "src/a.ts", "src/b.ts"]), "ko").markdown;
    expect(md).toContain("- · 일지: 이유를 가른다 — 명령은 돌렸지만 안 봤다고 적은 것이 있음");
    expect(md).toContain("- · 오늘: 줄을 접는다 — 검증 칸에 돌린 명령 없음");
  });

  it("gathers every 미확인: line into one 「사람이 볼 것」 group, kept inert", () => {
    const files = {
      [J1]: journal("터미널: 붙여넣기를 고친다", ["src/a.ts"], "`pnpm test` 12 passed\n- 미확인: 설치본에서 눈으로 보기"),
      [J2]: journal("오늘: 줄을 접는다", ["src/b.ts"], "`pnpm test` 3 passed\n미확인: Windows 실기기 @owner"),
    };
    const md = build(branch(files, [J1, J2, "src/a.ts", "src/b.ts"]), "ko").markdown;
    expect(md).toContain(
      ["**사람이 볼 것**", "- 터미널: 붙여넣기를 고친다 — 설치본에서 눈으로 보기", "- 오늘: 줄을 접는다 — Windows 실기기 @​owner"].join("\n"),
    );
    expect(md).not.toMatch(/@owner/);
    // 「없음」 만 적었거나 줄이 없으면 묶음이 서지 않는다.
    const quiet = { [J1]: journal("터미널: 붙여넣기를 고친다", ["src/a.ts"], "`pnpm test` 12 passed\n미확인: 없음") };
    expect(build(branch(quiet, [J1, "src/a.ts"]), "ko").markdown).not.toContain("사람이 볼 것");
  });

  it("skips a journal this branch deleted, a closed plan, and a plan no journal here is tied to", () => {
    const files = {
      [J1]: journal("터미널: 붙여넣기를 고친다", ["src/a.ts"], "`pnpm test` 12 passed"),
      ".oculpm/planner/round.md": plan("done", "판정 ✗ 2 failed", "journal/20261205/Bugs/1000_bug_a.md"),
      ".oculpm/planner/other.md": plan("active", "판정 ✗ 9 failed", "journal/20261101/Bugs/0900_bug_z.md"),
    };
    const r = build(branch(files, [J1, J2, "src/a.ts"]), "en");
    expect(r).toMatchObject({ journals: 1, proven: 1, unrecorded: [], failing: [] });
    expect(r.markdown).toContain("1 journal entries (1 with a command run)");
    expect(r.markdown).not.toContain("Plan check commands");
  });

  it("keeps text from the repository inert in a comment", () => {
    expect(inert("@team <img src=x>")).toBe("@​team &lt;img src=x>");
    const files = { [J1]: journal("판정: @everyone <b>고친다</b>", ["src/a.ts"], "`pnpm test` 통과 @owner") };
    const md = build(branch(files, [J1, "src/a.ts"]), "en").markdown;
    expect(md).not.toMatch(/@(everyone|owner)/);
    expect(md).not.toContain("<b>");
  });

  it("keeps a journal's file name and a plan log's time cell inert too", () => {
    // 제목이 빈 일지는 경로가 대신 보이고, 시각 칸은 숫자로 시작하기만 하면 로그 줄이다 — 둘 다 저장소에서 온 글.
    const JX = ".oculpm/journal/20261205/Bugs/@victim.md";
    const files = {
      [JX]: "---\ntype: bug\n---\n",
      [J1]: journal("터미널: 붙여넣기를 고친다", ["src/a.ts"], "`pnpm test` 12 passed"),
      ".oculpm/planner/round.md": plan("active", "판정 ✓ 3 passed", "journal/20261205/Bugs/1000_bug_a.md").replace(
        "2026-12-05T10:05:00+09:00",
        "2 @team <b>x",
      ),
    };
    const md = build(branch(files, [JX, J1, "src/a.ts", ".oculpm/planner/round.md"]), "en").markdown;
    expect(md).toContain("20261205/Bugs/@\u200bvictim.md");
    expect(md).toContain("3 passed → 2 @\u200bteam &lt;b>x");
    expect(md).not.toMatch(/@(victim|team)/);
    expect(md).not.toContain("<b>");
  });

  it("links a journal named by a commit's Ocul-Journal: trailer, even one this branch did not touch", () => {
    const J3 = ".oculpm/journal/20261201/Features_to_add/0900_feature_c.md";
    const files = {
      [J1]: journal("터미널: 붙여넣기를 고친다", ["src/a.ts"], "`pnpm test` 12 passed"),
      [J3]: journal("변경: 접기를 더한다", ["src/c.ts"], "`pnpm test` 4 passed"),
      ".oculpm/secret.md": journal("밖의 파일", ["src/z.ts"], "x"),
    };
    const b = { ...branch(files, [J1, "src/a.ts", "src/c.ts"]), trailers: [J3, "../.oculpm/secret.md", ".oculpm/journal/../secret.md"] };
    const r = build(b, "ko");
    expect(r).toMatchObject({ journals: 2, proven: 2, unrecorded: [] });
    expect(r.markdown).toContain("- ✓ 변경: 접기를 더한다 — pnpm test 4 passed");
    expect(r.markdown).not.toContain("밖의 파일");
  });

  it("reads trailer values from git log and keeps only paths inside the journal folder", () => {
    expect(parseTrailerLog("journal/a.md\n\0.oculpm/journal/b.md\n  \n\0")).toEqual(["journal/a.md", ".oculpm/journal/b.md"]);
    expect(journalTrailerPath(".oculpm/journal/20261212/Bugs/0900_bug_x.md")).toBe(".oculpm/journal/20261212/Bugs/0900_bug_x.md");
    expect(journalTrailerPath(" `journal/20261212/Bugs/0900_bug_x.md` ")).toBe(".oculpm/journal/20261212/Bugs/0900_bug_x.md");
    for (const bad of [
      "../etc/passwd.md",
      ".oculpm/journal/../../secret.md",
      "/abs/.oculpm/journal/x.md",
      ".oculpm/planner/p.md",
      ".oculpm/journal/x.txt",
      ".oculpm/journal//x.md",
      ".oculpm/journal\\x.md",
    ]) {
      expect(journalTrailerPath(bad)).toBeNull();
    }
    expect(receiptJournalPaths([J2, "src/a.ts"], [J1, J1, "nope"])).toEqual([J1, J2]);
  });

  it("fails only for the reasons asked for", () => {
    const r = { markdown: "", journals: 0, proven: 0, unrecorded: ["a"], failing: ["p"] };
    expect(failures(r, "", 3)).toEqual([]);
    expect(failures(r, "unrecorded, failed-check,no-journal", 3)).toEqual(["unrecorded", "failed-check", "no-journal"]);
    expect(failures(r, "no-journal", 0)).toEqual([]);
    expect(failures({ ...r, unrecorded: [], failing: [] }, "unrecorded,failed-check", 3)).toEqual([]);
  });
});
