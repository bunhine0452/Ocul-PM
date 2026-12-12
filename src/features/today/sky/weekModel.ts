/**
 * 오늘 화면의 지난 7일 칸 — 날마다 「확인된 일지 / 확인이 필요한 일지」 (12-06, React 없이).
 *
 * 확인이 필요한 일지는 결함 · 기능 · 리팩토링이고, 확인된 것은 명령 증거가 있거나 사람이 읽음으로 표시한 것이다
 * (`evidenceStateOf` — 일지 화면 · 오늘 화면과 한 정의). 지난 날의 날씨는 이 수에서만 나온다: 빠진 것이 있으면 구름,
 * 없으면 맑음. 그날 확인 명령이 실패했는지는 남아 있지 않아 지난 날에는 비가 없다. 오늘 칸은 하늘과 같은 판정을 받는다.
 */

import { evidenceStateOf } from "@/features/oculpm/evidenceState";
import type { JournalEntrySummary } from "@/lib/bindings";
import type { SkyWeather } from "./skyModel";

/**
 * 날 칸의 표시 (12-13 시안 2판) — 날씨 그림 대신 영수증의 표시: 다 확인됨 ✓(회색) · 빠진 것이 있음(호박 점) ·
 * 오늘 확인 명령이 실패했거나 항목이 막힘 ✗(빨강) · 일지 없는 날 –. 색은 예외에만(영수증 규칙 1).
 */
export type WeekMark = "ok" | "part" | "fail" | "none";

export interface WeekDay {
  workday: string;
  /** 그날의 일지 수 — 0 이면 일하지 않은 날이다. */
  entries: number;
  judged: number;
  confirmed: number;
  /** 일지가 없는 날은 날씨도 없다. */
  weather: SkyWeather | null;
  mark: WeekMark;
  today: boolean;
}

type Bucket = { workday: string; entries: readonly Pick<JournalEntrySummary, "type" | "evidence" | "verified_by_user" | "verified_stale">[] };

export function weekDays(workdays: readonly string[], buckets: readonly Bucket[], today: string, todayWeather: SkyWeather): WeekDay[] {
  const byDay = new Map(buckets.map((b) => [b.workday, b.entries]));
  return workdays.map((workday) => {
    const entries = byDay.get(workday) ?? [];
    let judged = 0;
    let confirmed = 0;
    for (const e of entries) {
      const state = evidenceStateOf(e);
      if (state === "none") continue;
      judged += 1;
      if (state !== "missing") confirmed += 1;
    }
    const isToday = workday === today;
    const weather: SkyWeather | null = isToday ? todayWeather : entries.length === 0 ? null : confirmed < judged ? "cloud" : "clear";
    const mark: WeekMark = isToday && todayWeather === "rain" ? "fail" : entries.length === 0 ? "none" : confirmed < judged ? "part" : "ok";
    return { workday, entries: entries.length, judged, confirmed, weather, mark, today: isToday };
  });
}

/** 계획 선의 역 — 항목이 많으면 `max` 칸으로 줄인다(비율은 지킨다). 시작한 계획은 0 칸이 되지 않고, 덜 끝난 계획은 다 찬 칸이 되지 않는다. */
export function planStops(done: number, total: number, max = 24): { done: number; total: number } {
  if (total <= max) return { done: Math.min(done, total), total };
  if (done <= 0) return { done: 0, total: max };
  if (done >= total) return { done: max, total: max };
  return { done: Math.max(1, Math.min(Math.round((done / total) * max), max - 1)), total: max };
}
