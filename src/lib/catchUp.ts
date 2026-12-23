/**
 * 새 앱의 변경이 안 간 프로젝트 — 무엇이 뒤처졌는지 읽고, 플러그인을 올리는 셸 한 줄을 짓는다 (12-23).
 *
 * 규칙은 앱이 제 파일이라 직접 올리지만(`projectsApi.catchUp`), 플러그인은 Claude Code 의 것이라 그 CLI 가 올려야
 * 한다. 프로젝트마다 깐 것은 그 폴더에서 돌려야 해서, 폴더를 옮겨 가며 부르는 한 줄로 잇는다.
 */
import type { PluginLag, ProjectLag } from "@/lib/bindings";

/** 작은따옴표 안에 그대로 넣을 수 있는 폴더인가 — 따옴표 · 제어 문자가 든 이름은 셸마다 달리 읽어 싣지 않는다. */
function quotable(path: string): boolean {
  return !/['`\p{C}]/u.test(path);
}

/** 이 설치 하나를 올리는 명령 — 우리가 안전하게 지을 수 없으면 `null`. */
function updateOf({ at, scope }: PluginLag): string | null {
  if (scope === "user") return "claude plugin update oculpm@oculpm --scope user";
  if ((scope !== "project" && scope !== "local") || at == null || !quotable(at)) return null;
  // 그 폴더에서 돌려야 그 프로젝트의 것이 오른다. 돌아와 두어 다음 폴더로 가고, 셸이 엉뚱한 곳에 남지 않는다.
  return `pushd '${at}'; claude plugin update oculpm@oculpm --scope ${scope}; popd`;
}

/** 단추가 할 일이 있는가 — 사람이 직접 고친 규칙만 뒤처진 곳은 두기로 한 곳이라 세지 않는다. */
export function canCatchUp(lag: ProjectLag): boolean {
  return (lag.rules != null && !lag.rules.edited) || (lag.plugin != null && updateOf(lag.plugin) != null);
}

/**
 * 뒤처진 플러그인을 모두 올리는 명령들 — 없으면 빈 배열. 마켓플레이스를 먼저 새로 받는다(안 그러면 옛 목록에서
 * 「이미 최신」 이라 한다).
 */
export function pluginUpdateSteps(lags: readonly ProjectLag[]): string[] {
  const steps = [...new Set(lags.flatMap((l) => (l.plugin ? (updateOf(l.plugin) ?? []) : [])))];
  return steps.length > 0 ? ["claude plugin marketplace update oculpm", ...steps] : [];
}

/** 같은 명령을 셸 한 줄로. `;` 로 잇는다: 한 곳이 실패해도 나머지는 가고, PowerShell 5.1 은 `&&` 를 모른다. */
export function pluginUpdateLine(lags: readonly ProjectLag[]): string | null {
  return pluginUpdateSteps(lags).join("; ") || null;
}
