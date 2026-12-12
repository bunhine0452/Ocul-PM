/**
 * 터미널 탭 호버 카드 (12-12, 계획 `dev-bench-20261212` #term-tab-card) — 탭에 올리면 전체 제목 · 폴더 · 상태.
 *
 * 탭은 260px 에서 이름을 자르고 평상 낱말 · 일지 수는 툴팁으로 보냈는데(영수증 규칙 1), 툴팁은 OS 의 맨 글이라 폴더도
 * 못 싣고 옆 탭으로 옮길 때마다 다시 지연을 기다렸다. 이제 카드 하나: 처음 올릴 때만 잠깐 기다리고(지나가는 마우스에
 * 뜨지 않게), 카드가 떠 있거나 막 닫힌 동안 옆 탭으로 옮기면 지연 없이 그 탭으로 따라온다(같은 카드가 자리만 옮긴다).
 * 키보드로 탭에 포커스가 오면 곧장 뜬다.
 *
 * 움직임은 짧은 전환(불투명도 · 2px)뿐이고 줄어든 움직임에서 0 이다. 애니메이션이 아니라 전환 + `@starting-style` —
 * 창이 뒤에 있으면 `data-app-inactive` 가 애니메이션을 멈춰 카드가 투명한 첫 프레임에 서 버린다(`lib/idleMotion.ts`).
 * 카드는 마우스를 가로채지 않는다(`pointer-events: none`).
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import type { TermInfo } from "@/api/terminal";
import { useT } from "@/i18n";
import { oscTitle, sessionName, sessionNumber, type SessionView } from "./status";

/** 처음 뜨기까지 — 탭 줄을 가로지르는 마우스에 뜨지 않을 만큼. */
export const CARD_OPEN_MS = 300;
/** 탭에서 나간 뒤 닫기까지 — 탭 사이 틈(4px)을 건너는 동안 카드가 깜빡이지 않게. */
export const CARD_LEAVE_MS = 120;
/** 닫힌 뒤 이 안에 다른 탭에 올리면 기다리지 않고 뜬다(따라오기). */
export const CARD_FOLLOW_MS = 400;
/** 창 가장자리와의 틈. */
const EDGE = 8;

interface Shown {
  id: number;
  left: number;
  top: number;
}

/** 탭 줄이 쥐는 카드의 손잡이 — 올림 · 나감 · 포커스 · 숨김. */
export function useTabCard() {
  const [shown, setShown] = useState<Shown | null>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isOpen = useRef(false);
  const closedAt = useRef(0);
  const cardId = useId();

  const stop = useCallback(() => {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    openTimer.current = null;
    leaveTimer.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const place = useCallback((id: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    isOpen.current = true;
    setShown({ id, left: r.left, top: r.bottom + 6 });
  }, []);

  const hide = useCallback(() => {
    stop();
    if (isOpen.current) closedAt.current = Date.now();
    isOpen.current = false;
    setShown(null);
  }, [stop]);

  /** 탭에 올렸다 — 카드가 떠 있거나 막 닫혔으면 곧장, 아니면 잠깐 뒤에. */
  const enter = useCallback(
    (id: number, el: HTMLElement) => {
      stop();
      if (isOpen.current || Date.now() - closedAt.current < CARD_FOLLOW_MS) place(id, el);
      else openTimer.current = setTimeout(() => place(id, el), CARD_OPEN_MS);
    },
    [place, stop],
  );

  /** 탭에서 나갔다 — 옆 탭으로 건너는 틈만큼 기다렸다 닫는다. */
  const leave = useCallback(() => {
    if (openTimer.current) clearTimeout(openTimer.current);
    openTimer.current = null;
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(hide, CARD_LEAVE_MS);
  }, [hide]);

  return { shown, cardId, enter, leave, show: place, hide };
}

export interface TabCardProps {
  /** 카드가 말할 세션 — 없으면(그 사이 닫혔다) 그리지 않는다. */
  info: TermInfo | undefined;
  view: SessionView | null;
  records: number;
  folder: string | null;
  at: { left: number; top: number };
  id: string;
  /** 탭과 같은 점(`SessionDot`) — 탭 줄이 그려 넘긴다. */
  dot: ReactNode;
}

/** 카드 — 번호 · 전체 이름(안의 프로그램이 붙인 제목이 다르면 그 아래), 폴더(기계 글씨), 상태 · 일지 수, 기다리는 까닭. */
export function TabCard({ info, view, records, folder, at, id, dot }: TabCardProps) {
  const { t } = useT();
  const ref = useRef<HTMLDivElement | null>(null);
  const [left, setLeft] = useState(at.left);
  // 오른쪽 끝 탭의 카드가 창 밖으로 나가지 않게 — 그린 폭을 재서 안으로 민다.
  useLayoutEffect(() => {
    const width = ref.current?.offsetWidth ?? 0;
    const max = (typeof window === "undefined" ? Infinity : window.innerWidth) - width - EDGE;
    setLeft(Math.max(EDGE, Math.min(at.left, max)));
  }, [at.left, info?.id]);
  if (!info || !view) return null;
  const name = sessionName(t, info);
  const title = oscTitle(info);
  const state = view.word && view.word !== view.plain ? `${view.plain} · ${view.word}` : view.plain;
  const msg = view.mark === "wait" ? info.status?.msg : null;
  return (
    <div ref={ref} id={id} role="tooltip" className="tm-card" style={{ left, top: at.top }}>
      <div className="tm-card-head">
        <span className="tm-num">{sessionNumber(info.id)}</span>
        <span className="tm-card-name">{name}</span>
      </div>
      {title && title !== name ? <div className="tm-card-title">{title}</div> : null}
      {folder ? <div className="tm-card-dir">{folder}</div> : null}
      <div className="tm-card-state">
        {dot}
        <span>{state}</span>
        {records > 0 ? <span>{t("terminal.records", { n: records })}</span> : null}
        {view.norec ? <span className="tm-norec">{t("terminal.noRecord")}</span> : null}
      </div>
      {msg ? <div className="tm-card-msg">{msg}</div> : null}
    </div>
  );
}
