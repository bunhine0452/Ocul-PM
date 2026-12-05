/**
 * 계획의 선 — 제목 아래에 단계마다 끊긴 선과 역 (12-06 사용자가 고른 시안, 오늘 화면의 계획 선과 같은 말).
 *
 * 닫은 항목은 지나온 역, 굵은 고리가 다음에 잡을 항목(`nextLeaf` — 「다음」 줄과 같은 판정), 네모가 사람 몫,
 * 붉은 역이 막힌 항목이다. 단계 이름 옆의 수는 「닫은 것/전체」 — 어느 단계에 남은 일과 내 몫이 있는지가 숫자
 * 한 줄(10/18)보다 먼저 보인다. 이월 · 폐기한 항목은 역으로 세지 않는다(진척 분모와 같다). 그림이라 화면 읽기에는
 * 단계마다 한 문장으로 읽힌다.
 */

import type { CSSProperties } from "react";

import { useT } from "@/i18n";
import type { PlanItemDto } from "@/lib/bindings";
import { isUserLeaf, nextLeaf, NO_PHASE, phasesOf } from "./planMeta";
import "./plan-line.css";

type Stop = "done" | "here" | "mine" | "blocked" | "todo";

export interface LinePhase {
  name: string;
  stops: Stop[];
  done: number;
}

/** 단계별 역 — 리프만, 이월 · 폐기는 뺀다. 역이 하나도 없는 단계는 내지 않는다. */
export function planLine(items: readonly PlanItemDto[]): LinePhase[] {
  const next = nextLeaf(items)?.item_id ?? null;
  const out: LinePhase[] = [];
  for (const { phase, items: rows } of phasesOf(items)) {
    const stops: Stop[] = [];
    let done = 0;
    for (const { item, parent } of rows) {
      if (parent || item.status === "deferred" || item.status === "dropped") continue;
      if (item.status === "done") {
        stops.push("done");
        done += 1;
      } else if (item.status === "blocked") stops.push("blocked");
      else if (item.item_id === next) stops.push("here");
      else if (isUserLeaf(item, items)) stops.push("mine");
      else stops.push("todo");
    }
    if (stops.length > 0) out.push({ name: phase, stops, done });
  }
  return out;
}

export function PlanLine({ items }: { items: readonly PlanItemDto[] }) {
  const { t } = useT();
  const phases = planLine(items);
  // 단계가 하나뿐이고 역이 하나면 그릴 것이 없다 — 아래 항목 줄이 그 말을 한다.
  if (phases.reduce((n, p) => n + p.stops.length, 0) < 2) return null;
  return (
    <ol className="plv-line" aria-label={t("plan.line.label")}>
      {phases.map((p) => {
        // 색 선은 마지막으로 닫은 역까지 간다(중간에 남은 일이 있어도) — 어디까지 왔는지를 말한다.
        const last = p.stops.lastIndexOf("done");
        const reached = p.stops.length > 1 ? (Math.max(last, 0) / (p.stops.length - 1)) * 100 : last >= 0 ? 100 : 0;
        const name = p.name === NO_PHASE ? t("plan.line.noPhase") : p.name;
        return (
          <li key={p.name} className="plv-line-seg" style={{ "--n": p.stops.length, "--p": `${reached}%` } as CSSProperties}>
            <span className="plv-line-track" aria-hidden="true">
              {p.stops.map((s, i) => (
                <i key={i} data-stop={s} />
              ))}
            </span>
            <span className="plv-line-name">
              {name} <span className="plv-line-n">{p.done}/{p.stops.length}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
