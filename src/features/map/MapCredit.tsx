/** 지도 자료의 출처 — 지도가 보이는 곳에는 늘 함께 선다(ODbL · OpenMapTiles 의 조건). 링크는 `externalLinks` 가 브라우저로 연다. */
import type { ReactNode } from "react";

export function MapCredit({ children }: { children?: ReactNode }) {
  return (
    <p className="map-credit">
      {children ? <span>{children}</span> : null}
      <a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a>{" "}
      <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
    </p>
  );
}
