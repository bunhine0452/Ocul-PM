/**
 * 이 프로젝트의 자동 영수증 — 일지 화면이 듣는다(오늘 화면은 자기 저장소가 읽는다).
 *
 * 다시 읽는 때: 일지가 바뀌면(그 대화가 일지를 얻었을 수 있다), 세션이 끝나면, 창으로 돌아오면. 못 읽으면 앞 값을
 * 둔다 — 영수증은 덧붙는 것이라 목록을 막지 않는다.
 */
import { useCallback, useEffect, useState } from "react";

import { receiptsApi } from "@/api/receipts";
import type { ConversationReceipt } from "@/lib/bindings";
import { useReceiptEvents } from "./useOculpmLive";

const NONE: readonly ConversationReceipt[] = [];

export function useReceipts(projectId: number, enabled: boolean): readonly ConversationReceipt[] {
  const [found, setFound] = useState<{ projectId: number; rows: readonly ConversationReceipt[] } | null>(null);
  const [tick, setTick] = useState(0);
  const again = useCallback(() => setTick((n) => n + 1), []);
  useReceiptEvents(projectId, enabled, again);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void Promise.resolve()
      .then(() => receiptsApi.recent(projectId))
      .then((r) => alive && Array.isArray(r?.rows) && setFound({ projectId, rows: r.rows }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [projectId, enabled, tick]);

  return enabled && found?.projectId === projectId ? found.rows : NONE;
}
