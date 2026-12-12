/**
 * 같은 일을 worktree 여럿에서 (Orca 벤치마킹 #worktree-race) — 레인 명령의 래퍼.
 * 레인은 `ocul-race/` 가지의 worktree 이고 상태는 git 이 들고 있다(`src-tauri/src/git/race.rs`).
 */
import { commands, type LaneSize, type RaceLane, type Receipt } from "@/lib/bindings";
import { call } from "./invoke";

export type { LaneSize, RaceLane };

export const raceApi = {
  /** 지금 `HEAD` 에서 레인 `count` 개(2~4)를 만든다. */
  start: (projectId: number, count: number) => call<RaceLane[]>("race_start", commands.raceStart(projectId, count)),
  /** 지금 있는 레인과 각 변경의 크기. */
  lanes: (projectId: number) => call<RaceLane[]>("race_lanes", commands.raceLanes(projectId)),
  /** 레인 하나의 변경(보기용 diff). */
  patch: (projectId: number, path: string) => call<string>("race_patch", commands.racePatch(projectId, path)),
  /** 고른 레인의 변경을 원래 작업 폴더에 커밋 전 변경으로. */
  take: (projectId: number, path: string) => call<null>("race_take", commands.raceTake(projectId, path)),
  /** PR 영수증 재료 — 이 가지가 기준 가지에서 갈라진 뒤의 변경을 일지와 대조 (`git/receipt.rs`). */
  receipt: (projectId: number) => call<Receipt>("diff_receipt", commands.diffReceipt(projectId)),
  /** 영수증 한 장을 HTML 파일로 — 저장 대화상자에서 고른 자리에. 취소하면 `null`(`commands/export.rs`). */
  saveReceiptHtml: (defaultName: string, html: string) =>
    call<string | null>("save_receipt_html", commands.saveReceiptHtml(defaultName, html)),
  /** 「모두 정리」 전 미리보기 — 레인마다 크기 · 마지막으로 바뀐 때(지우지 않는다). */
  sizes: (projectId: number) => call<LaneSize[]>("race_sizes", commands.raceSizes(projectId)),
  /** 레인을 모두 지운다(worktree · 가지). */
  clear: (projectId: number) => call<number>("race_clear", commands.raceClear(projectId)),
};
