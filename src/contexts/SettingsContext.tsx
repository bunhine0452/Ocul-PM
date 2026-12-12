import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { commands, events } from "@/lib/bindings";
import { call } from "@/api/invoke";
import { announceFailure } from "@/lib/reportFailure";
import { applyUiScale } from "@/features/settings/uiScale";
import { createUnlistenBag } from "@/lib/unlisten";
import { resolveLang, setContentLangSetting, setLangSetting } from "@/i18n";
import {
  DEFAULTS,
  Settings,
  entriesToSettings,
  keyForField,
  serialize,
} from "@/lib/settings";
import { applyThemeAttrs, followsSystem, resolveThemeAttrs, windowThemeFor } from "@/features/theme/apply";
import { windowApi } from "@/api/window";
import { drawsCaptionButtons } from "@/lib/platform";
import { accentFor, projectAccent } from "@/features/theme/projectAccent";
import { applyProjectTint } from "@/features/theme/projectTint";
import { useClaudeThemeSync } from "@/features/theme/claudeTheme";

interface SettingsContextValue {
  settings: Settings;
  /** 첫 읽기가 끝났다 — 읽기가 실패해도 참이다(화면은 기본값으로 연다). */
  loaded: boolean;
  /**
   * 설정을 실제로 읽어 냈다 (11-15 검수). 읽지 못한 동안의 값은 기본값이라, 기본값이 「켜짐」 인 프로젝트 밖 쓰기
   * (Claude Code 테마 파일)는 `loaded` 가 아니라 이것을 본다 — `loaded` 만 보면 끈 사람의 파일을 다시 만들었다.
   */
  ready: boolean;
  set: <K extends keyof Settings>(field: K, value: Settings[K]) => Promise<void>;
  reload: () => Promise<void>;
  resetAll: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

/**
 * 부팅 때 한 번 — 설정 조회 결과로 `<html>` 의 data-theme · data-accent 를 **첫 렌더 전에** 단다 (11-15).
 * 프로바이더의 테마 효과(`loaded` 뒤)를 기다리면, 설정이 어둡게 · OS 가 밝게일 때 밝은 판이 먼저
 * 그려졌다가 뒤집혔다(public/boot.css 는 data-theme 이 없으면 OS 를 따른다). 계산은 프로바이더와 같은
 * `resolveThemeAttrs` 다. 프로젝트 색(강조색 · 바탕 물들임)은 창이 프로젝트를 안 뒤에 프로바이더가 얹는다.
 */
export function applyBootTheme(
  entries: Array<[string, string]>,
  root: HTMLElement = document.documentElement,
  prefersDark: boolean = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false,
): void {
  const s = entriesToSettings(entries);
  applyThemeAttrs(root, resolveThemeAttrs({ themeSetting: s.theme, colorTheme: s.colorTheme, prefersDark }));
}

/**
 * `main.tsx` 의 부팅 로더 — 설정을 **한 번** 읽어 테마를 달고 화면 언어를 돌려준다(`bootI18n` 이 그 사전을
 * 받은 뒤 그린다). 읽지 못하면 `null` — OS 로케일 · OS 밝기로 시작한다.
 */
export async function bootSettings(): Promise<string | null> {
  const res = await commands.settingsGetAll();
  if (res.status !== "ok") return null;
  applyBootTheme(res.data);
  return res.data.find(([key]) => key === "language")?.[1] ?? null;
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  // 한 번이라도 읽어 냈는가 — 나중의 다시 읽기가 실패해도 알던 값은 그대로라 참으로 남는다.
  const [ready, setReady] = useState(false);

  // 늦게 온 옛 읽기는 버린다 (12-13). 설정 둘을 잇달아 쓰면(날씨: 곳 → 켜기) 변경 이벤트마다 읽기가 한 벌씩 나가는데,
  // 먼저 나간 읽기가 나중에 닿으면 그 옛 값이 화면에 남았다 — 디스크는 「켜짐」 인데 줄은 「꺼짐」. 실패한 읽기는
  // 차례를 차지하지 않는다: 새 읽기가 실패해도 앞서 나간 읽기가 가져온 값은 쓴다.
  const reloadSeq = useRef(0);
  const reloadApplied = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++reloadSeq.current;
    const res = await commands.settingsGetAll();
    if (res.status === "ok" && mine > reloadApplied.current) {
      reloadApplied.current = mine;
      setSettings(entriesToSettings(res.data));
      setReady(true);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    // 버리는 게 맞다 — `reload` 는 envelope 를 스스로 검사하고 실패해도 기본값을
    // 그대로 쓴다. 여기서 기다릴 것도, 사용자에게 말할 것도 없다.
    void reload();
  }, [reload]);

