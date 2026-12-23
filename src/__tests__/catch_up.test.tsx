// 새 앱의 변경이 아직 안 간 프로젝트 (12-23) — 오늘의 한 줄과 설정의 한 줄, 그리고 「모두 맞추기」 한 번.
//
// 규칙은 앱이 올리고, 플러그인은 Claude Code 의 것이라 새 셸 세션에서 그 CLI 가 올린다. 사람이 고친 규칙은 앱이
// 두기로 한 것이라 오늘의 줄을 세우지 않는다. 시작 창에는 터미널이 없어 플러그인은 복사할 명령으로 보인다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const ran = vi.hoisted(() => ({ lines: [] as Array<[number, string, string | undefined]> }));
const toasts = vi.hoisted(() => ({ info: vi.fn(), warning: vi.fn(), destructive: vi.fn() }));

vi.mock("@/lib/bindings", async () => (await import("./todayFixture")).bindingsMock());
vi.mock("@/lib/toast", () => ({ toast: toasts }));
vi.mock("@/features/terminal/runPrompt", () => ({ runPromptInTerminal: async () => {} }));
vi.mock("@/features/terminal/runCheck", () => ({
  runCheckInTerminal: async (projectId: number, line: string, label?: string) => {
    ran.lines.push([projectId, line, label]);
    return 1;
  },
}));

import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { CatchUpRow } from "@/features/settings/CatchUpRow";
import { buildExceptions, countedExceptions } from "@/features/today/todayModel";
import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import { t } from "@/i18n";
import type { PluginLag, ProjectLag } from "@/lib/bindings";
import { canCatchUp, pluginUpdateLine } from "@/lib/catchUp";
import { fx, resetFx } from "./todayFixture";
import { renderToday } from "./todayRender";

const plugin = (at: string | null, scope = "project"): PluginLag => ({ installed: "4.3.0", bundled: "4.19.0", scope, at });
const rules = (edited = false) => ({ from_version: 20, to_version: 24, edited });
const lag = (id: number, over: Partial<ProjectLag> = {}): ProjectLag => ({ project_id: id, name: `project ${id}`, rules: null, plugin: null, ...over });

const MARKET = "claude plugin marketplace update oculpm";
const UPDATE = "claude plugin update oculpm@oculpm --scope";

beforeEach(() => {
  resetFx();
  ran.lines = [];
  for (const f of Object.values(toasts)) f.mockClear();
});
afterEach(() => {
  cleanup();
  __resetTodayStoreForTests();
});

describe("the one line that updates every old plugin", () => {
  it("refreshes the marketplace first, then hops through the folders, once each", () => {
    const line = pluginUpdateLine([
      lag(1, { plugin: plugin("/w/one") }),
      lag(2, { plugin: plugin("/w/two words", "local") }),
      // 한 폴더의 설치가 아래 두 프로젝트에 함께 걸린다 — 한 번만.
      lag(3, { plugin: plugin("/w/one") }),
      lag(4, { plugin: plugin(null, "user") }),
      lag(5, { plugin: plugin(null, "user") }),
      lag(6, { rules: rules() }),
    ]);
    expect(line).toBe([MARKET, `pushd '/w/one'; ${UPDATE} project; popd`, `pushd '/w/two words'; ${UPDATE} local; popd`, `${UPDATE} user`].join("; "));
  });

  it("never builds a command from a folder name or scope it can't quote safely", () => {
    for (const at of ["/w/it's", "/w/a\nb", "/w/`x`", "/w/\u202Ex"]) {
      const l = lag(1, { plugin: plugin(at) });
      expect(pluginUpdateLine([l]), at).toBeNull();
      expect(canCatchUp(l), at).toBe(false);
    }
    expect(pluginUpdateLine([lag(1, { plugin: plugin("/w/one", "project; rm -rf x") })])).toBeNull();
    expect(pluginUpdateLine([lag(1, { plugin: plugin(null) })])).toBeNull();
    expect(pluginUpdateLine([])).toBeNull();
  });
});

