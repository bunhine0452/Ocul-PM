/**
 * 오늘 화면의 판정 — React 없이, 같은 입력이면 같은 답 (4.0 `{#ui-today}`).
 *
 * 원칙은 하나다: **예외만 보여 준다.** 화면의 크기는 에이전트가 한 양이 아니라 사람이 볼
 * 것에 비례한다. 하루 60건이든 3건이든 같은 규칙이 돌고, 모드는 없다.
 *
 * 「먼저 볼 것」의 종류와 순서(심각도)는 여기서만 정한다 — 화면과 윗줄 탭의 배지가 같은
 * 목록을 센다 (`useTodayExceptions` 의 프로젝트별 저장소).
 */

import { evidenceStateOf, type EvidenceState } from "@/features/oculpm/evidenceState";
import type { RedEnd } from "@/features/oculpm/receiptModel";
import type {
  DigestItem,
  DigestPlan,
  JournalEntrySummary,
  JournalMissingSignal,
  PlanVerdict,
  ProjectLag,
  RulesHealth,
  ClaudeBlocked,
  ClaudeQuestion,
  ClaudeWaiting,
  TermInfo,
  TodayDigest,
  UnreportedActionSignal,
  UnseenClaimSignal,
  WeakenedFile,
  WeakenedKind,
} from "@/lib/bindings";
import { canCatchUp } from "@/lib/catchUp";

// 일지 하나의 검증 상태는 일지 화면과 한 정의다(`oculpm/evidenceState` — 영수증 규칙 4). 예전엔 여기에
// 같은 판정의 두 번째 벌(`evidenceOf`)이 있어 오늘과 일지가 같은 일지를 다른 낱말로 불렀다.

/** 「먼저 볼 것」 한 행. 심각도 순서는 `EXCEPTION_ORDER`. */
export type TodayException =
  | { kind: "question"; key: string; item: ClaudeQuestion }
  | { kind: "waiting"; key: string; session: TermInfo }
  | { kind: "hookWaiting"; key: string; item: ClaudeWaiting }
  | { kind: "verdict"; key: string; plan: DigestPlan; verdict: PlanVerdict }
  /** 확인 명령이 실패한 채 끝난 대화 — 앱이 대화 기록에서 읽었다 (`oculpm/receiptModel.redEnds`). */
  | { kind: "redEnd"; key: string; end: RedEnd }
  /** 오늘 변경이 검증을 약하게 만들었다 — 시험 건너뛰기 · 시험 줄 순감소 · 실패 삼키기 · 문턱 낮춤 (`git/weakened.rs`). */
  | { kind: "weakened"; key: string; files: WeakenedFile[] }
  | { kind: "stale"; key: string; plan: DigestPlan; verdict: PlanVerdict; files: string[] }
  | { kind: "elsewhere"; key: string; plan: DigestPlan; verdict: PlanVerdict; os: string }
  | { kind: "autoBlocked"; key: string; items: ClaudeBlocked[] }
  | { kind: "evidence"; key: string; entry: JournalEntrySummary; /** 검증 칸에 적혔는데 그 대화의 실행 기록에 없는 명령 (훅의 증거 대조). */ unseen?: readonly string[] }
  /** 대화가 한 큰 행동을 그 대화의 일지 어디에도 적지 않았다 (훅, 증거 대조의 반대 방향) — 몇 건이든 한 줄, 새것이 앞. */
  | { kind: "actions"; key: string; signals: UnreportedActionSignal[] }
  /** 대화 기록의 형식이 바뀌어 앱이 읽지 못한다 — 빈 화면을 「한 일이 없다」 로 보이게 두지 않는다. */
  | { kind: "unreadable"; key: string }
  | { kind: "unrecorded"; key: string; files: string[] }
  | { kind: "silent"; key: string; signals: JournalMissingSignal[] }
  | { kind: "blocked"; key: string; planId: string; planTitle: string; items: DigestItem[] }
  | { kind: "decision"; key: string; planId: string; planTitle: string; items: DigestItem[] }
  /** 매 대화에 실리는 규칙을 다시 볼 때 — 크다 · 없는 파일을 가리킨다 · 처음 보는 모델 (`rules_health.rs`). */
  | { kind: "rules"; key: string; health: RulesHealth }
  /** 규칙이나 플러그인이 앱보다 옛 판인 프로젝트들(이 프로젝트 포함) — 한 번에 맞춘다 (`lib/catchUp.ts`). */
  | { kind: "lag"; key: string; lags: ProjectLag[] }
  /** 플러그인이 앱보다 새 판 — 올릴 것은 앱이다. */
  | { kind: "plugin"; key: string; installed: string; bundled: string };

