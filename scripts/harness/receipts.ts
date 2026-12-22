// 자동 영수증 · 규칙 점검의 하네스 픽스처 (12-22). 대화 기록은 이 기기에만 있고 사적이라, 실제 기록에서 뽑지 않고
// 모양이 드러나는 셋을 지어 둔다: 일지 없이 통과로 끝난 대화 · 실패한 채 끝난 대화 · 일지를 남긴 대화.
import type { ConversationReceipt, ConversationReceipts, RulesHealth } from "@/lib/bindings";
import type { Fixtures } from "./types";

const at = (nowIso: string, minutesAgo: number) => new Date(Date.parse(nowIso) - minutesAgo * 60_000).toISOString();

export function receiptsOf(fx: Fixtures, empty: boolean): ConversationReceipts {
  if (empty) return { rows: [], reading: "none", latest_model: null };
  const today = fx.workdays[fx.workdays.length - 1];
  const written = fx.journals.find((j) => j.workday === today)?.relative_path;
  const base = { model: "claude-opus-5-6", branch: "main", files_more: 0, prs: [], actions: [], journals: [], workday: today };
  const rows: ConversationReceipt[] = [
    {
      ...base,
      conversation: "11111111-2222-4333-8444-555555555501",
      title: "커밋 목록이 두 번 그려지는 것 고치기",
      started_at: at(fx.nowIso, 190),
      ended_at: at(fx.nowIso, 150),
      files: ["src/features/diff/CommitList.tsx", "src/features/diff/diff.css"],
      checks: [
        { kinds: ["types"], command: "pnpm typecheck", at: at(fx.nowIso, 158), ok: true },
        { kinds: ["test"], command: "pnpm vitest run src/__tests__/commit_list.test.tsx", at: at(fx.nowIso, 155), ok: true },
      ],
      commits: [{ sha: "a1b2c3d", subject: "fix(diff): 커밋 목록을 한 번만 그린다" }],
      prs: [198],
      actions: ["git push"],
    },
    {
      ...base,
      conversation: "11111111-2222-4333-8444-555555555502",
      title: "확장 묶음을 새 번들러로 옮기기",
      branch: "chore/bundler",
      started_at: at(fx.nowIso, 95),
      ended_at: at(fx.nowIso, 40),
      files: Array.from({ length: 15 }, (_, i) => `extension/src/panel/part-${i + 1}.ts`),
      files_more: 7,
      checks: [
        { kinds: ["lint"], command: "pnpm lint", at: at(fx.nowIso, 60), ok: null },
        { kinds: ["build"], command: "pnpm --dir extension build", at: at(fx.nowIso, 42), ok: false },
      ],
      commits: [],
    },
  ];
  if (written)
    rows.push({
      ...base,
      conversation: "11111111-2222-4333-8444-555555555503",
      title: "일지를 남긴 대화",
      started_at: at(fx.nowIso, 300),
      ended_at: at(fx.nowIso, 240),
      files: ["src/features/oculpm/JournalList.tsx"],
      checks: [{ kinds: ["test"], command: "pnpm test", at: at(fx.nowIso, 245), ok: true }],
      commits: [{ sha: "d4e5f6a", subject: "feat(journal): 목록을 다듬는다" }],
      journals: [written],
    });
  return { rows, reading: "ok", latest_model: "claude-opus-5-6" };
}

export const RULES_HEALTH: RulesHealth = {
  files: [
    { path: "CLAUDE.md", bytes: 27_400, missing: ["src/App.tsx", "docs/old-plan.md"] },
    { path: "AGENTS.md", bytes: 5_300, missing: [] },
  ],
  total: 32_700,
  reasons: ["heavy", "missing", "new_model"],
  model: "claude-opus-5-6",
  reviewed_total: null,
};
