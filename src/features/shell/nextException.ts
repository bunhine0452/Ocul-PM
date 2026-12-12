/**
 * 「다음 볼 것으로」 한 키 (⌘E, 12-12 `dev-bench-20261212` #next-exception-key) — 어느 화면에서든 같은 키 하나로 오늘
 * 화면이 세운 볼 것(예외)의 다음 것에 간다. 그곳에서 다시 누르면 그다음, 끝에 닿으면 처음으로 돈다. 볼 것이 없으면
 * (또는 아직 모르면) 아무 일도 하지 않는다 — 토스트도 없다.
 *
 * 차례는 오늘 화면의 키보드 차례 그대로다(`todayModel.splitExceptions`: 먼저 볼 것 → 검증 없이 끝난 일지). 정렬을 여기서
 * 다시 정하지 않는다 — 오늘 화면의 순서가 바뀌면 이 키도 따라 바뀐다. 「내 차례」(계획의 사람 몫)는 오늘 화면에서도 줄이
 * 아니라 날짜 줄의 수 하나라 돌지 않는다.
 *
 * 가는 곳은 그 볼 것이 가리키는 것이다:
 *   - 기다리는 세션 → 그 세션(`requestTermFocus` — 셸이 화면을 터미널로 옮긴다)
 *   - 판정 실패 · 통과 뒤 바뀜 · 다른 OS 의 통과 · 막힘 → 그 계획(팔레트의 계획 점프와 같은 `NAV_BUS.openEntity`)
 *   - 검증 없이 끝난 일지 → 그 일지
 *   - 일지 없는 변경 → 변경 화면
 *   - 그 밖(질문 · 바깥 기다림 · 자동 모드가 막은 것 · 일지 없이 끝난 대화 · 플러그인) → 오늘 화면의 그 줄(답 칸 · 단추가 거기 있다)
 *
 * ⌘J(기다리는 세션으로)와 겹치는 것은 기다림뿐이다 — ⌘J 는 다른 창까지 보고, 이 키는 이 창의 오늘 목록만 본다.
 */
import { useEffect, useRef } from "react";

import type { UiV2View } from "@/contexts/WorkspaceContext";
import { requestTermFocus } from "@/features/terminal/focusRequest";
import { requestTodayRow } from "@/features/today/rowRequest";
import { splitExceptions, type TodayException } from "@/features/today/todayModel";
import { NAV_BUS, type OpenEntityDetail } from "@/lib/navRegistry";

export type ExceptionTarget =
  | { kind: "session"; id: number }
  | { kind: "plan"; planId: string }
  | { kind: "journal"; path: string }
  | { kind: "diff" }
  | { kind: "today"; key: string };

/** 키가 도는 차례 — 오늘 화면의 키보드 차례(먼저 볼 것 → 검증 없이 끝난 일지). */
export function exceptionOrder(list: readonly TodayException[]): TodayException[] {
  const { first, unread } = splitExceptions(list);
  return [...first, ...unread];
}

/** 볼 것 하나가 가리키는 곳. 모르는 종류는 오늘 화면의 그 줄로 — 거기엔 늘 그 줄의 동작이 있다. */
export function exceptionTarget(ex: TodayException): ExceptionTarget {
  switch (ex.kind) {
    case "waiting":
      return { kind: "session", id: ex.session.id };
    case "verdict":
    case "stale":
    case "elsewhere":
      return { kind: "plan", planId: ex.plan.plan_id };
    case "blocked":
    case "decision":
      return { kind: "plan", planId: ex.planId };
    case "evidence":
      return { kind: "journal", path: ex.entry.relative_path };
    case "unrecorded":
      return { kind: "diff" };
    default:
      return { kind: "today", key: ex.key };
  }
}

/** 지난번에 간 것 — 열쇠와 그때의 자리. 창 하나가 웹뷰 하나라 모듈 값이 곧 창의 값이다. */
export interface Visited {
  key: string;
  index: number;
}

/**
 * 다음에 갈 것 — 지난번 것이 차례에 있으면 그다음(끝이면 처음), 지난번 것이 그새 빠졌으면(읽음 · 답함) 그 자리에 선
 * 것이 다음이다. 처음이면 맨 앞. 갈 것이 없으면 `null`.
 */
export function pickNext(list: readonly TodayException[], last: Visited | null): { ex: TodayException; index: number } | null {
  const order = exceptionOrder(list);
  if (order.length === 0) return null;
  let at = -1;
  if (last) {
    const found = order.findIndex((e) => e.key === last.key);
    at = found >= 0 ? found : last.index - 1;
  }
  const index = (at + 1) % order.length;
  return { ex: order[index], index };
}

let last: Visited | null = null;

/** 시험 전용 — 창 하나의 수명을 흉내 낸다. */
export function __resetNextExceptionForTests(): void {
  last = null;
}

/** 셸이 쥔 이동 — 화면 전환과 일지 포커스(셸의 한 번짜리 핸드오프). */
export interface NextExceptionNav {
  view: (view: UiV2View) => void;
  journal: (relativePath: string) => void;
}

/** 한 번 — 다음 볼 것으로 간다. 간 것을 돌려준다(없으면 `null`, 아무 일도 하지 않는다). */
export function goToNextException(list: readonly TodayException[] | null, nav: NextExceptionNav): TodayException | null {
  if (!list) return null;
  const pick = pickNext(list, last);
  if (!pick) return null;
  visit(pick.ex, pick.index, nav);
  return pick.ex;
}

/**
 * 고른 볼 것 하나로 간다 — 특보 띠의 「그리로 가기」(12-13, `components/AlertBar`). 키와 같은 길이고, 간 자리를 키의
 * 「지난번」 으로 적는다: 띠에서 실패로 간 뒤 ⌘E 를 누르면 그 실패의 다음 것으로 간다(다시 실패로 오지 않는다).
 */
export function goToException(list: readonly TodayException[], ex: TodayException, nav: NextExceptionNav): void {
  visit(ex, Math.max(0, exceptionOrder(list).findIndex((e) => e.key === ex.key)), nav);
}

function visit(ex: TodayException, index: number, nav: NextExceptionNav): void {
  last = { key: ex.key, index };
  const target = exceptionTarget(ex);
  switch (target.kind) {
    case "session":
      requestTermFocus(target.id);
      break;
    case "plan": {
      const detail: OpenEntityDetail = { kind: "plan", id: target.planId };
      window.dispatchEvent(new CustomEvent(NAV_BUS.openEntity, { detail }));
      break;
    }
    case "journal":
      nav.journal(target.path);
      break;
    case "diff":
      nav.view("diff");
      break;
    case "today":
      requestTodayRow(target.key);
      nav.view("today");
      break;
  }
}

/**
 * 셸이 부른다 — ⌘E · 팔레트의 요청(`NAV_BUS.nextException`)을 듣고 지금의 오늘 목록으로 간다. 목록은 사건 때 읽는다
 * (구독을 목록마다 다시 걸지 않게).
 */
export function useNextExceptionKey(list: readonly TodayException[] | null, nav: NextExceptionNav): void {
  const ref = useRef({ list, nav });
  ref.current = { list, nav };
  useEffect(() => {
    const onRequest = () => void goToNextException(ref.current.list, ref.current.nav);
    window.addEventListener(NAV_BUS.nextException, onRequest);
    return () => window.removeEventListener(NAV_BUS.nextException, onRequest);
  }, []);
}
