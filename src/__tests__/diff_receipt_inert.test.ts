// 영수증에 든 남의 글(일지 제목 · 계획 제목 · 끝 줄)의 `<` (12-13 업그레이드 라운드) — PR 설명에 그대로 넣으면
// `<Toolbar>` 는 태그로 걸러져 사라지고 `<!--` · `<details>` 는 그 뒤 영수증을 통째로 가렸다. 코드 구간 밖의 `<` 만
// `\<` 로 적고, HTML 저장은 그 역슬래시를 걷는다(복사한 것과 저장한 것이 같은 글자를 보인다).
import { beforeEach, describe, expect, it } from "vitest";

import { setLangSetting, t } from "@/i18n";
import type { DigestPlan, Receipt, TodayDigest } from "@/lib/bindings";
import { journalReceiptMarkdown, plainText, receiptMarkdown } from "@/features/diff/receipt";
import { receiptBodyHtml } from "@/features/diff/receiptHtml";

const JOURNAL = "20261213/Bugs/1000_bug_a.md";

const receipt: Receipt = {
  branch: "feat/x",
  base_label: "main",
  commits: 1,
  files: 1,
  journals: [
    { path: JOURNAL, title: "shell: dropped the <Toolbar> title <!-- hidden", kind: "bug", evidence: 2, proof: "expected <div> to equal `<span>`" },
  ],
  unrecorded: [],
};

const plan: DigestPlan = {
  plan_id: "p",
  title: "<details> plan",
  progress: 1,
  done_count: 1,
  item_count: 1,
  closable: false,
  updated_at: "2026-12-13",
  done_when: null,
  check: "pnpm test",
  last_verdict: { passed: false, summary: "1 failed <b>", ts: new Date().toISOString(), agent_id: "claude-code", item_id: "x" },
  stale_files: [],
  next: null,
};

const digest: TodayDigest = {
  plans: [plan],
  needs_user: [],
  blocked: [],
  journal_plan: [{ journal_ref: `.oculpm/journal/${JOURNAL}`, plan_id: "p", plan_title: plan.title, item_id: "x" }],
};

beforeEach(() => setLangSetting("ko"));

describe("receipt text from journals and plans", () => {
  it("escapes < outside code spans only", () => {
    expect(plainText("a <b> c")).toBe("a \\<b> c");
    expect(plainText("`<span>` to <div>")).toBe("`<span>` to \\<div>");
    // 짝 없는 백틱은 코드 구간이 아니다 — 그 뒤의 < 도 글자로.
    expect(plainText("it`s <x>")).toBe("it`s \\<x>");
    expect(plainText("no brackets")).toBe("no brackets");
  });

  it("leaves no raw tag opener in the PR markdown but the footer", () => {
    const md = receiptMarkdown(receipt, digest, t);
    expect(md).toContain("shell: dropped the \\<Toolbar> title \\<!-- hidden — expected \\<div> to equal `<span>`");
    expect(md).toContain("\\<details> plan");
    expect(md).toContain("1 failed \\<b>");
    // 코드 구간 밖에 남은 `<` 는 앱이 쓴 꼬리(`<sub>`)뿐이다.
    const outside = md.replace(/`[^`]*`/g, "").replace(/\\</g, "");
    expect(outside.match(/</g)).toEqual(["<", "<"]);
    expect(outside).toContain(`<sub>${t("diff.receipt.footer")}</sub>`);
  });

  it("escapes the journal receipt heading too", () => {
    const md = journalReceiptMarkdown(
      {
        entry: { relative_path: JOURNAL, title: "<img src=x> removed", type: "bug", agent_id: "claude-code", created_at: "2026-12-13T04:50:00+09:00", evidence: 0 },
        body: null,
        files: [],
      },
      null,
      t,
    );
    expect(md.split("\n")[0]).toBe(`### ${t("diff.receipt.title")} · \\<img src=x> removed`);
  });

  it("shows the same characters in the saved HTML — no backslash, no live tag", () => {
    const html = receiptBodyHtml(receiptMarkdown(receipt, digest, t));
    expect(html).toContain("shell: dropped the &lt;Toolbar&gt; title &lt;!-- hidden");
    expect(html).toContain("<code>&lt;span&gt;</code>");
    expect(html).toContain("&lt;details&gt; plan");
    expect(html).not.toContain("\\");
    expect(html).not.toMatch(/<(Toolbar|details|div|b>|!--)/);
  });
});
