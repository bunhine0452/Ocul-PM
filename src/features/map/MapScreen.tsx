/**
 * 지도 화면 (계획 `project-map-20261222`) — 고른 실제 동네 위에 이 프로젝트가 산다. 폴더는 구역, 파일은 건물 한 채다.
 *
 * 왼쪽에 떠 있는 판 한 장이 오늘 · 지난 작업 · 바뀐 곳을 번갈아 든다. 판에서 무엇을 고르면 지도가 그 파일들로 가고
 * (`mapFocus`), 지도에서 핀이나 건물을 누르면 판이나 카드가 열린다. 판이 넓어 지도가 설 자리가 없으면 판만 선다.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { ErrorCard } from "@/components/ErrorCard";
import { RadioSeg } from "@/components/RadioSeg";
import { KeyBarSlotContext } from "@/components/toolbarSlot";
import { useOptionalWorkspace } from "@/contexts/WorkspaceContext";
import type { NavBadges } from "@/features/shell/useNavBadges";
import { TodayWeather } from "@/features/today/TodayWeather";
import { requestTodayRow } from "@/features/today/rowRequest";
import { PILL, type ChipKind } from "@/features/today/todayRowText";
import { splitExceptions } from "@/features/today/todayModel";
import { useTodayExceptions } from "@/features/today/useTodayExceptions";
import { receiptPath } from "@/features/oculpm/receiptModel";
import { useT } from "@/i18n";
import { tError } from "@/i18n/errors";
import { createStore } from "@/lib/createStore";
import { FileCard } from "./FileCard";
import { seatsFor } from "./layout";
import { MapCanvas, type MapPin } from "./MapCanvas";
import { MapCredit } from "./MapCredit";
import { mapFocus, type MapFocus } from "./mapFocus";
import { PlacePicker } from "./PlacePicker";
import { exceptionPaths, exceptionPin, sheetPlan, tonesOf, type MapPane } from "./screenModel";
import { groundFor, layoutFor, useDayFiles, useMapData } from "./useMapData";
import "./map.css";

/** 「오늘 바뀐 곳」 과 「자주 고치는 곳」 — 앱이 켜 있는 동안 기억한다. */
const heatOn = createStore(false);

const NO_FILES: readonly string[] = [];

interface MapScreenProps {
  projectId: number;
  projectRoot: string | null;
  workday: string | null;
  oculpmReady: boolean;
  pane: MapPane;
  badges?: NavBadges;
  onPane: (pane: MapPane) => void;
  onOpenEntry: (relativePath: string) => void;
  children: ReactNode;
}