export type ExceptionKind = TodayException["kind"];

/** 심각도 — 내 손을 기다리는 Claude 가 맨 위(지금 멈춰 있다), 플러그인 새 판이 맨 아래. */
export const EXCEPTION_ORDER: readonly ExceptionKind[] = [
  "question",
  "waiting",
  "hookWaiting",
  "verdict",
  "redEnd",
  "weakened",
  "stale",
  "elsewhere",
  "autoBlocked",
  "evidence",
  "actions",
  "unreadable",
  "unrecorded",
  "silent",
  "blocked",
  "decision",
  "rules",
  "lag",
  "plugin",
];

export interface ExceptionInput {
  /** 오늘 일지, 최신 먼저. */
  entries: readonly JournalEntrySummary[];
  digest: TodayDigest;
  /** 오늘 바뀌었는데 어느 일지에도 없는 파일. `null` = 모름(못 읽음). */
  unrecorded: readonly string[] | null;
  /** 오늘 일지 없이 끝난 대화 신호. `null` = 모름. */
  silent: readonly JournalMissingSignal[] | null;
  /** 이 프로젝트의 플러그인이 앱보다 새 판일 때만. */
  plugin: { installed: string; bundled: string } | null;
  /** 앱보다 뒤처진 프로젝트들 — 맞출 수 있는 곳이 있을 때만 줄이 된다. */
  lags?: readonly ProjectLag[];
  /** 방금 「확인함」을 눌러 응답을 기다리는 일지 — 다시 읽기 전에 목록에서 뺀다. */
  verifiedLocally?: ReadonlySet<string>;
  /** 이 창의 터미널 세션 — 안의 프로그램이 내 손을 기다리는 것만 줄이 된다(OSC 7501 blocked). */
  terms?: readonly TermInfo[];
  /** 바깥 터미널의 Claude 기다림 (플러그인 Notification 훅). 앱 안 세션이 이미 기다림이면 싣지 않는다. */
  hookWaiting?: readonly ClaudeWaiting[];
  /** Claude 가 앱에 물은 질문 (MCP ask_user) — 답 칸이 그 줄에 선다. */
  questions?: readonly ClaudeQuestion[];
  /** 자동 모드가 막은 행동 (플러그인 PermissionDenied 훅), 최근 것부터 — 몇 건이든 한 줄이다. */
  autoBlocked?: readonly ClaudeBlocked[];
  /** 검증 칸에 적힌 명령을 그 대화의 실행 기록에서 못 찾은 일지 (Stop 훅의 증거 대조). */
  unseenClaims?: readonly UnseenClaimSignal[];
  /** 오늘 변경(오늘 커밋 + 커밋 전 + 새 파일) 가운데 검증을 약하게 만든 파일. `null` = 모름. */
  /** 대화가 한 큰 행동을 그 대화의 일지 어디에도 적지 않은 일지 (Stop 훅), 새것이 앞. */
  weakened?: readonly WeakenedFile[] | null;
  unreportedActions?: readonly UnreportedActionSignal[];
  /** 확인 명령이 실패한 채 끝난 오늘의 대화, 새것이 앞. */
  redEnds?: readonly RedEnd[];
  /** 대화 기록을 읽지 못한다(형식이 바뀌었다). */
  trailUnreadable?: boolean;
  /** 규칙 점검 — 다시 볼 까닭이 있을 때만 줄이 된다. */
  rules?: RulesHealth | null;
}

