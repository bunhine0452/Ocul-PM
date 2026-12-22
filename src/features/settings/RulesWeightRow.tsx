/**
 * 설정 · 이 프로젝트의 「매 대화에 실리는 규칙」 (12-22, 계획 `read-the-trail-20261222` {#rule-health}).
 *
 * CLAUDE.md · AGENTS.md 와 그것이 부르는 파일은 대화마다 통째로 실린다 — 길수록 할 일의 자리가 줄고, 에이전트가
 * 나아질수록 옛 당부는 짐이 된다. 여기서는 언제나 크기를 보이고, 다시 볼 까닭이 있으면(크다 · 자랐다 · 없는 파일을
 * 가리킨다 · 처음 보는 모델) 오늘 화면과 같은 두 동작을 준다. 규칙을 앱이 고치지는 않는다.
 */
import { useCallback, useEffect, useState } from "react";

import { toAppError } from "@/api/invoke";
import { receiptsApi } from "@/api/receipts";
import { runPromptInTerminal } from "@/features/terminal/runPrompt";
import { trimPrompt } from "@/features/today/todayTrail";
import { useT } from "@/i18n";
import { tError } from "@/i18n/errors";
import type { RulesHealth } from "@/lib/bindings";
import { formatBytes } from "@/lib/format";
import { toast } from "@/lib/toast";
import { PrefsRow } from "./prefsUi";

export function RulesWeightRow({ projectId }: { projectId: number }) {
  const { t } = useT();
  const [health, setHealth] = useState<RulesHealth | null>(null);
  const [busy, setBusy] = useState(false);

  const read = useCallback(async () => {
    // 모델은 대화 기록이 말해 준다 — 못 읽으면 모델 없이 크기와 없는 경로만 본다.
    const model = await receiptsApi.recent(projectId).then((r) => r.latest_model, () => null);
    return receiptsApi.rulesHealth(projectId, model);
  }, [projectId]);

  useEffect(() => {
    let alive = true;
    void read()
      .then((h) => alive && setHealth(h))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [read]);

  if (!health || health.files.length === 0) return null;
  const act = async (fn: () => Promise<unknown>, failed: "terminal.openFailed" | "today.rules.keepFailed") => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.destructive(t(failed, { error: tError(toAppError(e)) }));
      return;
    } finally {
      setBusy(false);
    }
    void receiptsApi
      .rulesReviewed(projectId, health.model)
      .then(read)
      .then(setHealth)
      .catch(() => {});
  };
  const due = health.reasons.length > 0;
  return (
    <PrefsRow
      label={t("prefs.project.weight")}
      meta={t("prefs.project.weightMeta")}
      actions={
        <>
          {due ? (
            <button type="button" className="btn ghost quiet" disabled={busy} onClick={() => void act(async () => {}, "today.rules.keepFailed")}>
              {t("today.rules.keep")}
            </button>
          ) : null}
          <button
            type="button"
            className="btn ghost quiet"
            disabled={busy}
            onClick={() => void act(() => runPromptInTerminal(projectId, trimPrompt(t, health)), "terminal.openFailed")}
          >
            {t("today.rules.trim")}
          </button>
        </>
      }
    >
      <span className="mono" title={health.files.map((f) => `${f.path} ${formatBytes(f.bytes)}`).join("\n")}>
        {formatBytes(health.total)}
      </span>
      <span className="prefs-dim">{t("prefs.project.weightFiles", { n: health.files.length })}</span>
      {due ? <span className="chip sm">{t("prefs.project.weightDue")}</span> : null}
    </PrefsRow>
  );
}
