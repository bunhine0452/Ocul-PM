import { useEffect, useState } from "react";

import { planApi } from "@/api/plan";
import type { WeakenedFile } from "@/lib/bindings";

/**
 * 변경 화면의 「검증을 약하게 만든 변경」 (12-12 #weakened-checks) — 커밋 전 변경만 본다(`today_weakened` 의 since=0).
 *
 * 오늘 화면은 그날의 범위(첫 커밋 앞 ~ 작업 트리)를 보지만, 여기는 「이거 합쳐도 되나」 라서 지금 합칠 것만 본다.
 * 최근 커밋 보기에서는 묻지 않는다(`enabled` false → `undefined`, 점검 줄에 그 칸이 서지 않는다). 못 읽으면 `null` —
 * 합치기 전 점검이 「✓」 라고 말하지 않는다. `changeKey` 가 바뀌면(파일 · 워처 사건) 다시 묻는다.
 */
export function useWeakened(projectId: number, enabled: boolean, changeKey: string): WeakenedFile[] | null | undefined {
  const [state, setState] = useState<{ key: string; files: WeakenedFile[] | null } | null>(null);
  const key = `${projectId}\n${changeKey}`;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => planApi.todayWeakened(projectId, 0))
      .then(
        (files) => !cancelled && setState({ key, files: Array.isArray(files) ? files : [] }),
        () => !cancelled && setState({ key, files: null }),
      );
    return () => {
      cancelled = true;
    };
  }, [projectId, enabled, key]);

  if (!enabled) return undefined;
  // 다시 묻는 동안은 앞 답을 둔다 — 같은 프로젝트일 때만(옆 프로젝트의 답이 한 프레임 서지 않게).
  if (!state || !state.key.startsWith(`${projectId}\n`)) return null;
  return state.files;
}
