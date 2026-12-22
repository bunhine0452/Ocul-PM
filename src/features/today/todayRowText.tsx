/**
 * 오늘 화면의 볼 것 한 줄이 하는 말 — 칩 이름 · 제목 · 메타 (12-13 `TodayExceptions` 에서 갈라 왔다).
 *
 * 편 볼 것(`TodayFocus`) · 원장 줄(`TodayExceptions`) · 머리의 숫자 말(`tallyOf`)이 같은 칩 이름 · 같은 문장을 쓴다
 * (영수증 규칙 4 — 같은 뜻은 같은 모양). 기계 글씨(확인 명령 · 경로 · 시각)만 고정폭이다(영수증 규칙 2).
 */

import type { ReactNode } from "react";

import { useT, type I18nKey } from "@/i18n";
import type { RulesHealth, WeakenedFile, WeakenedKind } from "@/lib/bindings";
import { stripUserTag } from "@/features/planner/planMeta";
import { sessionWord } from "@/features/terminal/status";
import { receiptTitle } from "@/features/oculpm/receiptModel";
import { kindsLabel } from "@/features/oculpm/ReceiptFacts";
import { CLAUDE_PLUGIN_UPDATE } from "@/lib/agentCommands";
import { formatBytes } from "@/lib/format";
import { whenLabel } from "@/lib/whenLabel";
import { countedExceptions, osLabel, weakenedTotals, type ExceptionKind, type TodayException } from "./todayModel";

export type ChipKind = Exclude<ExceptionKind, "evidence" | "decision">;

/**
 * 상태 칩 — 상태 이름 한 낱말(공백 빼고 4자 이하). 좁은 창에서 제목 칸이 칩 폭에 가장 먼저 짓눌렸다.
 * 일지 없는 변경과 일지 없이 끝난 대화는 같은 상태(일지 없음)라 같은 칩이다(영수증 규칙 4) — 무엇이 없는지는
 * 행 제목이 말한다. 검증 없는 일지(묶음)와 내 차례(계획 묶음의 수)는 칩을 갖지 않는다.
 */
export const PILL: Record<ChipKind, { key: I18nKey; tone: string }> = {
  question: { key: "today.chip.question", tone: "warn" },
  waiting: { key: "today.check.kind.waiting", tone: "warn" },
  hookWaiting: { key: "today.check.kind.waiting", tone: "warn" },
  verdict: { key: "today.check.kind.verdict", tone: "danger" },
  // 계획 판정의 실패와 같은 낱말 · 같은 색 — 둘 다 확인 명령이 실패를 돌려준 것이다(영수증 규칙 4).
  redEnd: { key: "today.check.kind.verdict", tone: "danger" },
  // 검증을 약하게 만든 변경 — 실패가 아니라 사람이 볼 것이라 호박색이다(영수증 규칙 1).
  weakened: { key: "today.check.kind.weakened", tone: "warn" },
  stale: { key: "today.check.kind.stale", tone: "warn" },
  elsewhere: { key: "today.check.kind.elsewhere", tone: "warn" },
  autoBlocked: { key: "today.check.kind.autoBlocked", tone: "warn" },
  actions: { key: "today.check.kind.actions", tone: "warn" },
  unreadable: { key: "today.check.kind.unreadable", tone: "warn" },
  unrecorded: { key: "today.chip.noJournal", tone: "warn" },
  silent: { key: "today.chip.noJournal", tone: "warn" },
  blocked: { key: "today.check.kind.blocked", tone: "danger" },
  rules: { key: "today.check.kind.rules", tone: "" },
  plugin: { key: "today.check.kind.plugin", tone: "" },
};

/** 머리의 숫자 말 한 조각 — 칩 이름과 그 이름의 줄 수. */
export interface TallyPart {
  key: I18nKey;
  n: number;
  /** 실패 · 막힘(빨간 칩)만 — 숫자 말에서 색이 드는 조각. */
  bad: boolean;
}

/**
 * 머리의 숫자 말 (12-13 시안 2판) — 「실패 1 · 질문 1 · 기다림 1 · 일지 없음 2」. 칩 이름마다 줄 수, 있는 것만.
 * 세는 줄은 탭의 수 · 큰 수와 같다(`countedExceptions`) — 조각의 합이 큰 수다. 빨간 칩(실패 · 막힘)이 앞에 서고,
 * 나머지는 볼 것의 차례(`EXCEPTION_ORDER`) 그대로다.
 */
