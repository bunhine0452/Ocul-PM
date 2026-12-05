// Centralized app settings registry. All keys, defaults, and types live here.
// Settings are persisted in the SQLite `settings` table via Tauri commands.

import { isAppIconId, type AppIconId } from "@/features/settings/appIconArt";
import type { LangSetting } from "@/i18n";

/** 밝게 / 어둡게 / 시스템. (옛 프리셋 id·`custom:<id>` 가 저장돼 있으면 `"system"` 으로 읽는다.) */
export type Theme = "light" | "dark" | "system";
/** Accent color palette, applied via `[data-accent]` over light/dark tokens. */
export type ColorTheme = "green" | "blue" | "purple" | "orange" | "rose" | "teal";
/** 앱 아이콘 (11-04) — 변형 id 는 `features/settings/appIconArt.ts` 가 갖는다. */
export type AppIcon = AppIconId;

/// Every setting we recognize. Keys are the exact column values in the
/// `settings` SQLite table; values are stringified.
export const KEYS = {
  // --- Appearance ---
  theme: "theme",
  colorTheme: "color_theme",
  uiScale: "ui_scale",
  // 앱 아이콘 변형 (11-04, macOS) — 저장하면 백엔드가 Dock · 번들 아이콘을 바꾼다(`app_icon.rs`).
  appIcon: "app_icon",
  // (`ui_density` 「간단 / 전문」은 4.0 에서 걷었다 — 밀도는 하나다. 옛 값은 DB 에 남는다.)
  // UI 언어. SQLite 에 있으므로 창을 여러 개 띄워도 전 창이 같은 값을 본다
  // (localStorage 가 아니다 — docs/20260811_three-features/00-master-plan.md D4).
  language: "language",
  // AI 가 **쓰는** 언어 (일지·플랜·회고). UI 언어와 의도적으로 분리한다 —
  // UI 는 즉시 되돌릴 수 있지만 일지는 디스크에 남아 되돌릴 수 없다.
  contentLanguage: "content_language",

  // --- External editor (Lite-W6 PR8 Part 2) ---
  // DB 에 남은 걷은 기능의 키는 읽지 않는다 — `entriesToSettings` 가 모르는 키를 건너뛴다.
  externalEditorCommand: "external_editor_command",
  tourSeen: "tour_seen",
  // 터미널 글자 크기 (⌘= / ⌘- / ⌘0, 2026-11-03) — 모든 창 · 세션이 같은 크기.
  terminalFontSize: "terminal_font_size",
  // 업데이트 배너를 닫은 판 (11-15, `UpdateBanner`) — 그 판에 대해서만 닫힌다. 창마다 따로 닫던 것을
  // 앱 전체(SQLite)로: 창 셋을 열어 두면 같은 배너를 세 번 닫아야 했다.
  updateDismissed: "update_dismissed",
  // Claude Code 테마 파일을 앱 테마에 맞춘다 (11-15, `features/theme/claudeTheme.ts`) — 「off」 면 더 쓰지 않는다.
  claudeTheme: "claude_theme",
  // 잠자기 막기 (11-23, love-round L6) — 「on」 이면 Claude 가 일하는 동안 기기가 잠들지 않는다(백엔드 `keep_awake.rs`).
  keepAwake: "keep_awake",
  // 바깥 날씨 (12-06 사용자 결정) — 「on」 일 때만 백엔드(`weather.rs`)가 날씨 서버에 닿는다. 기본 꺼짐.
  weather: "weather",
  // 고른 곳 — `이름|위도|경도`. 서버에는 좌표만 나간다.
  weatherPlace: "weather_place",
} as const;

export type SettingKey = (typeof KEYS)[keyof typeof KEYS];

export interface Settings {
  theme: Theme;
  colorTheme: ColorTheme;
  /** App-wide UI scale (zoom). 1 = 100%. Applied as CSS `zoom` on <html> so
   *  both rem-based (shadcn) and px-based (ui_v2) text scale uniformly. */
  uiScale: number;
  /** 앱 아이콘 — 초록(기본) · 다크 · 라이트 · 흑백 · 색 다섯. macOS 만 그린다. 모르는 값은 기본으로 읽는다. */
  appIcon: AppIcon;
  /** UI 언어. "system" 은 OS 로케일을 따른다 (`resolveLang` — src/i18n). */
  language: LangSetting;
  /**
   * LLM 이 생성하는 산출물(작업 일지·플래너 항목·회고)의 언어.
   *
   * **`language` 를 따라가지 않는다.** UI 언어는 화면 텍스트만 바꾸고 언제든
   * 되돌릴 수 있지만, 이 값은 `.oculpm/journal/*.md` 처럼 디스크에 영구히
   * 남는 문서의 언어를 정한다. UI 를 영어로 바꿨다는 이유로 일지가 조용히
   * 영어로 넘어가면 언어가 섞인 이력이 남고 되돌릴 방법이 없다.
   * 설정에서 UI 언어를 바꾸면 이 값도 맞출지 **토스트로 제안**한다.
   */
  contentLanguage: LangSetting;