/** 같은 계획의 항목끼리 — 사람 몫이 열 개여도 계획마다 한 행이다. 순서는 처음 본 순서. */
function byPlan(items: readonly DigestItem[]): DigestItem[][] {
  const map = new Map<string, DigestItem[]>();
  for (const it of items) {
    const list = map.get(it.plan_id);
    if (list) list.push(it);
    else map.set(it.plan_id, [it]);
  }
  return [...map.values()];
}

export function buildExceptions(input: ExceptionInput): TodayException[] {
  const out: TodayException[] = [];
  for (const item of input.questions ?? []) {
    out.push({ kind: "question", key: `question:${item.id}`, item });
  }
  // 셸 위에서 무언가 도는 칸만(`busy`) — claude 가 `state=clear` 없이 죽으면 기다림 기록이 셸에 남는데, 그 칸은
  // 셸이 다시 앞이라 `busy` 가 거짓이다. 눌렀더니 빈 셸이던 줄이 섰다(창 제목 · Dock 셈 `waiting_in` 과 같은 규칙).
  // busy 를 잴 수 없는 곳은 백엔드가 상태 신호의 유무로 채워 종전과 같다(`Row::busy`).
  for (const session of input.terms ?? []) {
    if (session.alive && session.busy && session.status?.state === "blocked") {
      out.push({ kind: "waiting", key: `waiting:${session.id}`, session });
    }
  }
  // 앱 안 세션의 기다림(OSC 7501)은 눌러서 그 세션으로 가는 줄이라 그쪽이 있으면 훅 줄은 뺀다 —
  // 같은 claude 를 두 번 말하지 않게. 없으면 훅이 바깥 터미널의 기다림을 채운다.
  if (!out.some((ex) => ex.kind === "waiting")) {
    for (const item of input.hookWaiting ?? []) {
      out.push({ kind: "hookWaiting", key: `hook-waiting:${item.session_id}`, item });
    }
  }
  for (const plan of input.digest.plans) {
    if (plan.last_verdict && !plan.last_verdict.passed) {
      out.push({ kind: "verdict", key: `verdict:${plan.plan_id}`, plan, verdict: plan.last_verdict });
    }
  }
  // 계획의 확인 명령이 아니어도, 대화가 실패를 남기고 끝났으면 사람이 알아야 한다 — 다음 대화는 그 사실을 모른 채
  // 시작한다. 대화 하나에 한 줄.
  for (const end of input.redEnds ?? []) {
    out.push({ kind: "redEnd", key: `red-end:${end.receipt.conversation}`, end });
  }
  // 검증을 약하게 만든 변경 — 실패는 아니지만 다음 ✓ 가 무엇을 말하는지를 바꾼다(건너뛴 시험은 통과로 센다). 실패
  // 다음에 한 줄, 파일이 몇이든. 판정은 그대로다.
  if (input.weakened && input.weakened.length > 0) {
    out.push({ kind: "weakened", key: "weakened", files: [...input.weakened] });
  }
  // ✓ 였지만 그 뒤에 이 계획이 다룬 파일이 다시 저장됐다 — 그 ✓ 는 지금 코드를 말하지 않는다. 실패 다음.
  for (const plan of input.digest.plans) {
    if (plan.last_verdict?.passed && plan.stale_files.length > 0) {
      out.push({ kind: "stale", key: `stale:${plan.plan_id}`, plan, verdict: plan.last_verdict, files: plan.stale_files });
    }
  }
  // ✓ 가 다른 OS 에서 돌았고 이 기기에서는 그 뒤로 확인된 적이 없다 (`DigestPlan.verdict_from`) — 맥의 ✓ 는
  // 윈도우의 ✓ 가 아니다. 백엔드가 「통과 뒤 바뀜」과 겹치지 않게 한쪽만 준다.
  for (const plan of input.digest.plans) {
    if (plan.last_verdict?.passed && plan.verdict_from) {
      out.push({ kind: "elsewhere", key: `elsewhere:${plan.plan_id}`, plan, verdict: plan.last_verdict, os: plan.verdict_from });
    }
  }
  // 자동 모드가 막은 행동 — 그때 Claude 는 멈추지 않으니 기다림 아래, 판정 다음이다. 막은 것이 옳았는지와
  // 그 때문에 무엇이 안 됐는지는 사람이 본다. 30건이 막혀도 한 줄이다(화면은 볼 것에 비례한다).
  if (input.autoBlocked && input.autoBlocked.length > 0) {
    out.push({ kind: "autoBlocked", key: "auto-blocked", items: [...input.autoBlocked] });
  }
  // 명령이 적혀 있어 「증거 있음」 으로 접힐 일지라도, 그 명령이 대화의 실행 기록에 없으면 펼친다 —
  // 적힌 것과 돈 것이 다르다는 것은 사람이 볼 일이다. 사람이 「확인함」 을 누르면 내려간다.
  const unseen = new Map((input.unseenClaims ?? []).map((s) => [s.journal, s.commands] as const));
  for (const entry of input.entries) {
    if (input.verifiedLocally?.has(entry.relative_path)) continue;
    const commands = entry.verified_by_user ? undefined : unseen.get(entry.relative_path);
    if (evidenceStateOf(entry) === "missing" || commands) {
      out.push({ kind: "evidence", key: `evidence:${entry.relative_path}`, entry, ...(commands ? { unseen: commands } : {}) });
    }
  }
  // 반대 방향 — 했는데 안 적었다. 사람이 읽음 표시를 누른 일지는 내린다(누르면 일지가 고쳐져 백엔드도 내린다).
  const read = new Set(input.entries.filter((e) => e.verified_by_user).map((e) => e.relative_path));
  const actions = (input.unreportedActions ?? []).filter((s) => !read.has(s.journal) && !input.verifiedLocally?.has(s.journal));
  if (actions.length > 0) {
    out.push({ kind: "actions", key: "actions", signals: actions });
  }
  if (input.trailUnreadable) {
    out.push({ kind: "unreadable", key: "unreadable" });
  }
  if (input.unrecorded && input.unrecorded.length > 0) {
    out.push({ kind: "unrecorded", key: "unrecorded", files: [...input.unrecorded] });
  }
  if (input.silent && input.silent.length > 0) {
    out.push({ kind: "silent", key: "silent", signals: [...input.silent] });
  }
  for (const items of byPlan(input.digest.blocked)) {
    const first = items[0];
    out.push({ kind: "blocked", key: `blocked:${first.plan_id}`, planId: first.plan_id, planTitle: first.plan_title, items });
  }
  for (const items of byPlan(input.digest.needs_user)) {
    const first = items[0];
    out.push({ kind: "decision", key: `decision:${first.plan_id}`, planId: first.plan_id, planTitle: first.plan_title, items });
  }
  if (input.rules && input.rules.reasons.length > 0) {
    out.push({ kind: "rules", key: "rules", health: input.rules });
  }
  const lags = (input.lags ?? []).filter(canCatchUp);
  if (lags.length > 0) {
    out.push({ kind: "lag", key: "lag", lags });
  }
  if (input.plugin) {
    out.push({ kind: "plugin", key: "plugin", ...input.plugin });
  }
  return out;
}

