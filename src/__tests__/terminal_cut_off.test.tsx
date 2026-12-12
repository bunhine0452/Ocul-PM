// 다시 켠 뒤 끊긴 세션 (12-12, #restart-resume) — ⌘Q · 앱이 죽기 전 Claude 가 일하던 폴더를 백엔드가 기억해 두고
// (`terminal_memory.rs`), 터미널 화면 맨 위 한 줄이 묻는다. 누를 때만 폴더마다 `claude --continue` 를 연다 — 업데이트
// 뒤 잇기와 같은 몫(`openResumed`). × 는 기억에서 지운다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({
  carried: [] as Array<{ project_id: number; lane?: string | null }>,
  calls: [] as Array<{ projectId: number; take: boolean }>,
}));

vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn(), warning: vi.fn(), destructive: vi.fn() } }));
vi.mock("@/features/terminal/termStore", () => ({ openTerm: vi.fn(async () => 9) }));
vi.mock("@/api/terminal", () => ({
  terminalApi: {
    cutOff: async (projectId: number, take: boolean) => {
      api.calls.push({ projectId, take });
      const mine = api.carried.filter((r) => r.project_id === projectId);
      if (take) api.carried = api.carried.filter((r) => r.project_id !== projectId);
      return mine;
    },
    takeResume: async () => [],
  },
}));

import { CutOffLine } from "@/features/terminal/CutOffLine";
import { openResumed } from "@/features/terminal/resumeAfterUpdate";
import { openTerm } from "@/features/terminal/termStore";
import { toast } from "@/lib/toast";
import { t } from "@/i18n";

beforeEach(() => {
  api.carried = [];
  api.calls = [];
  vi.mocked(openTerm).mockClear();
  vi.mocked(toast.info).mockClear();
});
afterEach(() => cleanup());

describe("the cut-off line", () => {
  it("says how many sessions were cut off and opens nothing until pressed", async () => {
    api.carried = [{ project_id: 3, lane: null }, { project_id: 3, lane: "/lanes/1212-2" }, { project_id: 4 }];
    render(<CutOffLine projectId={3} />);
    expect(await screen.findByText(t("terminal.cutOff.line", { n: 2 }))).toBeTruthy();
    expect(api.calls).toEqual([{ projectId: 3, take: false }]);
    expect(openTerm).not.toHaveBeenCalled();
  });

  it("「resume all」 takes them and opens claude --continue in each folder, then the line goes", async () => {
    api.carried = [{ project_id: 3, lane: null }, { project_id: 3, lane: "/lanes/1212-2" }];
    const { container } = render(<CutOffLine projectId={3} />);
    fireEvent.click(await screen.findByRole("button", { name: t("terminal.cutOff.resume") }));
    await waitFor(() => expect(openTerm).toHaveBeenCalledTimes(2));
    expect(vi.mocked(openTerm).mock.calls).toEqual([
      [3, null, null, true],
      [3, null, "/lanes/1212-2", true],
    ]);
    expect(api.calls[api.calls.length - 1]).toEqual({ projectId: 3, take: true });
    await waitFor(() => expect(container.querySelector(".tm-cutoff")).toBeNull());
    expect(toast.info).toHaveBeenCalledWith(t("terminal.cutOff.resumed", { n: 2 }));
  });

  it("× forgets them without opening anything", async () => {
    api.carried = [{ project_id: 3, lane: null }];
    const { container } = render(<CutOffLine projectId={3} />);
    fireEvent.click(await screen.findByRole("button", { name: t("terminal.cutOff.dismiss") }));
    await waitFor(() => expect(api.calls[api.calls.length - 1]).toEqual({ projectId: 3, take: true }));
    expect(container.querySelector(".tm-cutoff")).toBeNull();
    expect(openTerm).not.toHaveBeenCalled();
  });

  it("is not there when nothing was cut off", async () => {
    const { container } = render(<CutOffLine projectId={3} />);
    await waitFor(() => expect(api.calls).toHaveLength(1));
    expect(container.querySelector(".tm-cutoff")).toBeNull();
  });
});

describe("openResumed — shared with the update path", () => {
  it("opens only this project's folders and keeps going past one that failed", async () => {
    vi.mocked(openTerm).mockRejectedValueOnce(new Error("not_a_lane"));
    const n = await openResumed(3, [
      { project_id: 3, lane: "/gone" },
      { project_id: 5, lane: null },
      { project_id: 3, lane: null },
    ]);
    expect(n).toBe(1);
    expect(vi.mocked(openTerm).mock.calls.map((c) => c[2])).toEqual(["/gone", null]);
  });
});
