// 변경 화면 머리의 브랜치 · HEAD · 기준 한 줄 (12-12 dev-bench #branch-head).
//
// 화면 어디에도 브랜치가 없었다 — 윗줄이 `branch={null}` 을 넘겼고 백엔드의 `head_branch` 는 쓰는 곳이 없었다.
// 빈 화면은 「이 브랜치엔…」 이라며 이름을 말하지 않았다. 이제 머리 한 줄이 `main · a1b2c3d · 커밋 전 2` 를 말하고,
// 해시(7자)를 누르면 온 해시를 복사한다.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, waitFor } from "@testing-library/react";

const repo = vi.hoisted(() => ({ state: null as unknown }));

vi.mock("@/lib/bindings", async () => {
  const base = (await import("./helpers/diffFx")).bindingsMock();
  return {
    ...base,
    commands: new Proxy(base.commands, {
      get: (target, prop) => {
        if (prop === "gitStatus") return () => Promise.resolve({ status: "ok", data: repo.state });
        return (target as Record<string | symbol, unknown>)[prop];
      },
    }),
  };
});
vi.mock("@/features/terminal/sendToClaude", async () => (await import("./helpers/diffFx")).sendMock());

import { t } from "@/i18n";
import { fx, renderDiffScreen, resetFx, seed } from "./helpers/diffScreenFx";

const SHA = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
const onMain = { is_git_repo: true, git_missing: false, head_branch: "main", remotes: [] };

beforeEach(() => {
  resetFx();
  repo.state = onMain;
});
afterEach(cleanup);

const head = (el: HTMLElement) => el.querySelector(".chg-head")?.textContent ?? null;

describe("branch · HEAD · baseline line", () => {
  it("names the branch, the 7-char HEAD and the uncommitted count", async () => {
    fx.lastCommit = { sha: SHA, short_sha: "a1b2c3d", subject: "ship", changes: [{ path: "src/old.ts", op: "M" }] };
    seed([
      { path: "src/a.ts", op: "M" },
      { path: "src/b.ts", op: "A" },
    ]);
    const { container } = renderDiffScreen();
    await waitFor(() => expect(head(container)).toBe(`main · a1b2c3d · ${t("diff.head.working", { n: 2 })}`));
    expect(container.querySelector(".chg-head-branch")?.className).toContain("mono");
    expect(container.querySelector(".chg-head-sha")?.className).toContain("mono");
  });

  it("copies the full hash when the short one is clicked", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    fx.lastCommit = { sha: SHA, short_sha: "a1b2c3d", subject: "ship", changes: [] };
    seed([{ path: "src/a.ts", op: "M" }]);
    const { container } = renderDiffScreen();
    await waitFor(() => expect(container.querySelector(".chg-head-sha")).not.toBeNull());
    fireEvent.click(container.querySelector(".chg-head-sha")!);
    expect(writeText).toHaveBeenCalledWith(SHA);
  });

  it("says what the last commit is compared with when the working tree is clean", async () => {
    fx.lastCommit = { sha: SHA, short_sha: "a1b2c3d", subject: "ship", changes: [{ path: "src/old.ts", op: "M" }] };
    const { container } = renderDiffScreen();
    await waitFor(() => expect(head(container)).toBe(`main · a1b2c3d · ${t("diff.head.lastCommit")}`));
  });

  it("an empty screen names the branch and says the working tree is clean, with the next step", async () => {
    fx.lastCommit = { sha: SHA, short_sha: "a1b2c3d", subject: ".oculpm only", changes: [] };
    const { container } = renderDiffScreen();
    await waitFor(() => expect(head(container)).toBe(`main · a1b2c3d · ${t("diff.head.clean")}`));
    expect(container.textContent).toContain(t("diff.emptyBranch"));
  });

  it("says HEAD is detached instead of inventing a branch, and 「no commits」 only after asking", async () => {
    repo.state = { ...onMain, head_branch: null };
    seed([{ path: "src/a.ts", op: "M" }]);
    const { container } = renderDiffScreen();
    await waitFor(() =>
      expect(head(container)).toBe(`${t("diff.head.detached")} · ${t("diff.head.noCommit")} · ${t("diff.head.working", { n: 1 })}`),
    );
  });

  it("is not drawn outside a repository", async () => {
    repo.state = { is_git_repo: false, git_missing: false, head_branch: null, remotes: [] };
    const { container } = renderDiffScreen();
    await waitFor(() => expect(container.textContent).toContain(t("diff.noRepo")));
    expect(container.querySelector(".chg-head")).toBeNull();
  });

  it("the shell no longer hands the screen a dead branch={null}", () => {
    const shell = readFileSync(join(__dirname, "..", "features", "shell", "ShellV2.tsx"), "utf8");
    expect(shell).not.toMatch(/branch=\{null\}/);
  });
});
