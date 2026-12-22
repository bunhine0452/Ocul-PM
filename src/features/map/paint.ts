/**
 * 지도를 캔버스에 그린다. 땅 · 풀밭 · 물 · 길 · 건물은 한 번 만든 `Path2D` 를 시점만 바꿔 다시 칠하고, 이름표는 화면
 * 좌표로 그 위에 쓴다. 색은 전부 `tokens.css` 의 `--map-*` 에서 온다.
 */
import type { Ground, Pt } from "./geo";
import type { Layout } from "./layout";
import type { Label, LabelKind } from "./labels";
import { toScreen, type Camera, type Size } from "./view";

/** 칠한 건물의 뜻 — 바뀜(초록) · 실패한 대화가 고침(빨강) · 어느 대화에도 없음(노랑). */
export type Tone = "done" | "bad" | "loose";

export const TOKENS = {
  land: "--map-land",
  road: "--map-road",
  rail: "--map-rail",
  green: "--map-green",
  water: "--map-water",
  empty: "--map-empty",
  home: "--map-home",
  done: "--map-done",
  bad: "--map-bad",
  loose: "--map-loose",
  heat1: "--map-heat-1",
  heat2: "--map-heat-2",
  heat3: "--map-heat-3",
  ink: "--map-ink",
  waterInk: "--map-water-ink",
  greenInk: "--map-green-ink",
  roadInk: "--map-road-ink",
} as const;

export type Palette = Record<keyof typeof TOKENS, string>;

export function readPalette(el: Element): Palette {
  const style = getComputedStyle(el);
  return Object.fromEntries(
    Object.entries(TOKENS).map(([k, name]) => [k, style.getPropertyValue(name).trim() || "transparent"]),
  ) as Palette;
}

/** 길의 너비(m)와, 멀리서도 남는 가장 얇은 두께(px) — 등급 0~5. */
const ROADS = [
  [19, 2],
  [15, 1.6],
  [10, 1],
  [6, 0.5],
  [2.5, 0.8],
  [5, 0.5],
] as const;

export interface Scene {
  water: Path2D;
  green: Path2D;
  roads: Path2D[];
  empty: Path2D;
  home: Path2D;
  heat: Path2D[];
}

function trace(path: Path2D, line: readonly number[], close: boolean): void {
  path.moveTo(line[0], line[1]);
  for (let i = 2; i < line.length; i += 2) path.lineTo(line[i], line[i + 1]);
  if (close) path.closePath();
}

/** 자주 고친 정도 — 한 번 · 두어 번 · 여러 번. */
export function heatStep(changes: number): number {
  return changes <= 0 ? -1 : changes < 3 ? 0 : changes < 8 ? 1 : 2;
}

/** `layout` 이 없으면 파일이 하나도 안 든 동네다 (시작 창의 바탕). */
export function buildScene(ground: Ground, layout: Layout | null): Scene {
  const scene: Scene = {
    water: new Path2D(),
    green: new Path2D(),
    roads: ROADS.map(() => new Path2D()),
    empty: new Path2D(),
    home: new Path2D(),
    heat: [new Path2D(), new Path2D(), new Path2D()],
  };
  for (const area of ground.water) for (const ring of area) trace(scene.water, ring, true);
  for (const area of ground.green) for (const ring of area) trace(scene.green, ring, true);
  for (const road of ground.roads) trace(scene.roads[road.cls] ?? scene.roads[3], road.line, false);
  ground.buildings.forEach((b, i) => {
    const file = layout?.tenant.get(i);
    trace(file ? scene.home : scene.empty, b.ring, true);
    const step = file ? heatStep(file.changes) : -1;
    if (step >= 0) trace(scene.heat[step], b.ring, true);
  });
  return scene;
}

export interface Marks {
  tones: ReadonlyMap<number, Tone>;
  /** 지금 고른 대화 · 파일의 건물 — 있으면 나머지 표시는 물러난다. */
  focus: ReadonlySet<number> | null;
  route: readonly Pt[];
  /** 테를 두를 건물 하나 — 가리킨 것이나 고른 것. */
  ring: number | null;
  heat: boolean;
}

