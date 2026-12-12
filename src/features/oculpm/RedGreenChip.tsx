/**
 * 「실패 뒤 통과」 — 같은 확인 명령이 그 대화 안에서 실패한 뒤 통과했다는 사실 (계획 `dev-bench-20261212` #red-green).
 *
 * 앱이 본 것은 명령 원장(`.oculpm/index/commands/`)의 종료 코드 차례뿐이다. 판정 줄(`판정 ✓|✗`)은 에이전트의 것이라
 * 건드리지 않는다. 처음부터 통과했으면 아무것도 그리지 않는다(영수증 규칙 1: 통과는 조용히) — 그래서 칩은 중립이다
 * (규칙 4의 네 칩 가운데 neutral). 명령 · 시각은 툴팁에.
 */
import { useEffect, useState } from "react";

import { hooksApi } from "@/api/claudeSurface";
import { useT } from "@/i18n";
import type { RedGreen } from "@/lib/bindings";
import { whenLabel } from "@/lib/whenLabel";

export function RedGreenChip({ projectId, relativePath }: { projectId: number; relativePath: string }) {
  const { t } = useT();
  // 어느 일지의 답인지 함께 든다 — 다른 일지로 넘어가면 앞 일지의 칩이 한 박자 남지 않게.
  const [found, setFound] = useState<{ path: string; value: RedGreen } | null>(null);
  useEffect(() => {
    let alive = true;
    void hooksApi.redGreen(projectId, relativePath).then((value) => {
      if (alive) setFound(value ? { path: relativePath, value } : null);
    });
    return () => {
      alive = false;
    };
  }, [projectId, relativePath]);
  if (!found || found.path !== relativePath) return null;
  const { command, failed_at, passed_at } = found.value;
  const title = t("journal.redGreen.title", { command, failed: whenLabel(failed_at), passed: whenLabel(passed_at) });
  return (
    <span className="chip sm" title={title} data-testid="red-green">
      {t("journal.redGreen.chip")}
    </span>
  );
}
