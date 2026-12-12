import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

// 터미널 경로 → 「이 파일로 할 일」 (10-31) — 3.x 의 ⌘클릭 메뉴가 4.0 터미널에서 빠졌던 것을 다시.
const h = vi.hoisted(() => ({
  reveal: vi.fn(() => Promise.resolve(null)),
  quickLook: vi.fn(() => Promise.resolve(null)),
  warning: vi.fn(),
}));
vi.mock("@/api/fileOpen", () => ({
  fileOpenApi: { reveal: h.reveal, quickLook: h.quickLook, inExternalEditor: vi.fn() },
}));
vi.mock("@/lib/toast", () => ({ toast: { warning: h.warning, destructive: vi.fn() } }));

import { setLangSetting } from "@/i18n";
import { __setPlatformForTests } from "@/lib/platform";
import type { CellLine } from "@/features/terminal/fileLinks";
import {
  closeFileMenu,
  createFileRefProvider,
  openFileMenu,
  relativeToRoot,
  scanFileRefs,
} from "@/features/terminal/fileRefs";
import { TermFileMenuHost } from "@/features/terminal/TermFileMenu";

afterEach(() => {
  act(() => closeFileMenu());
  cleanup();
  __setPlatformForTests(null);
  h.reveal.mockClear();
  h.quickLook.mockClear();
  h.warning.mockClear();
});

function line(text: string): CellLine {
  const cells = [...text].map((ch) => ({ getChars: () => ch, getWidth: () => 1 }));
  return { length: cells.length, getCell: (x) => cells[x] };
}

describe("fileRefs", () => {
  it("finds project-relative refs with line numbers, not absolute, escaping or URL paths", () => {
    const refs = scanFileRefs("error at src/lib/foo.ts:42:7 and ./b.rs, not /abs/x.ts ../up.ts https://x.dev/a.js");
    expect(refs.map((r) => [r.path, r.line])).toEqual([
      ["src/lib/foo.ts", 42],
      ["b.rs", null],
    ]);
  });

  it("finds refs whose folders or file names are not ASCII — Korean, decomposed jamo, accents", () => {
    const nfd = "한글".normalize("NFD");
    const refs = scanFileRefs(`error at docs/설계/메모.md:12:3 and ./${nfd}/café.ts, not /절대/x.ts ../위/up.ts`);
    expect(refs.map((r) => [r.path, r.line])).toEqual([
      ["docs/설계/메모.md", 12],
      [`${nfd}/café.ts`, null],
    ]);
    // 눌리는 범위는 줄 번호까지 — 자리는 UTF-16 기준이라 한글 뒤에서도 어긋나지 않는다.
    const text = "가 src/한글.ts:7 끝";
    const [ref] = scanFileRefs(text);
    expect(text.slice(ref.start, ref.end)).toBe("src/한글.ts:7");
    // 확장자는 ASCII 로 남는다 — 한글 문장의 마침표를 경로로 읽지 않는다.
    expect(scanFileRefs("고쳤어요.다음은 v4.16.0 이에요.")).toEqual([]);
  });

  it("reads the line from the tsc form — src/a.ts(12,5) — and the whole of it is the link", () => {
    const text = "src/a.ts(12,5): error TS2304, lib/b.rs(7) and call.ts() stay";
    const refs = scanFileRefs(text);
    expect(refs.map((r) => [r.path, r.line, text.slice(r.start, r.end)])).toEqual([
      ["src/a.ts", 12, "src/a.ts(12,5)"],
      ["lib/b.rs", 7, "lib/b.rs(7)"],
      ["call.ts", null, "call.ts"],
    ]);
    const colon = "x src/lib/foo.ts:42:7";
    const [ref] = scanFileRefs(colon);
    expect([ref.line, colon.slice(ref.start, ref.end)]).toEqual([42, "src/lib/foo.ts:42"]);
  });

  it("makes absolute paths relative to the project root, and refuses ones outside it", () => {
    expect(relativeToRoot("/repo/src/a.ts", "/repo")).toBe("src/a.ts");
    expect(relativeToRoot("/repo/src/a.ts", "/repo/")).toBe("src/a.ts");
    expect(relativeToRoot("/repo-other/a.ts", "/repo")).toBeNull();
    expect(relativeToRoot("/tmp/a.log", "/repo")).toBeNull();
    expect(relativeToRoot("./src/a.ts", "/repo")).toBe("src/a.ts");
    expect(relativeToRoot("C:\\repo\\src\\a.ts", "C:\\repo")).toBe("src/a.ts");
  });

  it("opens the menu only on ⌘-click — a plain click stays focus and selection", () => {
    __setPlatformForTests("mac");
    const onRef = vi.fn();
    const provider = createFileRefProvider(() => line("at src/a.ts:3"), onRef);
    let links: Parameters<Parameters<typeof provider.provideLinks>[1]>[0];
    provider.provideLinks(1, (l) => (links = l));
    expect(links![0].range).toEqual({ start: { x: 4, y: 1 }, end: { x: 13, y: 1 } });
    links![0].activate({ clientX: 5, clientY: 6, metaKey: false } as MouseEvent, links![0].text);
    expect(onRef).not.toHaveBeenCalled();
    links![0].activate({ clientX: 5, clientY: 6, metaKey: true } as MouseEvent, links![0].text);
    expect(onRef).toHaveBeenCalledWith({ path: "src/a.ts", line: 3, x: 5, y: 6 });
  });
});

describe("TermFileMenu", () => {
  it("shows the file and line, reveals it in Finder and closes; Escape closes too", () => {
    setLangSetting("ko");
    __setPlatformForTests("mac");
    render(<TermFileMenuHost projectRoot="/repo" />);
    act(() => openFileMenu({ path: "/repo/src/a.ts", line: 3, x: 20, y: 20 }));
    const menu = screen.getByRole("menu", { name: "이 파일로 할 일" });
    expect(menu.querySelector(".tm-file-menu-name")?.textContent).toBe("a.ts:3");
    expect(screen.getByRole("menuitem", { name: /빠른 미리보기/ })).toBeTruthy();
    // 편집기 항목은 늘 선다 — 설정 밖이면 `auto`(백엔드가 깔린 편집기를 찾는다, editor_choice.rs).
    expect(screen.getByRole("menuitem", { name: /외부 편집기/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: /Finder 에서 보기/ }));
    expect(h.reveal).toHaveBeenCalledWith("/repo", "src/a.ts");
    expect(screen.queryByRole("menu")).toBeNull();

    act(() => openFileMenu({ path: "src/b.ts", line: null, x: 0, y: 0 }));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("does not open for a path outside the project — it says why instead", () => {
    setLangSetting("ko");
    render(<TermFileMenuHost projectRoot="/repo" />);
    act(() => openFileMenu({ path: "/tmp/a.log", line: null, x: 0, y: 0 }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(h.warning).toHaveBeenCalledWith("프로젝트 밖의 파일은 여기서 열지 않아요");
  });
});