export function paint(
  ctx: CanvasRenderingContext2D,
  input: { scene: Scene; ground: Ground; marks: Marks; cam: Camera; size: Size; dpr: number; palette: Palette; labels: readonly Label[]; font: string },
): void {
  const { scene, ground, marks, cam, size, dpr, palette, labels, font } = input;
  const { k } = cam;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = palette.land;
  ctx.fillRect(0, 0, size.w * dpr, size.h * dpr);

  // 여기부터 미터 좌표.
  ctx.setTransform(k * dpr, 0, 0, k * dpr, (size.w / 2 - cam.x * k) * dpr, (size.h / 2 - cam.y * k) * dpr);
  ctx.fillStyle = palette.green;
  ctx.fill(scene.green, "evenodd");
  ctx.fillStyle = palette.water;
  ctx.fill(scene.water, "evenodd");
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (let cls = ROADS.length - 1; cls >= 0; cls--) {
    const [meters, least] = ROADS[cls];
    // 멀리서 골목까지 다 그으면 땅이 하얗게 뭉갠다.
    if (cls === 3 && k < 0.16) continue;
    ctx.strokeStyle = cls === 4 ? palette.rail : palette.road;
    ctx.lineWidth = Math.max(meters, least / k);
    ctx.stroke(scene.roads[cls]);
  }
  ctx.fillStyle = palette.empty;
  ctx.fill(scene.empty);
  ctx.fillStyle = palette.home;
  ctx.fill(scene.home);

  if (marks.heat) {
    [palette.heat1, palette.heat2, palette.heat3].forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fill(scene.heat[i]);
    });
  } else {
    fillTones(ctx, ground, marks, palette);
  }

  if (marks.route.length > 1) {
    ctx.beginPath();
    marks.route.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = palette.land;
    ctx.lineWidth = 8 / k;
    ctx.stroke();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 3 / k;
    ctx.setLineDash([0.01 / k, 7 / k]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (marks.ring != null && ground.buildings[marks.ring]) {
    const path = new Path2D();
    trace(path, ground.buildings[marks.ring].ring, true);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2.5 / k;
    ctx.stroke(path);
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  write(ctx, labels, palette, font);
}

function fillTones(ctx: CanvasRenderingContext2D, ground: Ground, marks: Marks, palette: Palette): void {
  const paths = new Map<string, Path2D>();
  const into = (tone: Tone, faint: boolean) => {
    const key = `${tone}:${faint}`;
    let path = paths.get(key);
    if (!path) paths.set(key, (path = new Path2D()));
    return path;
  };
  for (const [seat, tone] of marks.tones) {
    trace(into(tone, marks.focus != null && !marks.focus.has(seat)), ground.buildings[seat].ring, true);
  }
  for (const seat of marks.focus ?? []) {
    if (!marks.tones.has(seat)) trace(into("done", false), ground.buildings[seat].ring, true);
  }
  for (const [key, path] of paths) {
    const [tone, faint] = key.split(":");
    ctx.globalAlpha = faint === "true" ? 0.28 : 1;
    ctx.fillStyle = palette[tone as Tone];
    ctx.fill(path);
  }
  ctx.globalAlpha = 1;
}

const INK: Record<LabelKind, keyof Palette> = {
  district: "ink",
  file: "ink",
  water: "waterInk",
  road: "roadInk",
  park: "greenInk",
};

/** 이름표의 바탕 — 글자가 선 자리의 색으로 테를 둘러 건물 위에서도 읽힌다. */
const HALO: Record<LabelKind, keyof Palette> = {
  district: "land",
  file: "land",
  water: "water",
  road: "road",
  park: "green",
};

export function fontOf(kind: LabelKind, size: number, family: string): string {
  return `${kind === "district" ? 600 : 500} ${size}px ${family}`;
}

function write(ctx: CanvasRenderingContext2D, labels: readonly Label[], palette: Palette, family: string): void {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (const l of labels) {
    ctx.save();
    ctx.translate(l.x, l.y);
    if (l.angle) ctx.rotate((l.angle * Math.PI) / 180);
    ctx.font = fontOf(l.kind, l.size, family);
    ctx.strokeStyle = palette[HALO[l.kind]];
    ctx.lineWidth = 3.5;
    ctx.strokeText(l.text, 0, 0);
    ctx.fillStyle = palette[INK[l.kind]];
    ctx.fillText(l.text, 0, 0);
    ctx.restore();
  }
}

/** 화면 좌표의 네모 — 핀과 이름표가 겹치지 않게. */
export function pinBox(cam: Camera, size: Size, at: Pt) {
  const s = toScreen(cam, size, at);
  return { x0: s.x - 14, x1: s.x + 14, y0: s.y - 34, y1: s.y + 2 };
}
