/**
 * 설정 맨 위 「고칠 것」 의 항목 단추 — 눌리는 영역 24px (12-13 화면 측정: 104×18).
 *
 * 글자 줄(13px 글자, 줄 높이 18px)만이 단추였다. 위아래로 3px 씩 넓히고 같은 만큼 당겨(음수 여백) 줄의 높이와
 * 자리는 그대로 둔다. jsdom 은 크기를 재지 못하니 규칙의 글자를 본다 — 넓힌 만큼 당기지 않으면 줄이 6px 높아진다.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "..", "features", "settings", "prefs.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, " ");

describe("the fix link's hit area", () => {
  it("grows 3px above and below the 18px line and pulls back by the same amount", () => {
    const rule = /\.prefs-fix\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/padding:\s*3px 0\s*;/);
    expect(rule).toMatch(/margin:\s*-3px 0\s*;/);
  });
});