  // 다른 창에서 설정을 바꾸면 여기서도 다시 읽는다.
  //
  // 창 하나 = 프로젝트 하나라 창이 여럿이고, 설정은 앱 전역(SQLite)이다 — 마운트 1회 조회만으로는
  // 한 창에서 테마·언어를 바꿔도 나머지 창이 예전 값을 계속 그린다. 백엔드가 쓰기 직후 쏘는 이벤트로
  // 맞춘다. (3.x 의 크롬식 탭 · 트레이 팝오버는 4.0 에서 걷었다.)
  useEffect(() => {
    // 구독이 붙기 전에 프로바이더가 사라질 수 있다 (창을 스쳐 지나가거나 dev
    // StrictMode). 자루가 그때 도착한 리스너를 그 자리에서 뗀다 — 남으면 설정을
    // 바꿀 때마다 죽은 프로바이더의 `settingsGetAll` 이 한 벌씩 더 나간다.
    const bag = createUnlistenBag();
    bag.add(events.settingsChanged.listen(() => void reload()));
    return () => bag.dispose();
  }, [reload]);

  // 낙관적으로 먼저 그리고 쓴다. 다만 **봉투를 연다** — 예전에는 `await` 만
  // 하고 `status` 를 보지 않아, 쓰기가 거절돼도 화면은 새 값을 그린 채였다
  // (v2.42.0 `{#settings-set-unhandled}`).
  //
  // 던지지 않고 **여기서 말한다.** 이 함수를 부르는 곳은 설정 탭 밖에도 있고
  // (테마 갤러리·온보딩·`lib/theme`), 전부 `void set(...)` 로 버린다. 계약을
  // 거절로 바꾸면 그 자리들이 unhandled rejection 이 되어, 삼키던 실패를
  // **콘솔 소음으로 옮기기만** 한다. 반환값으로 분기하는 호출자는 하나도
  // 없으므로, 이 실패가 쓰일 수 있는 자리는 사용자에게 말하는 것뿐이다.
  //
  // 값을 되돌리지는 않는다: 타자 도중 입력이 제자리로 튀는 편이 더 나쁘고,
  // 다음 `reload()`(다른 창의 변경·재마운트)가 디스크의 진실을 다시 가져온다.
  const set = useCallback(
    async <K extends keyof Settings>(field: K, value: Settings[K]) => {
      setSettings((prev) => ({ ...prev, [field]: value }));
      try {
        await call("settings_set", commands.settingsSet(keyForField(field), serialize(field, value)));
      } catch (e) {
        announceFailure("settings.saveFailed", e);
      }
    },
    []
  );

  const resetAll = useCallback(async () => {
    setSettings(DEFAULTS);
    const entries = (Object.keys(DEFAULTS) as Array<keyof Settings>).map(
      (field) => [keyForField(field), serialize(field, DEFAULTS[field])] as [string, string]
    );
    try {
      await call("settings_set_many", commands.settingsSetMany(entries));
    } catch (e) {
      announceFailure("settings.saveFailed", e);
    }
  }, []);

  // --- UI language: push the persisted setting into the i18n module store.
  // The store (not this context) is the source `t()` reads, because a large
  // share of translatable strings live in plain modules — lib/toast.ts,
  // lib/updater.ts, features/planner/planList.ts — which can't consume a React
  // context. `useT()` subscribes to that store, so components still re-render.
  //
  // Runs before `loaded` too: DEFAULTS.language is "system", so the very first
  // paint already resolves to the OS locale instead of flashing Korean at an
  // English user and then swapping.
  //
  // 완성도 라운드 Phase 3: `main.tsx` 의 `bootI18n` 이 DB 설정을 **먼저** 읽어
  // 적용하고 그 사전을 기다린 뒤 그린다. 그래서 여기서는 로드 전 기본값
  // ("system") 을 밀어 넣지 않는다 — 넣으면 부팅이 고른 언어를 OS 로케일로
  // 덮었다가 로드 뒤 되돌리는 깜빡임이 생긴다.
  useEffect(() => {
    if (!loaded) return;
    setLangSetting(settings.language);
    // Keep <html lang> honest for screen readers + `:lang()` CSS.
    const resolved = resolveLang(settings.language);
    document.documentElement.lang = resolved;
    // 앱 메뉴(⌘W 등)의 라벨은 Rust 가 그린다 — 사전도 OS 로케일도 백엔드에서
    // 읽을 수 없으므로, **해석을 끝낸 이쪽이** 결과만 넘긴다.
    void commands.applyMenuLanguage(resolved);
  }, [loaded, settings.language]);

