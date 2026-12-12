import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import type { AxeResults, Result } from "axe-core";

import type {
  ClaudePluginStatus,
  DigestPlan,
  JournalEntrySummary,
  JournalMissingSignal,
  Session,
  TodayDigest,
} from "@/lib/bindings";
import { EXCEPTION_ORDER } from "@/features/today/todayModel";

// ─── 4.0 오늘 — 예외만 보여 준다 ─────────────────────────────────────────────
//
// 이 스위트가 무는 계약:
//  1. 「먼저 볼 것」은 지금 손댈 다섯 종류(실패 → 일지 없는 변경 → 일지 없이 끝난 대화 → 막힘 →
//     플러그인 새 판)만 심각도 순으로. 검증 없이 끝난 일지는 그 아래 한 묶음, 내 차례는 한 줄
//     (화면 검사 {#today-split} · {#today-mine}).
//  2. 비었으면 차분한 한 문단 — 못 읽은 것은 없다고 말하지 않는다.
//  3. 증거가 다 선 묶음은 접힌다. 하루 60건이면 펼쳐진 것은 확인할 것뿐이고,
//     3건이면 셋 다 보인다 — 같은 화면, 모드 없음.
//  4. 「읽음」은 `oculpm_set_journal_verified` 를 부른다 (버튼 · v 키), 「모두 읽음」은 _bulk 한 번.
//  5. 키보드는 화면 안에서만 — j/k 이동, Enter 기본 동작, 입력칸 안에서는 무시.

const WORKDAY = (() => {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
})();

const fx = vi.hoisted(() => ({
  entries: [] as unknown[],
  total: 0,
  digest: null as unknown,
  unrecorded: [] as string[],
  compareFails: false,
  missing: [] as unknown[],
  plugin: null as unknown,
  sessions: [] as unknown[],
  terms: [] as unknown[],
  hookWaiting: [] as unknown[],
  autoBlocked: [] as unknown[],
  blockedDismissed: 0,
  dismissed: [] as string[],
  questions: [] as unknown[],
  answers: [] as Array<[string, string]>,
  verifyCalls: [] as Array<[string, boolean]>,
  dispatchCalls: [] as Array<[string, string]>,
  teammates: [] as Array<{ path: string; author: string }>,
  localOnly: null as unknown,
  arrived: null as unknown,
}));

// 「다음」 은 앱 안 터미널에서 실행된다 — 터미널(xterm)은 띄우지 않고 넘긴 프롬프트만 본다.
const runs: string[] = [];
vi.mock("@/features/terminal/runPrompt", () => ({
  runPromptInTerminal: async (_projectId: number, prompt: string) => {
    runs.push(prompt);
  },
}));

vi.mock("@/lib/bindings", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "ok" as const, data });
  return {
    commands: new Proxy(
      {},
      {
        get: (_t, prop) => {
          switch (prop) {
            case "oculpmWorkdayBrief":
              return (_p: number, workdays: string[]) =>
                ok({
                  days: workdays.map((wd) => ({ workday: wd, entries: fx.entries })),
                  lines_added: 0,
                  lines_removed: 0,
                  files_touched: 0,
                  open_plan_items: [],
                  total_entries: fx.total,
                });
            case "todayDigest":
              return () => ok(fx.digest);
            case "todayTeammates":
              return () => ok(fx.teammates);
            case "todayLocalOnly":
              return () => ok(fx.localOnly);
            case "todayArrived":
              return () => ok(fx.arrived);
            case "oculpmCompareWorkday":
              return () =>
                fx.compareFails
                  ? Promise.reject(new Error("boom"))
                  : ok({
                  workday: WORKDAY,
                  sessions: [{ session_id: `${WORKDAY}-001`, unrecorded: fx.unrecorded, unrecorded_severity: "warning" }],
                  unrecorded_total: fx.unrecorded.length,
                });
            case "journalMissingSignals":
              return () => ok(fx.missing);
            case "claudePluginStatus":
              return () => ok(fx.plugin);
            case "oculpmListSessions":
              return () => ok(fx.sessions);
            case "oculpmSetJournalVerified":
              return (_p: number, path: string, on: boolean) => {
                fx.verifyCalls.push([path, on]);
                return ok(null);
              };
            case "oculpmSetJournalVerifiedBulk":
              return (_p: number, paths: string[], on: boolean) => {
                for (const path of paths) fx.verifyCalls.push([path, on]);
                return ok({ updated: paths.length, skipped: [] });
              };
            case "planDispatchPrompt":
              return (_p: number, planId: string, itemId: string) => {
                fx.dispatchCalls.push([planId, itemId]);
                return ok({ file_rel: "x", command: "x", prompt: "PROMPT", item_title: "다음 항목" });
              };
            case "settingsGetAll":
              return () => ok([] as Array<[string, string]>);
            // 봉투 없는 명령 — 이 창의 터미널 세션 목록.
            case "termList":
              return () => Promise.resolve(fx.terms);
            // 봉투 없는 명령 — 바깥 터미널의 Claude 기다림 (플러그인 Notification 훅).
            case "claudeWaiting":
              return () => Promise.resolve(fx.hookWaiting);
            case "claudeQuestions":
              return () => ok(fx.questions);
            case "claudeQuestionAnswer":
              return (_p: number, id: string, answer: string) => {
                fx.answers.push([id, answer]);
                return ok(null);
              };
            case "claudeWaitingDismiss":
              return (_p: number, sessionId: string) => {
                fx.dismissed.push(sessionId);
                return Promise.resolve(null);
              };
            // 봉투 없는 명령 — 자동 모드가 막은 행동 (플러그인 PermissionDenied 훅).
            case "claudeBlocked":
              return () => Promise.resolve(fx.autoBlocked);
            case "claudeBlockedDismiss":
              return () => {
                fx.blockedDismissed += 1;
                fx.autoBlocked = [];
                return Promise.resolve(null);
              };
            default:
              return () => ok(null);
          }
        },
      },
    ),
    events: new Proxy({}, { get: () => ({ listen: () => Promise.resolve(() => {}) }) }),
  };
});

