// The map's arithmetic (12-22) — a file keeps its building, the camera never leaves the neighbourhood, names do not
// overlap, and the sheet always leaves room for a map or says it covers it. Pure functions, no screen.
import { describe, expect, it } from "vitest";

import { centroid, groundOf, inside, unpack, type Building } from "@/features/map/geo";
import { districtNames, placeLabels, routeOf } from "@/features/map/labels";
import { layOut, roomFor, seatsFor, spotOf } from "@/features/map/layout";
import { heatStep } from "@/features/map/paint";
import { exceptionPaths, exceptionPin, isMapPane, sheetPlan, tonesOf } from "@/features/map/screenModel";
import { boxOf, centerOn, fit, hold, K_MAX, leastZoom, sees, toScreen, toWorld, zoomAt } from "@/features/map/view";
import type { TodayException } from "@/features/today/todayModel";
import type { MapFile, Region } from "@/lib/bindings";
import { receipt } from "./receiptFixture";

const file = (path: string, bytes = 4000, changes = 0): MapFile => ({ path, bytes, changes });

/** A street grid: square houses 12m wide on a 20m pitch, nearest to the middle first — as the backend sends them. */
function grid(side: number): Building[] {
  const out: Building[] = [];
  for (let i = 0; i < side; i++)
    for (let j = 0; j < side; j++) {
      const [x, y, r] = [(i - side / 2) * 20, (j - side / 2) * 20, 4 + ((i * 7 + j * 3) % 5)];
      out.push({ x, y, area: 4 * r * r, ring: [x - r, y - r, x + r, y - r, x + r, y + r, x - r, y + r] });
    }
  return out.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
}

const repo = (n: number): MapFile[] =>
  Array.from({ length: n }, (_, i) => file(`${["src/ui", "src/api", "server", "docs"][i % 4]}/f${i}.ts`, 500 + i * 90, i % 7));

describe("geo — the packed neighbourhood", () => {
  it("unpacks first point + differences in tenths of a metre", () => {
    expect(unpack([100, -50, 10, 0, 0, 25])).toEqual([10, -5, 11, -5, 11, -2.5]);
  });

  it("finds the middle and the area whichever way the ring turns, and survives a collapsed one", () => {
    const square = [0, 0, 10, 0, 10, 10, 0, 10];
    expect(centroid(square)).toEqual({ x: 5, y: 5, area: 100 });
    expect(centroid([0, 10, 10, 10, 10, 0, 0, 0])).toEqual({ x: 5, y: 5, area: 100 });
    expect(centroid([1, 1, 3, 1])).toEqual({ x: 2, y: 1, area: 0 });
    expect(inside(square, 5, 5)).toBe(true);
    expect(inside(square, 11, 5)).toBe(false);
  });

  it("falls back to the local name where the map has no English one", () => {
    const region: Region = {
      place: "Here", reach: 5000, buildings: [[0, 0, 100, 0, 0, 100, -100, 0]], roads: [], water: [], green: [],
      names: [{ kind: 0, name: "Han", name_en: null, x: 10, y: 20, angle: 0 }],
    } as unknown as Region;
    const g = groundOf(region);
    expect(g.reach).toBe(500);
    expect(g.buildings[0]).toMatchObject({ x: 5, y: 5, area: 100 });
    expect(g.names[0]).toMatchObject({ en: "Han", x: 1, y: 2 });
  });
});