export function MapScreen({ projectId, projectRoot, workday, oculpmReady, pane, badges, onPane, onOpenEntry, children }: MapScreenProps) {
  const { t } = useT();
  const ws = useOptionalWorkspace();
  const { map, region, error, retry, moveTo } = useMapData(projectId);
  const { data, exceptions } = useTodayExceptions(projectId, workday, oculpmReady);
  const day = useDayFiles(projectId, workday, oculpmReady);
  const asked = mapFocus.useValue();
  const heat = heatOn.useValue();
  const [selected, setSelected] = useState<string | null>(null);
  const [foot, setFoot] = useState<HTMLDivElement | null>(null);

  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      setSize((prev) => (prev.w === r.width && prev.h === r.height ? prev : { w: r.width, h: r.height }));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const plan = useMemo(() => sheetPlan(pane, size.w, size.h), [pane, size]);

  // 화면을 바꾸면 카드를 접는다 — 판이 넓어지면 카드가 지도와 함께 덮인다.
  useEffect(() => setSelected(null), [pane, projectId]);

  const ground = region ? groundFor(region) : null;
  const layout = map && ground ? layoutFor(map, ground) : null;
  const seats = useMemo(() => (map ? seatsFor(map.files) : 0), [map]);
  const tones = useMemo(
    () => tonesOf({ day, receipts: data.receipts, workday, unrecorded: data.unrecorded ?? NO_FILES, exceptions: exceptions ?? [] }),
    [day, data.receipts, data.unrecorded, workday, exceptions],
  );

  // 일지 · 영수증의 경로로 가리킨 것은 여기서 파일로 푼다.
  const focus = useMemo<MapFocus | null>(() => {
    if (!asked?.entry) return asked;
    const paths = day.get(asked.entry) ?? data.receipts.find((r) => receiptPath(r.conversation) === asked.entry)?.files ?? NO_FILES;
    return { ...asked, paths };
  }, [asked, day, data.receipts]);

  const showRow = useCallback(
    (key: string) => {
      requestTodayRow(key);
      onPane("today");
    },
    [onPane],
  );
  const pins = useMemo<MapPin[]>(() => {
    if (!exceptions) return [];
    return splitExceptions(exceptions).first.flatMap((ex) => {
      const paths = exceptionPaths(ex);
      if (paths.length === 0) return [];
      return [{ id: ex.key, tone: exceptionPin(ex), label: t(PILL[ex.kind as ChipKind].key), paths, onPick: () => showRow(ex.key) }];
    });
  }, [exceptions, showRow, t]);

  const openDiffAt = (path: string) => {
    ws?.setState((prev) => ({ ...prev, diffActivePath: path }));
    onPane("diff");
  };

  // 고른 파일 하나 — 멀리서도 어디인지 보이게 이름표를 단 핀으로 선다.
  const picked = selected ?? focus?.picked ?? null;
  const allPins = useMemo<MapPin[]>(
    () =>
      picked
        ? [{ id: "picked", tone: "done", label: picked.slice(picked.lastIndexOf("/") + 1), paths: [picked], onPick: () => setSelected(picked) }, ...pins]
        : pins,
    [picked, pins],
  );

  const file = selected ? map?.files.find((f) => f.path === selected) : undefined;
  const notes = map && layout ? map.total - map.files.length + layout.homeless : 0;
  const tabs: { id: MapPane; label: string }[] = [
    { id: "today", label: t("nav.today") },
    { id: "journal", label: t("nav.journal") },
    { id: "diff", label: t("nav.diff") },
  ];

  return (
    <div
      ref={host}
      className="map-screen"
      data-pane={pane}
      data-cover={plan.cover ? "" : undefined}
      data-stack={plan.stack ? "" : undefined}
      style={{ "--sheet-w": `${plan.width}px`, "--sheet-top": `${plan.top}px` } as React.CSSProperties}
    >
      {plan.cover ? null : (
        <div className="map-view">
          {ground && layout ? (
            <MapCanvas
              projectId={projectId}
              ground={ground}
              layout={layout}
              tones={tones}
              focus={focus}
              selected={selected}
              heat={heat}
              pins={allPins}
              inset={plan.inset}
              open={plan.open}
              onPick={setSelected}
            />
          ) : null}
          {error && !layout ? (
            <div className="map-fail">
              <ErrorCard title={t("map.failed")} error={tError(error)} onRetry={retry} />
            </div>
          ) : null}
          {map && map.total === 0 ? (
            <div className="map-fail">
              <p className="map-note">{t("map.empty")}</p>
            </div>
          ) : null}
          <div className="map-corner">
            <RadioSeg
              label={t("map.show")}
              value={heat ? "heat" : "today"}
              options={[
                { id: "today", label: t("map.show.today") },
                { id: "heat", label: t("map.show.heat") },
              ]}
              onChange={(next) => heatOn.set(next === "heat")}
            />
            {region ? <PlacePicker projectId={projectId} region={region} seats={seats} onPicked={moveTo} /> : null}
            <MapCredit>{notes > 0 && map ? t("map.partial", { shown: map.total - notes, total: map.total }) : null}</MapCredit>
          </div>
          <div className="map-sky">
            <TodayWeather />
          </div>
          {selected ? (
            <FileCard
              projectId={projectId}
              projectRoot={projectRoot}
              path={selected}
              size={file ?? null}
              changed={tones.has(selected)}
              onOpenEntry={onOpenEntry}
              onOpenDiff={openDiffAt}
              onClose={() => setSelected(null)}
            />
          ) : null}
        </div>
      )}
      <div className="map-sheet paper">
        <nav className="map-tabs" aria-label={t("map.tabs")}>
          {tabs.map((tab) => {
            const badge = tab.id === "journal" ? undefined : badges?.[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                className="map-tab"
                data-pane={tab.id}
                aria-current={tab.id === pane ? "page" : undefined}
                onClick={() => onPane(tab.id)}
              >
                {tab.label}
                {badge && badge.n > 0 ? (
                  <>
                    <span className="nav-badge" data-tone={badge.tone ?? "warn"} title={badge.title} aria-hidden="true">
                      {badge.n}
                    </span>
                    <span className="sr-only">{badge.title ?? t("nav.toCheck", { n: badge.n })}</span>
                  </>
                ) : null}
              </button>
            );
          })}
        </nav>
        <KeyBarSlotContext.Provider value={foot}>
          <div className="map-pane">{children}</div>
        </KeyBarSlotContext.Provider>
        <div ref={setFoot} className="map-foot" />
      </div>
    </div>
  );
}
