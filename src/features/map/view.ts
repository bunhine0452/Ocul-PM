/**
 * 지도의 시점 — 창의 한가운데가 세상의 어디이고 몇 배로 보이는가. 전부 순수 함수다.
 *
 * `x` · `y` 는 창 한가운데의 미터 좌표, `k` 는 1미터가 몇 픽셀인지다. 판이 지도의 왼쪽(좁은 창에서는 아래)을 덮으므로
 * 「맞춰 보기」 는 덮이지 않은 자리(`Inset`)의 한가운데에 맞춘다.
 */
import type { Pt } from "./geo";

export interface Camera {
  x: number;
  y: number;
  k: number;
}

export interface Size {
  w: number;
  h: number;
}

/** 판이 덮은 폭 — 지도에서 비켜 둘 자리. */
export interface Inset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 가장 가까이 본 배율 — 집 한 채가 손바닥만 하다. */
export const K_MAX = 9;

export function toScreen(cam: Camera, size: Size, p: Pt): Pt {
  return { x: (p.x - cam.x) * cam.k + size.w / 2, y: (p.y - cam.y) * cam.k + size.h / 2 };
}

export function toWorld(cam: Camera, size: Size, p: Pt): Pt {
  return { x: (p.x - size.w / 2) / cam.k + cam.x, y: (p.y - size.h / 2) / cam.k + cam.y };
}

export function boxOf(points: readonly Pt[]): Box | null {
  if (points.length === 0) return null;
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of points) {
    box.x0 = Math.min(box.x0, p.x);
    box.y0 = Math.min(box.y0, p.y);
    box.x1 = Math.max(box.x1, p.x);
    box.y1 = Math.max(box.y1, p.y);
  }
  return box;
}

/** 네모가 덮이지 않은 자리에 가득 차게. `most` 보다 가까이 가지는 않는다. */
export function fit(box: Box, size: Size, inset: Inset, most = K_MAX): Camera {
  const w = Math.max(80, size.w - inset.left - inset.right);
  const h = Math.max(80, size.h - inset.top - inset.bottom);
  const k = Math.min(most, w / Math.max(1, box.x1 - box.x0), h / Math.max(1, box.y1 - box.y0));
  return centerOn({ x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 }, k, inset);
}

/** 이 자리가 덮이지 않은 곳의 한가운데에 오게. */
export function centerOn(at: Pt, k: number, inset: Inset): Camera {
  return { k, x: at.x - (inset.left - inset.right) / 2 / k, y: at.y - (inset.top - inset.bottom) / 2 / k };
}

/** 화면의 한 점을 붙든 채 배율을 바꾼다. */
export function zoomAt(cam: Camera, size: Size, at: Pt, factor: number, least: number): Camera {
  const k = Math.min(K_MAX, Math.max(least, cam.k * factor));
  const held = toWorld(cam, size, at);
  return { k, x: held.x - (at.x - size.w / 2) / k, y: held.y - (at.y - size.h / 2) / k };
}

/** 자료가 있는 땅이 덮이지 않은 자리를 가득 채우는 가장 먼 배율 — 이보다 멀면 강과 길이 잘린 끝이 보인다. */
export function leastZoom(size: Size, inset: Inset, reach: number): number {
  return Math.max(size.w - inset.left - inset.right, size.h - inset.top - inset.bottom, 1) / (2 * reach);
}

/** 동네 밖으로 끌려 나가지 않게 — 덮이지 않은 자리가 자료가 있는 땅 안에 머문다. */
export function hold(cam: Camera, size: Size, inset: Inset, reach: number): Camera {
  const k = Math.max(cam.k, leastZoom(size, inset, reach));
  // 덮이지 않은 자리의 두 끝이 땅의 두 끝을 넘지 않게, 창 한가운데의 자리를 밀어 넣는다.
  const keep = (at: number, length: number, before: number, after: number) => {
    const lo = -reach - (before - length / 2) / k;
    const hi = reach - (length / 2 - after) / k;
    return Math.min(hi, Math.max(lo, at));
  };
  return { k, x: keep(cam.x, size.w, inset.left, inset.right), y: keep(cam.y, size.h, inset.top, inset.bottom) };
}

/** 이 점들이 지금 덮이지 않은 자리에 다 보이는가. */
export function sees(cam: Camera, size: Size, inset: Inset, points: readonly Pt[]): boolean {
  return points.every((p) => {
    const s = toScreen(cam, size, p);
    return s.x >= inset.left && s.x <= size.w - inset.right && s.y >= inset.top && s.y <= size.h - inset.bottom;
  });
}

/** 두 시점 사이 — 배율은 곱으로 옮겨야 빠르기가 고르다. */
export function between(a: Camera, b: Camera, t: number): Camera {
  const e = 1 - (1 - t) ** 3;
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, k: a.k * (b.k / a.k) ** e };
}
