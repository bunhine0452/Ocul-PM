/**
 * 파일을 건물에 앉힌다 (계획 `project-map-20261222` #map-layout) — 폴더는 구역, 파일은 건물 한 채.
 *
 * 순수 함수다: 같은 파일과 같은 동네면 같은 자리다. 지도는 자리를 외우는 물건이라, 파일이 몇 개 늘어도 구역이
 * 흔들리지 않게 폴더의 크기를 계단으로 올려 센다(`roomFor`).
 *
 * 1. 가운데에서 가까운 건물부터 필요한 만큼만 고른다 — 작은 프로젝트는 작은 동네가 되고 휑하지 않다.
 * 2. 폴더 나무를 따라 건물들을 둘로 거듭 가른다. 가르는 금은 가장 넓은 틈, 곧 강과 큰길을 따라간다.
 * 3. 폴더 안에서는 큰 파일이 큰 건물에 들어간다.
 */
import type { MapFile } from "@/lib/bindings";
import type { Building, Pt } from "./geo";

export interface District extends Pt {
  /** 폴더 경로. 루트의 파일들은 "". */
  path: string;
  name: string;
  depth: number;
  files: number;
  /** 구역의 반지름쯤 (미터) — 이름표를 언제 세울지. */
  span: number;
}

export interface Layout {
  /** 파일 → 건물 번호 */
  seat: Map<string, number>;
  /** 건물 번호 → 파일 */
  tenant: Map<number, MapFile>;
  districts: District[];
  /** 파일이 든 동네의 네모. */
  box: { x0: number; y0: number; x1: number; y1: number };
  /** 건물이 모자라 자리를 못 얻은 파일 수. */
  homeless: number;
}

interface Node {
  path: string;
  name: string;
  depth: number;
  files: MapFile[];
  kids: Node[];
  count: number;
  room: number;
}

/** 폴더 하나가 받는 건물 수 — 1.3배 계단으로 올려, 파일 하나가 늘 때마다 온 동네가 이사하지 않게. */
export function roomFor(count: number): number {
  if (count <= 0) return 0;
  let step = 1;
  while (step < count) step = Math.max(step + 1, Math.ceil(step * 1.3));
  return step;
}

/** 이 동네에 다 앉히려면 필요한 건물 수 — 동네를 고를 때 백엔드에 함께 묻는다. */
export function seatsFor(files: readonly MapFile[]): number {
  return Math.ceil(tree(files).room * SLACK);
}

/** 필요한 것보다 조금 넉넉히 고른다 — 금이 큰길을 따라갈 여유. */
const SLACK = 1.12;

function tree(files: readonly MapFile[]): Node {
  const root: Node = { path: "", name: "", depth: 0, files: [], kids: [], count: 0, room: 0 };
  const byPath = new Map<string, Node>([["", root]]);
  const folder = (path: string): Node => {
    const known = byPath.get(path);
    if (known) return known;
    const cut = path.lastIndexOf("/");
    const parent = folder(cut < 0 ? "" : path.slice(0, cut));
    const node: Node = { path, name: path.slice(cut + 1), depth: parent.depth + 1, files: [], kids: [], count: 0, room: 0 };
    parent.kids.push(node);
    byPath.set(path, node);
    return node;
  };
  for (const f of files) {
    const cut = f.path.lastIndexOf("/");
    folder(cut < 0 ? "" : f.path.slice(0, cut)).files.push(f);
  }
  const measure = (n: Node): void => {
    n.kids.forEach(measure);
    n.count = n.files.length + n.kids.reduce((s, k) => s + k.count, 0);
    n.room = roomFor(n.files.length) + n.kids.reduce((s, k) => s + k.room, 0);
  };
  measure(root);
  return root;
}

/** 글자에서 고르게 흩어진 수 — 같은 파일은 언제나 같은 수다. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 둘로 가를 때 재 보는 방향들. */
const ANGLES = Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 12;
  return { x: Math.cos(a), y: Math.sin(a) };
});

/** 건물들을 `a` : `b` 로 가른다. 두 쪽 다 제 몫은 꼭 받고, 남는 여유 안에서 가장 넓은 틈을 찾는다. */
function split(seats: number[], homes: readonly Building[], a: number, b: number): [number[], number[]] {
  const n = seats.length;
  const ideal = Math.round((n * a) / (a + b));
  const low = Math.max(a, Math.min(ideal, n - b) - Math.ceil(n * 0.08));
  const high = Math.min(n - b, Math.max(ideal, a) + Math.ceil(n * 0.08));
  let best: { score: number; order: number[]; k: number } = { score: -Infinity, order: seats, k: low };
  for (const dir of ANGLES) {
    const along = (i: number) => homes[i].x * dir.x + homes[i].y * dir.y;
    const order = [...seats].sort((p, q) => along(p) - along(q) || p - q);
    const reach = along(order[n - 1]) - along(order[0]);
    for (let k = low; k <= high; k++) {
      const gap = along(order[k]) - along(order[k - 1]);
      // 넓은 틈이 먼저, 그다음은 길쭉한 쪽을 자르는 금 — 구역이 띠처럼 얇아지지 않게.
      const score = Math.min(gap, reach * 0.3) + reach * 0.12 - (Math.abs(k - ideal) / n) * reach * 0.1;
      if (score > best.score) best = { score, order, k };
    }
  }
  return [best.order.slice(0, best.k), best.order.slice(best.k)];
}

