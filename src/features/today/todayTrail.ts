/**
 * 앱이 대화 기록에서 읽은 것이 오늘 화면에서 하는 일 (12-22, 계획 `read-the-trail-20261222`).
 *
 * 「오늘 한 일」 에 끼울 영수증 · 실패한 채 끝난 대화의 동작 · 규칙 점검의 동작. 화면(`TodayScreenV2`)이 부른다.
 */
import { conversationOfPath, receiptEntry, receiptPath, unwritten } from "@/features/oculpm/receiptModel";
import type { useT } from "@/i18n";
import type { ConversationReceipt, JournalEntrySummary } from "@/lib/bindings";
import { compareIsoDesc, formatBytes } from "@/lib/format";
import type { TodayException } from "./todayModel";
import { rulesMissing, type RowAction } from "./todayRowText";

type T = ReturnType<typeof useT>["t"];
type Of<K extends TodayException["kind"]> = Extract<TodayException, { kind: K }>;

interface Busy {
  run: (id: string, fn: () => Promise<unknown>) => Promise<void>;
  has: (id: string) => boolean;
}

/** 오늘 일지와, 일지를 남기지 않은 오늘 대화의 영수증 — 최신 먼저 한 줄로. */
export function todayWork(
  entries: readonly JournalEntrySummary[],
  rows: readonly ConversationReceipt[],
  workday: string | null,
  untitled: string,
): { entries: JournalEntrySummary[]; receipts: ReadonlyMap<string, ConversationReceipt> } {
  const today = unwritten(rows).filter((r) => r.workday === workday);
  const merged = [...entries, ...today.map((r) => receiptEntry(r, untitled))];
  return {
    entries: today.length > 0 ? merged.sort((a, b) => compareIsoDesc(a.created_at, b.created_at)) : merged,
    receipts: new Map(today.map((r) => [receiptPath(r.conversation), r])),
  };
}

/** 실패한 채 끝난 대화 — 지금 코드에서 다시 돌려 보고 고치게 하거나, 그 대화의 영수증을 연다. */
export function redEndActions(
  ex: Of<"redEnd">,
  h: { busy: Busy; run: (prompt: string) => Promise<boolean>; open: (e: Pick<JournalEntrySummary, "relative_path">) => void; t: T },
): RowAction[] {
  const { receipt, checks } = ex.end;
  const id = `fix:${ex.key}`;
  const command = checks.map((c) => c.command).join(" && ");
  // 일지를 남긴 대화면 그 일지로 간다 — 목록에 그 대화는 일지로 서 있다.
  const path = receipt.journals[receipt.journals.length - 1] ?? receiptPath(receipt.conversation);
  return [
    {
      id,
      label: h.t("today.check.fix"),
      busy: h.busy.has(id),
      busyLabel: h.t("today.busy.opening"),
      run: () => void h.busy.run(id, () => h.run(h.t("today.check.redEndPrompt", { command, id: receipt.conversation }))),
    },
    {
      id: "open",
      label: conversationOfPath(path) ? h.t("today.check.openReceipt") : h.t("today.check.openJournal"),
      run: () => h.open({ relative_path: path }),
    },
  ];
}

/** 규칙 다시 보기 — Claude 에게 덜어내게 하거나, 이대로 둔다. */
export function rulesActions(
  ex: Of<"rules">,
  h: { busy: Busy; run: (prompt: string) => Promise<boolean>; keep: (model: string | null) => Promise<void>; t: T },
): RowAction[] {
  const { health } = ex;
  const trim = `trim:${ex.key}`;
  const keep = `keep:${ex.key}`;
  return [
    {
      id: trim,
      label: h.t("today.rules.trim"),
      busy: h.busy.has(trim),
      busyLabel: h.t("today.busy.opening"),
      run: () =>
        void h.busy.run(trim, async () => {
          if (await h.run(trimPrompt(h.t, health))) await h.keep(health.model);
        }),
    },
    { id: keep, label: h.t("today.rules.keep"), busy: h.busy.has(keep), run: () => void h.busy.run(keep, () => h.keep(health.model)) },
  ];
}

/** 규칙을 덜어내 달라는 프롬프트 — 무엇을 빼고 무엇을 남길지의 기준을 함께 준다. 설정의 단추도 같은 글이다. */
export function trimPrompt(t: T, health: Of<"rules">["health"]): string {
  const files = health.files.map((f) => `${f.path} (${formatBytes(f.bytes)})`).join(", ");
  const missing = rulesMissing(health);
  return [t("today.rules.trimPrompt", { files }), missing.length > 0 ? t("today.rules.trimMissing", { paths: missing.slice(0, 20).join(", ") }) : ""]
    .filter(Boolean)
    .join(" ");
}