export function tallyOf(rows: readonly TodayException[]): TallyPart[] {
  const parts = new Map<I18nKey, TallyPart>();
  for (const ex of countedExceptions(rows)) {
    const pill = PILL[ex.kind as ChipKind];
    if (!pill) continue;
    const part = parts.get(pill.key);
    if (part) part.n += 1;
    else parts.set(pill.key, { key: pill.key, n: 1, bad: pill.tone === "danger" });
  }
  const list = [...parts.values()];
  return [...list.filter((p) => p.bad), ...list.filter((p) => !p.bad)];
}

/** 약화 종류마다의 수 — 「건너뛰기 2」 · 「시험 줄 −14」. */
export const WEAKENED_KEY: Record<WeakenedKind, I18nKey> = {
  skip: "today.weakened.skip",
  shrink: "today.weakened.shrink",
  deleted: "today.weakened.deleted",
  swallow: "today.weakened.swallow",
  coverage: "today.weakened.coverage",
};

/** 툴팁의 한 줄 — 경로(처음 걸린 줄) · 종류마다의 수. */
export function weakenedLine(t: ReturnType<typeof useT>["t"], f: WeakenedFile): string {
  const line = f.hits.find((h) => h.line != null)?.line;
  return [line != null ? `${f.path}:${line}` : f.path, ...f.hits.map((h) => t(WEAKENED_KEY[h.kind], { n: h.count }))].join(" · ");
}

/** 행 하나가 키보드 목록에서 차지하는 자리 — 화면(`TodayScreenV2`)이 순서를 쥔다. */
export interface RowNav {
  index: number;
  /** 지금 행 — j/k 가 여기서 이어진다. 옅게 표시한다. */
  active: boolean;
  /** 로빙 탭 — 목록에서 하나만 0 이다. */
  tabIndex: 0 | -1;
  rowRef: (el: HTMLLIElement | null) => void;
}

/** 행의 동작 하나. 첫 동작(막히지 않은 것)이 그 행의 기본 동작(↵)이고, 둘째가 ⌘↵ 다. */
export interface RowAction {
  id: string;
  label: string;
  run: () => void;
  /** 못 누르는 이유 — 있으면 단추는 살아 있되 누르지 않는다(`blocked`). */
  reason?: string | null;
  /** 진행 중 — 두 번 누르면 두 번 돌지 않게. */
  busy?: boolean;
  /** 진행 중에 단추가 하는 말(「여는 중」). */
  busyLabel?: string;
}

/** 행의 키보드 자리. 포커스가 행(또는 그 안의 단추)에 들면 「지금 행」 이 되는 것은 화면 루트가 맡는다. */
export function rowProps(nav: RowNav) {
  return {
    ref: nav.rowRef,
    tabIndex: nav.tabIndex,
    "data-row": nav.index,
    "data-active": nav.active ? "" : undefined,
  };
}

export function mono(text: string): ReactNode {
  return <span className="mono">{text}</span>;
}

/** 번역된 문장 안의 기계 글씨 조각(경로 · 시각 · 판 번호)만 고정폭으로, 나온 차례대로 — 사전에는 JSX 를 넣지 않는다. */
export function monoPart(full: string, ...parts: string[]): ReactNode {
  const out: ReactNode[] = [];
  let rest = full;
  for (const part of parts) {
    const at = part ? rest.indexOf(part) : -1;
    if (at < 0) continue;
    out.push(
      rest.slice(0, at),
      <span key={out.length} className="mono">
        {part}
      </span>,
    );
    rest = rest.slice(at + part.length);
  }
  if (out.length === 0) return full;
  out.push(rest);
  return <>{out}</>;
}

/** 메타 한 줄 — 빈 조각은 빼고 「 · 」 로 잇는다. */
export function metaLine(parts: Array<ReactNode | null | false | "">): ReactNode {
  const kept = parts.filter((p) => p != null && p !== false && p !== "");
  return kept.map((p, i) => (
    <span key={i}>
      {i > 0 ? " · " : null}
      {p}
    </span>
  ));
}

function shortId(id: string): string {
  return id.length > 9 ? `${id.slice(0, 8)}…` : id;
}

export interface RowText {
  title: string;
  /** 제목을 그릴 때 — 기계 글씨 조각만 고정폭으로. 없으면 `title` 그대로. */
  titleNode?: ReactNode;
  meta: ReactNode;
  /** 잘린 메타의 전문 — 툴팁. */
  metaTitle?: string;
}

/** 메타 조각들의 글자 — 한 줄로 잘리는 메타의 툴팁(전문). */
export function metaText(parts: Array<string | null | false | undefined>): string {
  return parts.filter(Boolean).join(" · ");
}

