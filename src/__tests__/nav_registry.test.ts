import { describe, expect, it } from "vitest";
import {
  NAV_DESTINATIONS,
  NAV_ENTRIES,
  NAV_SHORTCUT_KEYS,
  navShortcutLabel,
  navViewForKey,
} from "@/lib/navRegistry";
import { migrateUiV2View, UI_V2_VIEWS } from "@/contexts/uiV2View";

// 내비 단일 소스 계약 (v2 U1 → 4.0). 팔레트 화면 누락 / ⌘번호·사이드바 순서
// 불일치가 재발하면 여기서 잡힌다.

describe("navRegistry", () => {
  it("사이드바 행의 id 가 유일하다", () => {
    const ids = NAV_ENTRIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  /**
   * 탭 셋을 **순서까지** 못 박는다 — 지도 · 계획 · 터미널 (12-22 사용자 결정: 오늘 · 작업 일지 · 변경이 지도 위의 판이 됐다).
   * 순서가 곧 ⌘1~⌘3 이라서, 여기 배열이 바뀌면 손가락이 기억하는 번호가 바뀐 것이다.
   * 지도 탭의 id 는 `today` 그대로다 — 저장된 화면과 딥링크가 이어진다.
   */
  it("탭은 셋 — 지도 · 계획 · 터미널", () => {
    expect(NAV_ENTRIES.map((e) => e.id)).toEqual(["today", "planner", "terminal"]);
  });

  it("⌘1~⌘3 는 배열(=윗줄 표시) 순서를 그대로 따른다", () => {
    expect(NAV_SHORTCUT_KEYS).toEqual(["1", "2", "3"]);
    NAV_SHORTCUT_KEYS.forEach((key, idx) => {
      expect(navViewForKey(key)).toBe(NAV_ENTRIES[idx]?.id);
    });
    expect(navShortcutLabel("planner")).toBe("⌘2");
    expect(navShortcutLabel("terminal")).toBe("⌘3");
    // 지도의 다른 판은 번호가 없다 — ⌃Tab 이 판도 돈다.
    expect(navShortcutLabel("diff")).toBeUndefined();
  });

  it("번호 없는 키 입력은 undefined — ⌘4 부터는 아무 화면도 아니다", () => {
    for (const key of ["4", "9", "0", "\\", "k"]) expect(navViewForKey(key)).toBeUndefined();
    // 설정은 ⌘, 다 — 번호를 받지 않는다.
    expect(navShortcutLabel("settings")).toBeUndefined();
  });
});

describe("navRegistry — 화면 목록과의 정합", () => {
  it("화면은 여섯 — 지도의 판 셋 · 계획 · 터미널 · 설정", () => {
    expect([...UI_V2_VIEWS]).toEqual(["today", "journal", "planner", "diff", "terminal", "settings"]);
  });

  it("팔레트 목적지는 탭 셋과 지도의 다른 판 둘이고, 모두 실재하는 화면이다", () => {
    expect(NAV_DESTINATIONS.slice(0, NAV_ENTRIES.length)).toEqual(NAV_ENTRIES);
    expect(NAV_DESTINATIONS.slice(NAV_ENTRIES.length).map((e) => e.id)).toEqual(["journal", "diff"]);
    for (const dest of NAV_DESTINATIONS) expect(UI_V2_VIEWS).toContain(dest.id);
  });

  it("설정 말고는 도달할 수 없는 화면이 없다", () => {
    const reachable = new Set(NAV_DESTINATIONS.map((e) => e.id));
    expect(UI_V2_VIEWS.filter((v) => v !== "settings" && !reachable.has(v))).toEqual([]);
  });

  /** 4.0 에서 걷은 화면에 머물던 사용자는 오늘로 돌아온다 — 빈 본문이 아니라. */
  it("걷은 화면의 저장값은 오늘로 접힌다", () => {
    for (const gone of ["search", "skills", "discussion", "branch", "code"]) {
      expect(migrateUiV2View(gone)).toBe("today");
    }
    expect(migrateUiV2View("planner")).toBe("planner");
    // 터미널은 돌아왔다 — 저장된 값이 그대로 산다.
    expect(migrateUiV2View("terminal")).toBe("terminal");
  });
});
