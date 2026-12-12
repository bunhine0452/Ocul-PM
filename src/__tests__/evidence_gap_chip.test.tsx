// 등급 1 의 이유를 두 문구로 (12-12 dev-bench #no-command-wording).
//
// 화면 진단: 일지 검증 칸에 「명령 없음」 칩이 섰는데 바로 아래에 `pnpm vitest run … Tests 25 passed` 가 보였다. 등급 1 이
// 「돌린 명령이 없다」 와 「명령은 있는데 스스로 안 봤다고 적었다」(11-23 에 엄격해진 잣대)를 한 칩으로 말해서다.
// 백엔드가 이유(`evidence_gap`: 1 명령 없음 · 2 안 봤다고 적음)를 싣고, 칩 · 툴팁 · 상자 안내문 · 오늘의 이유가 그것을 따른다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { JournalEntrySummary } from "@/lib/bindings";

const BODY = "[x] Journal: split the reason\n\n## Verification\n`pnpm vitest run` Tests 25 passed. I did not look at it in the installed app.\n";

vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn(), warning: vi.fn(), destructive: vi.fn() } }));
vi.mock("@/api/oculpm", () => ({
  OculpmApiError: class extends Error {},
  oculpmApi: {
    getJournalEntry: (_pid: number, relativePath: string) =>
      Promise.resolve({
        relative_path: relativePath,
        title: "Journal: split the reason",
        body_markdown: BODY,
        evidence: 1,
        evidence_gap: 2,
        frontmatter: { files_touched: [], related: [], agent: { id: "claude-code", version: null } },
      }),
    getEntryDiffs: () => Promise.resolve([]),
    suggestRelated: () => Promise.resolve([]),
    openEntryInEditor: () => Promise.resolve(null),
    setJournalVerified: () => Promise.resolve(null),
  },
}));
vi.mock("@/components/Markdown", () => ({ Markdown: ({ children }: { children: string }) => children }));

import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { saysUnchecked } from "@/features/oculpm/evidenceState";
import { JournalDetail } from "@/features/oculpm/JournalDetail";
import { EvidenceMark, JournalRow } from "@/features/oculpm/JournalRow";
import { setLangSetting, t } from "@/i18n";
import { entry } from "./journalHarness";

beforeEach(() => setLangSetting("en"));
afterEach(cleanup);

const said = (over: Partial<JournalEntrySummary> = {}) => entry({ type: "feature", evidence: 1, evidence_gap: 2, ...over });

describe("level 1 says why", () => {
  it("only a level-1 entry whose reason is 2 says it was not checked", () => {
    expect(saysUnchecked({ evidence: 1, evidence_gap: 2 })).toBe(true);
    expect(saysUnchecked({ evidence: 1, evidence_gap: 1 })).toBe(false);
    expect(saysUnchecked({ evidence: 1 })).toBe(false);
    expect(saysUnchecked({ evidence: 2, evidence_gap: 2 })).toBe(false);
  });

  it("the warn chip names the reason, with its own tooltip", () => {
    const chip = render(<EvidenceMark state="missing" level={1} gap={2} />).container.querySelector(".chip.sm.warn")!;
    expect(chip.textContent).toBe(t("journal.verify.saysUnchecked"));
    expect(chip.getAttribute("title")).toBe(t("journal.evidence.saysUncheckedTitle"));
    cleanup();
    const plain = render(<EvidenceMark state="missing" level={1} gap={1} />).container.querySelector(".chip.sm.warn")!;
    expect(plain.textContent).toBe(t("journal.verify.noCommand"));
  });

  it("the journal list row carries the same words, in amber", () => {
    const row = render(<JournalRow entry={said()} selected={false} onSelect={vi.fn()} />).container;
    const word = row.querySelector(".jl-mk .is-warn")!;
    expect(word.textContent).toBe(t("journal.verify.saysUnchecked"));
    expect(word.getAttribute("title")).toBe(t("journal.evidence.saysUncheckedTitle"));
  });

  it("the detail's verification box does not say 「No command」 above a passing command", async () => {
    const { findByText, queryByText, container } = render(
      <WorkspaceProvider projectId={1}>
        <JournalDetail projectId={1} entry={said()} planLinks={[]} onOpenDiff={() => {}} onOpenRelated={() => {}} />
      </WorkspaceProvider>,
    );
    expect(await findByText(t("journal.verify.saysUncheckedNote"))).toBeInTheDocument();
    const head = container.querySelector(".jd-vh")!;
    expect(head.textContent).toContain(t("journal.verify.saysUnchecked"));
    expect(queryByText(t("journal.verify.noCommand"))).toBeNull();
    expect(queryByText(t("journal.verify.claimOnly"))).toBeNull();
    expect(container.querySelector(".jd-vp")?.textContent).toContain("Tests 25 passed");
  });
});
