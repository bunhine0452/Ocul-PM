// 「다음 볼 것으로」 한 키 (12-12 #next-exception-key) — ⌘E 하나로 오늘 목록의 다음 것에 간다. 차례는 오늘 화면의 키보드
// 차례(먼저 볼 것 → 검증 없이 끝난 일지)이고, 다시 누르면 그다음, 끝에서 처음으로 돈다. 볼 것이 없으면 아무 일도 없다.
// 셸 배선은 ProjectWindow 그대로(전역 단축키 + 셸)라 배선을 지우면 빨개진다. 팔레트의 같은 줄도 같은 길이다.
import { useEffect } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const fx = vi.hoisted(() => ({ sessions: [] as unknown[], digest: null as unknown, ready: true }));

vi.mock("@/lib/bindings", () => {
  const ok = (data: unknown) => Promise.resolve({ status: "ok", data });
  return {
    commands: new Proxy({}, {
      get: (_t, prop) => () => ok(prop === "todayDigest" ? fx.digest : prop === "settingsGetAll" ? [] : null),
    }),
    events: new Proxy({}, { get: () => ({ listen: () => Promise.resolve(() => {}) }) }),
  };
});
vi.mock("@/api/oculpm", () => ({
  OculpmApiError: class extends Error {},
  oculpmApi: new Proxy({}, { get: (_t, prop) => (prop === "onFileChanged" ? () => Promise.resolve(() => {}) : async () => null) }),
}));
vi.mock("@/api/terminal", () => ({
  terminalApi: {
    list: async () => fx.sessions,
    overview: async () => [],
    onSessionsChanged: async () => () => {},
    onFocusAsked: async () => () => {},
    takeResume: async () => [],
  },
}));
vi.mock("@/api/window", () => ({
  windowApi: {
    openProjectWindow: async () => null,
    openProjectIds: async () => [],
    attention: async () => new Map(),
    onAttentionChanged: async () => () => {},
  },
}));
vi.mock("@/api/projects", () => ({
  projectsApi: { brief: async () => null, onJournalAdded: () => Promise.resolve(() => {}) },
}));
vi.mock("@/features/today/TodayScreenV2", () => ({ TodayScreenV2: () => <div data-testid="screen">today</div> }));
vi.mock("@/features/oculpm/JournalScreenV2", () => ({
  JournalScreenV2: ({ openEntryPath }: { openEntryPath: string | null }) => (
    <div data-testid="screen" data-focus={openEntryPath ?? ""}>
      journal
    </div>
  ),
}));
vi.mock("@/features/planner/PlannerScreenV2", () => ({ PlannerScreenV2: () => <div data-testid="screen">planner</div> }));
vi.mock("@/features/diff/DiffScreenV2", () => ({ DiffScreenV2: () => <div data-testid="screen">diff</div> }));
vi.mock("@/features/settings/SettingsPage", () => ({ SettingsPage: () => <div data-testid="screen">settings</div> }));
vi.mock("@/features/terminal/TerminalScreen", () => ({ TerminalScreen: () => <div data-testid="screen">terminal</div> }));

import ShellV2 from "@/features/shell/ShellV2";
import {
  __resetNextExceptionForTests,
  exceptionOrder,
  exceptionTarget,
  goToNextException,
  pickNext,
} from "@/features/shell/nextException";
import { consumeTodayRow, resetTodayRow } from "@/features/today/rowRequest";
import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import type { TodayException } from "@/features/today/todayModel";
import { takeTermFocus } from "@/features/terminal/focusRequest";
import { CommandPalette } from "@/components/CommandPalette";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { WorkspaceProvider, useProjectRuntime, useUiPrefs } from "@/contexts/WorkspaceContext";
import { useGlobalShortcuts } from "@/hooks/useGlobalShortcuts";
import { t } from "@/i18n";
import type { OculpmStatus, Project, TermInfo } from "@/lib/bindings";
import { requestNextException } from "@/lib/navRegistry";
import { buildShortcutGroups } from "@/lib/shortcutRegistry";

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {};
});

// ── 차례와 갈 곳 (순수) ──────────────────────────────────────────────────────

const ex = (kind: string, key: string, rest: Record<string, unknown> = {}) => ({ kind, key, ...rest }) as unknown as TodayException;
const QUESTION = ex("question", "question:q1", { item: { id: "q1" } });
const WAITING = ex("waiting", "waiting:7", { session: { id: 7 } });
const VERDICT = ex("verdict", "verdict:p", { plan: { plan_id: "p" }, verdict: {} });
const EVIDENCE = ex("evidence", "evidence:20261212/a.md", { entry: { relative_path: "20261212/a.md" } });
const UNRECORDED = ex("unrecorded", "unrecorded", { files: ["src/a.ts"] });
const DECISION = ex("decision", "decision:p", { planId: "p", planTitle: "p", items: [] });
const BLOCKED = ex("blocked", "blocked:q", { planId: "q", planTitle: "q", items: [] });

// `buildExceptions` 의 순서 그대로 — 일지(evidence)가 일지 없는 변경(unrecorded)보다 앞에 온다.
const LIST = [QUESTION, WAITING, VERDICT, EVIDENCE, UNRECORDED, DECISION];

