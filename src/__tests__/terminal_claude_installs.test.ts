// claude 가 두 곳에 깔려 있고 버전이 다르면 터미널이 한 번 알린다 (2026-12-22).
// 겪은 일: ~/.local/bin/claude 2.1.330 과 fnm 의 npm 전역 2.1.355 — `claude update` 는 한쪽만 올렸다.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { t } from "@/i18n";
import type { ClaudeInstall } from "@/lib/bindings";
import { dismissToast, getToasts } from "@/lib/toast";

const installs = vi.fn<(path: string) => Promise<ClaudeInstall[]>>();
vi.mock("@/api/claudeSurface", () => ({ hooksApi: { installs: (path: string) => installs(path) } }));

import {
  __resetInstallsToldForTests,
  installsDiffer,
  takePathMark,
} from "@/features/terminal/claudeInstalls";
import { LAUNCH_MISSING_MARK, LAUNCH_WATCH_CHARS, watchLaunchHead } from "@/features/terminal/launchCheck";

const OLD: ClaudeInstall = { path: "~/.local/bin/claude", version: "2.1.330" };
const NEW: ClaudeInstall = { path: "~/.local/share/fnm/bin/claude", version: "2.1.355" };
const mark = (path: string) => `\x1b]6973;ocul-path=${path}\x07`;
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  for (const toast of getToasts()) dismissToast(toast.id);
  __resetInstallsToldForTests();
  installs.mockReset();
});

describe("installsDiffer", () => {
  it("names the one this terminal runs and the first with another version", () => {
    expect(installsDiffer([OLD, NEW])).toEqual({ running: OLD, other: NEW });
    expect(installsDiffer([OLD, { ...NEW, version: "2.1.330" }, NEW])?.other).toBe(NEW);
  });

  it("stays quiet for one install, equal versions, or a version it could not read", () => {
    expect(installsDiffer([])).toBeNull();
    expect(installsDiffer([OLD])).toBeNull();
    expect(installsDiffer([OLD, { ...NEW, version: "2.1.330" }])).toBeNull();
    expect(installsDiffer([OLD, { ...NEW, version: null }])).toBeNull();
    expect(installsDiffer([{ ...OLD, version: null }, NEW])).toBeNull();
  });
});

describe("takePathMark", () => {
  it("asks about the shell's PATH and says which install runs", async () => {
    installs.mockResolvedValue([OLD, NEW]);
    expect(takePathMark(`banner\r\n${mark("/a:/b")}claude`)).toBe("banner\r\nclaude");
    await settle();
    expect(installs).toHaveBeenCalledWith("/a:/b");
    expect(getToasts().map((x) => x.message)).toEqual([
      t("terminal.installsDiffer", {
        path: OLD.path,
        version: "2.1.330",
        otherPath: NEW.path,
        otherVersion: "2.1.355",
      }),
    ]);
  });

  it("says it once while the installs stay the same, and again after they change", async () => {
    installs.mockResolvedValue([OLD, NEW]);
    takePathMark(mark("/a:/b"));
    await settle();
    takePathMark(mark("/a:/b"));
    await settle();
    expect(getToasts()).toHaveLength(1);
    installs.mockResolvedValue([{ ...OLD, version: "2.1.340" }, NEW]);
    takePathMark(mark("/a:/b"));
    await settle();
    expect(getToasts()).toHaveLength(2);
  });

  it("waits for the whole mark and stays quiet when the app cannot answer", async () => {
    const half = "\x1b]6973;ocul-path=/a:/b";
    expect(takePathMark(half)).toBe(half);
    expect(installs).not.toHaveBeenCalled();
    installs.mockRejectedValue(new Error("no backend"));
    takePathMark(mark("/a"));
    await settle();
    expect(getToasts()).toHaveLength(0);
  });
});

describe("watchLaunchHead", () => {
  it("does not let a long PATH use up the window that looks for a missing claude", () => {
    installs.mockResolvedValue([]);
    const long = mark("/x".repeat(LAUNCH_WATCH_CHARS));
    const head = watchLaunchHead(long);
    expect(head).toBe("");
    expect(watchLaunchHead(`${head}zsh: nope\r\n${LAUNCH_MISSING_MARK}`)).toBeNull();
    expect(getToasts().map((x) => x.message)).toEqual([t("terminal.launchFailed")]);
  });

  it("waits for a long PATH that arrives in pieces, but not forever", () => {
    installs.mockResolvedValue([]);
    const open = `\x1b]6973;ocul-path=${"/x".repeat(LAUNCH_WATCH_CHARS)}`;
    expect(watchLaunchHead(open)).toBe(open);
    expect(watchLaunchHead(`${open}\x07${LAUNCH_MISSING_MARK}`)).toBeNull();
    expect(getToasts().map((x) => x.message)).toEqual([t("terminal.launchFailed")]);
    expect(watchLaunchHead(`\x1b]6973;ocul-path=${"x".repeat(40 * 1024)}`)).toBeNull();
  });

  it("stops watching once the head is longer than the window", () => {
    expect(watchLaunchHead("x".repeat(LAUNCH_WATCH_CHARS + 1))).toBeNull();
    expect(watchLaunchHead("╭─ Claude Code ─╮")).toBe("╭─ Claude Code ─╮");
  });
});
