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
