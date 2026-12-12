/**
 * `planApi` — 플래너 커맨드의 래퍼 (`{#api-facades}`).
 *
 * 봉투를 풀어 값을 돌려주고 실패는 `ApiError` 하나로 접는다. 새 파일은
 * `bindings.ts` 를 직접 부르지 않는다 — `lint:bindings` 가 그 규율을 지킨다.
 * 읽기(`list`·`get`)는 트레이 스냅숏이 첫 호출자였고(2026-09-18), 쓰기 둘
 * (`applyEdit`·`create`)은 터미널 블록 메뉴와 AI 패널의 제안 카드가 열었다
 * (2026-10-01). 플래너 화면 자신(`usePlanDocument`)은 아직 직접 부른다.
 */

import { call } from "@/api/invoke";
import {
  commands,
  type Arrived,
  type DispatchPrompt,
  type JournalPlanLink,
  type LocalOnly,
  type LockedOpenItem,
  type PlanEditOp,
  type PlanSummary,
  type TeamJournal,
  type TodayDigest,
  type WeakenedFile,
} from "@/lib/bindings";

export const planApi = {
  list: (projectId: number): Promise<PlanSummary[]> => call("plan_list", commands.planList(projectId)),

  /** 없는 계획이면 `null`. */
  get: (projectId: number, planId: string) => call("plan_get", commands.planGet(projectId, planId)),
  /** 플랜 하나의 변경 로그 전체 — 「변경 로그 N행」 접힘 (UI 밀도 라운드 3). */
  log: (projectId: number, planId: string) => call("plan_log", commands.planLog(projectId, planId)),

  /** 일지 → 계획 항목 연결 (`today_digest` 의 `journal_plan`) — 일지 상세가 「연결된 계획」을 찾는 데 쓴다. */
  journalLinks: async (projectId: number): Promise<JournalPlanLink[]> =>
    (await call("today_digest", commands.todayDigest(projectId))).journal_plan,

  /** 새 계획 파일 — 제목만 받고 id·경로는 백엔드가 짓는다. */
  create: (projectId: number, title: string): Promise<PlanSummary> =>
    call("plan_create", commands.planCreate(projectId, title)),

  /**
   * `.md` SSOT 에 편집 하나 — 본문을 고치고 plan-log 에 `agentId` 로 한 줄 남긴다
   * (`null` 이면 `user`). 고친 뒤의 계획을 돌려준다.
   */
  applyEdit: (projectId: number, planId: string, op: PlanEditOp, agentId: string | null) =>
    call("plan_apply_edit", commands.planApplyEdit(projectId, planId, op, agentId)),

  /** 계획 닫기(진행 → 끝남) — 남은 항목이 있으면 `plan_has_open_items` 로 거부된다. 고친 뒤의 계획을 돌려준다. */
  close: (projectId: number, planId: string) => call("plan_close", commands.planClose(projectId, planId)),

  /** 닫기 되돌리기(끝남 → 진행) — 닫은 직후 알림의 「되돌리기」 가 부른다. */
  reopen: (projectId: number, planId: string) => call("plan_reopen", commands.planReopen(projectId, planId)),

  /** 닫힌(done/archived) 플랜에 남은 미완 — 이미 `carry-<id>` 로 옮긴 것은 빠져 온다. */
  lockedOpen: (projectId: number): Promise<LockedOpenItem[]> =>
    call("plan_locked_open", commands.planLockedOpen(projectId)),

  /** 활성 플랜의 판정·다음 리프·사람 몫·막힘·일지 → 계획 연결 — 오늘 화면이 한 번에 읽는다. */
  todayDigest: (projectId: number): Promise<TodayDigest> =>
    call("today_digest", commands.todayDigest(projectId)),

  /** 그날 일지 중 동료가 git 으로 더한 것과 그 사람 — 기록을 안 올리는 저장소면 빈 목록 (`git/authors.rs`). */
  todayTeammates: (projectId: number, workday: string): Promise<TeamJournal[]> =>
    call("today_teammates", commands.todayTeammates(projectId, workday)),

  /** 이 기기에만 있는 것 — 커밋 안 한 변경 · 안 올린 커밋. git 저장소가 아니거나 리모트가 없으면 `null` (`git/local_only.rs`). */
  todayLocalOnly: (projectId: number): Promise<LocalOnly | null> =>
    call("today_local_only", commands.todayLocalOnly(projectId)),

  /**
   * 받아 온 것 — `sinceMs` 뒤에 받아 온 커밋 가운데 다른 곳에서 쓴 일지와, 리모트와 마지막으로 주고받은 때.
   * 받아 오지 않는다(git 이 남긴 기록을 읽는다). 가지 위가 아니면 `null` (`git/arrived.rs`).
   */
  todayArrived: (projectId: number, sinceMs: number): Promise<Arrived | null> =>
    call("today_arrived", commands.todayArrived(projectId, Math.floor(sinceMs / 1000))),

  /**
   * 검증을 약하게 만든 변경 — `sinceMs`(그날의 시작) 뒤 첫 커밋 앞부터 지금 작업 트리까지에서 시험 건너뛰기 · 시험 줄
   * 순감소 · 실패 삼키기 · 커버리지 문턱 낮춤을 파일마다. 저장소가 아니면 빈 목록 (`git/weakened.rs`).
   */
  todayWeakened: (projectId: number, sinceMs: number): Promise<WeakenedFile[]> =>
    call("today_weakened", commands.todayWeakened(projectId, Math.floor(sinceMs / 1000))),

  /** 항목 하나를 에이전트에게 넘길 프롬프트 — 붙여 넣는 것은 사용자다. */
  dispatchPrompt: (projectId: number, planId: string, itemId: string): Promise<DispatchPrompt> =>
    call("plan_dispatch_prompt", commands.planDispatchPrompt(projectId, planId, itemId)),
};
