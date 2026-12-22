/**
 * `receiptsApi` — 앱이 스스로 읽는 것 (12-22, 계획 `read-the-trail-20261222`).
 *
 * 자동 영수증(Claude Code 의 대화 기록에서 「이 대화가 무엇을 했나」)과 규칙 점검(매 대화에 실리는 글의 크기 ·
 * 없는 경로 · 처음 보는 모델). 읽기뿐이고, 쓰는 것은 「이대로 둘게요」 의 기준 하나다.
 */
import { call } from "@/api/invoke";
import { commands, type ConversationReceipts, type RulesHealth } from "@/lib/bindings";

/** 화면들이 묻는 기간 — 일지 목록의 기본 창과 같다. */
export const RECEIPT_DAYS = 14;

export const receiptsApi = {
  recent: (projectId: number, days = RECEIPT_DAYS): Promise<ConversationReceipts> =>
    call("conversation_receipts", commands.conversationReceipts(projectId, days)),

  rulesHealth: (projectId: number, model: string | null): Promise<RulesHealth> =>
    call("rules_health", commands.rulesHealth(projectId, model)),

  /** 「이대로 둘게요」 — 같은 까닭으로 다시 말하지 않는다. */
  rulesReviewed: (projectId: number, model: string | null): Promise<null> =>
    call("rules_reviewed", commands.rulesReviewed(projectId, model)),
};