/** 약화 종류의 차례 — 백엔드 표(`weakened_rules.json`)와 같다. 한 줄 요약이 이 순서로 선다. */
export const WEAKENED_KINDS: readonly WeakenedKind[] = ["skip", "shrink", "deleted", "swallow", "coverage"];

/** 종류마다의 합 — 0 인 종류는 싣지 않는다. */
export function weakenedTotals(files: readonly WeakenedFile[]): { kind: WeakenedKind; count: number }[] {
  const sum = new Map<WeakenedKind, number>();
  for (const f of files) for (const h of f.hits) sum.set(h.kind, (sum.get(h.kind) ?? 0) + h.count);
  return WEAKENED_KINDS.flatMap((kind) => {
    const count = sum.get(kind);
    return count ? [{ kind, count }] : [];
  });
}

const OS_LABEL: Record<string, string> = { mac: "macOS", windows: "Windows", linux: "Linux" };

/** 판정 줄 끝의 OS 표시(`mac`·`windows`·`linux`)를 사람이 읽는 이름으로. */
export function osLabel(os: string): string {
  return OS_LABEL[os] ?? os;
}

type ExceptionOf<K extends ExceptionKind> = Extract<TodayException, { kind: K }>;

/**
 * 오늘 화면의 세 자리 (화면 검사 {#today-split} · {#today-mine}).
 * - `first`  먼저 볼 것 — 지금 손댈 것(질문 · 기다림 · 실패 · 자동 모드가 막은 행동 · 일지 없는 변경 · 일지 없이 끝난 대화 · 막힘 · 플러그인).
 * - `unread` 검증 없이 끝난 일지 — 먼저 볼 것 아래 한 묶음(`UNREAD_LIMIT` 행 + 「N건 더」).
 * - `mine`   내 차례 — 계획에 적힌 사람 몫. 날마다 바뀌는 일이 아니라 날짜 줄의 수 하나로만 선다.
 * 키보드 순서(first → 「다음」 → 보이는 unread)는 화면이 쥔다. 배지는 `first` 만 센다(「다음」 행도 세지 않는다).
 */
