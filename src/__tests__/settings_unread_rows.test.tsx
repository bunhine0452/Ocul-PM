/**
 * 설정을 읽어 내기 전의 고르기 칸 (12-13) — 모양 · 글자 크기 · 언어 · 파일 열기.
 *
 * 읽기 전 · 읽기가 실패한 동안의 값은 기본값이다. 예전엔 그 기본값(시스템 · 100% · 자동)이 골라진 것으로 그려졌고,
 * 누르면 읽지도 못한 값 위에 썼다. 이제 그동안은 칸 대신 「확인 중」 · 「확인하지 못했어요」 가 서고 누를 것이 없다 —
 * 잠자기 막기 · 바깥 날씨 · Claude Code 테마 줄과 같은 규칙이다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";

const fx = vi.hoisted(() => ({
  /** `null` 이면 읽기가 실패한다. */
  saved: [] as Array<[string, string]> | null,
  /** 읽기를 붙잡아 둔다 — 「확인 중」 을 보려고. */
  hold: null as null | Promise<void>,
  settingsSet: vi.fn(async (_k: string, _v: string) => ({ status: "ok", data: null })),
}));

vi.mock("@/lib/bindings", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "ok" as const, data });
  return {
    commands: new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === "settingsGetAll")
            return async () => {
              if (fx.hold) await fx.hold;
              return fx.saved ? { status: "ok", data: fx.saved } : { status: "error", error: "db locked" };
            };
          if (prop === "settingsSet") return fx.settingsSet;
          if (prop === "detectEditor") return () => Promise.resolve("vscode");
          return () => ok(null);
        },
      },
    ),
    events: new Proxy({}, { get: () => ({ listen: () => Promise.resolve(() => {}) }) }),
  };
});

import { DisplaySection } from "@/features/settings/DisplaySection";
import { EditorRow } from "@/features/settings/EditorRow";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { __resetLangForTests, setLangSetting, t } from "@/i18n";

function renderRows() {
  return render(
    <SettingsProvider>
      <DisplaySection id="prefs-display" />
      <EditorRow />
    </SettingsProvider>,
  );
}

beforeEach(() => {
  setLangSetting("ko");
  fx.saved = [];
  fx.hold = null;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  __resetLangForTests();
});

describe("choice rows before the settings are read", () => {
  it("a failed read shows 'could not check' instead of a default drawn as chosen", async () => {
    fx.saved = null;
    renderRows();
    // 모양 · 글자 크기 · 파일 열기 (앱 아이콘 줄은 macOS 에서만 선다).
    expect((await screen.findAllByText(t("prefs.unknown"))).length).toBeGreaterThanOrEqual(3);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(fx.settingsSet).not.toHaveBeenCalled();
  });

  it("while the read is out the rows say 'checking', then the saved values are the chosen ones", async () => {
    let release = () => {};
    fx.hold = new Promise<void>((r) => (release = r));
    fx.saved = [
      ["theme", "dark"],
      ["ui_scale", "1.25"],
    ];
    renderRows();
    await act(async () => {});
    expect(screen.getAllByText(t("prefs.checking")).length).toBeGreaterThanOrEqual(3);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);

    await act(async () => release());
    const brightness = await screen.findByRole("radiogroup", { name: t("prefs.display.brightness") });
    expect(within(brightness).getByRole("radio", { name: t("prefs.display.dark") })).toHaveAttribute("aria-checked", "true");
    const size = screen.getByRole("radiogroup", { name: t("prefs.display.textSize") });
    expect(within(size).getByRole("radio", { name: "125%" })).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByText(t("prefs.checking"))).toBeNull();
  });
});