import { TodayScreenV2 } from "@/features/today/TodayScreenV2";
import { __resetTodayStoreForTests } from "@/features/today/useTodayExceptions";
import { takeTermFocus } from "@/features/terminal/focusRequest";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { t } from "@/i18n";

const summarize = (r: AxeResults) =>
  r.violations.map((v: Result) => ({ id: v.id, help: v.help, nodes: v.nodes.length }));
const AXE_OPTIONS = { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } } as const;

function entry(i: number, over: Partial<JournalEntrySummary> = {}): JournalEntrySummary {
  const hh = String(9 + Math.floor(i / 6)).padStart(2, "0");
  const mm = String((i * 7) % 60).padStart(2, "0");
  return {
    relative_path: `${WORKDAY}/Features_to_add/${hh}${mm}_feature_e${i}.md`,
    workday: WORKDAY,
    type: "feature",
    slug: `e${i}`,
    status: "done",
    difficulty: null,
    title: `일지 ${i}`,
    checkbox: null,
    session_id: `${WORKDAY}-001`,
    agent_id: "claude-code",
    agent_version: null,
    verified_by_user: false,
    verified_stale: false,
    evidence: 2,
    created_at: new Date(new Date().setHours(Number(hh), Number(mm), 0, 0)).toISOString(),
    updated_at: null,
    tags: [],
    files_count: 2,
    parse_ok: true,
    parse_warnings: [],
    ...over,
  };
}

function plan(id: string, over: Partial<DigestPlan> = {}): DigestPlan {
  return {
    plan_id: id,
    title: `계획 ${id}`,
    progress: 0.5,
    done_count: 2,
    item_count: 4,
    closable: false,
    updated_at: "2026-10-28",
    done_when: "끝나면 끝",
    check: "pnpm test",
    last_verdict: null,
    stale_files: [],
    next: null,
    ...over,
  };
}

function digest(over: Partial<TodayDigest> = {}): TodayDigest {
  return { plans: [], needs_user: [], blocked: [], journal_plan: [], ...over };
}

function renderToday(onNavigate = vi.fn(), onOpenEntry = vi.fn()) {
  const utils = render(
    <SettingsProvider>
      <WorkspaceProvider projectId={1}>
        <TodayScreenV2
          projectId={1}
          workday={WORKDAY}
          oculpmReady
          onNavigate={onNavigate}
          onOpenEntry={onOpenEntry}
          dateLabel="10월 29일"
        />
      </WorkspaceProvider>
    </SettingsProvider>,
  );
  return { ...utils, onNavigate, onOpenEntry };
}

const checkCard = () => screen.getByRole("region", { name: t("today.check.title") });
const unreadCard = () => screen.getByRole("region", { name: t("today.unread.title") });
const pills = () =>
  within(checkCard())
    .queryAllByRole("listitem")
    .flatMap((li) => {
      // 판정 실패 · 통과 뒤 바뀜 행은 딱지 대신 판정 줄(`.vl`)이다.
      const chip = li.querySelector(".chip");
      return chip ? [chip.textContent] : [];
    });

beforeEach(() => {
  fx.entries = [];
  fx.total = 10;
  fx.digest = digest();
  fx.unrecorded = [];
  fx.compareFails = false;
  fx.missing = [];
  fx.plugin = { state: "connected", ahead: false, other_behind: 0, app_reachable: true, installed: true, behind: false, installed_version: "4.0.0", bundled_version: "4.0.0", path: "/p", scope: "user" } satisfies ClaudePluginStatus;
  fx.sessions = [];
  fx.terms = [];
  fx.hookWaiting = [];
  fx.autoBlocked = [];
  fx.blockedDismissed = 0;
  fx.dismissed = [];
  fx.questions = [];
  fx.answers = [];
  fx.verifyCalls = [];
  fx.dispatchCalls = [];
  fx.teammates = [];
  fx.localOnly = null;
  fx.arrived = null;
  Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(() => Promise.resolve()) }, configurable: true });
});
afterEach(() => (cleanup(), __resetTodayStoreForTests()));

