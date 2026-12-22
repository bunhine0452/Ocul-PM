/** One automatic receipt (`conversation_receipts`) for tests. English only: lint:i18n reads test files too. */
import type { ConversationReceipt } from "@/lib/bindings";

export function receipt(over: Partial<ConversationReceipt> = {}): ConversationReceipt {
  return {
    conversation: "11111111-2222-4333-8444-555555555501",
    title: "Fix the commit list",
    model: "claude-opus-5-6",
    branch: "main",
    started_at: "2026-12-22T09:00:00Z",
    ended_at: "2026-12-22T10:00:00Z",
    workday: "20261222",
    files: ["src/a.ts"],
    files_more: 0,
    checks: [],
    commits: [],
    prs: [],
    actions: [],
    journals: [],
    ...over,
  };
}
