import { useCallback, useEffect, useState } from "react";

import { planApi } from "@/api/plan";
import { useJournalEvents, useOculpmDataEvents } from "@/features/oculpm/useOculpmLive";
import type { TodayDigest } from "@/lib/bindings";

const EMPTY_DIGEST: TodayDigest = { plans: [], needs_user: [], blocked: [], journal_plan: [] };

/**
 * 변경 화면의 계획 집계 (12-12 #premerge-line · #review-order) — 오늘 화면과 같은 `today_digest` 한 번.
 *
 * 오늘의 저장소(`useTodayExceptions`)를 구독하지 않는다: 그쪽은 붙는 순간 재료 열둘을 다 읽는다. 여기는 계획 하나만
 * 필요하다 — 계획 파일이 바뀌면(판정 · 항목) 다시 읽고, 일지가 바뀌면(일지 → 계획 연결) 다시 읽는다. 못 읽으면 `null`
 * 그대로다(합치기 전 점검이 「✓」 라고 말하지 않는다). 다시 읽는 동안은 앞 값을 둔다.
 */
export function usePlanDigest(projectId: number): { digest: TodayDigest | null; settled: boolean } {
  const [state, setState] = useState<{ pid: number; digest: TodayDigest | null; settled: boolean }>({
    pid: projectId,
    digest: null,
    settled: false,
  });
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);
  useOculpmDataEvents("planner", projectId, true, refresh);
  useJournalEvents(projectId, true, refresh);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve()
      .then(() => planApi.todayDigest(projectId))
      .then(
        (d) => !cancelled && setState({ pid: projectId, digest: d ?? EMPTY_DIGEST, settled: true }),
        () =>
          !cancelled &&
          setState((prev) => ({ pid: projectId, digest: prev.pid === projectId ? prev.digest : null, settled: true })),
      );
    return () => {
      cancelled = true;
    };
  }, [projectId, tick]);

  // 다른 프로젝트의 답은 쓰지 않는다 — 전환 직후 한 프레임에 옆 프로젝트의 계획이 서지 않게.
  return state.pid === projectId ? { digest: state.digest, settled: state.settled } : { digest: null, settled: false };
}
