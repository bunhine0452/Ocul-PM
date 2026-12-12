/**
 * 지난 7일 — 머리 오른쪽, 하늘 위에 바로 서는 날짜 칸 일곱 (12-06 → 12-13 시안 2판: 상자와 날씨 그림을 걷었다).
 * 머리 글 「지난 7일 · 확인된 일지」 아래 날마다 요일 · 표시(✓ · 호박 점 · ✗ · –) · 「확인된 / 확인이 필요한」 일지 수
 * (같은 폭 숫자). 일지 없는 날은 – 와 0. 오늘 칸만 옅은 종이 한 겹이고, 그 칸의 이름에 날짜가 든다(날짜 줄을 걷었다).
 * 누르면 일지 화면으로 간다. 값은 일지가 새로 오면 다시 읽고, 못 읽으면 칸을 세우지 않는다(없어도 되는 칸이다).
 */

import { useEffect, useMemo, useState } from "react";

import { Check, X } from "@/components/Icons";
import { oculpmApi } from "@/api/oculpm";
import { useT } from "@/i18n";
import type { WorkdayBucket } from "@/lib/bindings";
import { recentWorkdays } from "@/lib/workday";
import type { SkyWeather } from "./sky/skyModel";
import { weekDays, type WeekMark } from "./sky/weekModel";

function dateOf(workday: string): Date {
  return new Date(Number(workday.slice(0, 4)), Number(workday.slice(4, 6)) - 1, Number(workday.slice(6, 8)));
}

function Mark({ mark }: { mark: WeekMark }) {
  if (mark === "ok") return <Check size={15} aria-hidden="true" />;
  if (mark === "fail") return <X size={15} aria-hidden="true" />;
  if (mark === "part") return <i className="tdy-week-dot" aria-hidden="true" />;
  return <span aria-hidden="true">–</span>;
}

export function TodayWeek({
  projectId,
  workday,
  weather,
  entryCount,
  dateLabel,
  onOpenJournal,
}: {
  projectId: number;
  workday: string;
  /** 오늘 칸의 판정 — 하늘과 같다(비면 ✗). */
  weather: SkyWeather;
  /** 오늘 일지 수 — 바뀌면 다시 읽는다. */
  entryCount: number;
  /** 오늘의 날짜(「12월 13일 (토)」) — 오늘 칸의 이름에. */
  dateLabel?: string;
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
    <div className="tdy-week">
      <span className="tdy-week-h" aria-hidden="true">
        {t("today.week.head")}
      </span>
      <ul className="tdy-week-days" aria-label={t("today.week.title")}>
        {week.map((d) => {
          const day = d.today ? t("today.week.today") : weekday.format(dateOf(d.workday));
          const name = d.today && dateLabel ? `${day} ${dateLabel}` : day;
          const label = [
            name,
            d.mark === "fail" ? t("today.week.fail") : null,
            d.entries === 0 ? t("today.week.none") : t("today.week.day", { ok: d.confirmed, all: d.judged }),
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={d.workday}>
              <button
                type="button"
                className="tdy-week-day"
                data-mark={d.mark}
                aria-current={d.today ? "date" : undefined}
                title={label}
                aria-label={label}
                onClick={onOpenJournal}
              >
                <span className="tdy-week-d">{day}</span>
                <span className="tdy-week-mk">
                  <Mark mark={d.mark} />
                </span>
                <span className="tdy-week-n mono">{d.entries === 0 ? "0" : `${d.confirmed}/${d.judged}`}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
