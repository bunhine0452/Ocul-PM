/**
 * 오늘 화면의 하늘은 탭의 수와 같은 행으로 날씨를 정한다 (12-06 `features/today/sky/skyModel`).
 * 실패 · 막힘이 비, 그 밖의 볼 것이 구름, 없으면 맑음. 플러그인 새 판 같은 중립 행은 하늘을 흐리지 않는다.
 */
import { describe, expect, it } from "vitest";

import { isNight, mixScene, sceneOf, skyStateOf } from "@/features/today/sky/skyModel";

const rows = (...kinds: string[]) => kinds.map((kind) => ({ kind }));

describe("today sky", () => {
  it("rains when a check failed or an item is blocked", () => {
    expect(skyStateOf(rows("question", "verdict"), 12)).toMatchObject({ weather: "rain", count: 2 });
    expect(skyStateOf(rows("blocked"), 12).weather).toBe("rain");
    expect(skyStateOf(rows("redEnd"), 12).weather).toBe("rain");
    expect(skyStateOf(rows("rules"), 12)).toMatchObject({ weather: "clear", count: 0 });
  });

  it("is cloudy when something waits but nothing failed", () => {
    expect(skyStateOf(rows("question", "hookWaiting"), 12)).toMatchObject({ weather: "cloud", count: 2 });
  });

  it("stays clear for nothing, unknown, and neutral rows", () => {
    expect(skyStateOf([], 12)).toMatchObject({ weather: "clear", count: 0 });
    expect(skyStateOf(null, 12).weather).toBe("clear");
    expect(skyStateOf(rows("plugin"), 12)).toMatchObject({ weather: "clear", count: 0 });
  });

  it("follows the clock for day and night", () => {
    expect([5, 6, 17, 18].map(isNight)).toEqual([true, false, false, true]);
    expect(skyStateOf([], 23).night).toBe(true);
  });

  it("has a scene for every weather at day and night, and mixes between two", () => {
    const a = sceneOf({ weather: "clear", night: false });
    const b = sceneOf({ weather: "rain", night: true });
    expect(a.rain).toBe(0);
    expect(b.rain).toBe(1);
    expect(mixScene(a, b, 0.5).rain).toBeCloseTo(0.5);
    expect(mixScene(a, b, 0)).toEqual(a);
  });
});

import { weekDays } from "@/features/today/sky/weekModel";

const entry = (type: "feature" | "bug" | "chore" | "refactor", evidence: number, read = false) => ({ type, evidence, verified_by_user: read, verified_stale: false });

describe("today week strip", () => {
  const days = ["20261204", "20261205", "20261206"];
  const week = weekDays(
    days,
    [
      { workday: "20261204", entries: [entry("feature", 2), entry("bug", 0), entry("chore", 0)] },
      { workday: "20261205", entries: [entry("feature", 2), entry("refactor", 0, true)] },
    ],
    "20261206",
    "rain",
  );

  it("counts only entries that need evidence, and clouds a day with one missing", () => {
    expect(week[0]).toMatchObject({ entries: 3, judged: 2, confirmed: 1, weather: "cloud", mark: "part", today: false });
  });

  it("treats a human-read entry as confirmed", () => {
    expect(week[1]).toMatchObject({ judged: 2, confirmed: 2, weather: "clear", mark: "ok" });
  });

  it("gives today the sky's weather even with no entries, and other empty days none", () => {
    expect(week[2]).toMatchObject({ entries: 0, weather: "rain", mark: "fail", today: true });
    expect(weekDays(["20261203"], [], "20261206", "clear")[0]).toMatchObject({ weather: null, mark: "none" });
    // 오늘이라도 실패가 없으면 표시는 일지에서 온다 — 일지 없는 오늘은 –.
    expect(weekDays(["20261206"], [], "20261206", "cloud")[0].mark).toBe("none");
  });
});

import { planStops } from "@/features/today/sky/weekModel";

describe("plan line stops", () => {
  it("keeps small plans as they are and scales big ones to the cap", () => {
    expect(planStops(3, 11)).toEqual({ done: 3, total: 11 });
    expect(planStops(55, 110)).toEqual({ done: 12, total: 24 });
  });

  it("never rounds a started plan to zero or an unfinished one to full", () => {
    expect(planStops(1, 200).done).toBe(1);
    expect(planStops(199, 200).done).toBe(23);
    expect(planStops(200, 200).done).toBe(24);
  });
});
