// 레인 정리 미리보기 (12-12, #lane-cleanup) — 「모두 정리」 를 누르면 지우기 전에 시도마다 worktree 크기 · 마지막으로
// 바뀐 때 · 지우면 빌 크기를 확인 창이 말한다. 크기는 백엔드가 걸어 잰다(`git/race_size.rs`). 위험 확인(⌘↩)을 지나야만
// 예전 정리 길(`clearRace`)로 지운다. 못 재도 지우기는 막지 않는다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  sizes: null as null | Array<{ path: string; bytes: number; files: number; modified: string | null; complete: boolean }>,
  cleared: 0,
  lanes: [] as Array<{ name: string; path: string; branch: string; files: number; added: number; removed: number; journals: number; journal_title: null; evidence: number; proof: null }>,
  noTerms: [] as never[],
}));

vi.mock("@/api/race", () => ({
  raceApi: {
    lanes: async () => h.lanes,
    sizes: async () => {
      if (!h.sizes) throw new Error("walk failed");
      return h.sizes;
    },
    clear: async () => {
      h.cleared++;
      h.lanes = [];
      return 2;
    },
  },
}));
vi.mock("@/features/terminal/termStore", () => ({
  subscribeTerms: () => () => {},
  termsSnapshot: () => h.noTerms,
  hasWorked: () => false,
  closeTerm: () => {},
}));

import { setLangSetting, t } from "@/i18n";
import { RaceStrip } from "@/features/terminal/RacePanel";
import { cleanupPreview } from "@/features/terminal/laneCleanup";
import { __resetRaceForTests, __setRaceForTests, setRaceExpanded } from "@/features/terminal/race";
import { formatBytes, relativeTime } from "@/lib/format";

const lane = (n: number) => ({
  name: `1212-0900-${n}`,
  path: `/data/races/p1/1212-0900-${n}`,
  branch: `ocul-race/1212-0900-${n}`,
  files: 1,
  added: 1,
  removed: 0,
  journals: 0,
  journal_title: null,
  evidence: 0,
  proof: null,
});
const NOW = Date.parse("2026-12-12T12:00:00Z");
const GB = 1024 * 1024 * 1024;

beforeEach(() => {
  setLangSetting("ko");
  __resetRaceForTests();
  h.lanes = [lane(1), lane(2)];
  h.sizes = null;
  h.cleared = 0;
});
afterEach(() => cleanup());

describe("cleanupPreview", () => {
  it("one line per run in the strip's order — size, when it last changed — and what clearing frees", () => {
    const modified = "2026-12-12T09:00:00Z";
    const p = cleanupPreview(t, h.lanes, [
      { path: lane(2).path, bytes: 512 * 1024 * 1024, files: 30, modified: null, complete: true },
      { path: lane(1).path, bytes: 1.5 * GB, files: 9000, modified, complete: true },
    ], NOW);
    expect(p.items.map((i) => i.text)).toEqual([
      `${t("race.lane", { n: 1 })} · 1.5 GB · ${t("race.cleanup.modified", { when: relativeTime(modified, NOW) })}`,
      `${t("race.lane", { n: 2 })} · 512.0 MB`,
    ]);
    expect(p.message).toBe(`${t("race.clearBody")} ${t("race.cleanup.frees", { size: formatBytes(2 * GB) })}`);
  });

  it("a run that hit the walk's cap reads 「over」, and so does the total", () => {
    const p = cleanupPreview(t, [lane(1)], [{ path: lane(1).path, bytes: GB, files: 1, modified: null, complete: false }], NOW);
    expect(p.items[0].text).toBe(`${t("race.lane", { n: 1 })} · ${t("race.cleanup.over", { size: "1.0 GB" })}`);
    expect(p.message).toContain(t("race.cleanup.freesOver", { size: "1.0 GB" }));
  });

  it("when the sizes could not be measured, it names the runs and says so", () => {
    const p = cleanupPreview(t, h.lanes, null, NOW);
    expect(p.items.map((i) => i.text)).toEqual([t("race.lane", { n: 1 }), t("race.lane", { n: 2 })]);
    expect(p.message).toContain(t("race.cleanup.measureFailed"));
  });
});

describe("「clear all」 in the strip", () => {
  it("measures first, shows the preview in the danger confirm, and clears only after it is confirmed", async () => {
    h.sizes = [
      { path: lane(1).path, bytes: 2048, files: 2, modified: null, complete: true },
      { path: lane(2).path, bytes: 1024, files: 1, modified: null, complete: true },
    ];
    __setRaceForTests(h.lanes, new Map());
    setRaceExpanded(true);
    render(<RaceStrip projectId={1} />);
    fireEvent.click(screen.getByRole("button", { name: t("race.clear") }));
    expect(await screen.findByText(`${t("race.lane", { n: 1 })} · 2.0 KB`)).toBeInTheDocument();
    expect(screen.getByText(`${t("race.lane", { n: 2 })} · 1.0 KB`)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(t("race.cleanup.frees", { size: "3.0 KB" }).replace(/[.]/g, "\\.")))).toBeInTheDocument();
    expect(h.cleared).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: t("common.cancel") }));
    await act(async () => {});
    expect(h.cleared).toBe(0);

    fireEvent.click(screen.getByRole("button", { name: t("race.clear") }));
    const confirmClear = await screen.findAllByRole("button", { name: t("race.clear") });
    fireEvent.click(confirmClear[confirmClear.length - 1]);
    await waitFor(() => expect(h.cleared).toBe(1));
  });

  it("still asks (names only) when measuring fails", async () => {
    __setRaceForTests(h.lanes, new Map());
    setRaceExpanded(true);
    render(<RaceStrip projectId={1} />);
    fireEvent.click(screen.getByRole("button", { name: t("race.clear") }));
    expect(await screen.findByText(t("race.lane", { n: 1 }), { selector: ".cf-item" })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(t("race.cleanup.measureFailed").replace(/[.]/g, "\\.")))).toBeInTheDocument();
  });
});
