/**
 * 지도의 이름표를 어디에 세울까 — 겹치지 않게, 큰 것부터. 순수 함수다(글자 폭은 재는 함수를 받는다).
 *
 * 폴더 이름은 구역이 화면에서 읽힐 만큼 크고 화면을 다 덮지는 않을 때 선다: 다가가면 바깥 폴더의 이름이 빠지고 안쪽
 * 폴더가, 더 다가가면 파일 이름이 선다. 실제 지명은 강 · 공원 · 큰길만 쓴다. 동네 이름까지 세우면 폴더 이름과 섞인다.
 */
import type { Building, PlaceName, Pt } from "./geo";
import type { District, Layout } from "./layout";
import { toScreen, type Camera, type Size } from "./view";

export type LabelKind = "district" | "file" | "water" | "road" | "park";

export interface Label extends Pt {
  text: string;
  kind: LabelKind;
  size: number;
  /** 눕힌 각도(도). */
  angle: number;
}

/** 구역이 이만큼은 커야(px) 이름이 선다. */
const DISTRICT_MIN = 44;
/** 파일 이름은 이 배율부터. */
const FILE_K = 2.6;
const FILE_MAX = 220;

interface Taken {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 같은 이름의 폴더가 여럿이면 위 폴더를 붙인다 — `src-tauri/src`. */
export function districtNames(districts: readonly District[]): Map<string, string> {
  const times = new Map<string, number>();
  for (const d of districts) times.set(d.name, (times.get(d.name) ?? 0) + 1);
  return new Map(
    districts.map((d) => {
      const parts = d.path.split("/");
      return [d.path, (times.get(d.name) ?? 0) > 1 && parts.length > 1 ? parts.slice(-2).join("/") : d.name];
    }),
  );
}

export function placeLabels(input: {
  layout: Layout;
  homes: readonly Building[];
  names: readonly PlaceName[];
  cam: Camera;
  size: Size;
  /** 화면 폭의 몇 배까지 큰 구역의 이름을 세울지의 기준 — 판이 덮지 않은 폭. */
  room: number;
  en: boolean;
  measure: (text: string, size: number) => number;
  /** 먼저 차지한 자리 — 핀. */
  busy?: readonly Taken[];
}): Label[] {
  const { layout, homes, names, cam, size, room, en, measure } = input;
  const taken: Taken[] = [...(input.busy ?? [])];
  const out: Label[] = [];
  const put = (label: Label, shifts: readonly number[]): boolean => {
    const w = measure(label.text, label.size) / 2 + 5;
    const h = label.size / 2 + 3;
    const [c, s] = [Math.abs(Math.cos((label.angle * Math.PI) / 180)), Math.abs(Math.sin((label.angle * Math.PI) / 180))];
    const [hw, hh] = [w * c + h * s, w * s + h * c];
    if (label.x + hw < 0 || label.y + hh < 0 || label.x - hw > size.w || label.y - hh > size.h) return false;
    for (const dy of shifts) {
      const box = { x0: label.x - hw, x1: label.x + hw, y0: label.y + dy - hh, y1: label.y + dy + hh };
      if (taken.some((t) => box.x0 < t.x1 && box.x1 > t.x0 && box.y0 < t.y1 && box.y1 > t.y0)) continue;
      taken.push(box);
      out.push({ ...label, y: label.y + dy });
      return true;
    }
    return false;
  };

  const shown = districtNames(layout.districts);
  const districts = layout.districts
    .map((d) => ({ d, px: d.span * cam.k * 2 }))
    .filter(({ px }) => px >= DISTRICT_MIN && px <= room * 0.95)
    .sort((a, b) => b.px - a.px || (a.d.path < b.d.path ? -1 : 1));
  for (const { d, px } of districts) {
    const at = toScreen(cam, size, d);
    const font = Math.round(Math.min(18, Math.max(12, 10 + px * 0.022)));
    put({ ...at, text: shown.get(d.path) ?? d.name, kind: "district", size: font, angle: 0 }, [0, -20, 20, -36, 36]);
  }

  const kinds: readonly (LabelKind | null)[] = ["water", "road", "park", null];
  const least = [0.12, 0.5, 0.4, Infinity];
  for (const n of [...names].sort((a, b) => a.kind - b.kind)) {
    const kind = kinds[n.kind];
    if (!kind || cam.k < least[n.kind]) continue;
    const at = toScreen(cam, size, n);
    put({ ...at, text: en ? n.en : n.ko, kind, size: kind === "water" ? 13 : 11, angle: n.angle }, [0]);
  }

  if (cam.k >= FILE_K) {
    let drawn = 0;
    for (const [seat, file] of layout.tenant) {
      const at = toScreen(cam, size, homes[seat]);
      if (at.x < 0 || at.y < 0 || at.x > size.w || at.y > size.h) continue;
      const text = file.path.slice(file.path.lastIndexOf("/") + 1);
      if (put({ ...at, text, kind: "file", size: 11, angle: 0 }, [0]) && ++drawn >= FILE_MAX) break;
    }
  }
  return out;
}

/** 대화가 지나간 길 — 첫 파일에서 가장 가까운 다음 파일로. 들른 차례는 기록에 없어 「가까운 순」 으로 잇는다. */
export function routeOf(points: readonly Pt[]): Pt[] {
  const left = [...points];
  const out: Pt[] = [];
  let at = left.shift();
  while (at) {
    out.push(at);
    const from = at;
    let best = -1;
    let near = Infinity;
    left.forEach((p, i) => {
      const d = (p.x - from.x) ** 2 + (p.y - from.y) ** 2;
      if (d < near) [best, near] = [i, d];
    });
    at = best < 0 ? undefined : left.splice(best, 1)[0];
  }
  return out;
}
