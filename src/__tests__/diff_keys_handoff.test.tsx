// 일지에서 넘어오면 그 일지 묶음 · 알린 키 = 듣는 키 (11-15 #diff-keys-handoff, DF-02).
//
// 일지 상세는 일지 경로(20260820/…/x.md)를 파일 자리에 실어 보낸다 — 받는 쪽이 가른다. 키는 화면 루트가
// 듣고, 치트시트의 DIFF 묶음이 그 표를 그대로 옮긴다: 행마다 키를 보내 화면이 반응해야 한다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./helpers/diffFx")).bindingsMock());
vi.mock("@/features/terminal/sendToClaude", async () => (await import("./helpers/diffFx")).sendMock());

import { WIDE_CONTEXT } from "@/features/diff/contextFold";
import { saveNote, startNote } from "@/features/diff/diffNoteStore";
import { t } from "@/i18n";
import { buildShortcutGroups } from "@/lib/shortcutRegistry";
import { collectScreenActions } from "@/lib/screenActions";
import { getToasts } from "@/lib/toast";
import { recentChangesStore } from "@/lib/recentChangesStore";
import { activeName, entryGroup, fx, looseGroup, renderDiffScreen, resetFx, seed, summaryOf } from "./helpers/diffScreenFx";

const TWO_HUNKS = [
  "diff --git a/src/w1.ts b/src/w1.ts",
  "@@ -1,2 +1,2 @@",
  " a",
  "-b",
  "+B",
  "@@ -20,2 +20,2 @@",
  " x",
  "-y",
  "+Y",
].join("\n");

let scrolled: Element[] = [];
beforeEach(() => {
  resetFx();
  scrolled = [];
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this);
  };
});
afterEach(cleanup);

/** 일지 둘(파일 셋) + 일지 없는 파일 하나. `missing` 이면 첫 일지가 검증 없음(처음 펼쳐진다). */
function seedMixed(extra: Record<string, unknown> = {}, missing = false) {
  fx.groups = [
    entryGroup("20260820/Bugs/1000_bug_a.md", "watch race", ["src/w1.ts", "src/w2.ts"]),
    entryGroup("20260820/Features_to_add/0900_feature_b.md", "drop automation", ["src/auto.ts"]),
    looseGroup(["src/loose.ts"]),
  ];
  if (missing) fx.brief = [summaryOf("20260820/Bugs/1000_bug_a.md", 0), summaryOf("20260820/Features_to_add/0900_feature_b.md", 2)];
  for (const p of ["src/w1.ts", "src/w2.ts"]) {
    fx.diffByPath[p] = { path: p, source: { source: "git", patch: TWO_HUNKS.replace(/w1/g, p.slice(4, 6)) }, truncated: null };
  }
  seed(["src/w1.ts", "src/w2.ts", "src/auto.ts", "src/loose.ts"].map((path) => ({ path, op: "M" as const })), extra);
}

describe("handoff from a journal entry", () => {
  it("opens that entry's group and picks its first file", async () => {
    seedMixed({ diffActivePath: "20260820/Bugs/1000_bug_a.md" });
    const { container } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe("src/w1.ts"));
    const grp = [...container.querySelectorAll(".chg-grp")].find((g) => g.textContent?.includes("watch race"))!;
    expect(grp.getAttribute("aria-expanded")).toBe("true");
  });

  it("falls back to the entry's files_touched in the changes", async () => {
    seedMixed({ diffActivePath: "20260819/Bugs/old.md" });
    fx.journal = { frontmatter: { files_touched: [{ path: "src/gone.ts" }, { path: "src/auto.ts" }] } };
    const { container } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe("src/auto.ts"));
  });

  it("says so when none of the entry's files are in the changes", async () => {
    seedMixed({ diffActivePath: "20260819/Bugs/old.md" });
    fx.journal = { frontmatter: { files_touched: [{ path: "src/gone.ts" }] } };
    renderDiffScreen();
    await waitFor(() => expect(getToasts().some((x) => x.message === t("diff.handoffMissing"))).toBe(true));
  });

  // 건너오기가 아무것도 못 고르면 처음 고르기(예외 먼저)가 돈다 — 가장 최근 파일(w1)이 서던 것.
  it("lets the first pick run when the handoff found nothing", async () => {
    fx.groups = [entryGroup("20260820/Bugs/1000_bug_a.md", "watch race", ["src/w1.ts"]), looseGroup(["src/loose.ts"])];
    fx.journal = { frontmatter: { files_touched: [{ path: "src/gone.ts" }] } };
    seed(["src/loose.ts", "src/w1.ts"].map((path) => ({ path, op: "M" as const })), { diffActivePath: "20260819/Bugs/old.md" });
    const { container } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe("src/loose.ts"));
  });
});

describe("focus", () => {
  it("lands on the list the moment it first appears — j works after the watcher fills it", async () => {
    const { container } = renderDiffScreen();
    await waitFor(() => expect(container.textContent).toContain(t("diff.emptyBranch")));
    act(() => {
      recentChangesStore.push(1, { path: "src/a.ts", op: "M", ts: 1, read: false });
      recentChangesStore.push(1, { path: "src/b.ts", op: "M", ts: 2, read: false });
    });
    await waitFor(() => expect(activeName(container)).toBe("src/b.ts"));
    expect(document.activeElement?.classList.contains("chg-split")).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: "j" });
    await waitFor(() => expect(activeName(container)).toBe("src/a.ts"));
  });
});