/** 규칙 점검의 제목 — 까닭이 여럿이면 가장 손에 잡히는 것 하나(없는 파일 → 크기 → 새 모델). */
function rulesTitle(t: ReturnType<typeof useT>["t"], h: RulesHealth): string {
  const size = formatBytes(h.total);
  if (h.reasons.includes("missing")) return t("today.rules.missing", { n: rulesMissing(h).length });
  if (h.reasons.includes("heavy")) return t("today.rules.heavy", { size });
  if (h.reasons.includes("grew")) return t("today.rules.grew", { before: formatBytes(h.reviewed_total), size });
  return t("today.rules.newModel", { model: h.model ?? "Claude" });
}

/** 규칙이 가리키는데 지금 없는 경로 — 파일을 가리지 않고 한 번씩. */
export function rulesMissing(h: RulesHealth): string[] {
  return [...new Set(h.files.flatMap((f) => f.missing))];
}

export function useRowText(ex: TodayException): RowText {
  const { t } = useT();
  switch (ex.kind) {
    case "question":
      return { title: ex.item.question, meta: mono(whenLabel(ex.item.asked_at)) };
    case "waiting": {
      // 프로그램이 붙인 한 줄(「approve Write: …」)이 곧 무엇을 기다리는지다 — 없으면 상태 말.
      const s = ex.session;
      const word = sessionWord(t, s);
      const when = s.status ? whenLabel(s.status.since) : "";
      const msgWord = s.status?.msg ? word : "";
      return {
        title: s.status?.msg || word,
        meta: metaLine([s.label, msgWord, when && mono(when)]),
        metaTitle: metaText([s.label, msgWord, when]),
      };
    }
    case "hookWaiting": {
      // 바깥 터미널 — 앱 안에서 갈 곳이 없으니 무엇을 기다리는지와 언제부터인지만.
      const w = ex.item;
      const word = w.kind === "permission" ? t("terminal.state.permission") : t("terminal.state.idle");
      const when = whenLabel(w.since);
      const msgWord = w.message ? word : "";
      return {
        title: w.message || word,
        meta: metaLine([t("today.check.outsideTerminal"), msgWord, mono(when)]),
        metaTitle: metaText([t("today.check.outsideTerminal"), msgWord, when]),
      };
    }
    case "verdict":
      return { title: t("today.check.verdictTitle", { plan: ex.plan.title }), meta: null };
    case "redEnd": {
      // 무엇이 실패했는지는 종류의 이름으로, 어느 대화인지는 그 제목으로. 명령은 편 볼 것의 판과 툴팁에.
      const { receipt, checks } = ex.end;
      const when = whenLabel(receipt.ended_at);
      const name = receiptTitle(receipt, t("receipt.untitled"));
      return {
        title: t("today.check.redEndTitle", { what: kindsLabel(t, [...new Set(checks.flatMap((c) => c.kinds))]) }),
        meta: metaLine([name, mono(when)]),
        metaTitle: [metaText([name, when]), ...checks.map((c) => c.command)].join("\n"),
      };
    }
    case "unreadable":
      return { title: t("today.check.unreadableTitle"), meta: t("today.check.unreadableMeta"), metaTitle: t("today.check.unreadableMeta") };
    case "rules": {
      const h = ex.health;
      const files = h.files.map((f) => `${f.path} ${formatBytes(f.bytes)}`);
      const [first] = h.files;
      const shown = h.files.length > 1 ? t("today.check.moreFiles", { first: files[0], n: h.files.length - 1 }) : (files[0] ?? "");
      const why = t("today.rules.meta");
      return {
        title: rulesTitle(t, h),
        meta: metaLine([why, first ? monoPart(shown, first.path) : null]),
        metaTitle: [why, ...files].join("\n"),
      };
    }
    case "weakened": {
      // 무엇이 약해졌는지는 수로(영수증 규칙 5), 파일은 하나만 고정폭으로 — 나머지는 「외 N」 과 툴팁.
      const what = weakenedTotals(ex.files).map((s) => t(WEAKENED_KEY[s.kind], { n: s.count }));
      const [first, ...rest] = ex.files;
      const files = rest.length > 0 ? t("today.check.moreFiles", { first: first.path, n: rest.length }) : first.path;
      return {
        title: t("today.check.weakenedTitle"),
        meta: metaLine([...what, monoPart(files, first.path)]),
        metaTitle: ex.files.map((f) => weakenedLine(t, f)).join("\n"),
      };
    }
    case "stale":
      return { title: t("today.check.staleTitle", { plan: ex.plan.title }), meta: null };
    case "elsewhere":
      return { title: t("today.check.elsewhereTitle", { plan: ex.plan.title, os: osLabel(ex.os) }), meta: null };
    case "evidence":
      return { title: ex.entry.title, meta: null };
    case "autoBlocked": {
      // 가장 최근에 막힌 것 — 도구 이름은 본문 서체, 그 도구가 하려던 것(명령 첫 줄 · 경로 · 주소)만 고정폭이다
      // (영수증 규칙 2: 기계 글씨만 고정폭). 둘을 붙여 그리면 「Bash git push …」 가 명령 한 줄처럼 읽혔다.
      // 하려던 것을 모르는 도구(MCP)는 이름이 곧 기계 글씨다. 나머지는 수로, 전문은 툴팁으로.
      const [first, ...rest] = ex.items;
      const machine = first.what || first.tool;
      const shown = rest.length > 0 ? t("today.check.autoBlockedMore", { first: machine, n: rest.length }) : machine;
      const when = whenLabel(first.at);
      return {
        title: t("today.check.autoBlockedTitle", { n: ex.items.length }),
        meta: metaLine([first.what ? first.tool : null, monoPart(shown, machine), mono(when)]),
        metaTitle: ex.items.map((b) => metaText([b.tool, b.what, b.reason, whenLabel(b.at)])).join("\n"),
      };
    }
    case "actions": {
      // 행동 이름만 고정폭(기계 글씨) · 그 뒤에 쓴 일지 제목은 본문 서체 · 가장 최근에 짚인 시각. 전문은 툴팁.
      const names = ex.signals.flatMap((s) => s.actions);
      const [first] = ex.signals;
      const shown = names.length > 1 ? t("today.check.actionsMore", { first: names[0], n: names.length - 1 }) : names[0];
      const when = whenLabel(first.ts);
      return {
        title: t("today.check.actionsTitle", { n: names.length }),
        meta: metaLine([monoPart(shown, names[0]), first.title, mono(when)]),
        metaTitle: ex.signals.map((s) => metaText([s.actions.join(", "), s.title, whenLabel(s.ts)])).join("\n"),
      };
    }
    case "unrecorded": {
      const [first, ...rest] = ex.files;
      const files = rest.length > 0 ? t("today.check.moreFiles", { first, n: rest.length }) : first;
      return { title: t("today.check.unrecordedTitle", { n: ex.files.length }), meta: monoPart(files, first), metaTitle: ex.files.join("\n") };
    }
    case "silent": {
      // 대화 id(해시)는 사람이 읽을 것이 아니다 — 툴팁으로 내리고 줄에는 마지막 시각만.
      const last = ex.signals.reduce((a, b) => (b.ts > a.ts ? b : a));
      const time = whenLabel(last.ts);
      return {
        title: t("today.check.silentTitle", { n: ex.signals.length }),
        meta: monoPart(t("today.check.silentLast", { time }), time),
        metaTitle: t("today.check.silentMeta", { time, id: ex.signals.map((s) => shortId(s.session_id)).join(", ") }),
      };
    }
    case "blocked":
    case "decision": {
      const [first, ...rest] = ex.items;
      const title = stripUserTag(first.title);
      return {
        title: rest.length > 0 ? t("today.check.moreItems", { title, n: rest.length }) : title,
        meta: t("today.check.inPlan", { plan: ex.planTitle }),
        // 항목 id 는 계획 파일의 열쇠지 사람의 말이 아니다 — 툴팁으로.
        metaTitle: ex.items.map((it) => `#${it.item_id}`).join(" "),
      };
    }
    case "plugin": {
      // 판 번호는 기계 글씨다(영수증 규칙 2) — 문장은 본문 서체, 두 번호만 고정폭.
      // 플러그인이 앱보다 새 판이면(11-23 #plugin-ahead-of-app) 올릴 것은 앱이다 — 새 스킬 · 훅이 옛 앱의 기록
      // 도구를 부르고, 옛 도구는 모르는 칸을 조용히 버린다. 붙여 넣는 명령은 터미널에 넣는 셸 명령 한 모양이다.
      if (ex.ahead) {
        const title = t("today.pluginDrift.aheadTitle", { installed: ex.installed, bundled: ex.bundled });
        const meta = t("today.pluginDrift.aheadMeta");
        return { title, titleNode: monoPart(title, ex.bundled, ex.installed), meta, metaTitle: meta };
      }
      const title = t("today.pluginDrift.title", { installed: ex.installed, bundled: ex.bundled });
      const why = t("today.pluginDrift.behindMeta");
      return {
        title,
        titleNode: monoPart(title, ex.installed, ex.bundled),
        meta: metaLine([why, mono(CLAUDE_PLUGIN_UPDATE[0])]),
        metaTitle: `${why}\n${CLAUDE_PLUGIN_UPDATE[0]}`,
      };
    }
  }
}
