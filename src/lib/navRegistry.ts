import { GitCompareArrows, MapIcon, NotebookText, SquareTerminal, TargetIcon } from "@/components/Icons";
import type { UiV2View } from "@/contexts/WorkspaceContext";
import type { I18nKey } from "@/i18n";
import { modLabel } from "@/lib/kbd";

// 내비게이션 단일 소스 (v2 01-ux-spec.md §1 → 4.0).
// 사이드바·⌘K 팔레트·⌘번호 단축키가 전부 이 배열에서 파생된다. ⌘1~⌘3 은 배열
// 순서(=사이드바 표시 순서)에 자동 부여되므로 "팔레트에서 화면 누락 / 번호와 표시
// 순서 불일치" 류의 드리프트가 구조적으로 재발하지 않는다.

export type NavIcon = React.ComponentType<{
  size?: number | string;
  strokeWidth?: number | string;
  color?: string;
  className?: string;
}>;

export interface NavEntry {
  id: UiV2View;
  /**
   * 표시 라벨의 **사전 키**. 라벨 문자열을 여기 직접 두면 모듈 로드 시점에 언어가
   * 굳어 설정에서 언어를 바꿔도 사이드바가 안 바뀐다. 소비처가 `t(labelKey)` 로 그린다.
   */
  labelKey: I18nKey;
  /**
   * ⌘K 팔레트 검색 별칭의 사전 키. 팔레트는 `tAll(aliasKey)` 로 **양 언어의
   * 별칭을 모두** 키워드에 넣는다 — 영어 모드에서도 "일지" 로 찾히도록.
   */
  aliasKey: I18nKey;
  icon: NavIcon;
}

/**
 * 윗줄 탭 셋 (12-22) — 지도 · 계획 · 터미널. 오늘 · 작업 일지 · 변경은 지도 위의 판 셋이 됐다: 지도 탭의 id 는
 * `today` 그대로라 저장된 화면 · 딥링크가 이어지고, `journal` · `diff` 는 지도 탭의 다른 판이다
 * (`features/map/screenModel.isMapPane`). 설정은 탭이 아니라 윗줄 끝에 선다(⌘,).
 */
export const NAV_ENTRIES: NavEntry[] = [
  { id: "today", labelKey: "nav.map", aliasKey: "nav.map.alias", icon: MapIcon },
  { id: "planner", labelKey: "nav.planner", aliasKey: "nav.planner.alias", icon: TargetIcon },
  // 4.0 다시 (10-29 사용자 결정) — 앱 안 세션, 「다음」 이 여기서 claude 를 연다.
  { id: "terminal", labelKey: "nav.terminal", aliasKey: "nav.terminal.alias", icon: SquareTerminal },
];

/** ⌘K 팔레트가 싣는 화면 목적지 — 탭과, 탭이 없는 지도의 다른 판 둘. */
export const NAV_DESTINATIONS: NavEntry[] = [
  ...NAV_ENTRIES,
  { id: "journal", labelKey: "nav.journal", aliasKey: "nav.journal.alias", icon: NotebookText },
  { id: "diff", labelKey: "nav.diff", aliasKey: "nav.diff.alias", icon: GitCompareArrows },
];

/** ⌘번호 키 → 배열 앞에서부터 (⌘1~⌘3). */
export const NAV_SHORTCUT_KEYS = ["1", "2", "3"] as const;

export function navViewForKey(key: string): UiV2View | undefined {
  const idx = (NAV_SHORTCUT_KEYS as readonly string[]).indexOf(key);
  return idx >= 0 ? NAV_ENTRIES[idx]?.id : undefined;
}

/** 표시용 — macOS `⌘1`, Windows·Linux `Ctrl+1` (lib/kbd.ts). */
export function navShortcutLabel(view: UiV2View): string | undefined {
  const idx = NAV_ENTRIES.findIndex((e) => e.id === view);
  return idx >= 0 && idx < NAV_SHORTCUT_KEYS.length ? modLabel(NAV_SHORTCUT_KEYS[idx]) : undefined;
}

/**
 * 전역 이벤트 채널 — ⌘O·팔레트가 사이드바의 프로젝트 목록을 열고, 팔레트 엔티티
 * 점프(U7)가 ShellV2 라우팅에 도달한다. (CommandPalette 의 OCULPM_BUS 와 같은
 * 패턴 — 소유 트리를 관통하지 않는다.)
 */
export const NAV_BUS = {
  openProjectSwitcher: "oculpm:open-project-switcher",
  /** detail: { kind: "journal"|"plan"|"plan_item"|"code", id: string } */
  openEntity: "oculpm:open-entity",
  /** detail: UiV2View — 화면 전환 요청. 프로바이더를 모르는 자리가 쏜다. */
  setView: "oculpm:set-view",
  /** 「다음 볼 것으로」 — ⌘E · 팔레트가 쏘고 셸이 듣는다(`features/shell/nextException`). */
  nextException: "oculpm:next-exception",
} as const;

/**
 * 「다음 볼 것으로」 키 (12-12 `dev-bench-20261212` #next-exception-key) — ⌘E, Windows·Linux 는 Ctrl+E(터미널 안은
 * 터미널 가족 규칙대로 Ctrl+Shift+E). E 는 예외(Exception)의 첫 글자이고, 앱 메뉴(`menu.rs`: ⌘Q · ⇧⌘N · ⌘W · ⌥⌘T ·
 * 편집 ⌘Z ⌘X ⌘C ⌘V ⌘A · ⌘H · ⌘M) · 전역 키 · 화면 키 어디에도 없다. cmux 의 ⇧⌘U 는 Linux 에서 Ctrl+Shift+U 가 되는데
 * 그것은 IBus 의 유니코드 입력 키라 웹뷰에 닿기 전에 먹힌다. 키 이름은 `readChord` 가 `code` 로 되찾는다(두벌식의 ㄷ).
 */
export const NEXT_EXCEPTION_KEY = "e";

/** 표시용 — macOS `⌘E`, Windows·Linux `Ctrl+E`. */
export function nextExceptionShortcutLabel(): string {
  return modLabel(NEXT_EXCEPTION_KEY.toUpperCase());
}

/** 「다음 볼 것으로」 한 번 — 셸이 받아 오늘 목록의 다음 것으로 간다. 셸이 없으면(시작 창) 아무도 안 듣는다. */
export function requestNextException(): void {
  window.dispatchEvent(new CustomEvent(NAV_BUS.nextException));
}

export interface OpenEntityDetail {
  kind: "journal" | "plan" | "plan_item" | "code";
  /** 엔티티 id. `code` 는 프로젝트 상대 파일 경로. */
  id: string;
  /** `code` 전용 — 0-based 줄. */
  line?: number;
}