describe("keys the cheatsheet promises are keys the screen hears", () => {
  const press = (el: Element, keys: string) => {
    if (keys === "⌘↩") {
      fireEvent.keyDown(el, { key: "Enter", metaKey: true });
      return;
    }
    const alt = keys.startsWith("⌥");
    const key = alt ? keys.slice(1) : keys;
    fireEvent.keyDown(el, { key, altKey: alt, code: alt ? "Key" + key.toUpperCase() : undefined });
  };

  it("n scrolls to the next hunk head", async () => {
    seedMixed();
    const { container } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe("src/loose.ts"));
    fireEvent.click(container.querySelector(".chg-grp")!);
    fireEvent.click([...container.querySelectorAll(".chg-item.nested")].find((r) => r.textContent?.includes("w1"))!);
    await waitFor(() => expect(container.querySelectorAll(".diff-code .hunk-head")).toHaveLength(2));
    scrolled = [];
    press(container.querySelector(".chg-split")!, "n");
    expect(scrolled).toEqual([container.querySelectorAll(".diff-code .hunk-head")[1]]);
  });

  it("every DIFF row changes something on screen", async () => {
    seedMixed({}, true);
    // 둘째 일지도 검증이 모자라게 — 명령 증거가 선 일지는 끝의 접힌 한 줄로 가서 [ ] 가 건너뛴다(12-12 #review-order).
    fx.brief = [summaryOf("20260820/Bugs/1000_bug_a.md", 0), summaryOf("20260820/Features_to_add/0900_feature_b.md", 1)];
    const { container } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe("src/loose.ts"));
    const split = () => container.querySelector(".chg-split")!;
    const rows = buildShortcutGroups().find((g) => g.id === "diff")!.rows;
    const checks: Record<string, () => Promise<void>> = {
      "keys.diffFiles": async () => {
        // 일지 없음 → (검증 없는 묶음은 처음 펼쳐진다) 다음 파일.
        const before = activeName(container);
        press(split(), "j");
        await waitFor(() => expect(activeName(container)).not.toBe(before));
      },
      "keys.diffGroups": async () => {
        press(split(), "]");
        await waitFor(() => expect(activeName(container)).toBe("src/auto.ts"));
        press(split(), "[");
        await waitFor(() => expect(activeName(container)).toBe("src/w1.ts"));
      },
      "keys.diffHunks": async () => {
        await waitFor(() => expect(container.querySelectorAll(".diff-code .hunk-head")).toHaveLength(2));
        scrolled = [];
        press(split(), "n");
        expect(scrolled).toHaveLength(1);
        press(split(), "p");
        expect(scrolled).toHaveLength(2);
      },
      "keys.diffNextNote": async () => {
        act(() => {
          startNote(1, { file: "src/w1.ts", side: "new", line: 2, code: "B" });
          saveNote(1, "rename");
        });
        await waitFor(() => expect(container.querySelector(".diff-code .dl-note")).not.toBeNull());
        scrolled = [];
        press(split(), "⌥n");
        expect(scrolled).toEqual([container.querySelector(".diff-code .dl-note")]);
      },
      "keys.diffViewed": async () => {
        press(split(), "v");
        await waitFor(() => expect(container.querySelector('.chg-item[aria-current="true"]')?.classList.contains("is-viewed")).toBe(true));
      },
      "keys.diffContext": async () => {
        const lastContext = () => fx.computeCalls[fx.computeCalls.length - 1]?.[5];
        press(split(), "c");
        await waitFor(() => expect(lastContext()).toBe(WIDE_CONTEXT));
        press(split(), "c");
        await waitFor(() => expect(lastContext()).toBe(null));
      },
      "keys.diffEditor": async () => {
        press(split(), "e");
        await waitFor(() => expect(fx.openInEditor).toHaveBeenCalledWith("/tmp/proj", "src/w1.ts", expect.any(String), 2));
      },
      "keys.diffSend": async () => {
        const before = fx.sent.length;
        press(split(), "⌘↩");
        await waitFor(() => expect(fx.sent.length).toBe(before + 1));
        expect(fx.sent[fx.sent.length - 1]).toMatchObject({ kind: "file", ref: "src/w1.ts" });
      },
    };
    expect(rows.map((r) => r.labelKey).sort()).toEqual(Object.keys(checks).sort());
    for (const r of rows) await checks[r.labelKey]();
  });
});

