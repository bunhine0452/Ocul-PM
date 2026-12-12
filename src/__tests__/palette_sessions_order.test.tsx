/**
 * ⌘K 를 열고 아무것도 안 쳤을 때 — 터미널 세션이 맨 위에 선다 (12-12 #palette-sessions).
 *
 *  - 순서는 기다림(Claude 가 입력 · 허락을 기다린다) → 끝남(셸째 끝났거나 안의 프로그램이 끝냄 · 오류) → 일하는 중 →
 *    그 밖(입력 대기 · 빈 셸). 같은 무리 안에서는 이 창의 것이 먼저다.
 *  - 상태 표시는 터미널 탭과 한 벌 — 점의 모양(기다림 · 끝남 · 실패 · 살아 있음)과 예외일 때만 서는 낱말.
 *  - 고르면 그 세션으로(셸이 화면을 터미널로 옮긴다). 세션이 없으면 구역이 없다.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const fx = vi.hoisted(() => ({ sessions: [] as unknown[] }));

vi.mock("@/lib/bindings", () => ({
  commands: new Proxy({}, { get: () => () => Promise.resolve({ status: "ok", data: null }) }),
  events: new Proxy({}, { get: () => ({ listen: () => Promise.resolve(() => {}) }) }),
}));
vi.mock("@/api/terminal", () => ({
  terminalApi: { overview: async () => fx.sessions, onSessionsChanged: async () => () => {}, focusSession: async () => true },
}));
vi.mock("@/api/window", () => ({
  windowApi: { attention: async () => new Map(), openProjectIds: async () => [], openProjectWindow: async () => null },
}));
vi.mock("@/api/projects", () => ({ projectsApi: { brief: async () => null } }));
vi.mock("@/api/plan", () => ({ planApi: { list: async () => [] } }));
vi.mock("@/api/oculpm", () => ({
  OculpmApiError: class extends Error {},
  oculpmApi: { searchJournal: async () => ({ hits: [], total: 0 }) },
}));

import { CommandPalette } from "@/components/CommandPalette";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { takeTermFocus } from "@/features/terminal/focusRequest";
import { __resetSessionNumbersForTests } from "@/features/terminal/status";
import { t } from "@/i18n";
import type { Project, TermInfo } from "@/lib/bindings";

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {};
});

const PROJECTS: Project[] = [
  { id: 1, name: "ai-pm", root_path: "/Users/me/ai-pm", created_at: 2, icon: null, color: null },
  { id: 2, name: "naeri", root_path: "/Users/me/naeri", created_at: 1, icon: null, color: null },
];

type Status = TermInfo["status"];
const st = (state: string, kind: string | null = null): Status =>
  ({ state, kind, msg: null, since: "2026-12-12T09:00:00Z" }) as Status;

function session(id: number, label: string, over: Partial<TermInfo> = {}): TermInfo {
  return {
    id,
    project_id: 1,
    label,
    started_at: "2026-12-12T09:00:00Z",
    alive: true,
    exit_code: null,
    status: st("working"),
    busy: true,
    unseen: false,
    ...over,
  };
}

function renderPalette() {
  return render(
    <WorkspaceProvider projectId={1}>
      <CommandPalette open onOpenChange={() => {}} onOpenSettings={() => {}} projects={PROJECTS} onSelectProject={() => {}} />
    </WorkspaceProvider>,
  );
}

async function sessionRows() {
  const group = await screen.findByRole("group", { name: t("palette.group.sessions") });
  return within(group).getAllByRole("option");
}
const labelOf = (row: HTMLElement) => row.querySelector(".palette-label")!.textContent!.replace(/^\d+ /, "");

beforeEach(() => {
  __resetSessionNumbersForTests();
  fx.sessions = [];
});
afterEach(() => {
  cleanup();
  takeTermFocus();
});

describe("empty input — sessions on top", () => {
  it("the session group is the first group of the list", async () => {
    fx.sessions = [session(1, "work")];
    renderPalette();
    const group = await screen.findByRole("group", { name: t("palette.group.sessions") });
    const groups = [...document.querySelectorAll<HTMLElement>("[cmdk-group]")].filter((g) => !g.hidden);
    expect(groups[0]).toContainElement(group);
  });

  it("orders waiting → ended → working → the rest, this window first inside each", async () => {
    fx.sessions = [
      session(1, "shell", { status: null, busy: false }),
      session(2, "work"),
      session(3, "done", { status: st("done") }),
      session(4, "elsewhere-wait", { project_id: 2, status: st("blocked", "question") }),
      session(5, "gone", { alive: false, exit_code: 0, status: null, busy: false, unseen: true }),
      session(6, "wait", { status: st("blocked", "permission") }),
      session(7, "idle", { status: st("idle") }),
      session(8, "elsewhere-work", { project_id: 2 }),
    ];
    renderPalette();
    await waitFor(async () => expect((await sessionRows()).length).toBe(8));
    expect((await sessionRows()).map(labelOf)).toEqual([
      "wait",
      "elsewhere-wait",
      "done",
      "gone",
      "work",
      "elsewhere-work",
      "shell",
      "idle",
    ]);
  });

  it("wears the terminal tab's marks — amber ring for waiting, hollow for ended, red for failed, grey and wordless for working", async () => {
    fx.sessions = [
      session(1, "wait", { status: st("blocked", "permission") }),
      session(2, "gone", { alive: false, exit_code: 0, status: null, busy: false, unseen: true }),
      session(3, "broke", { alive: false, exit_code: 2, status: null, busy: false, unseen: true }),
      session(4, "work"),
    ];
    renderPalette();
    await waitFor(async () => expect((await sessionRows()).length).toBe(4));
    const [wait, gone, broke, work] = await sessionRows();
    expect(wait.querySelector(".tm-dot")?.className).toBe("tm-dot is-wait");
    expect(wait.querySelector(".tm-meta.is-warn")?.textContent).toBe(t("terminal.state.permission"));
    expect(gone.querySelector(".tm-dot")?.className).toBe("tm-dot is-ended");
    expect(gone.querySelector(".tm-meta")?.textContent).toBe(t("terminal.ended", { code: 0 }));
    expect(broke.querySelector(".tm-dot")?.className).toBe("tm-dot is-fail");
    expect(broke.querySelector(".tm-meta.is-danger")?.textContent).toBe(t("terminal.ended", { code: 2 }));
    expect(work.querySelector(".tm-dot")?.className).toBe("tm-dot is-live");
    expect(work.querySelector(".tm-meta")).toBeNull();
    // 평상 낱말은 보이지 않고 title 로 — 탭의 툴팁과 같은 자리.
    expect(work.getAttribute("title")).toBe(t("terminal.state.working"));
    // 다른 줄의 아이콘 자리에 점이 선다 — 이름이 같은 세로선에서 시작한다.
    expect(work.firstElementChild?.classList.contains("palette-mark")).toBe(true);
  });

  it("picking a session of this window asks for that session (the shell moves to the terminal)", async () => {
    fx.sessions = [session(9, "work")];
    renderPalette();
    const [row] = await sessionRows();
    fireEvent.click(row);
    expect(takeTermFocus()).toBe(9);
  });

  it("no sessions — no session group", async () => {
    renderPalette();
    await screen.findByRole("group", { name: t("palette.group.nav") });
    expect(screen.queryByRole("group", { name: t("palette.group.sessions") })).toBeNull();
  });
});
