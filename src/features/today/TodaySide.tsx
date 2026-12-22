/**
 * 오늘 화면의 곁 — 머리 끝의 조용한 링크 · 오래 조용한 작업 세션 한 줄 (첫 기록까지 세 걸음은 `FirstSteps.tsx`).
 *
 * 다른 기기와 주고받은 것은 날마다 바뀌는 예외가 아니라 머리 끝의 **수** 하나로만 선다(영수증 규칙 5). 예전엔
 * 이것들이 「먼저 볼 것」 밖에 한 줄씩 넷까지 쌓여 가운뎃점과 괄호가 겹친 요약문처럼 읽혔다(11-15). 오래 조용한
 * 세션은 볼 것 목록 끝의 한 줄, 기록이 하나도 없는 프로젝트는 첫 기록까지의 세 걸음 카드 하나다.
 */

import type { ReactNode } from "react";

import { SquareTerminal } from "@/components/Icons";
import type { TermInfo } from "@/api/terminal";
import { agentLabel } from "@/features/today/agentColor";
import { useT, type I18nKey } from "@/i18n";
import { relativeTime } from "@/lib/format";
import type { Arrived, LocalOnly } from "@/lib/bindings";
import { Num } from "./todayFormat";
import type { TodaySplit } from "./todayModel";
import type { LiveSession } from "./useLiveSessions";
import { QUIET_MINUTES } from "./useLiveSessions";
import { Pin } from "@/features/map/Pin";
import { rowProps, type RowNav } from "./todayRowText";

/**
 * 오래 조용한 세션 줄이 보낼 터미널 세션 — 이 창에서 무언가 돌고 있는 세션이 **하나**일 때만.
 * 작업 세션(워처)과 터미널 세션은 이어져 있지 않다: 에이전트가 바깥 터미널에서 돌고 앱 안에는 빈 셸만 있거나,
 * 돌고 있는 세션이 둘이면 어느 것이 그 에이전트인지 모른다 — 엉뚱한 곳을 보여 주느니 단추를 세우지 않는다.
 */
export function liveTerm(terms: readonly TermInfo[]): TermInfo | null {
  const running = terms.filter((x) => x.alive && x.busy);
  return running.length === 1 ? running[0] : null;
}

/** 세션 하나가 마지막 기록(없으면 시작)에서 몇 분 지났는가. */
function quietMinutes(s: LiveSession, now: number): number {
  return Math.floor((now - (s.lastRecordAt ?? s.startedAt)) / 60_000);
}

/** 조용한 세션 — 마지막 일지(없으면 시작)에서 `QUIET_MINUTES` 넘게 지난 열린 작업 세션, 가장 오래 조용한 것이 앞. */
export function quietSessions(sessions: readonly LiveSession[], now: number): LiveSession[] {
  return sessions.filter((s) => quietMinutes(s, now) >= QUIET_MINUTES).sort((a, b) => quietMinutes(b, now) - quietMinutes(a, now));
}

function quietWords(t: ReturnType<typeof useT>["t"], s: LiveSession, now: number): string {
  const min = quietMinutes(s, now);
  return min >= 60 ? t("today.live.quietHours", { n: Math.floor(min / 60) }) : t("today.live.quiet", { n: min });
}

/**
 * 오래 조용한 작업 세션 — 볼 것 목록 끝(「다음」 앞)의 한 줄 (12-13, 「지금 일하는 중」 묶음을 걷으며 옮겼다).
 *
 * 잘 돌고 있는 세션은 예외가 아니다 — 터미널 탭 · ⌘K 의 세션 묶음 · 기다림 줄이 이미 보인다. 그 묶음만 말하던 것은
 * 「14시간째 일지 없음」 하나였다: 일지에 이미 적힌 파일을 계속 고치면 「일지 없음」(일지 없는 변경) 줄에도 서지
 * 않는다. 몇 개든 한 줄이고(가장 오래 조용한 것 + 「외 N」), 칩은 「다음」 처럼 머리카락 선의 상태 이름이라 볼 것의
 * 수(탭의 수 · 머리의 큰 수)에 들지 않는다 — 조용한 시간만 호박색 글이다(영수증 규칙 1). 이 창에서 무언가 도는
 * 터미널 세션이 하나일 때만 그리로 가는 단추를 둔다(`liveTerm`).
 */
