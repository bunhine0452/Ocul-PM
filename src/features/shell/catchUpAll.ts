/**
 * 「모두 맞추기」 — 오늘의 줄과 설정의 줄이 같은 일을 한다 (12-23).
 *
 * 규칙을 올리고(앱), 뒤처진 플러그인이 있으면 그 명령을 새 셸 세션에서 돌린다(누른 이때만). 앱은 그 결과를 읽지
 * 않는다 — 터미널에 그대로 보이고, 창으로 돌아오면 목록을 다시 센다.
 */
import { projectsApi } from "@/api/projects";
import { runCheckInTerminal } from "@/features/terminal/runCheck";
import { t } from "@/i18n";
import type { ProjectLag } from "@/lib/bindings";
import { pluginUpdateLine } from "@/lib/catchUp";
import { toast } from "@/lib/toast";

/** `projectId` 가 없으면(시작 창) 터미널이 없다 — 규칙만 올리고, 플러그인 명령은 부른 쪽이 복사하게 둔다. */
export async function catchUpAll(projectId: number | null, lags: readonly ProjectLag[]): Promise<void> {
  const done = await projectsApi.catchUp();
  const failed = done.filter((d) => d.error);
  if (failed.length > 0) {
    toast.destructive(t("lag.failed", { names: failed.map((d) => d.name).join(", "), error: failed[0].error ?? "" }));
  }
  const rules = done.filter((d) => d.rules).length;
  if (rules > 0) toast.info(t("lag.done", { n: rules }));
  const line = projectId == null ? null : pluginUpdateLine(lags);
  if (projectId == null || !line) return;
  await runCheckInTerminal(projectId, line, t("lag.session"));
  toast.info(t("lag.pluginRunning"));
}
