/**
 * 지도의 바탕 — 백엔드가 준 동네(`Region`)를 화면이 쓰는 미터 좌표로 푼다.
 *
 * 받은 값은 0.1m 단위의 「첫 점 + 차이들」 이다(`region/build.rs` 의 `pack`). 여기서 한 번만 풀고, 그 뒤로는
 * 전부 미터다: 고른 곳이 (0, 0), 오른쪽이 +x, 아래가 +y.
 */
import type { Region } from "@/lib/bindings";

export interface Pt {
  x: number;
  y: number;
}

export interface Building extends Pt {
  /** x, y, x, y … (미터) */
  ring: number[];
  area: number;
}

export interface Ground {
  place: string;
  /** 가운데에서 어느 쪽으로든 자료가 있는 거리(미터). */
  reach: number;
  buildings: Building[];
  roads: { cls: number; line: number[] }[];
  /** 덩어리마다 바깥 고리와 구멍들 (짝홀 채우기). */
  water: number[][][];
  green: number[][][];
  names: PlaceName[];
}

export interface PlaceName extends Pt {
  /** 0 강 · 1 큰길 · 2 공원 · 3 동네 */
  kind: number;
  ko: string;
  en: string;
  angle: number;
}

/** 첫 점 + 차이들 → 미터. */
export function unpack(packed: readonly number[]): number[] {
  const out = new Array<number>(packed.length);
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < packed.length; i += 2) {
    x += packed[i];
    y += packed[i + 1];
    out[i] = x / 10;
    out[i + 1] = y / 10;
  }
  return out;
}

/** 다각형의 넓이와 무게중심 — 무너진 고리는 점들의 평균. */
export function centroid(ring: readonly number[]): Pt & { area: number } {
  let twice = 0;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  const n = ring.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    const cross = ring[i] * ring[j + 1] - ring[j] * ring[i + 1];
    twice += cross;
    cx += (ring[i] + ring[j]) * cross;
    cy += (ring[i + 1] + ring[j + 1]) * cross;
    sx += ring[i];
    sy += ring[i + 1];
  }
  if (Math.abs(twice) < 1e-6) return { x: (2 * sx) / n, y: (2 * sy) / n, area: 0 };
  return { x: cx / (3 * twice), y: cy / (3 * twice), area: Math.abs(twice) / 2 };
}

export function inside(ring: readonly number[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const yi = ring[i + 1];
    const yj = ring[j + 1];
    if (yi > y !== yj > y && x < ((ring[j] - ring[i]) * (y - yi)) / (yj - yi) + ring[i]) hit = !hit;
  }
  return hit;
}

export function groundOf(region: Region): Ground {
  return {
    place: region.place,
    reach: region.reach / 10,
    buildings: region.buildings.map((b) => {
      const ring = unpack(b);
      return { ring, ...centroid(ring) };
    }),
    roads: region.roads.map((r) => ({ cls: r.class, line: unpack(r.line) })),
    water: region.water.map((a) => a.rings.map(unpack)),
    green: region.green.map((a) => a.rings.map(unpack)),
    names: region.names.map((n) => ({
      kind: n.kind,
      ko: n.name,
      en: n.name_en ?? n.name,
      x: n.x / 10,
      y: n.y / 10,
      angle: n.angle,
    })),
  };
}
