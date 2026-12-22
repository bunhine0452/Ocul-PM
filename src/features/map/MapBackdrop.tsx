/**
 * 시작 창의 바탕 — 마지막으로 일한 프로젝트의 동네를 한 번 그려 둔다. 움직이지도 눌리지도 않는다.
 * 목록이 먼저 서고 지도는 나중에 얹힌다(늦게 싣는 청크). 못 읽으면 땅 색만 남는다.
 */
import { useEffect, useRef, useState } from "react";

import { mapApi } from "@/api/map";
import { useT } from "@/i18n";
import type { Region } from "@/lib/bindings";
import { groundOf } from "./geo";
import { buildScene, paint, readPalette } from "./paint";
import { MapCredit } from "./MapCredit";
import { leastZoom } from "./view";
import "./map.css";

const NOWHERE = { left: 0, right: 0, top: 0, bottom: 0 };
/** 창 폭에 담을 거리(미터) — 집과 골목이 함께 읽힌다. */
const ACROSS = 1500;

export default function MapBackdrop({ projectId }: { projectId: number | null }) {
  const { t } = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [region, setRegion] = useState<Region | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.resolve()
      .then(() => mapApi.region(projectId))
      .then((r) => alive && setRegion(r))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [projectId]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !region || typeof Path2D !== "function") return;
    const ground = groundOf(region);
    const scene = buildScene(ground, null);
    const draw = () => {
      const { width: w, height: h } = el.getBoundingClientRect();
      const ctx = el.getContext("2d");
      if (!ctx || w === 0 || h === 0) return;
      const dpr = window.devicePixelRatio || 1;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      const size = { w, h };
      const k = Math.max(w / ACROSS, leastZoom(size, NOWHERE, ground.reach));
      const marks = { tones: new Map(), focus: null, route: [], ring: null, heat: false };
      paint(ctx, { scene, ground, marks, cam: { x: 0, y: 0, k }, size, dpr, palette: readPalette(el), labels: [], font: "" });
    };
    draw();
    const mo = new MutationObserver(draw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(draw);
    ro?.observe(el);
    return () => {
      mo.disconnect();
      ro?.disconnect();
    };
  }, [region]);

  return (
    <div className="map-backdrop">
      <canvas ref={canvas} aria-hidden="true" />
      {region ? <MapCredit>{region.chosen ? region.place : t("map.place.builtIn")}</MapCredit> : null}
    </div>
  );
}
