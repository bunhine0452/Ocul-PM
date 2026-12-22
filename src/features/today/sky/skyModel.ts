/**
 * 오늘 화면의 하늘 — 무엇을 그릴지 정하는 판정 (12-06, React 없이 같은 입력이면 같은 답).
 *
 * 하늘은 이 프로젝트의 지금 상태다: 확인 명령이 실패했거나 막힌 항목이 있으면 비, 그 밖에 볼 것이 있으면 구름,
 * 없으면 맑음. 낮과 밤은 이 기기의 시계다. 윗줄 탭의 수와 같은 목록 · 같은 규칙으로 센다(`useNavBadges` 의 빨강 행).
 * 실제 날씨는 읽지 않는다 — 앱은 바깥에 닿지 않는다.
 */

import { countedExceptions } from "../todayModel";

export type SkyWeather = "rain" | "cloud" | "clear";

export interface SkyState {
  weather: SkyWeather;
  night: boolean;
  /** 먼저 볼 것의 수 (중립 행은 뺀다 — 탭의 수와 같다). */
  count: number;
}

/** 비로 세는 행 — 탭의 수를 빨강으로 만드는 것과 같은 행이다. */
const RAIN_KINDS = new Set(["verdict", "redEnd", "blocked"]);

/** 아침 6시부터 저녁 6시 전까지가 낮이다. */
export function isNight(hour: number): boolean {
  return hour < 6 || hour >= 18;
}

export function skyStateOf(rows: readonly { kind: string }[] | null | undefined, hour: number): SkyState {
  const counted = countedExceptions(rows ?? []);
  const weather: SkyWeather = counted.some((r) => RAIN_KINDS.has(r.kind)) ? "rain" : counted.length > 0 ? "cloud" : "clear";
  return { weather, night: isNight(hour), count: counted.length };
}

type Vec3 = readonly [number, number, number];

/** 그리기에 넘기는 값 한 벌 — 장면이 바뀌면 값 사이를 이어 그린다. */
export interface SkyScene {
  top: Vec3;
  bot: Vec3;
  /** 구름의 빛 받는 면 · 그늘진 면. */
  lit: Vec3;
  shade: Vec3;
  /** 달 · 해의 빛. */
  light: Vec3;
  cover: number;
  rain: number;
  stars: number;
  glow: number;
  disc: number;
}

const hex = (h: string): Vec3 => [
  parseInt(h.slice(1, 3), 16) / 255,
  parseInt(h.slice(3, 5), 16) / 255,
  parseInt(h.slice(5, 7), 16) / 255,
];

const SCENES: Record<`${SkyWeather}-${"day" | "night"}`, SkyScene> = {
  "rain-night": { top: hex("#080c16"), bot: hex("#2c3440"), lit: hex("#5f6b7d"), shade: hex("#141a24"), light: hex("#c8d4ee"), cover: 0.92, rain: 1, stars: 0, glow: 0.12, disc: 0 },
  "rain-day": { top: hex("#2b3644"), bot: hex("#6f7c8c"), lit: hex("#aab4c0"), shade: hex("#3c4755"), light: hex("#e8eef6"), cover: 0.94, rain: 1, stars: 0, glow: 0.15, disc: 0 },
  "cloud-night": { top: hex("#0b1224"), bot: hex("#3c4160"), lit: hex("#a9b2cc"), shade: hex("#1c2238"), light: hex("#f4eeda"), cover: 0.6, rain: 0, stars: 0.5, glow: 0.55, disc: 1 },
  "cloud-day": { top: hex("#3f5f86"), bot: hex("#9fb2c8"), lit: hex("#f2f4f7"), shade: hex("#6f8098"), light: hex("#fff6dc"), cover: 0.74, rain: 0, stars: 0, glow: 0.5, disc: 0 },
  "clear-night": { top: hex("#040b1f"), bot: hex("#1b3766"), lit: hex("#7f8db0"), shade: hex("#15203c"), light: hex("#f4eeda"), cover: 0.16, rain: 0, stars: 1, glow: 0.5, disc: 1 },
  "clear-day": { top: hex("#0c4fa3"), bot: hex("#5c9ee0"), lit: hex("#ffffff"), shade: hex("#9db6d8"), light: hex("#fff4cf"), cover: 0.26, rain: 0, stars: 0, glow: 0.9, disc: 1 },
};

export function sceneOf(state: Pick<SkyState, "weather" | "night">): SkyScene {
  return SCENES[`${state.weather}-${state.night ? "night" : "day"}`];
}

/** 두 장면 사이의 한 자리 — `k` 는 0(앞)에서 1(뒤). */
export function mixScene(a: SkyScene, b: SkyScene, k: number): SkyScene {
  const n = (x: number, y: number) => x + (y - x) * k;
  const v = (x: Vec3, y: Vec3): Vec3 => [n(x[0], y[0]), n(x[1], y[1]), n(x[2], y[2])];
  return {
    top: v(a.top, b.top), bot: v(a.bot, b.bot), lit: v(a.lit, b.lit), shade: v(a.shade, b.shade), light: v(a.light, b.light),
    cover: n(a.cover, b.cover), rain: n(a.rain, b.rain), stars: n(a.stars, b.stars), glow: n(a.glow, b.glow), disc: n(a.disc, b.disc),
  };
}

/** WebGL 을 못 쓰는 곳(시험 · 오래된 드라이버)에서 서는 두 색 바탕. */
export function fallbackGradient(scene: SkyScene): string {
  const css = (c: Vec3) => `rgb(${c.map((x) => Math.round(x * 255)).join(" ")})`;
  return `linear-gradient(${css(scene.top)}, ${css(scene.bot)})`;
}
