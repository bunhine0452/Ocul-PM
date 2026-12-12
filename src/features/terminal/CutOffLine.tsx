/**
 * 다시 켠 뒤 끊긴 세션 (12-12, 계획 `dev-bench-20261212` #restart-resume) — 터미널 화면 맨 위 한 줄.
 *
 * 앱을 ⌘Q 로 끄거나 앱이 죽기 전, 이 프로젝트에서 Claude 가 일하던 폴더가 있으면 「일하다 끊긴 세션 2개 · 모두
 * 이어가기」. 누르면 폴더마다 새 세션에서 `claude --continue` 로 그 폴더의 가장 최근 대화를 연다(`openResumed` — 업데이트
 * 뒤 잇기와 같은 몫). 앱은 혼자 열지 않는다. × 는 기억에서 지운다. 기억은 백엔드가 적고 하루 넘은 것은 버린다
 * (`terminal_memory.rs`). 예외가 아니라 제안이라 색 없는 줄이다(영수증 규칙 1).
 */
import { useEffect, useState } from "react";

import { toAppError } from "@/api/invoke";
import { terminalApi, type TermResume } from "@/api/terminal";
import { X } from "@/components/Icons";
import { useT } from "@/i18n";
import { tError } from "@/i18n/errors";
import { toast } from "@/lib/toast";
import { openResumed } from "./resumeAfterUpdate";

export function CutOffLine({ projectId }: { projectId: number }) {
  const { t } = useT();
  const [list, setList] = useState<TermResume[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setList([]);
    Promise.resolve()
      .then(() => terminalApi.cutOff(projectId, false))
      .then((l) => alive && setList(Array.isArray(l) ? l : []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [projectId]);

  if (list.length === 0) return null;

  const resumeAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const taken = await terminalApi.cutOff(projectId, true);
      setList([]);
      const n = await openResumed(projectId, Array.isArray(taken) ? taken : []);
      if (n > 0) toast.info(t("terminal.cutOff.resumed", { n }));
    } catch (e) {
      toast.destructive(t("terminal.openFailed", { error: tError(toAppError(e)) }));
    } finally {
      setBusy(false);
    }
  };
  const dismiss = () => {
    setList([]);
    void Promise.resolve()
      .then(() => terminalApi.cutOff(projectId, true))
      .catch(() => {});
  };

  return (
    <div className="tm-cutoff" role="status">
      <span className="tm-cutoff-word">{t("terminal.cutOff.line", { n: list.length })}</span>
      <button
        type="button"
        className="btn ghost quiet"
        disabled={busy}
        title={t("terminal.cutOff.resumeTitle")}
        onClick={() => void resumeAll()}
      >
        {t("terminal.cutOff.resume")}
      </button>
      <span className="tm-note-sp" />
      <button
        type="button"
        className="iconbtn sm"
        aria-label={t("terminal.cutOff.dismiss")}
        title={t("terminal.cutOff.dismiss")}
        onClick={dismiss}
      >
        <X size={13} aria-hidden="true" />
      </button>
    </div>
  );
}