describe("keys beyond the table", () => {
  // 두벌식이면 e.key 가 ㅓ · ㅏ · ㅍ 로 온다 — 자리(e.code)로 듣는다.
  it("hears the Korean layout by key position", async () => {
    seedMixed({}, true);
    const { container } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe("src/loose.ts"));
    const split = container.querySelector(".chg-split")!;
    fireEvent.keyDown(split, { key: "ㅓ", code: "KeyJ" });
    await waitFor(() => expect(activeName(container)).toBe("src/w1.ts"));
    fireEvent.keyDown(split, { key: "ㅏ", code: "KeyK" });
    await waitFor(() => expect(activeName(container)).toBe("src/loose.ts"));
  });

  it("e opens the hunk on screen, not the one n/p last moved to", async () => {
    seedMixed({}, true);
    const { container } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe("src/loose.ts"));
    fireEvent.keyDown(container.querySelector(".chg-split")!, { key: "j" });
    await waitFor(() => expect(container.querySelectorAll(".diff-code .hunk-head")).toHaveLength(2));
    // 마우스로 둘째 덩이까지 스크롤했다 — 첫 머리는 위로 지나갔고 둘째 머리가 맨 위에 걸쳤다.
    const rect = (top: number) => ({ top, height: 20 }) as DOMRect;
    const [first, second] = container.querySelectorAll<HTMLElement>(".diff-code .hunk-head");
    container.querySelector<HTMLElement>(".diff-code")!.getBoundingClientRect = () => rect(100);
    first.getBoundingClientRect = () => rect(-300);
    second.getBoundingClientRect = () => rect(100);
    fireEvent.keyDown(container.querySelector(".chg-split")!, { key: "e" });
    await waitFor(() => expect(fx.openInEditor).toHaveBeenCalledWith("/tmp/proj", "src/w1.ts", expect.any(String), 21));
  });

  // 알린 키 = 듣는 키 — 바닥줄의 읽음 단추는 일지 상세의 「(v)」 설명을 빌려 쓰지 않는다.
  it("only one control on the screen announces (v)", async () => {
    seedMixed({}, true);
    const { container } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe("src/loose.ts"));
    fireEvent.keyDown(container.querySelector(".chg-split")!, { key: "j" });
    await waitFor(() => expect(container.querySelector(".diff-entry-foot")).not.toBeNull());
    const announcing = [...container.querySelectorAll("[title]")].filter((el) => el.getAttribute("title")!.includes("(v)"));
    // 그 하나가 「봤음」 단추이고, 단추 안 키캡도 같은 v 다(12-13 — 키캡은 화면 읽기에서 숨긴 글자).
    expect(announcing.map((el) => el.textContent)).toEqual([t("diff.viewed") + "v"]);
    expect(announcing[0].getAttribute("aria-keyshortcuts")).toBe("V");
  });
});

describe("baseline segment and the view toggle", () => {
  it("baseline is a radio group; the side-by-side view is a pressed toggle that ⌘K reads, out of the Tab order", async () => {
    seedMixed();
    fx.lastCommit = { sha: "a1b2c3d4", short_sha: "a1b2c3d", subject: "ship", changes: [{ path: "src/old.ts", op: "M" }] };
    const { container, getByRole } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe("src/loose.ts"));
    expect(getByRole("radiogroup", { name: t("diff.modeTitle") })).toBeTruthy();
    // 12-13 시안 2판: 파일 머리의 보기 세그먼트는 걷고 ⌘K 로 — 단추는 눈에 안 보이는 묶음에 남아 팔레트가 읽는다.
    const split = getByRole("button", { name: t("diff.splitView") });
    expect(split.getAttribute("aria-pressed")).toBe("false");
    expect(split.getAttribute("tabindex")).toBe("-1");
    expect(split.hasAttribute("data-palette-action")).toBe(true);
    fireEvent.click(split);
    await waitFor(() => expect(container.querySelector(".dl.split")).not.toBeNull());
    // 켜 둔 보기는 경로 옆 작은 낱말로 선다.
    expect(container.querySelector(".chg-fh-state")?.textContent).toBe(t("diff.viewSplit"));
  });
});

// 12-13 시안 2판: 파일 머리의 단추 여섯 → 둘. 나머지가 ⌘K 「지금 화면」 에 그대로 서야 잃은 동작이 없다.
describe("no action lost when the file head went from six buttons to two", () => {
  it("⌘K lists every file and line action of the screen, with its key", async () => {
    seedMixed();
    const { container } = renderDiffScreen();
    await waitFor(() => expect(activeName(container)).toBe("src/loose.ts"));
    // 본문(git diff)이 서야 공백 무시 · 맥락 펼치기가 막히지 않는다.
    await waitFor(() => expect(container.querySelector(".diff-code .dl")).not.toBeNull());
    const actions = collectScreenActions(container);
    const byLabel = Object.fromEntries(actions.map((a) => [a.label, a.shortcut ?? null]));
    expect(byLabel).toMatchObject({
      [t("diff.viewed")]: "v",
      [t("send.title")]: "⌘↩",
      [t("diff.splitView")]: null,
      [t("diff.ignoreWhitespace")]: null,
      [t("diff.wide")]: "c",
      [t("diff.openEditor")]: "e",
      [t("diff.unrecorded.manual")]: null,
      [t("diff.unrecorded.ask")]: null,
    });
    // 보이는 단추는 둘뿐이다.
    expect(container.querySelectorAll(".chg-fh-act button")).toHaveLength(2);
  });
});
