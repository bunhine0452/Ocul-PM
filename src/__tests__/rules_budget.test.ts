import { describe, expect, it } from "vitest";

// @ts-expect-error — 빌드 대상이 아닌 zero-dep 검사 스크립트 (.mjs, 타입 없음).
import { BUDGET, evaluate, repoPaths } from "../../scripts/check-rules-budget.mjs";

// 규칙 예산의 계약 (플랜 `read-the-trail-20261222`) — 매 대화가 읽고 시작하는 글은 한 줄을 더하려면 한 줄을 뺀다.

describe("규칙 예산", () => {
  it("상한을 1바이트라도 넘으면 붉다 — 한글은 글자가 아니라 바이트로 센다", () => {
    const max = BUDGET["AGENTS.md"];
    expect(evaluate({ "AGENTS.md": "a".repeat(max) }, () => true)).toEqual([]);
    expect(evaluate({ "AGENTS.md": "a".repeat(max + 1) }, () => true)).toHaveLength(1);
    expect(evaluate({ "AGENTS.md": "가".repeat(Math.ceil(max / 3) + 1) }, () => true)).toHaveLength(1);
  });

  it("CLAUDE.md 가 없는 경로를 가리키면 붉다", () => {
    const text = "고칠 곳은 `src/gone.ts` 와 `src/here.ts`.";
    expect(evaluate({ "CLAUDE.md": text }, (p: string) => p === "src/here.ts")).toEqual([
      "CLAUDE.md: 없는 경로 `src/gone.ts`",
    ]);
  });

  it("명령 · 이름 · 자리표시 · 코드 블록은 경로로 보지 않는다", () => {
    const text = [
      "`pnpm lint:rules` `journal_write` `~/.claude/projects/` `src-tauri/migrations/0NN_*.sql` `collect_commands![]`",
      "```bash\nsrc/not/checked.ts\n```",
      "`docs/README.md`",
    ].join("\n");
    expect(repoPaths(text)).toEqual(["docs/README.md"]);
  });
});
