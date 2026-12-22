/**
 * 「오늘 지나간 길」 (12-22) — 오늘 끝난 작업을 시간순으로. 줄마다 지도의 핀이 서고 핀 안에 파일 수가 든다.
 *
 * 일지를 남긴 작업과, 남기지 않아 앱이 읽어 세운 대화(영수증)가 한 줄로 선다. 한 번에 `WORK_LIMIT` 줄까지만 그린다:
 * 하루 300건인 날 300줄(DOM 3,009개)이 섰다(11-22).
 */
import { useLayoutEffect, useRef, useState } from "react";

import { Pin } from "@/features/map/Pin";
import { evidenceStateOf, saysUnchecked } from "@/features/oculpm/evidenceState";
import { checksState } from "@/features/oculpm/receiptModel";
import { useT } from "@/i18n";
import type { ConversationReceipt, JournalEntrySummary } from "@/lib/bindings";
import { clockOf } from "@/lib/whenLabel";

/** 한 번에 그리는 줄 수 — 넘는 만큼은 「N건 더 보기」 가 이만큼씩 더 그린다. */
export const WORK_LIMIT = 30;

type T = ReturnType<typeof useT>["t"];

/** 확인의 결과 한 마디 — 말할 것이 없으면 `null`. */
function proofOf(t: T, entry: JournalEntrySummary, receipt?: ConversationReceipt): { text: string; tone?: "bad" | "warn" } | null {
  if (receipt) {
    const state = checksState(receipt);
    if (state === "fail") return { text: t("today.trail.failed"), tone: "bad" };
    return state === "pass" ? { text: t("today.trail.passed") } : null;
  }
  const state = evidenceStateOf(entry);
  if (state === "command") return { text: t("entry.evidence.command") };
  if (state === "confirmed") return { text: t("entry.verified") };
  if (state !== "missing") return null;
  if (saysUnchecked(entry)) return { text: t("journal.verify.saysUnchecked"), tone: "warn" };
  return { text: entry.evidence === 1 ? t("journal.verify.noCommand") : t("journal.evidence.missing"), tone: "warn" };
}

export function TodayRoute({
  entries,
  receipts,
  teammates,
  onOpenEntry,
}: {
  /** 오늘 일지와, 일지를 남기지 않은 대화의 영수증 — 최신 먼저. */
  entries: readonly JournalEntrySummary[];
  receipts: ReadonlyMap<string, ConversationReceipt>;
  /** 동료가 git 으로 더한 일지 — 경로 → 그 사람. 내 에이전트의 일이 아니라 그 줄에 이름을 쓴다. */
  teammates?: ReadonlyMap<string, string>;
  onOpenEntry: (e: JournalEntrySummary) => void;
}) {
  const { t } = useT();
  const [limit, setLimit] = useState(WORK_LIMIT);
  const list = useRef<HTMLUListElement>(null);
  const focusAt = useRef<number | null>(null);
  // 손잡이를 키보드로 눌렀으면 새로 그린 첫 줄로 — 손잡이가 사라져 포커스가 body 로 떨어지지 않게.
  useLayoutEffect(() => {
    const at = focusAt.current;
    if (at == null) return;
    focusAt.current = null;
    list.current?.querySelectorAll<HTMLElement>(".tdy-ent")[at]?.focus();
  }, [limit]);
  const shown = entries.slice(0, limit);
  const hidden = entries.length - shown.length;
  return (
    <section className="tdy-card tdy-trail" aria-labelledby="tdy-work-h">
      <h2 className="tdy-h">
        <span id="tdy-work-h">{t("today.trail.title")}</span> <span className="tdy-cnt">{entries.length}</span>
      </h2>
      <ul className="tdy-ents" ref={list}>
        {shown.map((entry) => {
          const mate = teammates?.get(entry.relative_path);
          const proof = proofOf(t, entry, receipts.get(entry.relative_path));
          return (
            <li key={entry.relative_path}>
              <button type="button" className="tdy-ent" data-entry={entry.relative_path} title={entry.title} onClick={() => onOpenEntry(entry)}>
                <Pin tone={proof?.tone === "bad" ? "bad" : "done"}>{entry.files_count > 0 ? entry.files_count : null}</Pin>
                <span className="tdy-ent-ti">{entry.title}</span>
                <span className="tdy-ent-sub">
                  <time className="mono">{clockOf(entry.created_at)}</time>
                  {mate ? ` · ${t("today.check.teammate", { name: mate })}` : null}
                  {proof ? (
                    <>
                      {" · "}
                      <span data-tone={proof.tone}>{proof.text}</span>
                    </>
                  ) : null}
                  <span className="tdy-sr"> · {t("today.work.files", { n: entry.files_count })}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {hidden > 0 ? (
        <button
          type="button"
          className="tdy-more"
          onClick={(ev) => {
            if (document.activeElement === ev.currentTarget) focusAt.current = shown.length;
            setLimit((n) => n + WORK_LIMIT);
          }}
        >
          {t("journal.rowMore", { n: Math.min(WORK_LIMIT, hidden) })}
        </button>
      ) : null}
    </section>
  );
}