describe("layout — every file is one building", () => {
  const homes = grid(24);

  it("seats every file once, in its own building, and says nobody was left out", () => {
    const files = repo(300);
    const l = layOut(files, homes);
    expect(l.homeless).toBe(0);
    expect(l.seat.size).toBe(300);
    expect(new Set(l.seat.values()).size).toBe(300);
    for (const [seat, f] of l.tenant) expect(l.seat.get(f.path)).toBe(seat);
  });

  it("the same files stand in the same place, whatever order they arrive in", () => {
    const files = repo(200);
    const a = layOut(files, homes);
    const b = layOut([...files].reverse(), homes);
    expect([...b.seat].sort()).toEqual([...a.seat].sort());
  });

  it("one more file moves nobody — folders grow in steps, not one by one", () => {
    const files = repo(200);
    const a = layOut(files, homes);
    const b = layOut([...files, file("docs/one-more.md", 900)], homes);
    // 같은 폴더 안에서는 빈집을 두고 몇이 바뀔 수 있다 — 다른 폴더는 그대로여야 한다.
    const moved = files.filter((f) => a.seat.get(f.path) !== b.seat.get(f.path));
    expect(moved.every((f) => f.path.startsWith("docs/"))).toBe(true);
    expect(moved.length).toBeLessThan(files.length * 0.1);
  });

  it("a folder is one district: its files sit closer to its middle than to the other folders' middles, mostly", () => {
    const files = repo(200);
    const l = layOut(files, homes);
    const top = l.districts.filter((d) => ["src/ui", "src/api", "server", "docs"].includes(d.path));
    expect(top).toHaveLength(4);
    const own = files.filter((f) => {
      const at = spotOf(f.path, l, homes)!;
      const near = [...top].sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0];
      return f.path.startsWith(`${near.path}/`);
    });
    expect(own.length / files.length).toBeGreaterThan(0.75);
  });

  it("when houses run out, the files changed most stay and the count of the rest is told", () => {
    const files = [...repo(120).map((f) => ({ ...f, changes: 0 })), file("server/hot.ts", 100, 30)];
    const l = layOut(files, homes.slice(0, 60));
    expect(l.seat.has("server/hot.ts")).toBe(true);
    expect(l.homeless).toBeGreaterThan(0);
    expect(l.homeless + l.seat.size).toBe(files.length);
  });

  it("an empty project and a neighbourhood with no houses both stand without throwing", () => {
    expect(layOut([], homes)).toMatchObject({ homeless: 0, districts: [] });
    expect(layOut(repo(3), [])).toMatchObject({ homeless: 3, districts: [] });
  });

  it("asks for enough houses for the project, with a little to spare", () => {
    expect([0, 1, 2, 3, 100].map(roomFor)).toEqual([0, 1, 2, 3, expect.any(Number)]);
    expect(roomFor(100)).toBeGreaterThanOrEqual(100);
    const files = repo(300);
    expect(layOut(files, homes.slice(0, seatsFor(files))).homeless).toBe(0);
  });

  it("a file with no building stands in the middle of its folder, and an unknown folder nowhere", () => {
    const l = layOut(repo(80), homes);
    const docs = l.districts.find((d) => d.path === "docs")!;
    expect(spotOf("docs/deep/gone.png", l, homes)).toEqual({ x: docs.x, y: docs.y });
    expect(spotOf("elsewhere/a.ts", l, homes)).toBeNull();
  });
});

describe("view — the camera", () => {
  const size = { w: 1200, h: 800 };
  const inset = { left: 424, right: 12, top: 12, bottom: 48 };

  it("screen and world undo each other, and zooming holds the point under the pointer", () => {
    const cam = { x: 30, y: -12, k: 1.7 };
    const at = { x: 900, y: 120 };
    expect(toScreen(cam, size, toWorld(cam, size, at))).toMatchObject({ x: expect.closeTo(900), y: expect.closeTo(120) });
    const held = toWorld(cam, size, at);
    const next = zoomAt(cam, size, at, 2, 0.1);
    expect(next.k).toBeCloseTo(3.4);
    expect(toScreen(next, size, held)).toMatchObject({ x: expect.closeTo(900), y: expect.closeTo(120) });
    expect(zoomAt(cam, size, at, 100, 0.1).k).toBe(K_MAX);
  });

  it("fits a box in the part the sheet does not cover", () => {
    const box = boxOf([{ x: -100, y: -100 }, { x: 100, y: 60 }])!;
    const cam = fit(box, size, inset);
    expect(sees(cam, size, inset, [{ x: box.x0 + 0.01, y: box.y0 + 0.01 }, { x: box.x1 - 0.01, y: box.y1 - 0.01 }])).toBe(true);
    const mid = toScreen(centerOn({ x: 7, y: 9 }, 2, inset), size, { x: 7, y: 9 });
    expect(mid).toEqual({ x: (424 + 1200 - 12) / 2, y: (12 + 800 - 48) / 2 });
    expect(boxOf([])).toBeNull();
  });

  it("never shows past the edge of the data, however far it is dragged or zoomed out", () => {
    const open = { left: 412, right: 0, top: 0, bottom: 0 };
    for (const cam of [{ x: 9e4, y: -9e4, k: 1 }, { x: -9e4, y: 9e4, k: 0.0001 }]) {
      const c = hold(cam, size, open, 900);
      expect(c.k).toBeGreaterThanOrEqual(leastZoom(size, open, 900));
      for (const corner of [{ x: open.left, y: 0 }, { x: size.w, y: size.h }]) {
        const p = toWorld(c, size, corner);
        expect(Math.abs(p.x)).toBeLessThanOrEqual(900.001);
        expect(Math.abs(p.y)).toBeLessThanOrEqual(900.001);
      }
    }
  });
});