export interface TodaySplit {
  first: TodayException[];
  unread: ExceptionOf<"evidence">[];
  mine: ExceptionOf<"decision">[];
}

export function splitExceptions(list: readonly TodayException[]): TodaySplit {
  const first: TodayException[] = [];
  const unread: ExceptionOf<"evidence">[] = [];
  const mine: ExceptionOf<"decision">[] = [];
  for (const ex of list) {
    if (ex.kind === "evidence") unread.push(ex);
    else if (ex.kind === "decision") mine.push(ex);
    else first.push(ex);
  }
  return { first, unread, mine };
}

/** 빨강으로 세는 행 — 확인 명령 실패(계획 · 대화) · 막힌 항목. 탭의 수와 하늘의 비가 같은 목록을 본다. */
export const RED_KINDS: ReadonlySet<string> = new Set(["verdict", "redEnd", "blocked"]);

/** 수에 넣지 않는 행 — 플러그인 새 판 · 규칙 다시 보기 · 뒤처진 프로젝트처럼 지금 손댈 일이 아닌 것. */
const NEUTRAL_KINDS: ReadonlySet<string> = new Set(["plugin", "rules", "lag"]);

/**
 * 「먼저 볼 것」 의 수가 세는 행 (11-23) — 오늘 카드 머리와 윗줄 탭 배지가 이 한 규칙으로 센다. 예전엔 머리는 플러그인
 * 행까지, 배지는 빼고 세서 같은 자리의 두 수가 달랐고, 그 차이를 「먼저 볼 것」 · 「손댈 것」 두 이름으로 갈라 말했다.
 */
export function countedExceptions<T extends { kind: string }>(rows: readonly T[]): T[] {
  return rows.filter((r) => !NEUTRAL_KINDS.has(r.kind));
}

