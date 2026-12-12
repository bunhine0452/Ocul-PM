// 끊긴 claude 대화를 잇는다 — 업데이트 재시작 뒤(10-31 사용자 결정)와 ⌘Q · 앱이 죽은 뒤(12-12 #restart-resume).
//
// 세션은 앱 프로세스 안에 살아 재시작과 함께 끝난다(PTY 호스트는 10-28 에 걷었다). 대신 claude 가 돌던 세션의
// 자리(프로젝트 · 레인)를 적어 두고, 같은 폴더에서 `claude --continue` 로 그 폴더의 가장 최근 대화를 연다. 한 폴더에
// claude 가 둘이었으면 둘 다 가장 최근 대화를 연다 — 프로세스가 아니라 대화를 살리는 길의 한계다.
//
// 두 길은 여는 몫(`openResumed`)을 함께 쓰고, 자리를 적는 곳이 다르다: 업데이트는 창 스냅숏에(다시 뜬 창이 묻지 않고
// 곧장 연다), ⌘Q · 죽음은 앱 데이터 폴더의 기억에(`terminal_memory.rs` — 터미널 화면이 한 줄로 묻고 사람이 누른다,
// `CutOffLine.tsx`). 업데이트가 맡은 자리는 백엔드가 기억에서 빼 같은 폴더에 claude 가 둘 뜨지 않는다.
//
// xterm 은 무겁다 — 이을 것이 있을 때만 저장소를 지연 로드한다.

import { terminalApi, type TermResume } from "@/api/terminal";
import { t } from "@/i18n";
import { NAV_BUS } from "@/lib/navRegistry";
import { toast } from "@/lib/toast";

/** 자리마다 새 세션에서 `claude --continue` — 연 수. 그 사이 레인이 정리됐으면 그 자리는 건너뛴다. */
export async function openResumed(projectId: number, list: readonly TermResume[]): Promise<number> {
  const mine = list.filter((r) => r.project_id === projectId);
  if (mine.length === 0) return 0;
  const { openTerm } = await import("./termStore");
  let opened = 0;
  for (const r of mine) {
    try {
      await openTerm(projectId, null, r.lane ?? null, true);
      opened += 1;
    } catch {
      // 그 사이 레인이 정리됐다 — 나머지는 연다.
    }
  }
  if (opened > 0) window.dispatchEvent(new CustomEvent(NAV_BUS.setView, { detail: "terminal" }));
  return opened;
}

/** 이 창이 이을 세션을 가져와 연다. 연 수를 돌려준다 — 평소에는 빈 목록 하나를 묻고 끝난다. */
export async function resumeAfterUpdate(projectId: number): Promise<number> {
  const taken = await terminalApi.takeResume();
  const opened = await openResumed(projectId, Array.isArray(taken) ? taken : []);
  if (opened > 0) toast.info(t("terminal.resumed", { n: opened }));
  return opened;
}
