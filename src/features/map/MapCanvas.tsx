/**
 * 지도 한 장 — 끌기 · 휠과 두 손가락 · 두 번 누르기 · 화살표로 다니고, 건물을 누르면 그 파일이 열린다.
 *
 * 바탕은 캔버스(`paint.ts`), 핀은 진짜 단추다. 시점은 React 상태가 아니라 ref 다 — 끄는 동안 프레임마다 화면 전체를
 * 다시 그리지 않게. 프로젝트마다 마지막 시점을 앱이 켜 있는 동안 기억한다.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { Maximize2, Minus, Plus } from "@/components/Icons";
import { useT } from "@/i18n";
import type { MapFile } from "@/lib/bindings";
import { inside, type Ground, type Pt } from "./geo";
import { spotOf, type Layout } from "./layout";
import { placeLabels, routeOf, type Label } from "./labels";
import type { MapFocus } from "./mapFocus";
import { buildScene, fontOf, paint, pinBox, readPalette, type Palette, type Scene, type Tone } from "./paint";
import { Pin, type PinTone } from "./Pin";
import { between, boxOf, centerOn, fit, hold, leastZoom, sees, toScreen, toWorld, zoomAt, type Camera, type Inset, type Size } from "./view";

export interface MapPin {
  id: string;
  tone: PinTone;
  label: string;
  /** 이 볼 것이 가리키는 파일들. */
  paths: readonly string[];
  onPick: () => void;
}

interface MapCanvasProps {
  projectId: number;
  ground: Ground;
  layout: Layout;
  /** 칠할 파일 — 경로 → 뜻. */
  tones: ReadonlyMap<string, Tone>;
  focus: MapFocus | null;
  /** 파일 판에 열린 파일. */
  selected: string | null;
  heat: boolean;
  pins: readonly MapPin[];
  /** 시점을 맞출 자리와, 지도가 실제로 보이는 자리. */
  inset: Inset;
  open: Inset;
  onPick: (path: string | null) => void;
}

/** 프로젝트마다의 마지막 시점 — 사람이 움직인 것만 되살린다. */
const remembered = new Map<number, { cam: Camera; place: string }>();
const FLY_MS = 420;
/** 집의 한가운데에서 이만큼 안쪽이면 그 집을 누른 것이다. */
const NEAR_PX = 9;
/** 처음에는 이보다 가까이 보지 않는다 — 파일이 몇 개뿐이어도 동네가 보이게. */
const HOME_K = 1.4;
/** 이만큼 움직여야 끈 것이다. */
const DRAG_PX = 4;

const calm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const canDraw = () => typeof Path2D === "function";

