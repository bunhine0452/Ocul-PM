// 일지에서 「이 대화 이어서」 (12-12, #journal-resume) — Claude Code 가 쓴 일지의 대화 번호(`agent.session`)로 터미널의
// 새 세션에서 `claude --resume <번호>` 를 연다. 번호의 문은 웹뷰와 Rust(`terminal_env::is_conversation_id`)가 한 사례표
// `src-tauri/src/terminal_resume_cases.json` 으로 판정한다 — 한쪽만 고치면 둘 다 붉어진다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const fx = vi.hoisted(() => ({ agents: {} as Record<string, { id: string; version: string | null; session?: string | null }> }));

vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn(), warning: vi.fn(), destructive: vi.fn() } }));
vi.mock("@/components/Markdown", () => ({ Markdown: ({ children }: { children: string }) => children }));
vi.mock("@/features/terminal/termStore", () => ({ openTerm: vi.fn(async () => 7) }));
vi.mock("@/api/oculpm", async () => {
  const mod = (await import("./journalHarness")).oculpmModule();
  type Detail = { frontmatter: { agent: unknown } } | null;
  const api = mod.oculpmApi as unknown as { getJournalEntry: (pid: number, rel: string) => Promise<Detail> };
  const read = api.getJournalEntry;
  api.getJournalEntry = async (pid, rel) => {
    const d = await read(pid, rel);
    return d && { ...d, frontmatter: { ...d.frontmatter, agent: fx.agents[rel] ?? d.frontmatter.agent } };
  };
  return mod;
});

import { JournalDetail } from "@/features/oculpm/JournalDetail";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { conversationOf, isConversationId, resumeConversationInTerminal } from "@/features/terminal/conversation";
import { openTerm } from "@/features/terminal/termStore";
import { NAV_BUS } from "@/lib/navRegistry";
import { t } from "@/i18n";
import { entry, jfx, resetJournalFixtures } from "./journalHarness";

interface Cases {
  ok: string[];
  bad: Array<{ why: string; id: string }>;
}
const cases = JSON.parse(
  readFileSync(join(__dirname, "..", "..", "src-tauri", "src", "terminal_resume_cases.json"), "utf8"),
) as Cases;

const ID = "d9c1ffd1-3dd4-426b-bb15-5b6dfb905b8c";

function renderDetail(relativePath: string) {
  const e = entry({ relative_path: relativePath, type: "feature", evidence: 2 });
  jfx.byWorkday["20260531"] = [e];
  return render(
    <WorkspaceProvider projectId={1}>
      <JournalDetail projectId={3} entry={e} planLinks={[]} onOpenDiff={vi.fn()} onOpenRelated={vi.fn()} />
    </WorkspaceProvider>,
  );
}

beforeEach(() => {
  resetJournalFixtures();
  fx.agents = {};
  vi.mocked(openTerm).mockClear();
});
afterEach(() => cleanup());

describe("the conversation id gate — one case table with Rust", () => {
  it.each(cases.ok)("%s passes", (id) => {
    expect(isConversationId(id)).toBe(true);
  });
  it.each(cases.bad.map((c) => [c.why, c.id]))("%s is refused", (_why, id) => {
    expect(isConversationId(id)).toBe(false);
  });

  it("only Claude Code's entries offer a conversation to continue", () => {
    expect(conversationOf({ id: "claude-code", session: ID })).toBe(ID);
    expect(conversationOf({ id: "codex", session: ID })).toBeNull();
    expect(conversationOf({ id: "claude-code", session: null })).toBeNull();
    expect(conversationOf({ id: "claude-code" })).toBeNull();
    expect(conversationOf({ id: "claude-code", session: "20261206-002" })).toBeNull();
    expect(conversationOf(null)).toBeNull();
  });
});

describe("resumeConversationInTerminal", () => {
  it("opens a session with the id as the conversation, then goes to the terminal", async () => {
    const views: unknown[] = [];
    const onView = (e: Event) => views.push((e as CustomEvent).detail);
    window.addEventListener(NAV_BUS.setView, onView);
    await resumeConversationInTerminal(3, ID);
    window.removeEventListener(NAV_BUS.setView, onView);
    expect(openTerm).toHaveBeenCalledWith(3, null, null, false, null, ID);
    expect(views).toEqual(["terminal"]);
  });

  it("refuses a value that is not an id before anything opens", async () => {
    await expect(resumeConversationInTerminal(3, "x; rm -rf ~")).rejects.toThrow();
    expect(openTerm).not.toHaveBeenCalled();
  });
});

describe("journal detail header", () => {
  it("shows 「continue this conversation」 for a Claude Code entry with an id, and opens it on click", async () => {
    fx.agents["20260531/F/1000_a.md"] = { id: "claude-code", version: null, session: ID };
    renderDetail("20260531/F/1000_a.md");
    const btn = await screen.findByRole("button", { name: t("journal.resumeConversation") });
    expect(btn.className).not.toContain("primary"); // 채운 단추는 화면에 하나 — 이것은 보통 단추다
    expect(btn.getAttribute("title")).toBe(t("journal.resumeConversationTitle"));
    fireEvent.click(btn);
    await waitFor(() => expect(openTerm).toHaveBeenCalledWith(3, null, null, false, null, ID));
  });

  it("hides it without an id, for another agent, or for an id that is not a UUID", async () => {
    fx.agents["20260531/F/1000_b.md"] = { id: "codex", version: null, session: ID };
    fx.agents["20260531/F/1000_c.md"] = { id: "claude-code", version: null, session: `${ID}\n` };
    for (const rel of ["20260531/F/1000_a.md", "20260531/F/1000_b.md", "20260531/F/1000_c.md"]) {
      const { container } = renderDetail(rel);
      await waitFor(() => expect(container.querySelector(".jd-prose")).not.toBeNull());
      expect(screen.queryByRole("button", { name: t("journal.resumeConversation") })).toBeNull();
      cleanup();
    }
  });
});