describe("확인할 것 — 종류와 순서", () => {
  it("다른 OS 에서 받은 ✓ 는 「여기선 아직」 — 다시 확인은 이 기기에서 돌리라고 넘긴다 (11-13)", async () => {
    fx.digest = digest({
      plans: [
        plan("a", {
          last_verdict: { passed: true, summary: "12 passed · mac", ts: "2026-11-13T10:00:00+09:00", agent_id: "claude-code", item_id: "x" },
          verdict_from: "mac",
        }),
      ],
    });
    renderToday();
    await waitFor(() => expect(pills()).toEqual([t("today.check.kind.elsewhere")]));
    const row = within(checkCard()).getByRole("listitem");
    expect(row.textContent).toContain("12 passed · mac");
    expect(row.textContent).toContain(t("state.verdict.awaySub", { os: "macOS" }));
    runs.length = 0;
    fireEvent.click(within(row).getByRole("button", { name: t("today.check.recheck") }));
    await waitFor(() => expect(runs).toHaveLength(1));
    expect(runs[0]).toBe(t("today.check.recheckHerePrompt", { plan: "a", check: "pnpm test", os: "macOS" }));
  });

  it("이 기기에만 있는 기록은 숫자 말 끝의 조용한 링크 하나 — 배지에 안 세고, 누르면 변경 화면 (11-13 · 12-13)", async () => {
    fx.localOnly = { uncommitted: 5, records: 2, unpushed: 3, unpushed_records: 0 };
    const { onNavigate } = renderToday();
    const open = await screen.findByRole("button", { name: t("today.nums.local", { n: 2 }) });
    expect(open.title).toContain(t("today.local.unpushed", { n: 3 }));
    expect(within(checkCard()).queryAllByRole("listitem")).toHaveLength(0);
    fireEvent.click(open);
    expect(onNavigate).toHaveBeenCalledWith("diff");
    // 올리기는 앱이 하지 않는다 — 앱 안 터미널의 Claude 에게 넘긴다.
    runs.length = 0;
    fireEvent.click(screen.getByRole("button", { name: t("today.local.handoff") }));
    await waitFor(() => expect(runs).toEqual([t("today.local.handoffPrompt")]));
  });

  it("오늘 받아 온 일지는 수 하나 — 누르면 가장 최근 것을 일지 화면에서 연다 (11-13)", async () => {
    fx.arrived = { journals: ["20261112/Bugs/0327_bug_b.md", "20261111/Chores/2200_chore_a.md"], synced_at: 1 };
    const { onOpenEntry } = renderToday();
    const open = await screen.findByRole("button", { name: t("today.nums.arrived", { n: 2 }) });
    expect(open.title).toContain(t("today.arrived.line", { n: 2 }));
    expect(within(checkCard()).queryAllByRole("listitem")).toHaveLength(0);
    fireEvent.click(open);
    expect(onOpenEntry).toHaveBeenCalledWith({ relative_path: "20261112/Bugs/0327_bug_b.md" });
  });

  it("남은 항목이 없는 계획은 오늘에 수가 없다 — 계획 화면 목록의 「닫을 계획」 무리가 말한다 (11-14 → 12-13)", async () => {
    fx.digest = digest({ plans: [plan("open"), plan("done-a", { closable: true }), plan("done-b", { closable: true })] });
    const { container } = renderToday();
    await screen.findByRole("region", { name: t("today.check.title") });
    // 행도 배지도 아니다 — 닫는 것은 급한 일이 아니다.
    expect(within(checkCard()).queryAllByRole("listitem")).toHaveLength(0);
    expect(container.textContent).not.toContain(t("plan.list.groupClosable"));
  });

  it("주고받은 것이 없으면 숫자 말 끝의 링크는 없다", async () => {
    fx.digest = digest({ plans: [plan("open")] });
    const { container } = renderToday();
    await screen.findByRole("region", { name: t("today.check.title") });
    expect(container.querySelector(".tdy-sync")).toBeNull();
  });

  it("동료가 git 으로 올린 일지는 그 사람 이름을 단다 — 내 에이전트의 일이 아니다", async () => {
    const theirs = entry(1, { type: "bug", evidence: 0, title: "동료의 버그 수정" });
    fx.entries = [theirs, entry(2, { type: "bug", evidence: 0, title: "내 버그 수정" })];
    fx.teammates = [{ path: theirs.relative_path, author: "민지" }];
    renderToday();
    await waitFor(() => expect(within(unreadCard()).getByText(t("today.check.teammate", { name: "민지" }))).toBeInTheDocument());
    expect(within(unreadCard()).getAllByText(/님이 올린 일지/)).toHaveLength(1);
  });

  it("먼저 볼 것은 지금 손댈 다섯 종류 — 검증 없는 일지는 아래 묶음, 내 차례는 한 줄", async () => {
    fx.entries = [entry(1, { type: "bug", evidence: 0, title: "새 폴더 감시 경합" }), entry(2)];
    fx.digest = digest({
      plans: [plan("a", { last_verdict: { passed: false, summary: "2 failed, 418 passed", ts: new Date().toISOString(), agent_id: "claude-code", item_id: "x" } })],
      blocked: [{ plan_id: "a", plan_title: "계획 a", item_id: "hook", title: "시작 훅", status: "blocked" }],
      needs_user: [{ plan_id: "b", plan_title: "계획 b", item_id: "tag", title: "[사용자] v4.0.0 태그", status: "todo" }],
    });
    fx.unrecorded = ["src/a.ts", "src/b.ts"];
    fx.missing = [{ ts: new Date().toISOString(), session_id: "conv-1234567890", segments: 1 } satisfies JournalMissingSignal];
    fx.plugin = { state: "connected", ahead: false, other_behind: 0, app_reachable: true, installed: true, behind: true, installed_version: "3.3.0", bundled_version: "4.0.0", path: "/p", scope: "project" } satisfies ClaudePluginStatus;
    renderToday();

    // 모든 행이 같은 첫 칸(상태 칩)에서 시작한다 — 판정 실패도 「실패」 칩 옆에 판정 줄이 선다(영수증 규칙 4, 11-04).
    await waitFor(() => expect(pills()).toHaveLength(5));
    // 맨 위 볼 것(실패)은 종이 위에 편다(12-13 #focus-one) — 결과 끝 줄이 그 제목이다.
    expect(checkCard().querySelector('.tdy-focus[data-kind="verdict"] .chip.danger')).not.toBeNull();
    expect(pills()).toEqual([
      t("today.check.kind.verdict"),
      t("today.chip.noJournal"),
      t("today.chip.noJournal"),
      t("today.check.kind.blocked"),
      t("today.check.kind.plugin"),
    ]);
    // 검증 없는 일지는 딱지 없이 아래 묶음에 — 이유는 묶음 머리가 말한다.
    const unread = within(unreadCard()).getAllByRole("listitem");
    expect(unread).toHaveLength(1);
    expect(unread[0].querySelector(".chip")).toBeNull();
    expect(within(unread[0]).getByText("새 폴더 감시 경합")).toBeInTheDocument();
    // 내 차례는 행이 아니라 계획 묶음 머리의 수 하나 — 문장(계획 수와 항목 수)은 툴팁.
    expect(screen.getByRole("button", { name: t("today.nums.mine", { n: 1 }) }).title).toBe(t("today.mine.line", { p: 1, n: 1 }));
    const card = checkCard();
    // 판정 실패 행은 결과 끝 줄(에이전트의 말이 아니라)을 보여 준다.
    expect(within(card).getByText(/2 failed, 418 passed/)).toBeInTheDocument();
    expect(within(card).getByText(t("today.check.unrecordedTitle", { n: 2 }))).toBeInTheDocument();
    expect(within(card).getByTitle(/3\.3\.0 → 4\.0\.0/).querySelectorAll(".mono")).toHaveLength(2); // 판 번호 둘은 기계 글씨
  });

  it("앱 안 터미널의 Claude 가 내 손을 기다리면 맨 위 한 줄 — 누르면 그 세션의 터미널로", async () => {
    const since = new Date().toISOString();
    fx.terms = [
      { id: 7, project_id: 1, label: "claude", started_at: since, alive: true, exit_code: null, busy: true, status: { state: "blocked", kind: "permission", msg: "approve Write: src/a.ts", since } },
      { id: 8, project_id: 1, label: "claude", started_at: since, alive: true, exit_code: null, busy: true, status: { state: "working", kind: null, msg: null, since } },
    ];
    fx.digest = digest({ blocked: [{ plan_id: "a", plan_title: "계획 a", item_id: "hook", title: "시작 훅", status: "blocked" }] });
    const { onNavigate } = renderToday();
    await waitFor(() => expect(pills()).toEqual([t("today.check.kind.waiting"), t("today.check.kind.blocked")]));
    expect(within(checkCard()).getByText("approve Write: src/a.ts")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t("today.check.openTerminal") }));
    expect(onNavigate).toHaveBeenCalledWith("terminal");
    expect(takeTermFocus()).toBe(7);
  });

  it("Claude 가 앱에 물으면(ask_user) 맨 위 줄에 답 칸 — 고른 답이나 쓴 답이 그 질문으로 간다", async () => {
    fx.questions = [{ id: "q1", question: "배포할까요?", options: ["예", "아니오"], asked_at: new Date().toISOString() }];
    renderToday();
    await waitFor(() => expect(pills()).toEqual([t("today.chip.question")]));
    const card = checkCard();
    expect(within(card).getByText("배포할까요?")).toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "예" }));
    await waitFor(() => expect(fx.answers).toEqual([["q1", "예"]]));
    const box = within(card).getByRole("textbox", { name: t("today.check.answerPlaceholder") });
    fireEvent.change(box, { target: { value: "내일 하자" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(fx.answers).toEqual([["q1", "예"], ["q1", "내일 하자"]]));
  });

  it("바깥 터미널의 Claude 가 기다리면(플러그인 훅) 한 줄 — 「알았어요」로 지운다, 앱 안 세션이 기다리면 그쪽만", async () => {
    const since = new Date().toISOString();
    fx.hookWaiting = [{ session_id: "ext-1", kind: "permission", message: "Claude needs your permission to use Bash", since }];
    const { unmount } = renderToday();
    await waitFor(() => expect(pills()).toEqual([t("today.check.kind.waiting")]));
    expect(within(checkCard()).getByText("Claude needs your permission to use Bash")).toBeInTheDocument();
    expect(within(checkCard()).getByText(new RegExp(t("today.check.outsideTerminal")))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t("today.check.dismissWaiting") }));
    await waitFor(() => expect(fx.dismissed).toEqual(["ext-1"]));
    unmount();
    // 앱 안 세션이 이미 기다림이면(OSC 7501) 눌러서 그 세션으로 가는 줄만 — 같은 claude 를 두 번 말하지 않는다.
    fx.terms = [
      { id: 3, project_id: 1, label: "claude", started_at: since, alive: true, exit_code: null, busy: true, unseen: false, status: { state: "blocked", kind: "permission", msg: "approve Bash", since } },
    ];
    renderToday();
    await waitFor(() => expect(screen.getByRole("button", { name: t("today.check.openTerminal") })).toBeInTheDocument());
    expect(pills()).toEqual([t("today.check.kind.waiting")]);
    expect(screen.queryByRole("button", { name: t("today.check.dismissWaiting") })).toBeNull();
  });

  it("자동 모드가 막은 행동은 몇 건이든 한 줄 — 가장 최근 것과 수, 「알았어요」로 함께 지운다 (11-22)", async () => {
    const at = new Date().toISOString();
    // 최근 것부터 온다(백엔드 `claude_blocked`). 그때 Claude 는 멈추지 않으니 기다림이 아니라 따로 선다.
    fx.autoBlocked = [
      { session_id: "s1", tool: "Bash", what: "git push --force origin main", reason: "Blocked by classifier", at },
      { session_id: "s1", tool: "Write", what: "deploy/prod.env", reason: null, at },
      { session_id: "s2", tool: "mcp__db__drop_table", what: "", reason: null, at },
    ];
    renderToday();
    await waitFor(() => expect(pills()).toEqual([t("today.check.kind.autoBlocked")]));
    const card = checkCard();
    expect(within(card).getByText(t("today.check.autoBlockedTitle", { n: 3 }))).toBeInTheDocument();
    // 메타에는 가장 최근 것 하나 — 도구 이름은 본문 서체, 하려던 것만 고정폭. 나머지는 수로.
    const meta = card.querySelector(".tdy-f-src") as HTMLElement;
    expect(within(meta).getByText("git push --force origin main").className).toBe("mono");
    expect(within(meta).getByText("Bash").closest(".mono")).toBeNull();
    expect(meta.textContent).toContain(t("today.check.autoBlockedMore", { first: "git push --force origin main", n: 2 }));
    // 편 볼 것의 판(12-13)이 막힌 행동을 하나씩 — 하려던 것은 판의 고정폭, 도구 이름은 본문 서체의 덧말.
    const panel = card.querySelector(".tdy-f-ev") as HTMLElement;
    expect([...panel.children].map((r) => r.textContent)).toEqual(["git push --force origin mainBash", "deploy/prod.envWrite", "mcp__db__drop_table"]);
    expect(panel.querySelector(".tdy-f-note")?.textContent).toBe("Bash");
    fireEvent.click(within(card).getByRole("button", { name: t("today.check.dismissWaiting") }));
    await waitFor(() => expect(fx.blockedDismissed).toBe(1));
  });

  it("막힌 행동이 없으면 그 줄은 없다 — 기다림 · 판정 실패와 함께면 그 아래에 선다", async () => {
    renderToday();
    await waitFor(() => expect(screen.queryByText(t("today.check.kind.autoBlocked"))).toBeNull());
    expect(EXCEPTION_ORDER.indexOf("autoBlocked")).toBeGreaterThan(EXCEPTION_ORDER.indexOf("hookWaiting"));
    expect(EXCEPTION_ORDER.indexOf("autoBlocked")).toBeGreaterThan(EXCEPTION_ORDER.indexOf("verdict"));
    expect(EXCEPTION_ORDER.indexOf("autoBlocked")).toBeLessThan(EXCEPTION_ORDER.indexOf("unrecorded"));
  });

  it("증거를 요구하지 않는 종류(잡일·에러 사이클)와 사람이 확인한 일지는 예외가 아니다", async () => {
    fx.entries = [
      entry(1, { type: "chore", evidence: 0 }),
      entry(2, { type: "error", evidence: 1 }),
      entry(3, { type: "refactor", evidence: 0, verified_by_user: true }),
    ];
    renderToday();
    expect(await screen.findByText(t("today.check.emptyTitle"))).toBeInTheDocument();
  });

  it("확인 뒤 내용이 바뀐 일지는 다시 확인할 것이 된다", async () => {
    fx.entries = [entry(1, { type: "refactor", evidence: 0, verified_by_user: true, verified_stale: true })];
    renderToday();
    expect(await screen.findByText(new RegExp(t("today.check.evidenceStale")))).toBeInTheDocument();
  });

  it("비었으면 차분한 한 문단 — 오늘 기록 수와 함께", async () => {
    fx.entries = [entry(1), entry(2), entry(3)];
    renderToday();
    expect(await screen.findByText(t("today.check.emptyTitle"))).toBeInTheDocument();
    expect(screen.getByText(t("today.check.emptyBody", { n: 3 }))).toBeInTheDocument();
  });

  it("기록 없는 변경을 못 읽었으면 「없어요」라고 말하지 않는다", async () => {
    fx.entries = [entry(1)];
    fx.compareFails = true;
    renderToday();
    expect(await screen.findByText(t("today.check.emptyBodyUnknown", { n: 1 }))).toBeInTheDocument();
  });
});

