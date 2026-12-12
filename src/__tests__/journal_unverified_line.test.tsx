// 일지 검증 칸의 `미확인:` 줄 (12-12 dev-bench #unverified-line, 템플릿 v22).
//
// 확인 못 한 것은 문장 속에 숨기지 말고 `## 검증` 안의 `미확인: <확인 못 한 것>` 줄로 적는다. 상세는 그 줄을 결과 줄과
// 섞지 않고 「사람이 볼 것」 으로 따로 세운다 — 경고(호박)가 아니라 중립이다. 규칙은 `oculpm/evidence.rs` 와 같은
// 사례표(`src-tauri/src/git/receipt_cases.json` 의 unverified)를 따른다.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

const BODY =
  // i18n-ignore-next-line -- 일지 본문 재료 (표시 문자열 아님)
  "[x] Journal: show what was not checked\n\n## Verification\n- `pnpm test` 12 passed\n- Unverified: the installed app on Windows\n- 미확인: 없음\n";

vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn(), warning: vi.fn(), destructive: vi.fn() } }));
vi.mock("@/api/oculpm", () => ({
  OculpmApiError: class extends Error {},
  oculpmApi: {
    getJournalEntry: (_pid: number, relativePath: string) =>
      Promise.resolve({
        relative_path: relativePath,
        title: "Journal: show what was not checked",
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
import { JournalDetail } from "@/features/oculpm/JournalDetail";
import { isUnverifiedLine, unverifiedLines, verificationLines } from "@/features/oculpm/verification";
import { setLangSetting, t } from "@/i18n";
import { entry } from "./journalHarness";

beforeEach(() => setLangSetting("en"));
afterEach(cleanup);

const shared = JSON.parse(
  readFileSync(resolve(__dirname, "../../src-tauri/src/git/receipt_cases.json"), "utf8"),
) as { unverified: { body: string; lines: string[] }[] };

describe("the Unverified: line", () => {
  it.each(shared.unverified)("reads the same lines as the app's parser: $body", (c) => {
    expect(unverifiedLines(c.body)).toEqual(c.lines);
  });

  it("is not a result line, and reads CRLF bodies too", () => {
    expect(verificationLines(BODY)).toEqual(["pnpm test 12 passed"]);
    // i18n-ignore-next-line -- 일지 본문 재료 (표시 문자열 아님)
    expect(isUnverifiedLine("**미확인:** 실기기")).toBe(true);
    // i18n-ignore-next-line -- 일지 본문 재료 (표시 문자열 아님)
    expect(isUnverifiedLine("cargo test 통과")).toBe(false);
    // i18n-ignore-next-line -- 일지 본문 재료 (표시 문자열 아님)
    expect(unverifiedLines("## 검증\r\n미확인: 실기기\r\n")).toEqual(["실기기"]);
  });

  it("stands apart at the foot of the verification panel — an amber 「Unverified」 chip and the sentence (12-13)", async () => {
    const { findByText, container } = render(
      <WorkspaceProvider projectId={1}>
        <JournalDetail
          projectId={1}
          entry={entry({ type: "feature", evidence: 1, evidence_gap: 2 })}
          planLinks={[]}
          onOpenDiff={() => {}}
          onOpenRelated={() => {}}
        />
      </WorkspaceProvider>,
    );
    const chip = await findByText(t("journal.verify.unverifiedChip"), { selector: ".chip" });
    // 확인 못 한 것은 호박(영수증 규칙 1 · 시안 2판) — 결과 줄 아래, 판 안의 따로 선 칸.
    expect(chip.classList.contains("warn")).toBe(true);
    const block = chip.closest(".jd-vunk")!;
    expect(block.closest(".jd-vp")).not.toBeNull();
    expect(block.textContent).toContain("the installed app on Windows");
    // i18n-ignore-next-line -- 일지 본문 재료 (표시 문자열 아님)
    expect(block.textContent).not.toContain("없음");
    expect(container.querySelector(".jd-vrows")?.textContent ?? "").not.toContain("Unverified");
  });
});
