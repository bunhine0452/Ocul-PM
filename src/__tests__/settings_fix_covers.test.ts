// 설정 맨 위 「고칠 것」 — 원인이 선 줄에 그 결과는 따로 서지 않는다 (tech-backlog #love-fix-dup).
//
// 플러그인이 꺼졌으면(`ClaudePluginRow`) 「플러그인 신호 없음」(`JournalHealth`)은 그 결과다. 둘이 나란히 서서 고칠 것이
// 둘로 읽혔다. 원인 쪽이 `covers` 로 결과의 열쇠를 말하고, 줄은 덮인 것을 뺀다. 원인이 사라지면 결과는 다시 선다.
import { describe, expect, it } from "vitest";

import { visibleFixes, type PrefsFix } from "@/features/settings/prefsUi";

const fix = (label: string, over: Partial<PrefsFix> = {}): PrefsFix => ({ section: "agents", label, detail: "d", ...over });

describe("visibleFixes", () => {
  it("drops a fix that another fix names as its consequence", () => {
    const fixes = new Map<string, PrefsFix>([
      ["journalHooks", fix("journals", { detail: "no plugin signal" })],
      ["claude", fix("Claude Code", { detail: "turned off", covers: ["journalHooks"] })],
    ]);
    expect(visibleFixes(fixes).map(([k]) => k)).toEqual(["claude"]);
  });

  it("keeps the consequence when its cause is not reported (plugin connected but old)", () => {
    const fixes = new Map<string, PrefsFix>([
      ["journalHooks", fix("journals")],
      ["claude", fix("Claude Code", { detail: "4.3.0 → 4.4.0", mono: true })],
    ]);
    expect(visibleFixes(fixes).map(([k]) => k)).toEqual(["journalHooks", "claude"]);
  });

  it("keeps both rows of one line apart by the reporter's key, in report order", () => {
    const fixes = new Map<string, PrefsFix>([
      ["journalWatcher", fix("journals", { detail: "live updates off" })],
      ["journalHooks", fix("journals", { detail: "no plugin signal" })],
    ]);
    const out = visibleFixes(fixes);
    expect(out.map(([k]) => k)).toEqual(["journalWatcher", "journalHooks"]);
    expect(new Set(out.map(([k]) => k)).size).toBe(2);
  });

  it("a fix cannot hide itself", () => {
    const fixes = new Map<string, PrefsFix>([["claude", fix("Claude Code", { covers: ["claude"] })]]);
    expect(visibleFixes(fixes)).toHaveLength(1);
  });
});
