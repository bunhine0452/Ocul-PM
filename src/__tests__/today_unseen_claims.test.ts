/**
 * 증거 대조가 짚은 일지는 오늘 화면에 선다 (계획 `trend-gap-20261205` #claims-today).
 *
 * 검증 칸에 명령이 적혀 있으면 그 일지는 「증거 있음」 으로 접힌다. 그런데 Stop 훅이 그 명령을 그 대화의
 * 실행 기록에서 못 찾았다면(`verdict/claims.rs`) 적힌 것과 돈 것이 다르다 — 사람이 볼 줄이다.
 */
import { describe, expect, it } from "vitest";

import { buildExceptions } from "@/features/today/todayModel";
import type { UnseenClaimSignal } from "@/lib/bindings";

import { digest, entry } from "./todayFixture";

const signal = (journal: string, commands: string[]): UnseenClaimSignal => ({
  ts: new Date().toISOString(),
  session_id: "c1",
  journal,
  title: "t",
  commands,
});

const rows = (entries: ReturnType<typeof entry>[], unseenClaims: UnseenClaimSignal[]) =>
  buildExceptions({ entries, digest: digest(), unrecorded: [], silent: [], plugin: null, unseenClaims });

describe("today · commands written but not seen running", () => {
  it("unfolds a journal that would otherwise fold as proven", () => {
    const proven = entry(1);
    const other = entry(2);
    expect(rows([proven, other], [])).toEqual([]);

    const got = rows([proven, other], [signal(proven.relative_path, ["cargo test", "pnpm lint"])]);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({
      kind: "evidence",
      key: `evidence:${proven.relative_path}`,
      unseen: ["cargo test", "pnpm lint"],
    });
  });

  it("stays one row for a journal that already lacks evidence, and carries the reason", () => {
    const bare = entry(1, { evidence: 1 });
    const got = rows([bare], [signal(bare.relative_path, ["cargo test"])]);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ kind: "evidence", unseen: ["cargo test"] });
  });

  it("goes away once a person marked the journal checked, and ignores journals not on today's list", () => {
    const checked = entry(1, { verified_by_user: true });
    expect(rows([checked], [signal(checked.relative_path, ["cargo test"])])).toEqual([]);
    expect(rows([entry(2)], [signal("20200101/Bugs/0900_bug_old.md", ["cargo test"])])).toEqual([]);
  });
});
