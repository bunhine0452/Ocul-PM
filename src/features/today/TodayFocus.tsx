/**
 * 편 볼 것 하나 (12-13 시안 2판 `#focus-one`) — 맨 위 볼 것만 종이 한 장 위에 크게 선다.
 *
 *   머리   칩 · 출처(계획 「…」 · 확인 명령 / 그 줄의 메타) · 시각 · 「1 / N」
 *   제목   확인 명령의 결과 끝 줄(기계 글씨, 굵게) — 그 밖의 볼 것은 그 줄의 제목(사람 글)
 *   판     기계 글씨 판 — 돌린 명령 · 바뀐 파일 · 약해진 파일 · 막힌 행동 · 붙여 넣을 명령(있는 것만)
 *   동작   첫 동작이 화면의 채운 단추(↩), 둘째는 조용한 단추(⌘↩), 나머지도 조용한 단추
 *
 * 나머지 볼 것은 종이 없이 원장 줄로 그 아래 선다(`TodayExceptions`). 순서는 공용 모델 그대로다(⌘E 「다음 볼 것」 이
 * 같은 차례를 따른다) — 맨 위가 질문이면 질문이 편다. 이 줄도 키보드 목록의 첫 줄(`.tdy-row`)이라 j/k · ↩ · ⌘↩ 가 같다.
 */

import type { ReactNode } from "react";

import { KeyCaps } from "@/components/KeyCaps";
import { MachineText } from "@/components/MachineText";
import { SubText } from "@/components/VerdictLine";
import { verdictSub } from "@/features/planner/verdictState";
import { useT } from "@/i18n";
import { CLAUDE_PLUGIN_UPDATE } from "@/lib/agentCommands";
import { blocked } from "@/lib/blocked";
import { whenLabel } from "@/lib/whenLabel";
import type { TodayException } from "./todayModel";
import { QuestionAnswer } from "./TodayQuestion";
import { formatBytes } from "@/lib/format";
import { PILL, WEAKENED_KEY, rowProps, rulesMissing, useRowText, type ChipKind, type RowAction, type RowNav } from "./todayRowText";

/** 판에 세우는 줄 수 — 넘으면 「외 N」 한 줄(영수증 규칙 5). */
const PANEL_MAX = 4;

type VerdictEx = Extract<TodayException, { kind: "verdict" | "stale" | "elsewhere" }>;

function isVerdict(ex: TodayException): ex is VerdictEx {
  return ex.kind === "verdict" || ex.kind === "stale" || ex.kind === "elsewhere";
}

/** 판의 한 줄 — 기계 글씨(`text`)와, 있으면 그 뒤의 사람 말(`note`, 본문 서체 — 영수증 규칙 2). */
interface PanelLine {
  text: string;
  note?: string;
}

/** 판의 줄 — 넘치면 「외 N」. 판이 없는 볼 것(질문 · 기다림 · 막힘 …)은 빈 목록. */
function usePanelLines(ex: TodayException): PanelLine[] {
  const { t } = useT();
  let lines: PanelLine[] = [];
  if (ex.kind === "weakened") {
    lines = ex.files.map((f) => {
      const at = f.hits.find((h) => h.line != null)?.line;
      return { text: at != null ? `${f.path}:${at}` : f.path, note: f.hits.map((h) => t(WEAKENED_KEY[h.kind], { n: h.count })).join(" · ") };
    });
  } else if (ex.kind === "redEnd") lines = ex.end.checks.map((c) => ({ text: `$ ${c.command}` }));
  else if (ex.kind === "rules") {
    const missing = ex.health.reasons.includes("missing") ? rulesMissing(ex.health) : [];
    lines = missing.length > 0 ? missing.map((text) => ({ text })) : ex.health.files.map((f) => ({ text: f.path, note: formatBytes(f.bytes) }));
  } else if (ex.kind === "unrecorded") lines = ex.files.map((text) => ({ text }));
  // 도구 이름은 본문 서체, 그 도구가 하려던 것만 고정폭이다 — 하려던 것을 모르는 도구(MCP)는 이름이 곧 기계 글씨다.
  else if (ex.kind === "autoBlocked") lines = ex.items.map((b) => (b.what ? { text: b.what, note: b.tool } : { text: b.tool }));
  else if (ex.kind === "plugin" && !ex.ahead) lines = CLAUDE_PLUGIN_UPDATE.map((text) => ({ text }));
  if (lines.length <= PANEL_MAX + 1) return lines;
  return [...lines.slice(0, PANEL_MAX), { text: "", note: t("today.focus.more", { n: lines.length - PANEL_MAX }) }];
}