describe("today", () => {
  const base = { entries: [], digest: { plans: [], needs_user: [], blocked: [], journal_plan: [] }, unrecorded: [], silent: [], plugin: null };

  it("is one neutral row that never counts, and rules someone edited don't raise it", () => {
    const both = [lag(1, { rules: rules() }), lag(2, { rules: rules(true) })];
    const rows = buildExceptions({ ...base, lags: both });
    expect(rows).toEqual([{ kind: "lag", key: "lag", lags: [both[0]] }]);
    expect(countedExceptions(rows)).toEqual([]);
    expect(buildExceptions({ ...base, lags: [both[1]] })).toEqual([]);
  });

  it("one click replaces the rules and updates the plugins in a terminal, then the row is gone", async () => {
    fx.lags = [lag(1, { rules: rules() }), lag(2, { rules: rules(), plugin: plugin("/w/two") })];
    fx.caughtUp = [
      { project_id: 1, name: "project 1", rules: true, swept: 520, error: null },
      { project_id: 2, name: "project 2", rules: true, swept: 0, error: null },
    ];
    renderToday();
    await screen.findByText(t("lag.title", { n: 2 }));
    const button = screen.getByRole("button", { name: t("lag.action") });
    fx.lags = [];
    fireEvent.click(button);
    await waitFor(() => expect(screen.queryByText(t("lag.title", { n: 2 }))).toBeNull());
    expect(fx.calls.projectsCatchUp).toBe(1);
    expect(ran.lines).toEqual([[1, `${MARKET}; pushd '/w/two'; ${UPDATE} project; popd`, t("lag.session")]]);
    expect(toasts.info.mock.calls.map((c) => c[0])).toEqual([t("lag.done", { n: 2 }), t("lag.pluginRunning")]);
  });

  it("names the project whose rules could not be replaced", async () => {
    fx.lags = [lag(1, { rules: rules() })];
    fx.caughtUp = [{ project_id: 1, name: "project 1", rules: false, swept: 0, error: "read-only" }];
    renderToday();
    fireEvent.click(await screen.findByRole("button", { name: t("lag.action") }));
    await waitFor(() => expect(toasts.destructive).toHaveBeenCalledWith(t("lag.failed", { names: "project 1", error: "read-only" })));
    expect(toasts.info).not.toHaveBeenCalled();
    expect(ran.lines).toEqual([]);
  });

  it("a survey that fails leaves the rest of the screen alone", async () => {
    fx.fail.add("projectsBehind");
    fx.plugin = { ...fx.plugin!, ahead: true, installed_version: "4.1.0" };
    renderToday();
    await screen.findByRole("button", { name: t("today.pluginDrift.checkUpdate") });
    expect(screen.queryByRole("button", { name: t("lag.action") })).toBeNull();
  });
});

describe("settings", () => {
  const inProject = () =>
    render(
      <WorkspaceProvider projectId={1}>
        <CatchUpRow tick={0} />
      </WorkspaceProvider>,
    );

  it("stands only while something lags", async () => {
    const { container } = inProject();
    await waitFor(() => expect(fx.calls.projectsBehind).toBe(1));
    expect(container).toBeEmptyDOMElement();
  });

  it("names each project with what is old, and says the edited rules stay", async () => {
    fx.lags = [lag(1, { rules: rules(true) })];
    inProject();
    expect(await screen.findByText(t("lag.rulesEdited", { from: 20, to: 24 }))).toBeInTheDocument();
    // 두기로 한 것뿐이면 할 일이 없다 — 단추도 없다.
    expect(screen.queryByRole("button", { name: t("lag.action") })).toBeNull();
  });

  it("in the start window there is no terminal, so the plugin part is a command to copy", async () => {
    fx.lags = [lag(1, { rules: rules(), plugin: plugin("/w/one") })];
    render(<CatchUpRow tick={0} />);
    expect(await screen.findByText(MARKET)).toBeInTheDocument();
    expect(screen.getByText(`pushd '/w/one'; ${UPDATE} project; popd`)).toBeInTheDocument();
    fx.lags = [lag(1, { plugin: plugin("/w/one") })];
    fireEvent.click(screen.getByRole("button", { name: t("lag.action") }));
    // 규칙을 맞추고 나면 남은 것은 복사할 명령뿐이다.
    await waitFor(() => expect(screen.queryByRole("button", { name: t("lag.action") })).toBeNull());
    expect(ran.lines).toEqual([]);
    expect(screen.getByRole("button", { name: t("common.copy") })).toBeInTheDocument();
  });
});