  // --- AI 작성 언어: 같은 이유로 모듈 스토어에 밀어넣는다. 화면 언어와 **다른
  // 축**이라 별도 설정이고, "system" 이면 UI 언어를 따른다 (OS 로케일이 아니라
  // — 산출물 언어의 자연스러운 기본값은 "지금 이 사람이 읽고 있는 언어"다).
  useEffect(() => {
    setContentLangSetting(settings.contentLanguage);
  }, [settings.contentLanguage]);

  // --- Theme application — 밝게 / 어둡게 / 시스템 + 강조색 (4.0 에서 프리셋·사용자 테마·
  // 프로젝트별 테마를 걷었다).
  //
  // Decision A (2026-05-31): SettingsContext 가 테마의 단일 소유자다. 무엇을 달지는
  // `resolveThemeAttrs` 가 순수하게 계산하고, 여기서는 그 결과를 `<html>` 에 얹기만 한다.
  // 이 창의 프로젝트에 색이 있으면 그 색이 강조색이 된다 (2026-11-03, `projectAccent.ts`).
  const projectColor = projectAccent.useValue();
  useEffect(() => {
    if (!loaded) return;
    const root = document.documentElement;
    const apply = () => {
      const attrs = resolveThemeAttrs({
        themeSetting: settings.theme,
        colorTheme: accentFor(projectColor, settings.colorTheme),
        prefersDark: window.matchMedia("(prefers-color-scheme: dark)").matches,
      });
      applyThemeAttrs(root, attrs);
      // 바탕도 프로젝트 색으로 옅게 — 테마 가족이 정해진 뒤에 그 가족의 바탕값을 읽어 섞는다.
      applyProjectTint(root, projectColor, attrs.family);
    };
    apply();
    // "system"(과 알 수 없는 옛 값)만 OS 를 따라간다.
    if (!followsSystem(settings.theme)) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [loaded, settings.theme, settings.colorTheme, projectColor]);

  // Claude Code 테마 파일(`~/.claude/themes/ocul.json`)도 앱 테마를 따른다 (11-15) — 창과 무관한 색으로 만든다.
  // 설정을 읽어 낸 뒤에만(`ready`) — 읽기가 실패한 채 기본값(켜짐)으로 쓰면 끈 사람의 파일을 다시 만든다.
  useClaudeThemeSync(settings, ready);

  // Windows — 네이티브 창(제목줄 없는 창의 1px 위 테두리 · 시스템 메뉴)도 같은 테마로 (2026-11-10).
  // 「시스템」 은 `null` 이라 창이 OS 를 따르고, 웹뷰의 prefers-color-scheme 도 OS 값으로 돌아온다 —
  // 위 효과의 matchMedia 구독이 그 변화를 받아 다시 칠한다. macOS 는 건드리지 않는다(D3).
  useEffect(() => {
    if (!loaded || !drawsCaptionButtons()) return;
    void windowApi.setTheme(windowThemeFor(settings.theme)).catch(() => {});
  }, [loaded, settings.theme]);

  // App-wide UI scale: native webview zoom (like browser ⌘+/−). Unlike CSS
  // `zoom`, this reflows the page natively, so pixel-measuring components
  // (xterm terminal, charts) stay correct instead of breaking.
  // Webview zoom resets on reload, so we re-apply on mount + whenever it changes.
  // Clamped so a bad value can't lock the user out. No-op outside Tauri.
  //
  // 클램프와 Tauri 밖 no-op 은 `features/settings/uiScale.ts` 가 소유한다 —
  // 드래그 중인 슬라이더가 **같은 적용**을 미리보기로 직접 부르기 때문이다
  // (v2.42.0 `{#settings-slider}`).
  useEffect(() => {
    if (!loaded) return;
    applyUiScale(settings.uiScale);
  }, [settings.uiScale, loaded]);

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, loaded, ready, set, reload, resetAll }),
    [settings, loaded, ready, set, reload, resetAll]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings must be used inside <SettingsProvider>.");
  }
  return ctx;
}

/** 프로바이더 밖(단위 테스트·시작 화면 일부)에서도 죽지 않는 읽기 — 없으면 `null`. */
export function useOptionalSettings(): SettingsContextValue | null {
  return useContext(SettingsContext);
}
