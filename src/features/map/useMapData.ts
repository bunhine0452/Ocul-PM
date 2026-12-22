/**
 * 지도의 재료 — 파일(`project_map`) · 동네(`map_region`) · 그날의 일지마다의 파일(`map_day`).
 *
 * 다른 화면에 갔다 와도 앞 값으로 바로 서게 프로젝트별로 들고 있는다. 다시 읽는 때는 영수증과 같다(일지가 바뀌거나
 * 세션이 끝나거나 창으로 돌아올 때): 파일이 바뀔 때마다 읽으면 에이전트가 일하는 내내 지도가 다시 앉는다.
 */
import { useCallback, useEffect, useState } from "react";

import { toAppError } from "@/api/invoke";
import { mapApi } from "@/api/map";
import type { AppError, ProjectMap, Region } from "@/lib/bindings";
import { useReceiptEvents } from "@/features/oculpm/useOculpmLive";
import { groundOf, type Ground } from "./geo";
import { layOut, type Layout } from "./layout";

interface Held {
  map: ProjectMap | null;
  region: Region | null;
}

const held = new Map<number, Held>();
const grounds = new WeakMap<Region, Ground>();
const layouts = new WeakMap<ProjectMap, { ground: Ground; layout: Layout }>();

function keep(projectId: number, next: Partial<Held>): Held {
  const now = { map: null, region: null, ...held.get(projectId), ...next };
  held.set(projectId, now);
  return now;
}

/** 파일 목록이 그대로면 앞 것을 둔다 — 같은 파일에 지도를 다시 앉히지 않는다. */
function sameMap(a: ProjectMap | null | undefined, b: ProjectMap): boolean {
  return (
    a != null &&
    a.files.length === b.files.length &&
    a.files.every((f, i) => f.path === b.files[i].path && f.bytes === b.files[i].bytes && f.changes === b.files[i].changes)
  );
}

export function groundFor(region: Region): Ground {
  let ground = grounds.get(region);
  if (!ground) grounds.set(region, (ground = groundOf(region)));
  return ground;
}

export function layoutFor(map: ProjectMap, ground: Ground): Layout {
  const known = layouts.get(map);
  if (known?.ground === ground) return known.layout;
  const layout = layOut(map.files, ground.buildings);
  layouts.set(map, { ground, layout });
  return layout;
}

export function useMapData(projectId: number) {
  const [state, setState] = useState<Held>(() => held.get(projectId) ?? { map: null, region: null });
  // 둘을 따로 든다 — 파일을 읽었다고 「동네를 못 읽었다」 가 지워지면 까닭 없이 빈 지도가 남는다.
  const [filesError, setFilesError] = useState<AppError | null>(null);
  const [regionError, setRegionError] = useState<AppError | null>(null);
  const [tick, setTick] = useState(0);
  const again = useCallback(() => setTick((n) => n + 1), []);
  useReceiptEvents(projectId, true, again);

  // 동네는 한 번 읽으면 그대로다 — 아직 못 읽었을 때만 다시 묻는다.
  const placed = state.region != null;
  useEffect(() => {
    if (placed) return;
    let alive = true;
    void Promise.resolve()
      .then(() => mapApi.region(projectId))
      .then((region) => {
        if (!alive || !region) return;
        setRegionError(null);
        setState(keep(projectId, { region }));
      })
      .catch((e: unknown) => alive && setRegionError(toAppError(e)));
    return () => {
      alive = false;
    };
  }, [projectId, tick, placed]);

  useEffect(() => {
    let alive = true;
    void Promise.resolve()
      .then(() => mapApi.read(projectId))
      .then((map) => {
        if (!alive || !map) return;
        setFilesError(null);
        if (!sameMap(held.get(projectId)?.map, map)) setState(keep(projectId, { map }));
      })
      .catch((e: unknown) => alive && !held.get(projectId)?.map && setFilesError(toAppError(e)));
    return () => {
      alive = false;
    };
  }, [projectId, tick]);

  const moveTo = useCallback((region: Region) => setState(keep(projectId, { region })), [projectId]);
  return { ...state, error: regionError ?? filesError, retry: again, moveTo };
}

const NO_FILES: ReadonlyMap<string, readonly string[]> = new Map();

/** 그날의 일지 경로 → 그 일지가 적은 파일들. */
export function useDayFiles(projectId: number, workday: string | null, enabled: boolean): ReadonlyMap<string, readonly string[]> {
  const [found, setFound] = useState<{ key: string; files: ReadonlyMap<string, readonly string[]> } | null>(null);
  const [tick, setTick] = useState(0);
  const again = useCallback(() => setTick((n) => n + 1), []);
  useReceiptEvents(projectId, enabled, again);
  const key = `${projectId}:${workday}`;

  useEffect(() => {
    if (!enabled || !workday) return;
    let alive = true;
    void Promise.resolve()
      .then(() => mapApi.day(projectId, workday))
      .then((rows) => alive && Array.isArray(rows) && setFound({ key: `${projectId}:${workday}`, files: new Map(rows.map((r) => [r.entry, r.files])) }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [projectId, workday, enabled, tick]);
  return found?.key === key ? found.files : NO_FILES;
}
