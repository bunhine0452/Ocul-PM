/**
 * 설정 한 쪽 (4.0) — 칸 넷과 그 동작.
 *
 * 에이전트 연결 · 이 프로젝트 · 표시 · 데이터. 표시의 세 고르기는 SQLite 설정 키
 * (`language` · `theme` · `ui_scale`)에 쓰고, 이 프로젝트의 규칙 파일이 앱보다 낮으면
 * 「올리기」가 승격 명령을 부른다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const fx = vi.hoisted(() => ({
  settingsSet: vi.fn(async (_k: string, _v: string) => ({ status: "ok", data: null })),
  plugin: { installed: false, path: null, installed_version: null, scope: null, bundled_version: "4.0.0", behind: false } as Record<
    string,
    unknown
  >,
  upgrade: null as null | { from_version: number; to_version: number },
  applyUpgrade: vi.fn(async (_id: number) => ({ status: "ok", data: {} })),
  compact: vi.fn(async () => ({ status: "ok", data: { db_bytes: 500, wal_bytes: 0, free_bytes: 0 } })),
  reindex: vi.fn(async (_id: number) => ({})),
  mcp: { registered: false, binary_found: true, binary_path: "/bin/oculpm-mcp", mcp_json_path: "/p/.mcp.json", foreign_servers: 0 },
  mcpRegister: vi.fn(async (_id: number) => ({
    registered: true,
    binary_found: true,
    binary_path: "/bin/oculpm-mcp",
    mcp_json_path: "/p/.mcp.json",
    foreign_servers: 0,
  })),
}));

vi.mock("@/lib/bindings", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "ok" as const, data });
  return {
    commands: new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === "settingsGetAll") return () => ok([]);
          if (prop === "settingsSet") return fx.settingsSet;
          if (prop === "claudePluginStatus") return () => ok(fx.plugin);
          if (prop === "oculpmAgentsCheckMasterUpgrade") return () => ok(fx.upgrade);
          if (prop === "oculpmAgentsCheckMasterAhead") return () => ok(null);
          if (prop === "oculpmAgentsApplyMasterUpgrade") return fx.applyUpgrade;
          if (prop === "dbHealth") return () => ok({ db_bytes: 1000, wal_bytes: 24, free_bytes: 200 });
          if (prop === "dbCompact") return fx.compact;
          if (prop === "appInfo") return () => ok({ version: "4.0.0", db_path: "", app_data_dir: "", secrets_store: "" });
          if (prop === "installKind") return () => Promise.reject(new Error("no ipc"));
          return () => ok(null);
        },
      },
    ),
    events: new Proxy({}, { get: () => ({ listen: () => Promise.resolve(() => {}) }) }),
  };
});
vi.mock("@tauri-apps/plugin-updater", () => ({ check: vi.fn(() => Promise.resolve(null)) }));
vi.mock("@/api/oculpm", () => ({
  OculpmApiError: class extends Error {},
  oculpmApi: {
    codexPluginStatus: async () => ({ codex_installed: false, enabled: false, marketplace: null, marketplace_configured: false, cached_version: null }),
    reindexCache: fx.reindex,
    mcpStatus: async () => fx.mcp,
    mcpRegister: fx.mcpRegister,
  },
}));

import { SettingsPage } from "@/features/settings/SettingsPage";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { WorkspaceProvider, useProjectRuntime } from "@/contexts/WorkspaceContext";
import { __resetLangForTests, setLangSetting, t } from "@/i18n";
import { CLAUDE_PLUGIN_INSTALL } from "@/lib/agentCommands";
import { __setPlatformForTests } from "@/lib/platform";
import { useEffect } from "react";

/** 기록이 켜진 프로젝트로 띄운다 — 규칙 파일 판은 기록이 켜졌을 때만 묻는다. */
function Recording({ children }: { children: React.ReactNode }) {
  const { setOculpmStatus, setProjectMeta } = useProjectRuntime();
  useEffect(() => {
    setProjectMeta("ai-pm", "/Users/me/ai-pm");
    setOculpmStatus({ initialized: true } as Parameters<typeof setOculpmStatus>[0]);
  }, [setOculpmStatus, setProjectMeta]);
  return <>{children}</>;
}

function renderPage() {
  return render(
    <SettingsProvider>
      <WorkspaceProvider projectId={1}>
        <Recording>
          <SettingsPage />
        </Recording>
      </WorkspaceProvider>
    </SettingsProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  setLangSetting("ko");
  fx.upgrade = null;
  fx.plugin = { installed: false, path: null, installed_version: null, scope: null, bundled_version: "4.0.0", behind: false };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  __resetLangForTests();
});

const section = (title: string) => screen.getByRole("region", { name: title });

describe("설정 한 쪽 — 칸 넷", () => {
  it("에이전트 연결 · 이 프로젝트 · 표시 · 데이터, 그 순서로 선다", () => {
    renderPage();
    const titles = screen.getAllByRole("region").map((r) => r.querySelector("h2")?.textContent);
    expect(titles).toEqual([
      t("prefs.agents.title"),
      t("prefs.project.title"),
      t("prefs.display.title"),
      t("prefs.data.title"),
    ]);
  });
});