export function QuietRow({
  sessions,
  now,
  nav,
  term,
  onShowTerminal,
}: {
  /** `quietSessions` 의 결과 — 비어 있지 않다. */
  sessions: LiveSession[];
  now: number;
  nav: RowNav;
  term: TermInfo | null;
  onShowTerminal: (id: number) => void;
}) {
  const { t } = useT();
  const [first, ...rest] = sessions;
  const agentOf = (s: LiveSession) => (s.agentId ? agentLabel(s.agentId) : t("today.live.unknownAgent"));
  const quiet = quietWords(t, first, now);
  const meta = [
    first.conversations > 1 ? t("today.live.conversations", { n: first.conversations }) : null,
    first.lastRecordAt != null ? t("today.live.last", { ago: relativeTime(first.lastRecordAt, now) }) : t("today.live.noneYet", { ago: relativeTime(first.startedAt, now) }),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li {...rowProps(nav)} className="tdy-row tdy-live" data-kind="live" aria-label={`${t("today.live.chip")}: ${agentOf(first)} · ${quiet}`}>
      <Pin tone="plain" />
      <div className="tdy-row-t">
        <div className="tdy-row-title" title={sessions.map((s) => `${agentOf(s)} · ${quietWords(t, s, now)}`).join("\n")}>
          {agentOf(first)} · <span className="tdy-warn">{quiet}</span>
          {rest.length > 0 ? <span className="tdy-meta"> · {t("today.focus.more", { n: rest.length })}</span> : null}
        </div>
        <div className="tdy-meta" title={meta}>
          {meta}
        </div>
        {term ? (
          <div className="tdy-acts">
            <button type="button" className="btn ghost quiet sm" onClick={() => onShowTerminal(term.id)}>
              {t("today.check.openTerminal")}
            </button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** 하루 — 「올리거나 받아 온 지 N일」 은 이만큼 지나야 말한다. 어제 저녁에 올리고 오늘 아침에 여는 것은 조용하다. */
const DAY_MS = 86_400_000;

/** 수 하나 — 누르면 그 수가 가리키는 곳으로. 뜻 전체(문장)는 툴팁이 말한다. 모양은 글자 링크 한 벌의 조용한 잉크. */
function NumLink({ k, n, title, onClick }: { k: I18nKey; n: number; title: string; onClick: () => void }) {
  return (
    <button type="button" className="text-link is-quiet tdy-num" title={title} onClick={onClick}>
      <Num k={k} n={n} />
    </button>
  );
}

/** 내 차례 — 계획에 적힌 사람 몫. 날마다 바뀌는 예외가 아니라 머리의 수 하나로만 서고, 누르면 그 계획으로 간다. */
export function TodayMine({ mine, onOpenPlan }: { mine: TodaySplit["mine"]; onOpenPlan: (planId: string) => void }) {
  const { t } = useT();
  const n = mine.reduce((sum, m) => sum + m.items.length, 0);
  if (n === 0) return null;
  return (
    <span className="tdy-sync tdy-mine">
      <NumLink k="today.nums.mine" n={n} title={t("today.mine.line", { p: mine.length, n })} onClick={() => onOpenPlan(mine[0].planId)} />
    </span>
  );
}

/**
 * 머리의 숫자 말 끝에 붙는 조용한 링크 하나 (12-13) — 다른 기기와 주고받은 것.
 *
 * 예전 날짜 줄의 수 넷(11-15) 가운데 다른 자리에서 닿지 않는 것만 남았다: 「내 차례」 는 바로 앞의 수로(`TodayMine`),
 * 「닫을 계획」 은 계획 화면 목록의 「닫을 계획」 무리로 갔다. 남은 셋은 한 자리를 나눠 쓴다 — 이 기기에만 있는
 * 기록(커밋 안 한 것과 안 올린 커밋에 든 것, 백엔드가 겹치는 파일은 한 번만 센다)이 앞이고, 없으면 오늘 받아 온
 * 일지, 그것도 없으면 주고받은 지 하루가 넘었을 때 그 날수. 기록은 없고 안 올린 커밋만 있으면 그 커밋 수를 말한다.
 * 커밋 안 한 **코드만** 있을 때는 서지 않는다 — 일하는 내내 있어 하루 종일 섰다.
 *
 * 이 기기에만 있는 것이 있으면 「올리기 맡기기」 를 둔다(앱 안 터미널의 Claude 에게 맡긴다 — 앱은 git 을 읽기만
 * 한다). 그 동작은 수 **밖**의 조용한 단추다(11-15 V-01): 수는 누르면 화면을 옮기고 이것만 터미널 세션을 열어
 * claude 를 돌리는데, 숫자 뒤에 같은 글자 모양으로 붙으면 한 문장처럼 읽혔다. 터미널 아이콘이 「실행」 임을 말한다.
 */
export function TodaySync({
  arrived,
  local,
  now,
  onOpenEntry,
  onOpenDiff,
  onHandOff,
  opening,
}: {
  arrived: Arrived | null;
  local: LocalOnly | null;
  now: number;
  onOpenEntry: (relativePath: string) => void;
  onOpenDiff: () => void;
  onHandOff: () => void;
  /** 올리기를 맡길 터미널을 여는 중 — 두 번 누르면 두 세션이 뜨지 않게. */
  opening: boolean;
}) {
  const { t } = useT();
  let item: ReactNode = null;
  let handoff: ReactNode = null;
  const here = local ? local.records + local.unpushed_records : 0;
  if (local && (here > 0 || local.unpushed > 0)) {
    const detail: string[] = [];
    if (local.uncommitted > 0) detail.push(t("today.local.files", { n: local.uncommitted, r: local.records }));
    if (local.unpushed > 0) {
      detail.push(
        local.unpushed_records > 0
          ? t("today.local.unpushedRecords", { n: local.unpushed, r: local.unpushed_records })
          : t("today.local.unpushed", { n: local.unpushed }),
      );
    }
    item = (
      <NumLink
        k={here > 0 ? "today.nums.local" : "today.local.unpushed"}
        n={here > 0 ? here : local.unpushed}
        title={[detail.join(" · "), t("today.local.hint")].join(" ")}
        onClick={onOpenDiff}
      />
    );
    handoff = (
      <button type="button" className="btn ghost quiet sm tdy-handoff" title={t("today.local.handoffHint")} disabled={opening} onClick={onHandOff}>
        <SquareTerminal size={13} aria-hidden="true" />
        {opening ? t("today.busy.opening") : t("today.local.handoff")}
      </button>
    );
  } else if (arrived && arrived.journals.length > 0) {
    item = (
      <NumLink
        k="today.nums.arrived"
        n={arrived.journals.length}
        title={[t("today.arrived.line", { n: arrived.journals.length }), t("today.arrived.hint")].join(" ")}
        onClick={() => onOpenEntry(arrived.journals[0])}
      />
    );
  } else if (arrived?.synced_at != null) {
    const days = Math.floor((now - arrived.synced_at * 1000) / DAY_MS);
    if (days >= 1) {
      item = (
        <span className="tdy-num-text" title={t("today.arrived.staleHint")}>
          <Num k="today.arrived.stale" n={days} />
        </span>
      );
    }
  }
  if (!item) return null;
  return (
    <>
      <span className="tdy-sync" role="group" aria-label={t("today.nums.aria")}>
        {item}
      </span>
      {handoff}
    </>
  );
}
