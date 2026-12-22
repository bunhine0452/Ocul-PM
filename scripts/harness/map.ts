// 지도의 하네스 응답 (12-22) — 파일 · 커밋은 이 저장소의 git 에서(fixtures.mjs), 동네는 앱에 든 것을 그대로 쓴다.
// URL 인자: map=empty(파일이 없는 폴더) · map=small(파일 40개) · map=fail(동네를 못 읽음) · find=offline(찾기가 막힘)
import type { PlaceHit, Region } from "@/lib/bindings";
import builtIn from "../../src-tauri/src/region/seongsu.json";
import { receiptsOf } from "./receipts";
import type { Fixtures, Typed } from "./types";

const FOUND: PlaceHit[] = [
  { name: "해운대", detail: "해운대구, 부산광역시", lat: 35.1587, lon: 129.1604 },
  { name: "해운대역", detail: "해운대구, 부산광역시", lat: 35.1632, lon: 129.1588 },
  { name: "Haeundae Bay", detail: "Busan, South Korea", lat: 35.155, lon: 129.17 },
];

type MapCommands = Pick<Typed, "project_map" | "map_day" | "map_file" | "map_region" | "map_region_find" | "map_region_pick">;

export function mapCommands(fx: Fixtures, qs: URLSearchParams, empty: boolean): MapCommands {
  const mode = qs.get("map");
  const files = mode === "empty" ? [] : mode === "small" ? fx.files.slice(0, 40) : fx.files;
  const journals = empty ? [] : fx.journals;
  const region = (place?: string): Region => ({ ...(builtIn as Region), ...(place ? { place, chosen: true } : {}) });
  return {
    project_map: () => ({ files, total: files.length }),
    map_day: (a) =>
      journals.filter((j) => j.workday === a.workday).map((j) => ({ entry: j.relative_path, files: j.files.map((f) => f.path) })),
    map_file: (a) => {
      const visits = journals.filter((j) => j.files.some((f) => f.path === a.path));
      return {
        visits: visits.slice(0, 8).map((j) => ({ entry: j.relative_path, title: j.title, created_at: j.created_at })),
        visits_total: visits.length,
        commits: fx.commits.filter((c) => c.files.includes(String(a.path))).slice(0, 5).map(({ sha, subject, at }) => ({ sha, subject, at })),
      };
    },
    map_region: () => {
      if (mode === "fail") throw { code: "map_region_broken", detail: "expected value at line 1" };
      return region();
    },
    map_region_find: (a) => {
      if (qs.get("find") === "offline") throw { code: "map_offline", detail: null };
      return String(a.query).includes("없는") ? [] : FOUND;
    },
    map_region_pick: (a) => region((a.place as PlaceHit).name),
  };
}

/** 지도에 칠할 영수증의 파일이 이 저장소에 있는 파일이 되게 — 지어낸 경로는 지도에 설 자리가 없다. */
export function receiptsOnMap(fx: Fixtures, empty: boolean) {
  const known = new Set(fx.files.map((f) => f.path));
  const got = receiptsOf(fx, empty);
  const spare = fx.files.filter((f) => f.path.startsWith("extension/src/")).map((f) => f.path);
  return { ...got, rows: got.rows.map((r) => (r.files.every((p) => !known.has(p)) ? { ...r, files: spare.slice(0, 15) } : r)) };
}
