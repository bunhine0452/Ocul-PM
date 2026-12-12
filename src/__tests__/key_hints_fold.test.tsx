// 키 안내 바닥줄이 좁을 때 접히는 법 (12-13) — 760 폭 일지 화면에서 오른쪽 끝의 ⌘K 캡이 창 밖으로 잘렸다.
// 화면의 키는 제 칸(.key-hints-main)에서 뒤에서부터 묶음째 접히고, 어디서나 듣는 둘(.key-hints-end)은 줄지 않는다.
// 되돌리면 깨진다: 왼쪽 묶음을 줄의 직계로 되돌리기, 칸의 꺾임 · 가림 · 줄어듦을 지우기, 끝 묶음을 줄어들게 하기.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { KeyHints } from "@/components/KeyHints";

const css = readFileSync(resolve(process.cwd(), "src/styles/primitives.css"), "utf8");
const rule = (sel: string) => new RegExp(sel.replace(/[.>]/g, "\\$&") + "\\s*\\{([^}]*)\\}").exec(css)?.[1] ?? "";

describe("key hints fold from the back and keep the two global keys whole", () => {
  it("puts the screen keys in their own box, beside the global pair", () => {
    const { container } = render(<KeyHints text="j k move · v read" globals />);
    const line = container.querySelector(".key-hints") as HTMLElement;
    const main = line.querySelector(":scope > .key-hints-main") as HTMLElement;
    const end = line.querySelector(":scope > .key-hints-end") as HTMLElement;
    expect(main.querySelectorAll(":scope > .key-hint")).toHaveLength(2);
    expect(end.querySelectorAll(".key-hint").length).toBeGreaterThan(0);
    expect(main.contains(end)).toBe(false);
    expect(line.querySelectorAll(":scope > .key-hint")).toHaveLength(0);
  });

  it("the box shrinks, wraps whole groups out of the row and hides them; the pair never shrinks", () => {
    const main = rule(".key-hints-main");
    expect(main).toMatch(/flex-wrap:\s*wrap/);
    expect(main).toMatch(/overflow:\s*hidden/);
    expect(main).toMatch(/min-width:\s*0/);
    expect(main).toMatch(/height:\s*var\(--keys-h\)/);
    // 묶음 하나가 줄 높이를 다 차지해야 둘째 줄이 통째로 가려진다.
    expect(rule(".key-hints-main > .key-hint")).toMatch(/height:\s*var\(--keys-h\)/);
    expect(rule(".key-hints-end")).toMatch(/flex:\s*none/);
  });
});