describe("확인할 것 — 동작", () => {
  it("「확인함」이 oculpm_set_journal_verified 를 부르고 행이 빠진다", async () => {
    fx.entries = [entry(1, { type: "bug", evidence: 1, title: "증거 없는 수정" })];
    renderToday();
    const btn = await screen.findByRole("button", { name: t("today.check.verifyAria", { title: "증거 없는 수정" }) });
    fireEvent.click(btn);
    await waitFor(() => expect(fx.verifyCalls).toEqual([[(fx.entries[0] as JournalEntrySummary).relative_path, true]]));
    await waitFor(() => expect(pills()).toHaveLength(0));
  });

  it("일지 행은 제목이 그 일지 상세로(버튼은 「확인함」 하나), [출력 보기]·[계획 열기] 는 그 계획으로 간다", async () => {
    fx.entries = [entry(1, { type: "bug", evidence: 0 })];
    fx.digest = digest({
      plans: [plan("a", { last_verdict: { passed: false, summary: "1 failed", ts: new Date().toISOString(), agent_id: "codex", item_id: "x" } })],
    });
    const { onNavigate, onOpenEntry } = renderToday();
    const row = await screen.findByRole("listitem", { name: new RegExp((fx.entries[0] as JournalEntrySummary).title) });
    expect(within(row).getAllByRole("button")).toHaveLength(2); // 제목 · 확인함
    fireEvent.click(within(row).getByRole("button", { name: (fx.entries[0] as JournalEntrySummary).title }));
    expect(onOpenEntry).toHaveBeenCalledWith({ relative_path: (fx.entries[0] as JournalEntrySummary).relative_path });
    fireEvent.click(screen.getByRole("button", { name: t("today.check.openPlan") }));
    expect(onNavigate).toHaveBeenCalledWith("planner");
  });

  it("키보드 — j/k 이동, Enter 기본 동작, v 확인함, 입력칸 안에서는 무시", async () => {
    fx.entries = [entry(1, { type: "bug", evidence: 0, title: "첫째" })];
    fx.digest = digest({
      plans: [plan("a", { last_verdict: { passed: false, summary: "", ts: new Date().toISOString(), agent_id: "codex", item_id: "x" } })],
    });
    const { container } = renderToday();
    await waitFor(() => expect(checkCard().querySelector('[data-kind="verdict"]')).not.toBeNull());
    const root = container.querySelector(".page.tdy") as HTMLElement;
    // 두 칸의 행은 한 목록 — 먼저 볼 것 다음에 검증 없는 일지.
    const rows = [...within(checkCard()).getAllByRole("listitem"), ...within(unreadCard()).getAllByRole("listitem")];

    fireEvent.keyDown(root, { key: "j" });
    expect(document.activeElement).toBe(rows[0]);
    fireEvent.keyDown(rows[0], { key: "j" });
    expect(document.activeElement).toBe(rows[1]);
    fireEvent.keyDown(rows[1], { key: "k" });
    expect(document.activeElement).toBe(rows[0]);

    // 판정 실패 행에서 Enter → 첫 동작 「다시 확인」(지금 코드에서 확인 명령을 다시 돌려 달라고 터미널에 맡긴다).
    fireEvent.keyDown(rows[0], { key: "Enter" });
    await waitFor(() => expect(runs[runs.length - 1]).toContain("`pnpm test`"));
    // ⌘↩ → 둘째 동작 「Claude 에게 고치게 하기」(12-13). 행 안의 단추에서 누른 것은 그 단추의 것이라 행에서만.
    const before = runs.length;
    fireEvent.keyDown(rows[0], { key: "Enter", metaKey: true, ctrlKey: true });
    await waitFor(() => expect(runs).toHaveLength(before + 1));
    expect(runs[runs.length - 1]).toBe(t("today.check.fixPrompt", { plan: "a", check: "pnpm test", summary: t("today.check.noSummary") }));

    // 판정 행에서 v 는 아무것도 하지 않는다 — 확인함은 일지 행의 것.
    fireEvent.keyDown(rows[0], { key: "v" });
    expect(fx.verifyCalls).toEqual([]);

    fireEvent.keyDown(rows[0], { key: "j" });
    fireEvent.keyDown(rows[1], { key: "v" });
    await waitFor(() => expect(fx.verifyCalls).toHaveLength(1));

    // 입력칸 안의 j 는 글자다.
    const input = document.createElement("input");
    root.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { key: "j" });
    expect(document.activeElement).toBe(input);
  });

  it("「모두 읽음」 은 묶음의 일지를 한 번에 표시하고 묶음이 빠진다", async () => {
    fx.entries = [entry(1, { type: "bug", evidence: 0, title: "하나" }), entry(2, { type: "feature", evidence: 0, title: "둘" })];
    renderToday();
    fireEvent.click(within(await screen.findByRole("region", { name: t("today.unread.title") })).getByRole("button", { name: t("today.unread.allRead") }));
    await waitFor(() => expect(fx.verifyCalls.map(([, on]) => on)).toEqual([true, true]));
    await waitFor(() => expect(screen.queryByRole("region", { name: t("today.unread.title") })).toBeNull());
  });

  it("r 은 (포커스가 행에 있을 때) 다음 항목을 앱 안 터미널에서 실행한다 (클립보드 경로는 걷었다)", async () => {
    fx.entries = [entry(1)];
    fx.digest = digest({
      plans: [plan("a", { next: { plan_id: "a", plan_title: "계획 a", item_id: "drop-tray", title: "트레이 제거", status: "todo" } })],
    });
    renderToday();
    expect(await screen.findByText("트레이 제거")).toBeInTheDocument();
    runs.length = 0;
    fireEvent.keyDown(screen.getByRole("listitem", { name: /트레이 제거/ }), { key: "r" });
    await waitFor(() => expect(fx.dispatchCalls).toEqual([["a", "drop-tray"]]));
    await waitFor(() => expect(runs).toEqual(["PROMPT"]));
  });
});