describe("에이전트 연결", () => {
  it("플러그인이 없으면 설치 명령(마켓플레이스 + 설치)을 준다", async () => {
    renderPage();
    const agents = section(t("prefs.agents.title"));
    expect(await within(agents).findByText(CLAUDE_PLUGIN_INSTALL[1])).toBeInTheDocument();
    expect(within(agents).getByText(CLAUDE_PLUGIN_INSTALL[0])).toBeInTheDocument();
  });

  it("깔린 판이 낮으면 판 차이와 업데이트 명령", async () => {
    fx.plugin = { installed: true, path: "/p", installed_version: "3.17.0", scope: "user", bundled_version: "4.0.0", behind: true };
    renderPage();
    const agents = section(t("prefs.agents.title"));
    expect(
      await within(agents).findByText("3.17.0 → 4.0.0"),
    ).toBeInTheDocument();
    expect(within(agents).getByText("claude plugin update oculpm@oculpm")).toBeInTheDocument();
  });
});

describe("에이전트 연결 — MCP 직접 등록 (플러그인 MCP 가 안 뜨는 Windows 의 우회로)", () => {
  afterEach(() => __setPlatformForTests(null));

  it("Windows 밖에서는 행이 없다 — 할 일이 없는 행은 세우지 않는다", async () => {
    __setPlatformForTests("mac");
    renderPage();
    const agents = section(t("prefs.agents.title"));
    // 다른 행이 다 읽힌 뒤에도 없다.
    expect(await within(agents).findByText(CLAUDE_PLUGIN_INSTALL[1])).toBeInTheDocument();
    expect(within(agents).queryByText(t("prefs.agents.mcp"))).toBeNull();
  });

  it("등록 안 됨이면 「등록」이 그 프로젝트의 .mcp.json 등록을 부르고, 등록됨으로 바뀐다", async () => {
    __setPlatformForTests("windows");
    renderPage();
    const agents = section(t("prefs.agents.title"));
    fireEvent.click(await within(agents).findByRole("button", { name: t("prefs.agents.mcpRegister") }));
    await waitFor(() => expect(fx.mcpRegister).toHaveBeenCalledWith(1));
    expect(await within(agents).findByText(t("prefs.agents.mcpRegistered"))).toBeInTheDocument();
    expect(within(agents).getByRole("button", { name: t("prefs.agents.mcpUnregister") })).toBeInTheDocument();
  });
});

describe("이 프로젝트", () => {
  it("규칙 파일이 앱보다 낮으면 「올리기」가 승격을 부른다", async () => {
    fx.upgrade = { from_version: 18, to_version: 20 };
    renderPage();
    const proj = section(t("prefs.project.title"));
    expect(await within(proj).findByText("v18 → v20")).toBeInTheDocument();
    fx.upgrade = null;
    fireEvent.click(within(proj).getByRole("button", { name: t("prefs.project.upgrade") }));
    await waitFor(() => expect(fx.applyUpgrade).toHaveBeenCalledWith(1));
    expect(await within(proj).findByText(t("prefs.project.current"))).toBeInTheDocument();
  });

  it(".oculpm 의 자리를 ~ 로 보여 준다", async () => {
    renderPage();
    expect(await within(section(t("prefs.project.title"))).findByText("~/ai-pm/.oculpm")).toBeInTheDocument();
  });
});

describe("모양 · 앱", () => {
  it("언어(앱) · 모양 · 글자 크기는 설정 키에 쓴다 — 고르기는 라디오 묶음", async () => {
    renderPage();
    const display = section(t("prefs.display.title"));
    // 고르기 칸은 설정을 읽어 낸 뒤에 선다(12-13).
    const lang = await within(section(t("prefs.data.title"))).findByRole("radiogroup", { name: t("prefs.display.language") });
    const ko = within(lang).getByRole("radio", { name: "한국어" });
    expect(ko).toHaveAttribute("aria-checked", "true");
    fireEvent.click(within(lang).getByRole("radio", { name: "English" }));
    await waitFor(() => expect(fx.settingsSet).toHaveBeenCalledWith("language", "en"));

    const brightness = within(display).getByRole("radiogroup", { name: t("prefs.display.brightness") });
    fireEvent.click(within(brightness).getByRole("radio", { name: t("prefs.display.dark") }));
    await waitFor(() => expect(fx.settingsSet).toHaveBeenCalledWith("theme", "dark"));

    const size = within(display).getByRole("radiogroup", { name: t("prefs.display.textSize") });
    expect(within(size).getByRole("radio", { name: "100%" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(within(size).getByRole("radio", { name: "110%" }));
    await waitFor(() => expect(fx.settingsSet).toHaveBeenCalledWith("ui_scale", "1.1"));
  });
});

describe("앱 · 이 프로젝트의 캐시", () => {
  it("캐시 크기를 말하고, 정리(앱) · 다시 만들기(이 프로젝트)를 부른다", async () => {
    renderPage();
    const data = section(t("prefs.data.title"));
    // 본체 1000 + WAL 24 = 1.0 KB, 빈 자리 200 B.
    expect(await within(data).findByText(/1\.0 KB .*· .*200 B/)).toBeInTheDocument();
    fireEvent.click(within(data).getByRole("button", { name: t("prefs.data.compact") }));
    await waitFor(() => expect(fx.compact).toHaveBeenCalled());
    fireEvent.click(within(section(t("prefs.project.title"))).getByRole("button", { name: t("prefs.data.rebuild") }));
    await waitFor(() => expect(fx.reindex).toHaveBeenCalledWith(1));
    // 앱 판은 열 때 스스로 확인한다 — 판 번호는 mono 조각.
    expect(await within(data).findByText("4.0.0")).toBeInTheDocument();
    expect(await within(data).findByText(new RegExp(t("prefs.data.upToDate")))).toBeInTheDocument();
  });
});
