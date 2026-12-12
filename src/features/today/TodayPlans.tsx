/**
 * 오늘 화면의 계획 — 계획마다 역이 있는 선 하나 (12-06 사용자 결정으로 11-15 의 「오늘에 계획 카드 없음」 을 뒤집었다).
 * 닫은 항목은 지나온 역, 굵은 고리가 다음 할 일이다. 마지막 확인 명령이 실패한 계획은 수 앞에 「실패」 가 붙는다.
 * 맨 위 셋만 세우고 나머지는 계획 화면에 있다. 색은 계획마다 — 첫 계획은 이 프로젝트의 색, 다음부터는 앱의
 * 강조색 팔레트를 차례로 빌린다(`data-accent`).
 */

import type { CSSProperties } from "react";

import { useT } from "@/i18n";
import type { DigestPlan } from "@/lib/bindings";
import { planStops } from "./sky/weekModel";
import { Num } from "./todayFormat";
import type { TodaySplit } from "./todayModel";
import "./today-plans.css";

const SHOWN = 3;
const LINE_ACCENT = [undefined, "blue", "purple", "orange"] as const;

export function TodayPlans({
  plans,
  mine = [],
  onOpenPlan,
  onOpenAll,
}: {
  plans: readonly DigestPlan[];
  /** 계획에 적힌 사람 몫 — 묶음 머리의 수 하나(「내 차례 3」), 누르면 그 계획으로. */
  mine?: TodaySplit["mine"];
  onOpenPlan: (id: string) => void;
  onOpenAll: () => void;
}) {
  const { t } = useT();
  const open = plans.filter((p) => p.item_count > 0);
  if (open.length === 0) return null;
  const mineN = mine.reduce((sum, m) => sum + m.items.length, 0);
  return (
    <section className="card tdy-card tdy-plans" aria-labelledby="tdy-plans-h">
      <header className="tdy-ch">
        <h2 id="tdy-plans-h">{t("nav.planner")}</h2>
        <span className="tdy-cnt">{open.length}</span>
        <span className="tdy-sp" />
        {/* 내 차례(12-13) — 날짜 줄의 수였다. 계획에 적힌 사람 몫이라 계획 묶음의 머리로 왔다. */}
        {mineN > 0 ? (
          <button type="button" className="text-link is-quiet tdy-num" title={t("today.mine.line", { p: mine.length, n: mineN })} onClick={() => onOpenPlan(mine[0].planId)}>
            <Num k="today.nums.mine" n={mineN} />
          </button>
        ) : null}
        {open.length > SHOWN ? (
          <button type="button" className="text-link is-quiet" onClick={onOpenAll}>
            {t("today.plans.all")}
          </button>
        ) : null}
      </header>
      <ul className="tdy-list">
        {open.slice(0, SHOWN).map((p, i) => {
          const stops = planStops(p.done_count, p.item_count);
          const failed = p.last_verdict?.passed === false;
          const here = p.done_count < p.item_count;
          const reached = stops.total > 1 ? (Math.max(here ? stops.done : stops.done - 1, 0) / (stops.total - 1)) * 100 : 0;
          return (
            <li key={p.plan_id}>
              <button type="button" className="tdy-plan" data-accent={LINE_ACCENT[i % LINE_ACCENT.length]} onClick={() => onOpenPlan(p.plan_id)}>
                <span className="tdy-plan-h">
                  <b title={p.title}>{p.title}</b>
                  <span className="tdy-plan-n">
                    {failed ? <span className="tdy-plan-bad">{t("today.plans.failed")} · </span> : null}
                    {p.done_count}/{p.item_count}
                  </span>
                </span>
                <span className="tdy-track" style={{ "--p": `${reached}%` } as CSSProperties} aria-hidden="true">
                  {Array.from({ length: stops.total }, (_, k) => (
                    <i key={k} className={k < stops.done ? "is-done" : k === stops.done && here ? "is-here" : ""} />
                  ))}
                </span>
                {p.next ? <span className="tdy-plan-next">{t("today.plans.next", { title: p.next.title })}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
