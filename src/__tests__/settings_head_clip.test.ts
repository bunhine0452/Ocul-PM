/**
 * 설정 묶음 머리의 동작 단추가 잘리지 않는다 (12-13 화면 측정: `div.sec-head.prefs-head [824<836]`).
 *
 * 머리의 동작 칸(`.prefs-head-act`)은 줄의 동작 칸처럼 단추 안 여백만큼 오른쪽 선 밖으로 나간다(음수 여백). 그런데
 * 머리는 `.sec-head` 라 넘침을 자른다(`overflow: hidden`) — 단추의 오른쪽 12px(가리킴 면 · 포커스 테)가 잘렸다.
 * 음수 여백을 두는 한 설정 머리는 넘침을 풀어야 한다. jsdom 은 재지 못하니 두 규칙이 함께 있는지를 본다.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, " ");
const prefs = strip(readFileSync(join(__dirname, "..", "features", "settings", "prefs.css"), "utf8"));
const primitives = strip(readFileSync(join(__dirname, "..", "styles", "primitives.css"), "utf8"));

describe("settings section head", () => {
  it("does not clip the action that hangs past its right edge", () => {
    // 전제 둘 — 머리 한 모양은 넘침을 자르고, 설정 머리의 동작 칸은 밖으로 나간다.
    expect(/\.sec-head\s*\{([^}]*)\}/.exec(primitives)?.[1]).toMatch(/overflow:\s*hidden/);
    expect(prefs).toMatch(/\.prefs-head-act\s*\{\s*margin-right:\s*calc\(-1 \* var\(--space-5\)\)/);
    // 그러니 설정 머리는 푼다 — 머리 한 모양보다 센 선택자로(불러오는 차례에 기대지 않는다).
    expect(prefs).toMatch(/\.sec-head\.prefs-head\s*\{\s*overflow:\s*visible;?\s*\}/);
  });
});
