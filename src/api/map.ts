/** 프로젝트 지도 (12-22) — 파일과 다녀간 작업, 그리고 지도가 되는 실제 동네 (`src-tauri/src/commands/map.rs`). */
import { call } from "@/api/invoke";
import { commands } from "@/lib/bindings";
import type { EntryFiles, FileStory, PlaceHit, ProjectMap, Region } from "@/lib/bindings";

export const mapApi = {
  read: (projectId: number): Promise<ProjectMap> =>
    call<ProjectMap>("project_map", commands.projectMap(projectId)),
  day: (projectId: number, workday: string): Promise<EntryFiles[]> =>
    call<EntryFiles[]>("map_day", commands.mapDay(projectId, workday)),
  file: (projectId: number, path: string): Promise<FileStory> =>
    call<FileStory>("map_file", commands.mapFile(projectId, path)),
  /** 이 프로젝트가 서 있는 동네(없으면 앱에 든 동네) — 네트워크를 만지지 않는다. */
  region: (projectId: number | null): Promise<Region> =>
    call<Region>("map_region", commands.mapRegion(projectId)),
  /** 아래 둘만 바깥에 닿는다 — 사용자가 누를 때만 부른다. */
  findPlace: (query: string, lang: string): Promise<PlaceHit[]> =>
    call<PlaceHit[]>("map_region_find", commands.mapRegionFind(query, lang)),
  pickPlace: (projectId: number, place: PlaceHit, seats: number): Promise<Region> =>
    call<Region>("map_region_pick", commands.mapRegionPick(projectId, place, seats)),
};