/** 크기 → 0(작은 집)~1(큰 건물). 반 배 단위로 뭉쳐, 몇 줄 고쳤다고 이사하지 않는다. */
function rank(bytes: number): number {
  const step = Math.round(Math.log2(Math.max(bytes, 1)) * 2) / 2;
  return Math.min(1, Math.max(0, (step - 8) / 9));
}

export function layOut(files: readonly MapFile[], homes: readonly Building[]): Layout {
  // 건물이 모자라면 자주 고치는 것과 큰 것부터 앉힌다. `homes` 는 가운데에서 가까운 차례다.
  let seated = files;
  let root = tree(files);
  while (root.room > homes.length && seated.length > 0) {
    const fit = Math.max(0, Math.floor(seated.length * Math.min(0.97, homes.length / root.room)));
    seated = [...seated]
      .sort((a, b) => b.changes - a.changes || b.bytes - a.bytes || (a.path < b.path ? -1 : 1))
      .slice(0, fit);
    root = tree(seated);
  }

  const layout: Layout = {
    seat: new Map(),
    tenant: new Map(),
    districts: [],
    box: { x0: 0, y0: 0, x1: 0, y1: 0 },
    homeless: files.length - seated.length,
  };
  if (seated.length === 0) return layout;

  const chosen = Array.from({ length: Math.min(homes.length, Math.ceil(root.room * SLACK)) }, (_, i) => i);
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const i of chosen) {
    box.x0 = Math.min(box.x0, homes[i].x);
    box.y0 = Math.min(box.y0, homes[i].y);
    box.x1 = Math.max(box.x1, homes[i].x);
    box.y1 = Math.max(box.y1, homes[i].y);
  }
  layout.box = box;

  const district = (n: Node, seats: number[]) => {
    const c = middle(seats, homes);
    const far = seats.map((i) => Math.hypot(homes[i].x - c.x, homes[i].y - c.y)).sort((a, b) => a - b);
    layout.districts.push({
      ...c,
      path: n.path,
      name: n.name,
      depth: n.depth,
      files: n.count,
      span: far[Math.floor(far.length * 0.8)] ?? 0,
    });
  };

  const place = (n: Node, seats: number[]): void => {
    if (n.path !== "") district(n, seats);
    const parts: Part[] = n.kids.filter((k) => k.room > 0).map((k) => ({ name: k.name, room: k.room, node: k }));
    if (n.files.length > 0) parts.push({ name: "", room: roomFor(n.files.length), node: null });
    parts.sort((a, b) => (a.name < b.name ? -1 : 1));
    deal(parts, seats, homes, (part, mine) => (part.node ? place(part.node, mine) : moveIn(n.files, mine, homes, layout)));
  };
  place(root, chosen);
  return layout;
}

interface Part {
  name: string;
  room: number;
  node: Node | null;
}

/** 형제들을 무게가 비슷한 두 무리로 거듭 나눠 땅을 준다. */
function deal(parts: Part[], seats: number[], homes: readonly Building[], give: (part: Part, seats: number[]) => void): void {
  if (parts.length === 0) return;
  if (parts.length === 1) return give(parts[0], seats);
  const total = parts.reduce((s, p) => s + p.room, 0);
  let cut = 1;
  let run = parts[0].room;
  while (cut < parts.length - 1 && Math.abs(total / 2 - (run + parts[cut].room)) < Math.abs(total / 2 - run)) {
    run += parts[cut].room;
    cut += 1;
  }
  const [near, far] = split(seats, homes, run, total - run);
  deal(parts.slice(0, cut), near, homes, give);
  deal(parts.slice(cut), far, homes, give);
}

/** 한 폴더의 파일들을 건물에 — 제 크기에 맞는 건물에서 가장 가까운 빈집으로. */
function moveIn(files: MapFile[], seats: number[], homes: readonly Building[], layout: Layout): void {
  const bySize = [...seats].sort((a, b) => homes[a].area - homes[b].area || a - b);
  const free = new Array<boolean>(bySize.length).fill(true);
  const last = bySize.length - 1;
  for (const file of [...files].sort((a, b) => hash(a.path) - hash(b.path) || (a.path < b.path ? -1 : 1))) {
    const want = Math.round(rank(file.bytes) * last);
    for (let d = 0; d <= last; d++) {
      const i = want + d <= last && free[want + d] ? want + d : want - d >= 0 && free[want - d] ? want - d : -1;
      if (i < 0) continue;
      free[i] = false;
      layout.seat.set(file.path, bySize[i]);
      layout.tenant.set(bySize[i], file);
      break;
    }
  }
}

function middle(seats: number[], homes: readonly Building[]): Pt {
  const sum = seats.reduce((s, i) => ({ x: s.x + homes[i].x, y: s.y + homes[i].y }), { x: 0, y: 0 });
  return { x: sum.x / seats.length, y: sum.y / seats.length };
}

/** 이 경로가 서는 곳 — 건물이 없으면(그림 · 지운 파일) 그 폴더의 한가운데. */
export function spotOf(path: string, layout: Layout, homes: readonly Building[]): Pt | null {
  const seat = layout.seat.get(path);
  if (seat != null) return { x: homes[seat].x, y: homes[seat].y };
  for (let cut = path.lastIndexOf("/"); cut > 0; cut = path.lastIndexOf("/", cut - 1)) {
    const d = layout.districts.find((x) => x.path === path.slice(0, cut));
    if (d) return { x: d.x, y: d.y };
  }
  return null;
}