describe("오늘 한 일 — 같은 화면, 모드 없음", () => {
  it("하루 60건: 묶음은 머리 한 줄로 접히고, 검증 없는 일지는 위 칸이 보여 준다", async () => {
    const all: JournalEntrySummary[] = [];
    for (let i = 0; i < 60; i++) {
      all.push(entry(i, i === 7 ? { type: "bug", evidence: 0, title: "새 폴더 감시 경합" } : i % 11 === 0 ? { verified_by_user: true, evidence: 0, type: "chore" } : {}));
    }
    fx.entries = all;
    fx.total = 900;
    fx.digest = digest({
      plans: [plan("drop", { title: "4.0 덜어내기" }), plan("port", { title: "크로스플랫폼 포팅" })],
      journal_plan: [
        ...all.slice(0, 23).map((e) => ({ journal_ref: `journal/${e.relative_path}`, plan_id: "drop", plan_title: "4.0 덜어내기", item_id: "x" })),
        ...all.slice(23, 27).map((e) => ({ journal_ref: `.oculpm/journal/${e.relative_path}`, plan_id: "port", plan_title: "크로스플랫폼 포팅", item_id: "y" })),
      ],
    });
    const { container } = renderToday();
    // 남은 예외가 검증 없는 일지 하나뿐이면 「먼저 볼 것」 칸은 서지 않는다.
    await waitFor(() => expect(within(unreadCard()).getAllByRole("listitem")).toHaveLength(1));
    expect(screen.queryByRole("region", { name: t("today.check.title") })).toBeNull();
    // 「나머지 N건은 접었어요」 는 걷었다 — 9 와 44 처럼 단위가 다른 수가 나란히 섰다 (화면 검사 {#today-sum}).
    expect(screen.queryByText(/접었어요/)).toBeNull();

    const work = screen.getByRole("region", { name: t("today.work.title") });
    const heads = within(work).queryAllByRole("button", { expanded: true }).concat(within(work).queryAllByRole("button", { expanded: false }));
    expect(heads).toHaveLength(3);
    expect(within(work).getByRole("button", { name: /4\.0 덜어내기/, expanded: false })).toBeInTheDocument();
    expect(within(work).getByRole("button", { name: /크로스플랫폼 포팅/, expanded: false })).toBeInTheDocument();
    expect(within(work).getByRole("button", { name: new RegExp(t("today.work.outside")), expanded: false })).toBeInTheDocument();
    // 묶음 머리는 예외 수만 — 「검증 n · 없음 m」 은 검증 대상이 아닌 일지를 빼먹어 합이 안 맞았다.
    expect(work.querySelector(".tdy-ok")).toBeNull();
    expect(within(work).getByText(t("today.work.unverified", { n: 1 }))).toBeInTheDocument();
    // 같은 행을 두 번 세우지 않는다 — 검증 없는 일지는 위 칸에만.
    expect(container.querySelectorAll(".tdy-ent")).toHaveLength(0);
    expect(within(unreadCard()).getByText("새 폴더 감시 경합")).toBeInTheDocument();

    // 머리를 누르면 펼친다.
    fireEvent.click(within(work).getByRole("button", { name: /크로스플랫폼 포팅/ }));
    expect(container.querySelectorAll(".tdy-ent")).toHaveLength(4);
    fireEvent.click(within(work).getByRole("button", { name: /4\.0 덜어내기/ }));
    expect(container.querySelectorAll(".tdy-ent")).toHaveLength(27);

    // 시간순은 한 줄씩 — 한 번에 30줄까지, 나머지는 「N건 더 보기」 (11-22, `today_volume.test.tsx`).
    fireEvent.click(within(work).getByRole("radio", { name: t("today.work.byTime") }));
    expect(container.querySelectorAll(".tdy-ent")).toHaveLength(30);
    fireEvent.click(within(work).getByRole("button", { name: t("journal.rowMore", { n: 30 }) }));
    expect(container.querySelectorAll(".tdy-ent")).toHaveLength(60);

    const results = await axe(container, AXE_OPTIONS);
    expect(summarize(results)).toEqual([]);
  });

  it("하루 3건: 셋 다 보이고, 묶음 머리도 세그먼트도 없다", async () => {
    fx.entries = [entry(1), entry(2, { type: "bug" }), entry(3, { type: "chore" })];
    const { container } = renderToday();
    await waitFor(() => expect(container.querySelectorAll(".tdy-ent")).toHaveLength(3));
    expect(container.querySelector(".tdy-grp")).toBeNull();
    expect(screen.queryByRole("radio", { name: t("today.work.byTime") })).toBeNull();
    const results = await axe(container, AXE_OPTIONS);
    expect(summarize(results)).toEqual([]);
  });
});

