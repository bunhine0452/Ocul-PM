/** 핀 — 지도 위와 목록의 줄 앞이 같은 모양이다. 색은 뜻이다: 빨강 실패 · 노랑 볼 것 · 초록 지나간 길 · 회색 알림. */
import type { ReactNode } from "react";

export type PinTone = "bad" | "ask" | "done" | "plain";

export function Pin({ tone, children }: { tone: PinTone; children?: ReactNode }) {
  return (
    <span className="pin" data-tone={tone} aria-hidden="true">
      <svg viewBox="0 0 24 30" width="24" height="30">
        <path d="M12 29.2c-.5 0-.9-.2-1.2-.6C8 25.300 1.200 18.400 1.200 11.800 1.200 5.900 6 1.200 12 1.200s10.800 4.700 10.800 10.600c0 6.600-6.800 13.500-9.600 16.800-.3.4-.7.6-1.200.6Z" />
      </svg>
      <span className="pin-n">{children ?? <i />}</span>
    </span>
  );
}
