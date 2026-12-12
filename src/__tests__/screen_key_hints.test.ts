/**
 * 일지 · 계획의 키 안내 한 줄 (12-12 #key-hints-all) — 오늘 · 변경에만 있던 것을 같은 컴포넌트로 두 화면에도.
 * 글은 사전 한 줄이고, 그 줄의 키는 단축키 표의 그 화면 묶음(화면의 keydown 이 실제로 듣는 키를 옮겨 적은 표 —
 * `shortcutRegistry` 머리 주석)에 있는 키만이다. 화면이 키를 걷으면 이 시험이 안내의 거짓말을 잡는다.
 */
import { describe, expect, it } from "vitest";

import { parseKeyHints } from "@/components/KeyHints";
import { en } from "@/i18n/en";
import { ko } from "@/i18n/ko";
import { buildShortcutGroups } from "@/lib/shortcutRegistry";

const JOURNAL = [["j", "k"], ["/"], ["v"], ["u"], ["[", "]"], ["r"]];
const PLAN = [["j", "k"], ["[", "]"], ["r"]];

/**
 * 단축키 표 한 묶음이 적은 한 글자 키 — 「j / k · ↑ / ↓」 → j k ↑ ↓, 「/ · ⌘F」 → /. ` / ` 는 짝의 가름이고 ` · ` 는 다른
 * 길의 가름이라(표의 표기 규칙), 줄 머리나 ` · ` 뒤에 선 `/` 만 키다.
 */
function sheetKeys(groupId: string): Set<string> {
  const group = buildShortcutGroups().find((g) => g.id === groupId)!;
  const keys = new Set<string>();
  for (const row of group.rows) {
    const tokens = row.keys.split(/\s+/);
    tokens.forEach((tok, i) => {
      if (tok === "·" || (tok === "/" && i > 0 && tokens[i - 1] !== "·")) return;
      if ([...tok].length === 1) keys.add(tok);
    });
  }
  return keys;
}

describe.each([
  ["ko", ko],
  ["en", en],
] as const)("journal · plan key hints (%s)", (_name, dict) => {
  it("finds the same keys in both languages", () => {
    expect(parseKeyHints(dict["journal.keysHint"]).map((g) => g.keys)).toEqual(JOURNAL);
    expect(parseKeyHints(dict["plan.keysHint"]).map((g) => g.keys)).toEqual(PLAN);
  });

  it("never leaves a group without a meaning", () => {
    for (const key of ["journal.keysHint", "plan.keysHint"] as const) {
      for (const g of parseKeyHints(dict[key])) expect(g.label, `${key}: ${g.keys.join(" ")}`).not.toBe("");
    }
  });
});

describe("the hint shows only keys the screen listens to", () => {
  it.each([
    ["journal", JOURNAL],
    ["planner", PLAN],
  ] as const)("%s — every hinted key is in that screen's shortcut sheet", (id, groups) => {
    const listened = sheetKeys(id);
    for (const k of groups.flat()) expect(listened, `${id}: ${k}`).toContain(k);
  });
});