describe("order — Today's keyboard order", () => {
  it("needs-your-eyes rows first, then unverified journals; the plan's person-owned items do not cycle", () => {
    expect(exceptionOrder(LIST).map((e) => e.key)).toEqual([
      "question:q1",
      "waiting:7",
      "verdict:p",
      "unrecorded",
      "evidence:20261212/a.md",
    ]);
  });

  it("goes to the next, wraps at the end, and nothing at all when the list is empty", () => {
    expect(pickNext(LIST, null)?.ex).toBe(QUESTION);
    expect(pickNext(LIST, { key: "question:q1", index: 0 })?.ex).toBe(WAITING);
    expect(pickNext(LIST, { key: "evidence:20261212/a.md", index: 4 })?.ex).toBe(QUESTION);
    expect(pickNext([], null)).toBeNull();
    expect(pickNext([DECISION], null)).toBeNull();
  });

  it("when the last one went away (read · answered) the row that took its place is next", () => {
    const without = LIST.filter((e) => e !== VERDICT);
    expect(pickNext(without, { key: "verdict:p", index: 2 })?.ex).toBe(UNRECORDED);
    const lastGone = LIST.filter((e) => e !== EVIDENCE);
    expect(pickNext(lastGone, { key: "evidence:20261212/a.md", index: 4 })?.ex).toBe(QUESTION);
  });

  it("each row goes where it points", () => {
    expect(exceptionTarget(WAITING)).toEqual({ kind: "session", id: 7 });
    expect(exceptionTarget(VERDICT)).toEqual({ kind: "plan", planId: "p" });
    expect(exceptionTarget(BLOCKED)).toEqual({ kind: "plan", planId: "q" });
    expect(exceptionTarget(EVIDENCE)).toEqual({ kind: "journal", path: "20261212/a.md" });
    expect(exceptionTarget(UNRECORDED)).toEqual({ kind: "diff" });
    expect(exceptionTarget(QUESTION)).toEqual({ kind: "today", key: "question:q1" });
  });
});

// ── 셸 배선 ─────────────────────────────────────────────────────────────────

const PROJECTS: Project[] = [{ id: 1, name: "ai-pm", root_path: "/Users/me/ai-pm", created_at: 1, icon: null, color: null }];

function blocked(id: number): TermInfo {
  return {
    id,
    project_id: 1,
    label: "claude",
    started_at: "2026-12-12T09:00:00Z",
    alive: true,
    exit_code: null,
    status: { state: "blocked", kind: "permission", msg: null, since: "2026-12-12T10:00:00Z" },
    busy: true,
    unseen: false,
  };
}

const FAILED_PLAN = {
  plan_id: "p",
  title: "plan",
  progress: null,
  done_count: 0,
  item_count: 1,
  closable: false,
  updated_at: "2026-12-12T09:00:00Z",
  done_when: null,
  check: "pnpm test",
  last_verdict: { passed: false, summary: "1 failed", ts: "2026-12-12T09:30:00Z", agent_id: "claude-code", item_id: "a" },
  stale_files: [],
  next: null,
};

/** ProjectWindow 의 배선 그대로 — 전역 단축키(⌘E 포함) + 셸 + 팔레트. */
function Harness({ palette }: { palette?: (open: boolean) => void }) {
  const { setUiV2View } = useUiPrefs();
  const { setOculpmStatus } = useProjectRuntime();
  useEffect(() => {
    if (fx.ready) setOculpmStatus({ initialized: true, current_workday: "20261212" } as OculpmStatus);
  }, [setOculpmStatus]);
  useGlobalShortcuts({ onOpenPalette: () => {}, uiV2Nav: setUiV2View, onNextException: requestNextException });
  return (
    <>
      <ShellV2 projectName="ai-pm" projectRoot="/Users/me/ai-pm" projects={PROJECTS} onOpenProject={() => {}} />
      {palette ? <CommandPalette open onOpenChange={palette} onOpenSettings={() => {}} projects={PROJECTS} /> : null}
    </>
  );
}

let nextProject = 300;

async function mount(palette?: (open: boolean) => void) {
  render(
    <SettingsProvider>
      <WorkspaceProvider projectId={nextProject++}>
        <Harness palette={palette} />
      </WorkspaceProvider>
    </SettingsProvider>,
  );
  // 화면 본문(지도 · 터미널)은 늦게 싣는 조각이라 설 때까지 기다린다.
  await screen.findByTestId("screen", undefined, { timeout: 5000 });
}

const current = () => screen.getByTestId("screen").textContent;
const pressE = (init: KeyboardEventInit = {}) =>
  act(async () => void fireEvent.keyDown(window, { key: "e", code: "KeyE", metaKey: true, ...init }));

beforeEach(() => {
  fx.sessions = [blocked(4)];
  fx.digest = { plans: [FAILED_PLAN], needs_user: [], blocked: [], journal_plan: [] };
  fx.ready = true;
});
afterEach(() => {
  cleanup();
  takeTermFocus();
  resetTodayRow();
  __resetNextExceptionForTests();
  __resetTodayStoreForTests();
  document.body.innerHTML = "";
});

