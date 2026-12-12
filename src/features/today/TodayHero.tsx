/**
 * 오늘 화면의 머리 (12-13 시안 2판) — 큰 수 하나 · 「볼 것」 · 숫자 말 한 줄.
 *
 * 「4 볼 것 · 비」 같은 날씨 말을 걷었다: 하늘 그림이 이미 그 판정이고, 낱말은 무엇이 몇인지를 말하지 않았다.
 * 숫자 말은 칩 이름마다 줄 수다(「실패 1 · 질문 1 · 일지 없음 2」, `tallyOf`) — 조각의 합이 큰 수이고, 큰 수는
 * 윗줄 탭의 수와 같다. 빨간 칩(실패 · 막힘)만 색이 든다(영수증 규칙 1). 값을 읽기 전에는 수 자리를 비워 둔다
 * (0 은 「없다」 는 말이다). 숫자 말 끝에는 다른 자리에서 닿지 않는 수 하나만 조용한 링크로 붙는다(`aside`).
 */

import type { ReactNode } from "react";

import { useT } from "@/i18n";
import { countedExceptions, type TodaySplit } from "./todayModel";
import { tallyOf } from "./todayRowText";

export function TodayHero({ split, aside, side }: { split: TodaySplit | null; aside?: ReactNode; side?: ReactNode }) {
  const { t } = useT();
  const tally = split ? tallyOf(split.first) : [];
  return (
    <div className="tdy-hero">
      <div className="tdy-now">
        <span className="tdy-hero-n">{split ? countedExceptions(split.first).length : ""}</span>
        <div className="tdy-now-t">
          <h1 className="tdy-hero-t">{t("today.hero.title")}</h1>
          <p className="tdy-tally">
            {split && tally.length === 0 ? <span className="tdy-tally-it">{t("today.hero.none")}</span> : null}
            {tally.map((p, i) => (
              <span key={p.key} className={"tdy-tally-it" + (p.bad ? " is-bad" : "")}>
                {t(p.key)} <b>{p.n}</b>
                {i < tally.length - 1 ? " ·" : null}{" "}
              </span>
            ))}
            {aside}
          </p>
        </div>
      </div>
      {side ? <div className="tdy-hero-side">{side}</div> : null}
    </div>
  );
}
