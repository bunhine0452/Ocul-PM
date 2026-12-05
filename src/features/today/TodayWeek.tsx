/**
 * 지난 7일 — 머리의 수 옆에 서는 날짜 칸 일곱 (12-06). 날마다 요일 · 날씨 그림 · 「확인된 / 확인이 필요한」 일지 수.
 * 누르면 일지 화면으로 간다. 값은 일지가 새로 오면 다시 읽고, 못 읽으면 칸을 세우지 않는다(없어도 되는 칸이다).
 */

import { useEffect, useMemo, useState } from "react";

import { oculpmApi } from "@/api/oculpm";
import { Cloud, CloudRain, Sun } from "@/components/Icons";
import { useT } from "@/i18n";
import type { WorkdayBucket } from "@/lib/bindings";
import { recentWorkdays } from "@/lib/workday";
import type { SkyWeather } from "./sky/skyModel";
import { weekDays } from "./sky/weekModel";

const ICON = { rain: CloudRain, cloud: Cloud, clear: Sun } as const;
function dateOf(workday: string): Date {
  return new Date(Number(workday.slice(0, 4)), Number(workday.slice(4, 6)) - 1, Number(workday.slice(6, 8)));
}

export function TodayWeek({
  projectId,
  workday,
  weather,
  entryCount,
  onOpenJournal,
}: {
  projectId: number;
  workday: string;
  weather: SkyWeather;
  /** 오늘 일지 수 — 바뀌면 다시 읽는다. */
  entryCount: number;
  onOpenJournal: () => void;
}) {
  const { t, lang } = useT();
  const weekday = useMemo(() => new Intl.DateTimeFormat(lang, { weekday: "short" }), [lang]);
  const days = useMemo(() => recentWorkdays(workday, 7), [workday]);
  const [buckets, setBuckets] = useState<WorkdayBucket[] | null>(null);

  useEffect(() => {
    let live = true;
    oculpmApi
      .workdayBrief(projectId, days, null)
      .then((brief) => live && setBuckets(brief.days))
      .catch(() => live && setBuckets(null));
    return () => {
      live = false;
    };
  }, [projectId, days, entryCount]);

  if (!buckets) return null;
  const week = weekDays(days, buckets, workday, weather);
  return (
    <ul className="tdy-week" aria-label={t("today.week.title")}>
      {week.map((d) => {
        const Icon = d.weather ? ICON[d.weather] : null;
        const day = d.today ? t("today.week.today") : weekday.format(dateOf(d.workday));
        const label =
          d.entries === 0
            ? t("today.week.none", { day })
            : t("today.week.day", { day, weather: d.weather ? t(`today.sky.${d.weather}`) : "", ok: d.confirmed, all: d.judged });
        return (
          <li key={d.workday}>
            <button type="button" className="tdy-week-day" aria-current={d.today ? "date" : undefined} title={label} aria-label={label} onClick={onOpenJournal}>
              <span>{day}</span>
              {Icon ? <Icon size={15} aria-hidden="true" /> : <span className="tdy-week-off" aria-hidden="true" />}
              <span className="tdy-week-n mono">{d.entries === 0 ? "" : `${d.confirmed}/${d.judged}`}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