/** 확인 명령의 판 — 돌린 명령 한 줄, 그 아래 바뀐 파일 · 돌린 곳(계획 판정 카드와 같은 문장, `verdictSub`). */
function VerdictPanel({ ex }: { ex: VerdictEx }) {
  const { t } = useT();
  const sub = verdictSub(ex.kind === "stale" ? "stale" : ex.kind === "elsewhere" ? "away" : "fail", ex.plan);
  return (
    <div className="tdy-f-ev">
      {ex.plan.check ? (
        <div className="tdy-f-ev-r" title={ex.plan.check}>
          <span className="tdy-f-dim">$ </span>
          {ex.plan.check}
        </div>
      ) : (
        <div className="tdy-f-ev-r tdy-f-dim">{t("today.check.noCheck")}</div>
      )}
      {sub ? (
        <div className="tdy-f-ev-r tdy-f-ev-sub" title={sub.full}>
          <SubText text={sub.text} mono={sub.mono} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * 동작 칸 — 첫 동작(막히지 않은 것)만 채운 단추, 그 다음 것에 ⌘↩. 키 표시는 실제로 그 키가 누르는 단추에만, 이 OS 의
 * 표기로(Windows · Linux 는 Enter · Ctrl+Enter — `KeyCaps`).
 */
function FocusActions({ actions }: { actions: RowAction[] }) {
  const open = actions.map((a, i) => (a.reason ? -1 : i)).filter((i) => i >= 0);
  const [first = -1, second = -1] = open;
  return (
    <div className="tdy-f-acts">
      {actions.map((a, i) => (
        <button
          key={a.id}
          type="button"
          className={"btn" + (i === first ? " primary" : " ghost quiet")}
          disabled={a.busy}
          {...blocked(a.reason)}
          onClick={a.run}
        >
          {a.busy && a.busyLabel ? a.busyLabel : a.label}
          {i === first || i === second ? (
            <KeyCaps keys={i === first ? "↩" : "⌘↩"} />
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function TodayFocus({
  ex,
  nav,
  total,
  actions,
  onAnswer,
  sentAt,
  sending,
}: {
  ex: TodayException;
  nav: RowNav;
  /** 볼 것의 줄 수 — 머리 오른쪽의 「1 / N」. */
  total: number;
  actions: RowAction[];
  onAnswer: (id: string, answer: string) => Promise<boolean>;
  sentAt?: string;
  sending: boolean;
}) {
  const { t } = useT();
  const { title, titleNode, meta, metaTitle } = useRowText(ex);
  const lines = usePanelLines(ex);
  const pill = PILL[ex.kind as ChipKind];
  const verdict = isVerdict(ex) ? ex : null;
  let source: ReactNode = meta;
  let sourceTitle = metaTitle;
  let when: string | null = null;
  if (verdict) {
    source = t("today.focus.verdictSource", { plan: verdict.plan.title });
    sourceTitle = undefined;
    when = whenLabel(verdict.verdict.ts);
  } else if (ex.kind === "question") {
    source = null;
    when = whenLabel(ex.item.asked_at);
  }
  return (
    <li {...rowProps(nav)} className="tdy-row tdy-focus" data-kind={ex.kind} aria-label={`${t(pill.key)}: ${verdict ? verdict.verdict.summary || title : title}`}>
      <div className="tdy-f-h">
        <span className={"chip " + pill.tone}>{t(pill.key)}</span>
        {source ? (
          <span className="tdy-f-src" title={sourceTitle}>
            {source}
          </span>
        ) : null}
        {when ? <span className="tdy-f-when mono">{when}</span> : null}
        {/* 이름은 가린 글로 — 역할 없는 span 의 `aria-label` 은 화면 읽기가 읽지 않아 「1 / 4」 만 들렸다(오늘 한 일의 파일 수와 같은 모양). */}
        <span className="tdy-f-pos mono">
          <span className="tdy-sr">{t("today.focus.pos", { n: 1, of: total })}</span>
          <span aria-hidden="true">1 / {total}</span>
        </span>
      </div>
      {verdict ? (
        <div className="tdy-f-t is-machine" title={verdict.verdict.summary || undefined}>
          {verdict.verdict.summary ? <MachineText text={verdict.verdict.summary} /> : t("today.check.noSummary")}
        </div>
      ) : (
        <div className={"tdy-f-t" + (ex.kind === "question" ? " tdy-wrap" : "")} title={ex.kind === "question" ? undefined : title}>
          {titleNode ?? title}
        </div>
      )}
      {verdict ? <VerdictPanel ex={verdict} /> : null}
      {lines.length > 0 ? (
        <div className="tdy-f-ev">
          {lines.map((line, i) => (
            <div key={i} className="tdy-f-ev-r" title={[line.text, line.note].filter(Boolean).join(" · ")}>
              {line.text}
              {line.note ? <span className="tdy-f-note">{line.note}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
      {ex.kind === "question" ? <QuestionAnswer ex={ex} onAnswer={onAnswer} sentAt={sentAt} sending={sending} lead /> : null}
      {actions.length > 0 ? <FocusActions actions={actions} /> : null}
    </li>
  );
}
