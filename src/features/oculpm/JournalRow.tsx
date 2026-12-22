import { memo, type ReactNode } from "react";
import { CheckMark } from "@/components/Icons";
import { agentLabel } from "@/features/today/agentColor";
import { useT } from "@/i18n";
import type { ConversationReceipt, JournalEntrySummary } from "@/lib/bindings";
import { evidenceStateOf, saysUnchecked, type EvidenceState } from "./evidenceState";
import { checksState } from "./receiptModel";
import { TRIGGER_META } from "./triggerMeta";

// 작업 일지 목록의 한 줄 (4.0 → 11-15 → 12-13 시안 2판) — 원장 한 줄 「시각 · 제목 · 예외 낱말」. 시각은 왼쪽 고정 칸
// (기계 글씨), 제목은 두 줄까지, 오른쪽에는 예외(검증 없음 · 명령 없음 · 안 봤다고 적음 · 열림 · 중단 · 파싱 경고)만
// 낱말로 선다. 증거가 선 일지는 아무 표시도 없다 — 통과는 조용하다(영수증 규칙 1). 예전엔 증거가 선 줄은 한 줄 ·
// 예외 줄은 두 줄(이유 칩 + 종류 메타)이라 줄 높이가 둘이었고, 760 창에서는 한 줄 제목이 전부 잘렸다.
// 줄은 listbox 의 option 이다(고른 줄만 Tab 이 멈춘다 — 로빙 tabindex). 키는 화면 컨테이너가 듣는다.

/**
 * 제목의 인라인 마크다운 표식을 벗긴다 — 에이전트는 첫 줄에도 `**강조**` 와 `` `코드` `` 를 쓰는데,
 * 목록의 한 줄에서 그 별표와 억음부호는 뜻이 아니라 얼룩이다.
 */