describe("labels — names that can be read", () => {
  const homes = grid(24);
  const measure = (text: string, px: number) => text.length * px * 0.55;

  it("two folders with one name carry their parent", () => {
    const l = layOut([file("app/src/a.ts"), file("cli/src/b.ts"), file("docs/c.md")], homes);
    const names = districtNames(l.districts);
    expect(names.get("app/src")).toBe("app/src");
    expect(names.get("cli/src")).toBe("cli/src");
    expect(names.get("docs")).toBe("docs");
  });

  it("no two labels overlap, and none sits on a pin", () => {
    const layout = layOut(repo(300), homes);
    const size = { w: 1000, h: 700 };
    const cam = fit(layout.box, size, { left: 0, right: 0, top: 0, bottom: 0 });
    const pin = { x0: 480, y0: 320, x1: 560, y1: 360 };
    const labels = placeLabels({ layout, homes, names: [], cam, size, room: 1000, en: true, measure, busy: [pin] });
    expect(labels.length).toBeGreaterThan(2);
    const boxes = [pin, ...labels.map((t) => ({ x0: t.x - measure(t.text, t.size) / 2, x1: t.x + measure(t.text, t.size) / 2, y0: t.y - t.size / 2, y1: t.y + t.size / 2 }))];
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b) => expect(a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0).toBe(false)),
    );
  });

  it("file names come only up close, and the district around you steps aside", () => {
    const layout = layOut(repo(120), homes);
    const size = { w: 900, h: 700 };
    const at = (k: number) => placeLabels({ layout, homes, names: [], cam: { x: 0, y: 0, k }, size, room: 900, en: true, measure });
    expect(at(1.5).some((l) => l.kind === "file")).toBe(false);
    expect(at(6).some((l) => l.kind === "file")).toBe(true);
  });

  it("the route visits every stop once, nearest next", () => {
    const stops = [0, 30, 10, 20].map((x) => ({ x, y: 0 }));
    expect(routeOf(stops).map((p) => p.x)).toEqual([0, 10, 20, 30]);
    expect(routeOf([])).toEqual([]);
  });
});

describe("screen model — the sheet, the paint and the pins", () => {
  it("leaves at least 300px of map beside the sheet, or stacks (today) or covers (the rest)", () => {
    for (const w of [480, 640, 800, 960, 1280, 1600, 2400])
      for (const pane of ["today", "journal", "diff"] as const) {
        const p = sheetPlan(pane, w, 800);
        if (p.cover || p.stack) expect(p.width).toBe(w);
        else expect(w - p.width).toBeGreaterThanOrEqual(300);
        // 오늘의 판에서는 지도가 사라지지 않는다.
        if (pane === "today") expect(p.cover).toBe(false);
      }
    expect(sheetPlan("today", 480, 760)).toMatchObject({ stack: true, top: Math.round(760 * 0.36) });
    expect(sheetPlan("today", 1280, 800).width).toBe(400);
  });

  it("does not flash a covering sheet before the first measure", () => {
    expect(sheetPlan("diff", 0, 0).cover).toBe(false);
  });

  it("a failed ending beats an unrecorded change, which beats ordinary work", () => {
    const bad = receipt({ files: ["a.ts", "b.ts"] });
    const tones = tonesOf({
      day: new Map([["entry.md", ["a.ts", "c.ts", "d.ts"]]]),
      receipts: [bad, receipt({ workday: "20261201", files: ["old.ts"] })],
      workday: bad.workday,
      unrecorded: ["b.ts", "c.ts"],
      exceptions: [{ kind: "redEnd", key: "r", end: { receipt: bad } } as unknown as TodayException],
    });
    expect(Object.fromEntries(tones)).toEqual({ "a.ts": "bad", "b.ts": "bad", "c.ts": "loose", "d.ts": "done" });
  });

  it("only what points at files gets a pin, and the pin says how bad it is", () => {
    const of = (ex: unknown) => ex as TodayException;
    expect(exceptionPaths(of({ kind: "unrecorded", key: "u", files: ["x.ts"] }))).toEqual(["x.ts"]);
    expect(exceptionPaths(of({ kind: "weakened", key: "w", files: [{ path: "t.ts" }] }))).toEqual(["t.ts"]);
    expect(exceptionPaths(of({ kind: "question", key: "q" }))).toEqual([]);
    expect(exceptionPin(of({ kind: "redEnd" }))).toBe("bad");
    expect(exceptionPin(of({ kind: "unrecorded" }))).toBe("ask");
    expect(exceptionPin(of({ kind: "plugin" }))).toBe("plain");
  });

  it("knows its own panes, and colours heat in three steps", () => {
    expect(["today", "journal", "diff", "planner", "settings"].filter(isMapPane)).toEqual(["today", "journal", "diff"]);
    expect([0, 1, 2, 3, 7, 8, 50].map(heatStep)).toEqual([-1, 0, 0, 1, 1, 2, 2]);
  });
});
