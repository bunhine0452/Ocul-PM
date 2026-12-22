import { useEffect } from "react";
import { type UiV2View } from "@/contexts/WorkspaceContext";
import { navViewForKey, NAV_BUS, NEXT_EXCEPTION_KEY } from "@/lib/navRegistry";
import { isCheatsheetOpen, requestCheatsheet, requestScreenKeys } from "@/lib/projectActions";
import { isModalOpen, isScreenKeysKey, readChord } from "@/lib/kbd";

// 프로젝트 창의 전역 단축키 (v2 01-ux-spec.md §1 → 4.0).
//   ⌘1~⌘3 : 화면 전환 — navRegistry 배열 순서(=탭 표시 순서)에 자동 부여.
//   ⌘K : 팔레트 (세션 · 화면 · 동작 · 프로젝트 · 일지 · 계획).
//   ⌘J : 기다리는 세션으로 (`features/shell/jumpWaiting`, 11-15).
//   ⌘E : 다음 볼 것으로 — 오늘 목록의 차례, 다시 누르면 그다음 (`features/shell/nextException`, 12-12).
//   ⌘O : 최근 프로젝트 목록 (윗줄의 프로젝트 이름 버튼).
//   ⌘, : 설정 화면.
//   ⌘/ : 단축키 치트시트 — 다시 누르면 닫는다.
//   ?  : 지금 화면의 키만 작은 시트로 — 입력 칸 · 터미널 밖에서만(`isScreenKeysKey`).
//   ⌘[ / ⌘] : 화면 뒤로/앞으로 (`useNavHistory` 의 발자국).
// ⌘W(창 닫기)·⇧⌘N(새 창)은 macOS 앱 메뉴가, Windows·Linux 는 `useWindowKeys` 가 받는다.
// 입력 필드 안에서도 동작한다 (기존 정책 유지). 수정키 판정은 lib/kbd.ts 가 갖는다 —
// macOS 는 ⌘ 또는 (입력칸 · 터미널 밖의) ⌃, Windows·Linux 는 Ctrl.
//
// **모달이 떠 있으면 물러난다** (11-15) — 팔레트 · 확인 창이 떠 있는 채 ⌘2 · ⌘, 가 뒤 화면을 바꿨다.
// 그때 듣는 것은 ⌘K(팔레트 닫기)와 ⌘/(단축키 표 자신이 떠 있을 때 닫기) 둘이고, Esc 는 모달이 스스로 받는다.

interface Options {
  onOpenPalette: () => void;
  /** 모달이 떠 있을 때의 ⌘K — 팔레트면 닫는다. 다른 대화상자 위에 팔레트를 겹쳐 열지 않는다. */
  onClosePalette?: () => void;
  /** 셸 화면 이동 — ⌘번호 + ⌘, */
  uiV2Nav: (view: UiV2View) => void;
  /** ⌘[ / ⌘] — 화면 뒤로/앞으로. */
  onNavBack?: () => void;
  onNavForward?: () => void;
  /** ⌘J — 가장 오래 기다린 세션으로. 다시 누르면 다음 세션. */
  onJumpWaiting?: () => void;
  /** ⌘E — 오늘 목록의 다음 볼 것으로. 다시 누르면 그다음. */
  onNextException?: () => void;
  enabled?: boolean;
}

export function useGlobalShortcuts({
  onOpenPalette,
  onClosePalette,
  uiV2Nav,
  onNavBack,
  onNavForward,
  onJumpWaiting,
  onNextException,
  enabled = true,
}: Options) {
  useEffect(() => {
    if (!enabled) return;
    function onKey(e: KeyboardEvent) {
      // ? — 지금 화면의 키만 작은 시트로. ⌘/ 처럼 표 자신이 떠 있으면 닫고, 다른 대화상자 위에는 열지 않는다.
      if (isScreenKeysKey(e)) {
        if (isModalOpen() && !isCheatsheetOpen()) return;
        e.preventDefault();
        requestScreenKeys();
        return;
      }
      const c = readChord(e);
      if (!c.mod) return;
      const key = c.key.toLowerCase();

      // ⌘K — 팔레트. 모달이 떠 있으면 닫기만 한다(팔레트 자신이면 닫히고, 다른 대화상자면 그대로). ⌥ 가 얹히면
      // 아니다 — 맥의 키 이름을 `code` 로 되찾은 뒤로는 ⌥⌘K(˚)도 k 로 읽힌다.
      if (key === "k" && !c.shift && !c.alt) {
        e.preventDefault();
        if (isModalOpen()) onClosePalette?.();
        else onOpenPalette();
        return;
      }
      // ⌘/ — 단축키 치트시트 (창에 하나, AppWindow 가 그린다). 표도 모달이라 가드 앞에 둔다 — 가드 뒤에 두면 열린
      // 표 위의 두 번째 ⌘/ 를 가드가 먹어 Esc 로만 닫혔다(11-15 검수). 다른 대화상자 위에는 겹쳐 열지 않는다.
      if (c.key === "/") {
        e.preventDefault();
        if (!isModalOpen() || isCheatsheetOpen()) requestCheatsheet();
        return;
      }
      if (isModalOpen()) return;
      // ⌘J — 기다리는 세션으로 (터미널 안의 Windows·Linux 는 Ctrl+Shift+J — `readChord` 의 터미널 가족).
      if (key === "j" && !c.shift && !c.alt && onJumpWaiting) {
        e.preventDefault();
        onJumpWaiting();
        return;
      }
      // ⌘E — 다음 볼 것으로 (터미널 안의 Windows·Linux 는 Ctrl+Shift+E). 누르고 있어 되풀이된 키는 한 번으로 친다 —
      // 차례를 줄줄이 건너뛰지 않게.
      if (key === NEXT_EXCEPTION_KEY && !c.shift && !c.alt && onNextException) {
        e.preventDefault();
        if (!e.repeat) onNextException();
        return;
      }
      // ⌘[ / ⌘] — 화면 뒤로/앞으로.
      if (!c.shift && !c.alt && (c.key === "[" || c.key === "]")) {
        const go = c.key === "[" ? onNavBack : onNavForward;
        if (go) {
          e.preventDefault();
          go();
          return;
        }
      }
      // ⌘O — 최근 프로젝트 목록 (윗줄의 프로젝트 이름 버튼이 NAV_BUS 를 듣는다)
      if (key === "o" && !c.shift && !c.alt) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent(NAV_BUS.openProjectSwitcher));
        return;
      }
      // ⌘, — 설정 화면
      if (c.key === ",") {
        e.preventDefault();
        uiV2Nav("settings");
        return;
      }
      // ⌘1~⌘3 — navRegistry 순서. ⌥⌘ 번호는 프로젝트 창의 키다(`ProjectSwitcher`).
      const view = c.alt ? null : navViewForKey(c.key);
      if (view) {
        e.preventDefault();
        uiV2Nav(view);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpenPalette, onClosePalette, uiV2Nav, onNavBack, onNavForward, onJumpWaiting, onNextException, enabled]);
}