export function plainTitle(title: string): string {
  return title.replace(/\*\*|__|`/g, "");
}

/** ISO 8601 `created_at` 에서 HH:MM. */
export function timeLabel(createdAt: string): string {
  const m = /T(\d{2}:\d{2})/.exec(createdAt);
  return m ? m[1] : "";
}

/** ISO 8601 `created_at` 에서 「M/D」 — 날짜 머리가 없는 관련도 순서의 오른쪽 칸. */
function shortDate(createdAt: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(createdAt);
  return m ? `${Number(m[1])}/${Number(m[2])}` : "";
}

/**
 * 증거 표시 — 경고는 칩, 통과는 체크 하나. 요구하지 않는 유형은 아무것도 안 그린다.
 *
 * 출처를 말한다(11-23 love-round #verdict-honesty-badge): 같은 「검증 없음」 이라도 검증을 아예 안 적은 것과, 적었지만
 * 돌린 명령 · 결과 끝 줄이 없는 것(에이전트의 말뿐)은 다르다. `level` 1 이면 상세의 검증 상자와 같은 말 「명령 없음」 을
 * 같은 호박 칩으로 — 새 칩을 만들지 않는다(영수증 규칙 4). ✓ 는 누가 세웠는지(명령 결과 · 사람이 읽음)를 이름에 싣는다.
 */
export function EvidenceMark({ state, level, gap }: { state: EvidenceState; level?: number; gap?: number | null }) {
  const { t } = useT();
  if (state === "missing") {
    // 등급 1 의 이유를 가른다(12-12) — 명령은 돌렸는데 스스로 안 봤다고 적은 일지에 「명령 없음」 은 거짓이다.
    if (level === 1 && saysUnchecked({ evidence: level, evidence_gap: gap })) {
      return (
        <span className="chip sm warn" title={t("journal.evidence.saysUncheckedTitle")}>
          {t("journal.verify.saysUnchecked")}
        </span>
      );
    }
    if (level === 1) {
      return (
        <span className="chip sm warn" title={t("journal.evidence.wordsTitle")}>
          {t("journal.verify.noCommand")}
        </span>
      );
    }
    return <span className="chip sm warn">{t("journal.evidence.missing")}</span>;
  }
  if (state === "command" || state === "confirmed") {
    const label = state === "command" ? t("entry.evidence.command") : t("entry.verified");
    const title = state === "command" ? t("journal.evidence.commandTitle") : label;
    return (
      <span className="jl-ok" role="img" aria-label={label} title={title}>
        <CheckMark size={13} />
      </span>
    );
  }
  return null;
}

/** 검색어의 낱말을 굵게 — 색은 없다(영수증 규칙 1). */
function highlight(text: string, query: string | undefined): ReactNode {
  const words = (query ?? "")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length === 0) return text;
  const re = new RegExp(`(${words.join("|")})`, "gi");
  return text.split(re).map((part, i) => (i % 2 === 1 ? <b key={i}>{part}</b> : part));
}

interface JournalRowProps {
  entry: JournalEntrySummary;
  selected: boolean;
  onSelect: (entry: JournalEntrySummary) => void;
  /** 목록에 에이전트가 둘 이상인가 — 하나면 툴팁에도 이름을 쓰지 않는다 (화면 검사 {#journal-list}). */
  showAgent?: boolean;
  /** 일지가 아니라 자동 영수증의 줄이면 그 영수증 — 오른쪽 낱말이 「자동」 이 된다. */
  receipt?: ConversationReceipt;
  /** 검색 발췌 — 있으면 제목 아래 한 줄이 「왜 걸렸는가」 를 말한다. */
  excerpt?: string;
  /** 발췌에서 굵게 할 검색어. */
  query?: string;
  /** 왼쪽 칸에 시각 대신 날짜 — 날짜 머리가 없는 관련도 순서. */
  withDate?: boolean;
  /** 로빙 tabindex — 고른 줄 하나만 Tab 이 멈춘다. */
  tabbable?: boolean;
}

/**
 * 줄 오른쪽의 예외 낱말 — 증거(검증 없음 · 명령 없음 · 안 봤다고 적음, 호박) · 상태(열림 · 중단, 회색) · 파싱 경고(호박).
 * 증거 낱말은 상세의 검증 판 머리 · 오늘 화면과 같은 말이다(영수증 규칙 4 — `EvidenceMark` 와 같은 사전 열쇠).
 */
function exceptionWords(entry: JournalEntrySummary, t: ReturnType<typeof useT>["t"]): Array<{ text: string; warn: boolean; title?: string }> {
  const out: Array<{ text: string; warn: boolean; title?: string }> = [];
  if (evidenceStateOf(entry) === "missing") {
    if (saysUnchecked(entry)) out.push({ text: t("journal.verify.saysUnchecked"), warn: true, title: t("journal.evidence.saysUncheckedTitle") });
    else if (entry.evidence === 1) out.push({ text: t("journal.verify.noCommand"), warn: true, title: t("journal.evidence.wordsTitle") });
    else out.push({ text: t("journal.evidence.missing"), warn: true });
  }
  if (entry.status !== "done") out.push({ text: entry.status === "abandoned" ? t("entry.status.abandoned") : t("entry.status.open"), warn: false });
  if (entry.parse_ok === false) out.push({ text: t("entry.parseWarnShort"), warn: true });
  return out;
}

/** 영수증 줄의 낱말 — 실패한 채 끝난 확인(빨강, 오늘 판과 같은 색) · 이 줄이 일지가 아니라는 「자동」(회색). */
function receiptWords(receipt: ConversationReceipt, t: ReturnType<typeof useT>["t"]): Array<{ text: string; warn: boolean; bad?: boolean; title?: string }> {
  const auto = { text: t("receipt.auto"), warn: false, title: t("receipt.autoTitle") };
  return checksState(receipt) === "fail" ? [{ text: t("receipt.fail"), warn: false, bad: true }, auto] : [auto];
}

export const JournalRow = memo(function JournalRow({
  entry,
  selected,
  onSelect,
  showAgent = true,
  receipt,
  excerpt,
  query,
  withDate = false,
  tabbable = false,
}: JournalRowProps) {
  const { t } = useT();
  const title = plainTitle(entry.title) || entry.slug;
  const kind = TRIGGER_META[entry.type] ?? TRIGGER_META.chore;
  // 원장 줄은 「시각 · 제목」 뿐이다(12-13) — 종류 · 에이전트 · 파일 수는 제목의 툴팁에 남긴다(제목의 「영역:」 머리가
  // 종류보다 먼저 무엇인지 말한다).
  const tip = [
    title,
    [receipt ? t("receipt.autoTitle") : t(kind.labelKey), showAgent ? agentLabel(entry.agent_id) : "", entry.files_count > 0 ? t("journal.row.files", { n: entry.files_count }) : ""]
      .filter(Boolean)
      .join(" · "),
  ].join("\n");
  const words: ReturnType<typeof receiptWords> = receipt ? receiptWords(receipt, t) : exceptionWords(entry, t);
  return (
    <div
      role="option"
      aria-selected={selected}
      tabIndex={tabbable ? 0 : -1}
      className="jl-item"
      data-path={entry.relative_path}
      onClick={() => onSelect(entry)}
    >
      <span className="jl-when">{withDate ? shortDate(entry.created_at) : timeLabel(entry.created_at)}</span>
      <span className="jl-ti" title={tip}>
        {title}
      </span>
      <span className="jl-mk">
        {words.map((w) => (
          <span key={w.text} className={w.bad ? "is-bad" : w.warn ? "is-warn" : undefined} title={w.title}>
            {w.text}
          </span>
        ))}
      </span>
      {excerpt ? <span className="jl-excerpt">{highlight(excerpt, query)}</span> : null}
    </div>
  );
});
