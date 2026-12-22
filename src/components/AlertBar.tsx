/**
 * 특보 띠 (12-13 시안 2판, DESIGN.md 「예보 2판」) — 살아 있는 계획의 마지막 확인 명령이 ✗ 이거나 막힌 항목이 있을 때만
 * 윗줄 바로 아래에 서는 36px 한 줄. 다른 화면에서 일하는 동안에도 「지금 빨간 것」 을 놓치지 않게 한다.
 *
 *   ✕ 실패 1 · 막힘 2   계획 「…」 확인 명령 · <결과 끝 줄> · 14:02            그리로 가기 ⌘ E
 *
 * 규칙: 계획의 실패 · 막힘만 띠를 세운다(대화 하나가 실패한 채 끝난 것은 일부러 빨갛게 둔 것일 수도 있어 탭의 수까지다,
 * 12-22. 질문 · 기다림 · 검증 없는 일지는 탭의 수가 말한다 — 영수증 규칙 1). 같은 것을 이미
 * 말하는 화면(오늘의 머리 · 변경의 합치기 전 점검)에서는 서지 않는다 — 그 자리는 셸(`ShellV2`)이 고른다. 움직임은 없다.
 * 데이터는 오늘 화면과 같은 목록(`useTodayExceptions` → `today_digest`)이다. 맨 앞 한 건(실패가 있으면 실패, 없으면
 * 막힘)의 자리를 말하고, 「그리로 가기」 는 그 한 건으로 간다 — ⌘E 와 같은 길이라 이어서 ⌘E 를 누르면 그다음이다.
 */
import { useT } from "@/i18n";
import { X } from "@/components/Icons";
import type { TodayException } from "@/features/today/todayModel";
import { nextExceptionShortcutLabel } from "@/lib/navRegistry";
import { whenLabel } from "@/lib/whenLabel";
import { KeyCaps } from "./KeyCaps";
import { MachineText } from "./MachineText";
import "./alertBar.css";

type Failed = Extract<TodayException, { kind: "verdict" }>;
type Blocked = Extract<TodayException, { kind: "blocked" }>;

export interface AlertSummary {
  /** 확인 명령이 ✗ 인 살아 있는 계획 — 계획마다 한 건. */
  failed: Failed[];
  /** 막힌(`[!]`) 항목의 수 — 계획이 몇이든 항목으로 센다. */
  blockedItems: number;
  /** 띠가 자리를 말하는 한 건 — 실패가 먼저다. */
  lead: Failed | Blocked;
}

/** 띠를 세울 것 — 실패도 막힘도 없으면(또는 아직 모르면) `null`. */
export function alertOf(list: readonly TodayException[] | null): AlertSummary | null {
  if (!list) return null;
  const failed = list.filter((e): e is Failed => e.kind === "verdict");
  const blocked = list.filter((e): e is Blocked => e.kind === "blocked");
  const lead = failed[0] ?? blocked[0];
  if (!lead) return null;
  return { failed, blockedItems: blocked.reduce((n, b) => n + b.items.length, 0), lead };
}

export function AlertBar({
  exceptions,
  onGo,
}: {
  exceptions: readonly TodayException[] | null;
  /** 「그리로 가기」 — 셸이 그 한 건의 자리로 옮긴다(`nextException.goToException`). */
  onGo: (ex: TodayException) => void;
}) {
  const { t } = useT();
  const alert = alertOf(exceptions);
  if (!alert) return null;
  const { failed, blockedItems, lead } = alert;
  const counts = [
    failed.length > 0 ? t("alertBar.failed", { n: failed.length }) : null,
    blockedItems > 0 ? t("alertBar.blocked", { n: blockedItems }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const when = lead.kind === "verdict" ? whenLabel(lead.verdict.ts) : "";
  return (
    <section className="alert-bar" aria-label={t("alertBar.label")}>
      <span className="alert-bar-mark">
        <X size={15} strokeWidth={2.25} aria-hidden="true" />
        {counts}
      </span>
      <span className="alert-bar-src">
        {lead.kind === "verdict" ? (
          <>
            {t("alertBar.verdict", { plan: lead.plan.title })}
            <span className="alert-bar-sep"> · </span>
            {lead.verdict.summary ? <MachineText text={lead.verdict.summary} /> : t("today.check.noSummary")}
            {when ? (
              <>
                <span className="alert-bar-sep"> · </span>
                <span className="mono">{when}</span>
              </>
            ) : null}
          </>
        ) : (
          t("alertBar.blockedItem", { plan: lead.planTitle, item: lead.items[0]?.title ?? "" })
        )}
      </span>
      <button type="button" className="btn quiet alert-bar-go" onClick={() => onGo(lead)}>
        {t("alertBar.go")}
        <KeyCaps keys={nextExceptionShortcutLabel()} shown />
      </button>
    </section>
  );
}
