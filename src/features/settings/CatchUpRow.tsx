/**
 * 설정 · 에이전트의 「모든 프로젝트」 (12-23) — 규칙과 플러그인은 프로젝트마다 따로 살아서, 앱을 올려도 옛 프로젝트의
 * 에이전트는 옛 것을 읽는다. 어디가 무엇이 뒤처졌는지 이름으로 보이고 한 번에 맞춘다. 뒤처진 곳이 없으면 줄이 없다.
 *
 * 시작 창에서도 선다 — 거기엔 터미널이 없어, 플러그인은 돌리는 대신 복사할 명령을 보인다.
 */
import { useCallback, useEffect, useState } from "react";

import { toAppError } from "@/api/invoke";
import { projectsApi } from "@/api/projects";
import { CopyCommand } from "@/components/CopyCommand";
import { useOptionalWorkspace } from "@/contexts/WorkspaceContext";
import { catchUpAll } from "@/features/shell/catchUpAll";
import { useT } from "@/i18n";
import { tError } from "@/i18n/errors";
import type { ProjectLag } from "@/lib/bindings";
import { canCatchUp, pluginUpdateSteps } from "@/lib/catchUp";
import { lagLine } from "@/lib/catchUpText";
import { toast } from "@/lib/toast";
import { PrefsRow } from "./prefsUi";

export function CatchUpRow({ tick }: { tick: number }) {
  const { t } = useT();
  const projectId = useOptionalWorkspace()?.state.currentProjectId ?? null;
  const [lags, setLags] = useState<readonly ProjectLag[]>([]);
  const [busy, setBusy] = useState(false);

  const read = useCallback(() => projectsApi.behind().then(setLags, () => {}), []);
  useEffect(() => void read(), [read, tick]);

  if (lags.length === 0) return null;
  const due = lags.filter(canCatchUp);
  const commands = projectId == null ? pluginUpdateSteps(lags) : [];
  // 시작 창에서 규칙까지 다 맞췄으면 남은 것은 복사할 명령뿐이다 — 할 일 없는 단추를 세우지 않는다.
  const canRun = due.some((l) => (l.rules && !l.rules.edited) || projectId != null);

  const run = async () => {
    setBusy(true);
    try {
      await catchUpAll(projectId, lags);
    } catch (e) {
      toast.destructive(t("lag.runFailed", { error: tError(toAppError(e)) }));
    } finally {
      setBusy(false);
      void read();
    }
  };

  return (
    <PrefsRow
      label={t("lag.row")}
      meta={t("lag.rowMeta")}
      top
      actions={
        canRun ? (
          <button type="button" className="btn ghost quiet" disabled={busy} onClick={() => void run()}>
            {t("lag.action")}
          </button>
        ) : null
      }
    >
      <div className="prefs-diag">
        {lags.map((l) => (
          <p key={l.project_id}>
            {l.name} <span className="prefs-dim">{lagLine(t, l)}</span>
          </p>
        ))}
        {commands.length > 0 ? <CopyCommand lines={commands} label={t("prefs.agents.updateCmd")} /> : null}
      </div>
    </PrefsRow>
  );
}
