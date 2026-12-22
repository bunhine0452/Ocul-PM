/**
 * 「지도에서 여기를 봐요」 — 판(오늘 · 작업 일지 · 변경)이 고른 것의 파일들을 지도에 알린다. 창 하나가 프로젝트
 * 하나라 모듈 값 하나면 된다. 판이 내려가면 제 것만 거둔다.
 */
import { useEffect } from "react";

import { createStore } from "@/lib/createStore";

export interface MapFocus {
  /** 무엇을 고른 것인가 — 같은 열쇠면 지도가 다시 움직이지 않는다. */
  key: string;
  paths: readonly string[];
  /** 파일 대신 일지 · 영수증의 경로 — 지도가 그 파일들을 찾는다. */
  entry?: string;
  /** 그중 지금 보는 파일 하나. */
  picked?: string | null;
  /** 대화가 지나간 길을 점선으로 잇는다. */
  route?: boolean;
  /** 화면 밖이면 그리로 옮긴다 — 가리키기만 한 것(hover)으로는 옮기지 않는다. */
  fly?: boolean;
}

export const mapFocus = createStore<MapFocus | null>(null);

/** 서 있는 동안 지도에 알린다. `null` 이면 아무것도 고르지 않은 것이다. */
export function useMapFocus(focus: MapFocus | null): void {
  const { key, entry, picked, route, fly } = focus ?? {};
  const paths = focus?.paths.join("\n");
  useEffect(() => {
    if (key == null || paths == null) return;
    mapFocus.set({ key, paths: paths ? paths.split("\n") : [], entry, picked, route, fly });
    return () => {
      if (mapFocus.get()?.key === key) mapFocus.set(null);
    };
  }, [key, entry, paths, picked, route, fly]);
}
