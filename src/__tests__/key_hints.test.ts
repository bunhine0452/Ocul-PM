/**
 * 키 안내 한 줄(`components/KeyHints`)은 사전의 글을 그대로 받아 키와 뜻을 가른다 (12-05).
 * 두 글자 낱말을 키로 세면 오늘 화면의 마지막 묶음이 키 둘로 섰다 — 키는 ASCII 한두 글자이거나 조합 기호로 시작한다.
 */
import { describe, expect, it } from "vitest";

import { keyCaps, parseKeyHints } from "@/components/KeyHints";
import { en } from "@/i18n/en";
import { ko } from "@/i18n/ko";

// 오늘(12-13 시안 2판) — 그 화면이 실제로 듣는 키만: j k · ↩ · ⌘↩(행 안) · v(검증 없는 일지 행) · ⌘E · ⌘K(앱 어디서나).
// ↩ 는 ASCII 가 아니라 키로 셀지 뜻의 첫 글자로 둘지가 `KeyHints` 의 몫이다 — 여기서는 어느 쪽이든 그 묶음의 첫 토큰을 본다.
const TODAY = ["j k", "↩", "⌘↩", "v", "⌘E", "⌘K"];
const leadOf = (g: { keys: string[]; label: string }) => (g.keys.length > 0 ? g.keys.join(" ") : g.label.split(" ")[0]);
const DIFF = [["j", "k"], ["n", "p"], ["[", "]"], ["⌥n"], ["v"], ["c"]];
const DIFF_END = [["⌘E"], ["⌘K"]];

describe.each([
  ["ko", ko],
  ["en", en],
] as const)("key hints (%s)", (_name, dict) => {
  it("finds the same keys in both languages", () => {
    expect(parseKeyHints(dict["today.kbd.hint"]).map(leadOf)).toEqual(TODAY);
    expect(parseKeyHints(dict["diff.keysHint"]).map((g) => g.keys)).toEqual(DIFF);
    expect(parseKeyHints(dict["diff.keysHintEnd"]).map((g) => g.keys)).toEqual(DIFF_END);
  });

  it("never leaves a group without a meaning", () => {
    for (const key of ["today.kbd.hint", "diff.keysHint", "keys.globalHint", "diff.keysHintEnd"] as const) {
      for (const g of parseKeyHints(dict[key])) expect(g.label, `${key}: ${g.keys.join(" ")}`).not.toBe("");
    }
  });
});

// 키캡 (12-13 시안 2판) — 글쇠 하나에 캡 하나. 조합 기호는 저마다 캡이고, 맥 밖에서 `t()` 가 바꾼 `Ctrl+E` 도 같다.
describe("keycaps", () => {
  it("splits a chord into one cap per key", () => {
    expect(keyCaps("⌘E")).toEqual(["⌘", "E"]);
    expect(keyCaps("⇧⌘D")).toEqual(["⇧", "⌘", "D"]);
    expect(keyCaps("⌥n")).toEqual(["⌥", "n"]);
    expect(keyCaps("Ctrl+Shift+D")).toEqual(["Ctrl", "Shift", "D"]);
  });

  it("leaves a plain key alone — `+` and `[` are keys too", () => {
    expect(keyCaps("j")).toEqual(["j"]);
    expect(keyCaps("+")).toEqual(["+"]);
    expect(keyCaps("[")).toEqual(["["]);
  });

  it("reads a localized chord as a key, not as the meaning", () => {
    expect(parseKeyHints("Ctrl+E next · Ctrl+K all actions").map((g) => g.keys)).toEqual([["Ctrl+E"], ["Ctrl+K"]]);
  });
});