describe("한 칼럼과 첫 기록 전", () => {
  // 12-06 사용자 결정으로 오늘에도 계획이 선다(역이 있는 선) — 예전엔 「계획 카드는 없다(계획 탭 몫)」 였다.
  it("계획은 오른쪽 칸에 선으로 서고, 오래 조용한 세션은 경고 한 줄을 갖는다", async () => {
    fx.entries = [entry(1)];
    fx.digest = digest({
      plans: [
        plan("p", { title: "통과한 계획", last_verdict: { passed: true, summary: "ok", ts: new Date().toISOString(), agent_id: "claude-code", item_id: "x" } }),
        plan("n", { title: "판정 없는 계획" }),
      ],
    });
    // 50분 30초 — 공유 분 시계의 스냅숏이 몇백 ms 늦어도 「50분째」로 읽힌다.
    const started = new Date(Date.now() - 50.5 * 60_000).toISOString();
    fx.sessions = [
      {
        id: `${WORKDAY}-002`,
        started_at: started,
        ended_at: null,
        ended_reason: null,
        active_window_ms: 0,
        file_event_count: 3,
        files_unique: 2,
        git_head_at_start: null,
        git_head_at_end: null,
        agent_label_guess: "codex",
        linked_journal_entries: [],
      } satisfies Session,
    ];
    renderToday();
    // 12-13: 오래 조용한 세션은 볼 것 목록 끝의 한 줄(묶음이 아니다).
    await waitFor(() => expect(checkCard().querySelector('[data-kind="live"]')).not.toBeNull());
    const live = checkCard().querySelector('[data-kind="live"]') as HTMLElement;
    // 통과한 판정은 예외가 아니다 — 「먼저 볼 것」 에는 서지 않고, 오른쪽 칸의 계획 선에만 이름이 있다.
    expect(within(screen.getByRole("region", { name: t("today.check.title") })).queryByText("통과한 계획")).toBeNull();
    expect(within(screen.getByRole("region", { name: t("nav.planner") })).getByText("통과한 계획")).toBeInTheDocument();
    expect(within(live).getByText(t("today.live.quiet", { n: 50 }))).toBeInTheDocument();
  });
  // 일지가 0건인 첫 기록 전 화면은 today_narrow_empty.test.tsx 가 문다(세 걸음 · 채운 단추 하나 · 같은 틀).
});
