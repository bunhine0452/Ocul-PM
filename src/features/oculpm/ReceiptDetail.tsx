/**
 * 자동 영수증 하나의 상세 (12-22 `{#receipt-ui}`) — 일지를 남기지 않은 대화가 한 일.
 *
 * 일지 상세(`JournalDetail`)와 같은 틀이다: 무엇이었나 → 동작 → 사실. 본문이 없다 — 왜 그렇게 했는지는 흔적에 없고,
 * 그것이 필요하면 그 대화를 이어서 묻는다. 읽음 표시도 없다(적힌 주장이 아니라 읽은 사실이다).
 */
import { forwardRef, useCallback, useLayoutEffect, type MutableRefObject } from "react";

import { toAppError } from "@/api/invoke";
import { SquareTerminal } from "@/components/Icons";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useOpenInEditor } from "@/features/shell/useOpenInEditor";
import { isConversationId, resumeConversationInTerminal } from "@/features/terminal/conversation";
import { useT } from "@/i18n";
import { tError } from "@/i18n/errors";
import type { ConversationReceipt } from "@/lib/bindings";
import { toast } from "@/lib/toast";
import { whenLabel } from "@/lib/whenLabel";
import type { JournalDetailActions } from "./JournalDetail";
import { ReceiptFacts } from "./ReceiptFacts";
import { receiptTitle } from "./receiptModel";

interface ReceiptDetailProps {
  projectId: number;
  receipt: ConversationReceipt;
  /** 화면의 키(r)가 부를 동작 — 일지 상세와 같은 자리에 꽂는다. */
  actionsRef?: MutableRefObject<JournalDetailActions | null>;
}

const nothing = () => {};

export const ReceiptDetail = forwardRef<HTMLDivElement, ReceiptDetailProps>(function ReceiptDetail(
  { projectId, receipt, actionsRef },
  ref,
) {
  const { t } = useT();
  const { state } = useWorkspace();
  const editor = useOpenInEditor(state.currentProjectRoot);
  const id = receipt.conversation;
  const resumable = isConversationId(id);
  const resume = useCallback(() => {
    if (!resumable) return;
    void resumeConversationInTerminal(projectId, id).catch((e: unknown) =>
      toast.destructive(t("terminal.openFailed", { error: tError(toAppError(e)) })),
    );
  }, [resumable, projectId, id, t]);

  useLayoutEffect(() => {
    if (!actionsRef) return;
    actionsRef.current = { toggleVerified: nothing, stepFile: nothing, resume, send: nothing };
    return () => {
      actionsRef.current = null;
    };
  }, [actionsRef, resume]);

  const title = receiptTitle(receipt, t("receipt.untitled"));
  const meta = [receipt.model ?? "Claude Code", receipt.branch].filter(Boolean).join(" · ");
  return (
    <article className="jd" ref={ref} tabIndex={-1} aria-label={title}>
      <header className="jd-head">
        <div className="jd-chips">
          <span className="chip sm hairline" title={t("receipt.autoTitle")}>
            {t("receipt.auto")}
          </span>
          <span className="jd-meta">
            <span className="mono">
              {whenLabel(receipt.started_at)} – {whenLabel(receipt.ended_at)}
            </span>
            {` · ${meta}`}
          </span>
        </div>
        <h2 className="jd-title">{title}</h2>
        {resumable ? (
          <div className="jd-actions">
            <button
              type="button"
              className="btn ghost quiet jd-act"
              title={t("receipt.resumeTitle")}
              aria-label={t("journal.resumeConversation")}
              aria-keyshortcuts="r"
              data-palette-action=""
              onClick={resume}
            >
              <SquareTerminal size={15} aria-hidden="true" />
              {t("journal.resumeConversation")}
              <kbd className="kbd">r</kbd>
            </button>
          </div>
        ) : null}
      </header>
      <ReceiptFacts receipt={receipt} title={t("receipt.facts")} onOpenFile={(p) => editor.open(p)} />
      <p className="jd-verify-note">{t("receipt.note")}</p>
    </article>
  );
});
