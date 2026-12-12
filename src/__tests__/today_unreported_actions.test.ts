/**
 * 대화가 한 큰 행동을 일지에 안 적었으면 오늘 화면에 한 줄로 선다 (계획 `dev-bench-20261212` #unreported-actions).
 *
 * 증거 대조(적었는데 안 했다)의 반대 방향 — 했는데 안 적었다. Stop 훅(`verdict/actions.rs`)이 짚은 일지가 몇 건이든
 * 「먼저 볼 것」 의 warn 줄 하나이고, 자리는 「적은 명령이 실행 기록에 없는 일지」(evidence) 바로 다음이다.
 */
import { describe, expect, it } from "vitest";

import { EXCEPTION_ORDER, buildExceptions, splitExceptions } from "@/features/today/todayModel";
import type { UnreportedActionSignal } from "@/lib/bindings";

import { digest, entry } from "./todayFixture";

const signal = (journal: string, actions: string[]): UnreportedActionSignal => ({
  ts: new Date().toISOString(),
  session_id: "c1",
  journal,
  title: "lane: tidy up",
  actions,
});

const rows = (entries: ReturnType<typeof entry>[], unreportedActions: UnreportedActionSignal[], verifiedLocally?: Set<string>) =>
  buildExceptions({ entries, digest: digest(), unrecorded: [], silent: [], plugin: null, unreportedActions, verifiedLocally });

describe("today · actions taken but not in any entry", () => {
  it("stands as one row among the rows to look at first, however many journals were flagged", () => {
    const a = entry(1);
    const got = rows(
      [a],
      [signal(a.relative_path, ["git push --force"]), signal("20261211/Bugs/0900_bug_old.md", ["deploy", "gh pr merge"])],
    );
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ kind: "actions", key: "actions" });
    expect(got[0].kind === "actions" && got[0].signals.map((s) => s.actions)).toEqual([["git push --force"], ["deploy", "gh pr merge"]]);
    expect(splitExceptions(got).first).toHaveLength(1);
    expect(EXCEPTION_ORDER.indexOf("actions")).toBe(EXCEPTION_ORDER.indexOf("evidence") + 1);
  });

  it("drops a journal a person marked read, now or a moment ago", () => {
    const read = entry(1, { verified_by_user: true });
    const fresh = entry(2);
    expect(rows([read], [signal(read.relative_path, ["git push"])])).toEqual([]);
    expect(rows([fresh], [signal(fresh.relative_path, ["git push"])], new Set([fresh.relative_path]))).toEqual([]);
  });

  it("says nothing when nothing was flagged", () => {
    expect(rows([entry(1)], [])).toEqual([]);
  });
});