  /**
   * Shell command template launched by `commands.openInEditor`. `%path` is
   * substituted with the absolute file path (shell-quoted). Default is the
   * VS Code CLI; users on Cursor / Sublime / etc. override here.
   */
  externalEditorCommand: string;

  /** 첫 실행 안내(처음 쓰는 법)를 한 번 띄웠다 — `"1"`. 모든 창이 함께 본다(SQLite). */
  tourSeen: string;

  /** 터미널 글자 크기(px). ⌘= / ⌘- 로 1씩, ⌘0 은 기본(13). `termFontSize.ts` 가 범위를 지킨다. */
  terminalFontSize: number;

  /** 업데이트 배너를 닫은 판(`"4.11.0"`). 더 새 판이 오면 배너가 다시 선다. 빈 문자열은 닫은 적 없음. */
  updateDismissed: string;

  /** `~/.claude/themes/ocul.json` 을 앱 테마에 맞춘다. `"off"` 면 더 쓰지 않고, 이미 있는 파일은 그대로 둔다. */
  claudeTheme: "on" | "off";

  /** 잠자기 막기 — `"on"` 이면 일하는 Claude 세션이 있는 동안만 OS 단언을 잡는다. 기본 꺼짐(macOS · Windows 만). */
  keepAwake: "on" | "off";

  /** 바깥 날씨 — `"on"` 일 때만 날씨 서버에 닿는다. 기본 꺼짐. */
  weather: "on" | "off";
  /** 날씨를 볼 곳 — `이름|위도|경도`. */
  weatherPlace: string;
}

export const DEFAULTS: Settings = {
  theme: "system",
  colorTheme: "green",
  uiScale: 1,
  appIcon: "color",
  language: "system",
  contentLanguage: "system",

  externalEditorCommand: "auto",
  tourSeen: "",
  terminalFontSize: 13,
  updateDismissed: "",
  claudeTheme: "on",
  keepAwake: "off",
  weather: "off",
  weatherPlace: "",
};

const KEY_TO_FIELD: Record<string, keyof Settings> = {
  [KEYS.theme]: "theme",
  [KEYS.colorTheme]: "colorTheme",
  [KEYS.uiScale]: "uiScale",
  [KEYS.appIcon]: "appIcon",
  [KEYS.language]: "language",
  [KEYS.contentLanguage]: "contentLanguage",
  [KEYS.externalEditorCommand]: "externalEditorCommand",
  [KEYS.tourSeen]: "tourSeen",
  [KEYS.terminalFontSize]: "terminalFontSize",
  [KEYS.updateDismissed]: "updateDismissed",
  [KEYS.claudeTheme]: "claudeTheme",
  [KEYS.keepAwake]: "keepAwake",
  [KEYS.weather]: "weather",
  [KEYS.weatherPlace]: "weatherPlace",
};

const FIELD_TO_KEY = Object.fromEntries(
  Object.entries(KEY_TO_FIELD).map(([k, v]) => [v, k as SettingKey])
) as Record<keyof Settings, SettingKey>;

export function keyForField<K extends keyof Settings>(field: K): SettingKey {
  return FIELD_TO_KEY[field];
}

function coerce<K extends keyof Settings>(field: K, raw: string): Settings[K] {
  const def = DEFAULTS[field];
  if (typeof def === "number") {
    const n = Number(raw);
    return (Number.isFinite(n) ? n : def) as Settings[K];
  }
  // 옛 프리셋 id(`nord` …)·`custom:<id>` 가 저장돼 있으면 시스템으로 읽는다 (4.0 에서 걷었다).
  if (field === "theme") return (raw === "light" || raw === "dark" ? raw : "system") as Settings[K];
  if (field === "appIcon") return (isAppIconId(raw) ? raw : "color") as Settings[K];
  // 모르는 값은 켜짐으로 — 끄기는 「off」 를 적었을 때만이다.
  if (field === "claudeTheme") return (raw === "off" ? "off" : "on") as Settings[K];
  // 잠자기 막기는 반대 — 「on」 을 적었을 때만 켜짐(기본 꺼짐, 백엔드 `enabled_from` 과 같은 규칙).
  if (field === "keepAwake" || field === "weather") return (raw.trim() === "on" ? "on" : "off") as Settings[K];
  // string-typed
  return raw as Settings[K];
}

export function serialize<K extends keyof Settings>(_field: K, value: Settings[K]): string {
  return String(value);
}

/** 한 칸만 좁혀 쓰는 대입 헬퍼. `field` 를 제네릭으로 받아야 `coerce` 의
 *  `Settings[K]` 와 대입 대상의 타입이 짝이 맞는다 (`keyof Settings` 유니온
 *  그대로는 상관이 안 서서 예전에는 `any` 로 뚫었다). */
function assignField<K extends keyof Settings>(target: Settings, field: K, raw: string): void {
  target[field] = coerce(field, raw);
}

/// Convert the raw key/value entries returned by `settings_get_all` into a
/// fully-typed `Settings` object with defaults applied.
export function entriesToSettings(entries: Array<[string, string]>): Settings {
  const result: Settings = { ...DEFAULTS };
  for (const [k, v] of entries) {
    const field = KEY_TO_FIELD[k];
    if (!field) continue;
    assignField(result, field, v);
  }
  return result;
}