/** plan-log 의 일지 열(`.oculpm/` 기준)을 일지 화면의 경로(일지 루트 기준)로. */
export function normalizeJournalRef(ref: string): string {
  return ref.replace(/^\.oculpm\//, "").replace(/^journal\//, "");
}

/** 검증 없이 끝난 일지 칸이 처음 보여 주는 행 수 — 나머지는 「N건 더」 가 숫자로 말한다(영수증 규칙 5). */
export const UNREAD_LIMIT = 5;

export type EvidenceCounts = Record<EvidenceState, number>;

function countEvidence(entries: readonly JournalEntrySummary[]): EvidenceCounts {
  const c: EvidenceCounts = { command: 0, confirmed: 0, missing: 0, none: 0 };
  for (const e of entries) c[evidenceStateOf(e)] += 1;
  return c;
}

export interface WorkGroup {
  /** 계획 id, 계획 밖이면 `OUTSIDE`. */
  key: string;
  planId: string | null;
  /** `null` = 「계획 밖」. */
  title: string | null;
  entries: JournalEntrySummary[];
  counts: EvidenceCounts;
}

export const OUTSIDE = "__outside__";

/**
 * 오늘 일지를 계획별로. 열쇠는 plan-log 의 일지 열(`digest.journal_plan`)이고, 한 일지가
 * 계획 둘에 걸리면 먼저 나온(최근 갱신) 계획에 둔다. 묶음 순서는 계획 순서, 「계획 밖」은 끝.
 */
export function groupByPlan(entries: readonly JournalEntrySummary[], digest: TodayDigest): WorkGroup[] {
  const planOf = new Map<string, { id: string; title: string }>();
  for (const link of digest.journal_plan) {
    const path = normalizeJournalRef(link.journal_ref);
    if (!planOf.has(path)) planOf.set(path, { id: link.plan_id, title: link.plan_title });
  }
  const groups = new Map<string, WorkGroup>();
  const order = digest.plans.map((p) => p.plan_id);
  for (const e of entries) {
    const plan = planOf.get(e.relative_path);
    const key = plan ? plan.id : OUTSIDE;
    let g = groups.get(key);
    if (!g) {
      g = { key, planId: plan?.id ?? null, title: plan?.title ?? null, entries: [], counts: { command: 0, confirmed: 0, missing: 0, none: 0 } };
      groups.set(key, g);
    }
    g.entries.push(e);
  }
  for (const g of groups.values()) g.counts = countEvidence(g.entries);
  const rank = (k: string) => (k === OUTSIDE ? Number.MAX_SAFE_INTEGER : order.indexOf(k) < 0 ? order.length : order.indexOf(k));
  return [...groups.values()].sort((a, b) => rank(a.key) - rank(b.key));
}

/**
 * 이만큼 이하면 다 보여 준다 — 3건 쓰는 사람에게 접힘은 클릭 하나를 더 시킬 뿐이다.
 * 이보다 많으면 묶음은 머리 한 줄로 접힌다. 검증 없는 일지는 「검증 없이 끝난 일지」 칸이
 * 이미 보여 주므로 여기서 다시 펼치지 않는다 — 같은 행이 두 번 섰다 (화면 검사 {#today-split}).
 * 묶음 머리는 그 수를 「위에 N」 으로만 말한다.
 */
export const FOLD_MIN = 8;

/** 묶음의 처음 모양 — 다 보임 / 머리 한 줄. */
export type GroupFold = "open" | "closed";

export function initialFold(totalToday: number): GroupFold {
  return totalToday <= FOLD_MIN ? "open" : "closed";
}

/** 다음에 잡을 것 — 최근 갱신된 계획부터 첫 `next`. */
export function firstNext(digest: TodayDigest | null): { plan: DigestPlan; item: DigestItem } | null {
  for (const plan of digest?.plans ?? []) {
    if (plan.next) return { plan, item: plan.next };
  }
  return null;
}

/** 워크데이(YYYYMMDD)의 로컬 자정 — 「오늘」 신호를 거르는 바닥. */
export function workdayStartMs(workday: string): number {
  const y = Number(workday.slice(0, 4));
  const m = Number(workday.slice(4, 6)) - 1;
  const d = Number(workday.slice(6, 8));
  return new Date(y, m, d).getTime();
}
