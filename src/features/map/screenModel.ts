/** 지도 화면의 셈 — 판의 폭과 자리, 칠할 파일, 볼 것이 가리키는 파일. 순수 함수다. */
import type { ConversationReceipt } from "@/lib/bindings";
import { RED_KINDS, type TodayException } from "@/features/today/todayModel";
import type { PinTone } from "./Pin";
import type { Tone } from "./paint";
import type { Inset } from "./view";

export type MapPane = "today" | "journal" | "diff";
export const MAP_PANES: readonly MapPane[] = ["today", "journal", "diff"];
export const isMapPane = (view: string): view is MapPane => (MAP_PANES as readonly string[]).includes(view);

export interface SheetPlan {
  /** 판의 폭(px). 덮거나 쌓였으면 화면 폭 전부다. */
  width: number;
  /** 쌓였을 때 판이 시작하는 높이. */
  top: number;
  /** 지도를 다 덮는다 — 지도가 설 자리가 없다. */
  cover: boolean;
  /** 지도가 위, 판이 아래. */
  stack: boolean;
  /** 시점을 맞출 자리 — 판과 구석의 단추를 비킨다. */
  inset: Inset;
  /** 지도가 실제로 보이는 자리. */
  open: Inset;
}

/** 창 가장자리와 판 사이. */
const GAP = 12;
const HOME_W = 400;
/** 한 칸이다 — 목록이거나, 고른 일지의 상세거나. */
const VISIT_W = 520;
const CHANGES_W = 860;
/** 판 옆에 이만큼은 남아야 지도다. */
const MAP_LEAST = 300;

export function sheetPlan(pane: MapPane, w: number, h: number): SheetPlan {
  const edge = { left: GAP, right: GAP, top: GAP, bottom: 48 };
  const all = { left: 0, right: 0, top: 0, bottom: 0 };
  const cover: SheetPlan = { width: w, top: 0, cover: true, stack: false, inset: edge, open: all };
  if (w === 0) return { ...cover, cover: false };
  const beside = (width: number): SheetPlan => ({
    width,
    top: 0,
    cover: false,
    stack: false,
    inset: { ...edge, left: width + GAP * 2 },
    open: { ...all, left: width + GAP },
  });
  if (pane === "today") {
    if (w >= HOME_W + MAP_LEAST) return beside(HOME_W);
    const top = Math.round(h * 0.36);
    return { width: w, top, cover: false, stack: true, inset: { ...edge, bottom: h - top + GAP }, open: { ...all, bottom: h - top } };
  }
  const room = w - MAP_LEAST - GAP * 2;
  if (pane === "journal") return room >= VISIT_W ? beside(VISIT_W) : cover;
  return room >= CHANGES_W ? beside(room) : cover;
}

/** 볼 것이 가리키는 파일들 — 파일을 모르는 볼 것(질문 · 기다림 …)은 지도에 서지 않는다. */
export function exceptionPaths(ex: TodayException): readonly string[] {
  switch (ex.kind) {
    case "redEnd":
      return ex.end.receipt.files;
    case "weakened":
      return ex.files.map((f) => f.path);
    case "stale":
    case "unrecorded":
      return ex.files;
    default:
      return [];
  }
}

export function exceptionPin(ex: TodayException): PinTone {
  if (RED_KINDS.has(ex.kind)) return "bad";
  return ex.kind === "plugin" || ex.kind === "rules" || ex.kind === "lag" ? "plain" : "ask";
}

/** 오늘 손댄 파일의 색 — 실패한 채 끝난 대화가 가장 세고, 어느 대화에도 없는 것이 그다음이다. */
export function tonesOf(input: {
  day: ReadonlyMap<string, readonly string[]>;
  receipts: readonly ConversationReceipt[];
  workday: string | null;
  unrecorded: readonly string[];
  exceptions: readonly TodayException[];
}): Map<string, Tone> {
  const out = new Map<string, Tone>();
  const mark = (paths: readonly string[], tone: Tone) => paths.forEach((p) => out.set(p, tone));
  for (const files of input.day.values()) mark(files, "done");
  for (const r of input.receipts) if (r.workday === input.workday) mark(r.files, "done");
  mark(input.unrecorded, "loose");
  for (const ex of input.exceptions) if (ex.kind === "redEnd") mark(ex.end.receipt.files, "bad");
  return out;
}
