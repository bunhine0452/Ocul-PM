// 저장소가 아닌 폴더의 오늘 화면에는 「영수증 복사」 가 서지 않는다 (tech-backlog #love-receipt-nonrepo).
//
// 가지 영수증은 가지가 있어야 만든다. git 저장소가 아닌 프로젝트에도 단추와 ⇧⌘C 가 서 있었고, 누르면 실패 토스트만
// 났다. 변경 화면은 같은 답(`git_status`)으로 「저장소가 아니에요」 를 말한다 — 오늘도 그 답을 따른다.
// 모를 때(아직 못 읽음 · 실패)는 감추지 않는다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./todayFixture")).bindingsMock());
vi.mock("@/features/terminal/runPrompt", () => ({ runPromptInTerminal: async () => {} }));
vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn(), warning: vi.fn(), destructive: vi.fn() } }));

import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import { t } from "@/i18n";
import { toast } from "@/lib/toast";
import { entry, fx, resetFx } from "./todayFixture";
import { renderToday } from "./todayRender";

const copyButton = () => screen.queryByRole("button", { name: t("diff.receipt.copy") });
const chord = () => fireEvent.keyDown(window, { key: "c", code: "KeyC", metaKey: true, ctrlKey: true, shiftKey: true });

beforeEach(() => {
  resetFx();
  fx.entries = [entry(1)];
});
afterEach(() => {
  cleanup();
  __resetTodayStoreForTests();
  vi.mocked(toast.destructive).mockClear();
});

describe("today's receipt button follows git", () => {
  it("stands in a git repository", async () => {
    renderToday();
    await screen.findByRole("region", { name: t("today.trail.title") });
    await waitFor(() => expect(fx.calls.gitStatus).toBe(1));
    expect(copyButton()).not.toBeNull();
  });

  it("is gone in a folder that is not a repository, and ⇧⌘C does nothing there", async () => {
    fx.isRepo = false;
    renderToday();
    await screen.findByRole("region", { name: t("today.trail.title") });
    await waitFor(() => expect(copyButton()).toBeNull());
    chord();
    await new Promise((r) => setTimeout(r, 20));
    expect(fx.calls.raceReceipt ?? 0).toBe(0);
    expect(toast.destructive).not.toHaveBeenCalled();
  });

  it("stays when the answer cannot be read — not knowing is not a reason to hide", async () => {
    fx.fail.add("gitStatus");
    renderToday();
    await screen.findByRole("region", { name: t("today.trail.title") });
    await waitFor(() => expect(fx.calls.gitStatus).toBe(1));
    expect(copyButton()).not.toBeNull();
  });
});