export function MapCanvas({ projectId, ground, layout, tones, focus, selected, heat, pins, inset, open, onPick }: MapCanvasProps) {
  const { t, lang } = useT();
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cam = useRef<Camera | null>(null);
  const size = useRef<Size>({ w: 0, h: 0 });
  const palette = useRef<Palette | null>(null);
  const frame = useRef(0);
  const flight = useRef(0);
  const touched = useRef(false);
  const pinEls = useRef(new Map<string, HTMLButtonElement>());
  const [tip, setTip] = useState<{ x: number; y: number; file: MapFile } | null>(null);
  const hover = useRef<number | null>(null);

  const homes = ground.buildings;
  const box = layout.box;
  const scene = useMemo<Scene | null>(() => (canDraw() ? buildScene(ground, layout) : null), [ground, layout]);
  const seatTones = useMemo(() => {
    const out = new Map<number, Tone>();
    for (const [path, tone] of tones) {
      const seat = layout.seat.get(path);
      if (seat != null) out.set(seat, tone);
    }
    return out;
  }, [tones, layout]);
  const spots = useMemo(() => {
    const seen = new Map<string, Pt>();
    for (const p of focus?.paths ?? []) {
      const at = spotOf(p, layout, homes);
      if (at) seen.set(`${at.x},${at.y}`, at);
    }
    return [...seen.values()];
  }, [focus, layout, homes]);
  const focusSeats = useMemo(() => {
    if (!focus) return null;
    return new Set(focus.paths.flatMap((p) => layout.seat.get(p) ?? []));
  }, [focus, layout]);
  const route = useMemo(() => (focus?.route ? routeOf(spots) : []), [focus?.route, spots]);
  const pinSpots = useMemo(
    () =>
      pins.flatMap((pin) => {
        const at = middleSpot(pin.paths.flatMap((p) => spotOf(p, layout, homes) ?? []));
        return at ? [{ pin, at }] : [];
      }),
    [pins, layout, homes],
  );
  const picked = focus?.picked ?? selected;

  const draw = useCallback(() => {
    frame.current = 0;
    const el = canvas.current;
    const c = cam.current;
    const s = size.current;
    if (!el || !c || s.w === 0 || !scene) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    palette.current ??= readPalette(el);
    const family = getComputedStyle(el).fontFamily;
    // 핀 — 이름표가 앞 핀과 겹치면 이름표만 접는다(핀은 남는다). 구역 이름은 남은 핀과 이름표를 비켜 선다.
    ctx.font = fontOf("district", 13, family);
    const busy = pinSpots.map(({ at }) => pinBox(c, s, at));
    pinSpots.forEach(({ pin, at }, i) => {
      const node = pinEls.current.get(pin.id);
      if (!node) return;
      const p = toScreen(c, s, at);
      // 오른쪽 끝에 걸리면 이름표가 핀의 왼쪽에 선다.
      const long = 36 + ctx.measureText(pin.label).width;
      const flip = p.x + long > s.w - 8;
      node.toggleAttribute("data-flip", flip);
      node.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)${flip ? " translateX(calc(24px - 100%))" : ""}`;
      const wide = { x0: flip ? p.x - long : p.x - 14, x1: flip ? p.x + 14 : p.x + long, y0: p.y - 34, y1: p.y + 2 };
      const bare = busy.some((o, j) => j !== i && wide.x0 < o.x1 && wide.x1 > o.x0 && wide.y0 < o.y1 && wide.y1 > o.y0);
      node.toggleAttribute("data-bare", bare);
      if (!bare) busy[i] = wide;
    });
    const labels: Label[] = placeLabels({
      layout,
      homes,
      names: ground.names,
      cam: c,
      size: s,
      room: s.w - inset.left - inset.right,
      en: lang === "en",
      busy,
      measure: (text, px) => {
        ctx.font = fontOf("district", px, family);
        return ctx.measureText(text).width;
      },
    });
    paint(ctx, {
      scene,
      ground,
      cam: c,
      size: s,
      dpr: el.width / s.w,
      palette: palette.current,
      labels,
      font: family,
      marks: { tones: seatTones, focus: focusSeats, route, ring: hover.current ?? (picked ? (layout.seat.get(picked) ?? null) : null), heat },
    });
  }, [scene, ground, layout, homes, inset, lang, seatTones, focusSeats, route, picked, heat, pinSpots]);

  const drawRef = useRef(draw);
  drawRef.current = draw;
  const ask = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(() => drawRef.current());
  }, []);
  useEffect(ask, [draw, ask]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      cancelAnimationFrame(flight.current);
    },
    [],
  );

  const least = useCallback(() => leastZoom(size.current, open, ground.reach), [open, ground.reach]);

  const move = useCallback(
    (next: Camera) => {
      cam.current = hold(next, size.current, open, ground.reach);
      if (touched.current) remembered.set(projectId, { cam: cam.current, place: ground.place });
      ask();
    },
    [ask, open, projectId, ground.place, ground.reach],
  );

  const fly = useCallback(
    (to: Camera) => {
      cancelAnimationFrame(flight.current);
      const from = cam.current;
      if (!from || calm()) return move(to);
      const start = performance.now();
      const step = () => {
        const f = Math.min(1, (performance.now() - start) / FLY_MS);
        move(between(from, to, f));
        if (f < 1) flight.current = requestAnimationFrame(step);
      };
      flight.current = requestAnimationFrame(step);
    },
    [move],
  );

  const home = useCallback(() => {
    const pad = 60;
    const all = fit({ x0: box.x0 - pad, y0: box.y0 - pad, x1: box.x1 + pad, y1: box.y1 + pad }, size.current, inset, HOME_K);
    const least = leastZoom(size.current, open, ground.reach);
    if (all.k >= least) return hold(all, size.current, open, ground.reach);
    // 자리가 좁아 다 못 담는다 — 볼 것이 선 쪽을 본다.
    const see = boxOf(pinSpots.map(({ at }) => at)) ?? box;
    return hold(centerOn({ x: (see.x0 + see.x1) / 2, y: (see.y0 + see.y1) / 2 }, least, inset), size.current, open, ground.reach);
  }, [box, inset, open, ground.reach, pinSpots]);
  const homeRef = useRef(home);
  homeRef.current = home;

  // 창의 크기 — 첫 크기에서 온 동네를 맞춰 세운다.
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => {
      const { width: w, height: h } = el.getBoundingClientRect();
      const node = canvas.current;
      if (!node || w === 0 || h === 0) return;
      const dpr = window.devicePixelRatio || 1;
      size.current = { w, h };
      node.width = Math.round(w * dpr);
      node.height = Math.round(h * dpr);
      const known = remembered.get(projectId);
      if (!cam.current && known?.place === ground.place) {
        cam.current = known.cam;
        touched.current = true;
      } else if (!cam.current || !touched.current) cam.current = homeRef.current();
      drawRef.current();
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [projectId, ground.place]);

  /** 지금 가 있는 고른 것 — 놓으면 온 동네로 돌아온다. */
  const flown = useRef<string | null>(null);
  // 다른 동네로 옮겼거나 처음 앉힌 자리가 바뀌었다 — 사람이 움직이지 않았으면 다시 맞춘다.
  const placed = useRef(ground.place);
  useEffect(() => {
    if (placed.current !== ground.place) {
      placed.current = ground.place;
      touched.current = false;
    }
    if (!touched.current && flown.current == null && size.current.w > 0) fly(home());
  }, [ground.place, home, fly]);

  // 테마가 바뀌면 색을 다시 읽는다.
  useEffect(() => {
    if (typeof MutationObserver === "undefined") return;
    const mo = new MutationObserver(() => {
      palette.current = null;
      ask();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });
    void document.fonts?.ready.then(ask);
    return () => mo.disconnect();
  }, [ask]);

  // 고른 것이 화면 밖이면 그리로 — 이미 다 보이면 그대로 둔다.
  useEffect(() => {
    const aim = focus?.picked ?? "";
    const key = focus?.fly ? `${focus.key}\n${aim}` : null;
    if (!key) {
      if (flown.current != null && !touched.current) fly(homeRef.current());
      flown.current = null;
      return;
    }
    if (flown.current === key || !cam.current) return;
    const one = aim ? spotOf(aim, layout, homes) : null;
    const points = one ? [one] : spots;
    const around = boxOf(points);
    if (!around) return;
    flown.current = key;
    if (sees(cam.current, size.current, inset, points)) return;
    const pad = 110;
    fly(fit({ x0: around.x0 - pad, y0: around.y0 - pad, x1: around.x1 + pad, y1: around.y1 + pad }, size.current, inset, Math.max(1.6, cam.current.k)));
  }, [focus, spots, layout, homes, inset, fly]);

  const seatAt = (e: { clientX: number; clientY: number }): number | null => {
    const r = host.current?.getBoundingClientRect();
    if (!r || !cam.current) return null;
    const p = toWorld(cam.current, size.current, { x: e.clientX - r.left, y: e.clientY - r.top });
    // 멀리서는 집 한 채가 몇 픽셀이다 — 꼭 맞은 집이 없으면 손끝에서 가장 가까운 집으로 친다.
    let near: number | null = null;
    let best = NEAR_PX / cam.current.k;
    for (const seat of layout.tenant.keys()) {
      const b = homes[seat];
      const away = Math.hypot(b.x - p.x, b.y - p.y);
      if (away < 300 && inside(b.ring, p.x, p.y)) return seat;
      if (away < best) [near, best] = [seat, away];
    }
    return near;
  };

  const zoom = useCallback(
    (at: Pt, factor: number) => {
      if (!cam.current) return;
      touched.current = true;
      cancelAnimationFrame(flight.current);
      move(zoomAt(cam.current, size.current, at, factor, least()));
    },
    [move, least],
  );
  /** 단추와 키로 — 덮이지 않은 자리의 한가운데를 붙들고. */
  const step = (factor: number) => {
    if (!cam.current) return;
    touched.current = true;
    const s = size.current;
    const at = { x: (inset.left + s.w - inset.right) / 2, y: (inset.top + s.h - inset.bottom) / 2 };
    fly(zoomAt(cam.current, s, at, factor, least()));
  };

  // 휠과 두 손가락 — React 의 휠은 수동적이라 `preventDefault` 가 안 먹는다. WebKit 은 오므리기를 `gesture*` 로 준다.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const at = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const d = Math.max(-80, Math.min(80, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
      zoom(at(e), Math.exp(-d * (e.ctrlKey ? 0.012 : 0.0035)));
    };
    let last = 1;
    const onStart = (e: Event) => {
      e.preventDefault();
      last = 1;
    };
    const onChange = (e: Event) => {
      e.preventDefault();
      const g = e as MouseEvent & { scale: number };
      zoom(at(g), g.scale / last);
      last = g.scale;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("gesturestart", onStart);
    el.addEventListener("gesturechange", onChange);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("gesturestart", onStart);
      el.removeEventListener("gesturechange", onChange);
    };
  }, [zoom]);

  const drag = useRef<{ x: number; y: number; cam: Camera; moved: boolean } | null>(null);
  const unhover = () => {
    if (hover.current == null) return;
    hover.current = null;
    setTip(null);
    ask();
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !cam.current) return;
    cancelAnimationFrame(flight.current);
    drag.current = { x: e.clientX, y: e.clientY, cam: cam.current, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d) {
      const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
      if (!d.moved && Math.hypot(dx, dy) < DRAG_PX) return;
      if (!d.moved) {
        d.moved = true;
        touched.current = true;
        host.current?.setAttribute("data-drag", "");
        unhover();
      }
      move({ k: d.cam.k, x: d.cam.x - dx / d.cam.k, y: d.cam.y - dy / d.cam.k });
      return;
    }
    const seat = seatAt(e);
    if (seat === hover.current) return;
    if (seat == null) return unhover();
    hover.current = seat;
    const file = layout.tenant.get(seat);
    if (file && cam.current) setTip({ ...toScreen(cam.current, size.current, homes[seat]), file });
    ask();
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    host.current?.removeAttribute("data-drag");
    if (!d || d.moved) return;
    const seat = seatAt(e);
    onPick(seat == null ? null : (layout.tenant.get(seat)?.path ?? null));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !cam.current) return;
    const pan = 90 / cam.current.k;
    const by: Record<string, Pt> = { ArrowLeft: { x: -pan, y: 0 }, ArrowRight: { x: pan, y: 0 }, ArrowUp: { x: 0, y: -pan }, ArrowDown: { x: 0, y: pan } };
    if (by[e.key]) {
      touched.current = true;
      fly(hold({ k: cam.current.k, x: cam.current.x + by[e.key].x, y: cam.current.y + by[e.key].y }, size.current, open, ground.reach));
    } else if (e.key === "+" || e.key === "=") step(1.6);
    else if (e.key === "-") step(1 / 1.6);
    else if (e.key === "0") fly(home());
    else return;
    e.preventDefault();
  };

  return (
    <>
      <div
        ref={host}
        className="map-ground"
        role="application"
        aria-label={t("map.aria", { place: ground.place })}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (drag.current = null)}
        onPointerLeave={unhover}
        onDoubleClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          if (cam.current) fly(zoomAt(cam.current, size.current, { x: e.clientX - r.left, y: e.clientY - r.top }, 2, least()));
        }}
        onKeyDown={onKeyDown}
      >
        <canvas ref={canvas} aria-hidden="true" />
        {tip ? (
          <div className="map-tip" style={{ transform: `translate(${Math.round(tip.x)}px, ${Math.round(tip.y)}px)` }}>
            <b>{tip.file.path.slice(tip.file.path.lastIndexOf("/") + 1)}</b>
            <span>{tip.file.path.includes("/") ? tip.file.path.slice(0, tip.file.path.lastIndexOf("/")) : t("map.rootFolder")}</span>
            {heat ? <span>{tip.file.changes > 0 ? t("map.file.changes", { n: tip.file.changes }) : t("map.file.still")}</span> : null}
          </div>
        ) : null}
      </div>
      {pinSpots.map(({ pin }) => (
        <button
          key={pin.id}
          ref={(el) => {
            if (el) pinEls.current.set(pin.id, el);
            else pinEls.current.delete(pin.id);
          }}
          type="button"
          className="map-pin"
          data-tone={pin.tone}
          onClick={pin.onPick}
        >
          <Pin tone={pin.tone} />
          <span className="map-pin-l">{pin.label}</span>
        </button>
      ))}
      <div className="map-zoom" role="group" aria-label={t("map.zoom")}>
        <button type="button" className="iconbtn" aria-label={t("map.zoomIn")} title={`${t("map.zoomIn")} (+)`} onClick={() => step(1.6)}>
          <Plus size={15} aria-hidden="true" />
        </button>
        <button type="button" className="iconbtn" aria-label={t("map.zoomOut")} title={`${t("map.zoomOut")} (−)`} onClick={() => step(1 / 1.6)}>
          <Minus size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="iconbtn"
          aria-label={t("map.fit")}
          title={`${t("map.fit")} (0)`}
          onClick={() => {
            touched.current = false;
            fly(home());
          }}
        >
          <Maximize2 size={13} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

/** 여러 파일을 가리키는 핀의 자리 — 한가운데가 아니라 한가운데에서 가장 가까운 건물. 빈 강 위에 서지 않게. */
export function middleSpot(points: readonly Pt[]): Pt | null {
  if (points.length === 0) return null;
  const c = { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length };
  return points.reduce((best, p) => ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 < (best.x - c.x) ** 2 + (best.y - c.y) ** 2 ? p : best));
}