/** 오늘 목록이 선 뒤 — 배지가 서면 셸이 그 목록을 쥐고 있다. */
async function listReady() {
  await waitFor(() => expect(document.querySelector(".nav-badge")).not.toBeNull());
}

describe("⌘E — the next thing that needs your eyes", () => {
  it("walks the list in Today's order — the waiting session, then the failed plan — and wraps", async () => {
    await mount();
    await listReady();
    expect(current()).toBe("today");
    await pressE();
    await waitFor(() => expect(current()).toBe("terminal"));
    expect(takeTermFocus()).toBe(4);
    await pressE();
    await waitFor(() => expect(current()).toBe("planner"));
    await pressE();
    await waitFor(() => expect(current()).toBe("terminal"));
    expect(takeTermFocus()).toBe(4);
  });

  it("hears the key on a Korean layout (ㄷ is the E key) and ignores a held-down repeat", async () => {
    await mount();
    await listReady();
    await pressE({ key: "ㄷ" });
    await waitFor(() => expect(current()).toBe("terminal"));
    await pressE({ repeat: true });
    expect(current()).toBe("terminal");
  });

  it("changes no journal mentions open the diff; an unverified journal opens that journal", () => {
    // 셸이 쥔 이동으로 — 일지 · 변경 행은 오늘 일지 · 비교 명령이 세운다. 여기서는 갈 곳만 본다(차례는 위의 순수 시험).
    const nav = { view: vi.fn(), journal: vi.fn() };
    goToNextException([EVIDENCE, UNRECORDED], nav);
    expect(nav.view).toHaveBeenCalledWith("diff");
    goToNextException([EVIDENCE, UNRECORDED], nav);
    expect(nav.journal).toHaveBeenCalledWith("20261212/a.md");
  });

  it("a row whose answer lives on Today asks Today for that row", () => {
    const nav = { view: vi.fn(), journal: vi.fn() };
    goToNextException([QUESTION], nav);
    expect(nav.view).toHaveBeenCalledWith("today");
    expect(consumeTodayRow()).toBe("question:q1");
  });

  it("does nothing — no screen change — when there is nothing to look at", async () => {
    fx.sessions = [];
    fx.digest = { plans: [], needs_user: [], blocked: [], journal_plan: [] };
    await mount();
    await act(async () => {});
    await pressE();
    expect(current()).toBe("today");
    expect(takeTermFocus()).toBeNull();
    expect(consumeTodayRow()).toBeNull();
  });

  it("does nothing while the list is still unknown (.oculpm not ready)", async () => {
    fx.ready = false;
    await mount();
    await pressE();
    expect(current()).toBe("today");
    expect(takeTermFocus()).toBeNull();
  });

  it("is listed in the shortcut sheet under global keys", () => {
    const global = buildShortcutGroups().find((g) => g.id === "global")!;
    expect(global.rows.find((r) => r.labelKey === "keys.nextException")?.keys).toBe("⌘E");
  });
});

describe("⌘K — the same row in the palette", () => {
  it("shows the key, closes the palette and goes to the next thing", async () => {
    const onOpenChange = vi.fn();
    await mount(onOpenChange);
    await listReady();
    const row = await screen.findByRole("option", { name: new RegExp(t("palette.nextException")) });
    expect(row.querySelector("kbd")?.textContent).toBe("⌘E");
    fireEvent.click(row);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(current()).toBe("terminal"));
    expect(takeTermFocus()).toBe(4);
  });

  it("the start window (no project) has no such row", async () => {
    render(<CommandPalette open onOpenChange={() => {}} onOpenSettings={() => {}} projects={PROJECTS} />);
    await screen.findByRole("option", { name: new RegExp(t("palette.cheatsheet")) });
    expect(screen.queryByRole("option", { name: new RegExp(t("palette.nextException")) })).toBeNull();
  });
});

// 특보 띠 (12-13, `components/AlertBar`) — 오늘(머리가 같은 말을 한다)에서는 서지 않고 다른 화면에서 선다. 「그리로 가기」 는
// ⌘E 와 같은 길이라, 띠로 실패에 간 뒤 ⌘E 는 그 실패의 다음 것(기다리는 세션)으로 간다.
describe("the alert bar under the top bar", () => {
  it("stays off Today, goes to the failed plan, and ⌘E carries on from there", async () => {
    await mount();
    await listReady();
    expect(document.querySelector(".alert-bar")).toBeNull();
    await pressE();
    await waitFor(() => expect(current()).toBe("terminal"));
    expect(takeTermFocus()).toBe(4);
    const bar = await waitFor(() => {
      const found = document.querySelector(".alert-bar");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(bar.textContent).toContain(t("alertBar.failed", { n: 1 }));
    fireEvent.click(bar.querySelector("button.alert-bar-go") as HTMLElement);
    await waitFor(() => expect(current()).toBe("planner"));
    await pressE();
    await waitFor(() => expect(current()).toBe("terminal"));
    expect(takeTermFocus()).toBe(4);
  });
});
