/**
 * 자동 영수증의 판정 — React 없이, 같은 입력이면 같은 답 (12-22 `{#receipt-ui}` · `{#red-end}`).
 *
 * 영수증은 일지가 아니지만 **같은 목록에 선다**: 일지를 남기지 않은 대화 하나가 줄 하나다. 목록 · j/k · 고르기는
 * 이미 일지 요약(`JournalEntrySummary`)의 경로로 돌아가므로, 영수증은 `receipt:<대화 번호>` 를 경로로 갖는 요약이
 * 되어 그 길을 그대로 탄다(`receiptEntry`). 디스크에 그런 일지는 없다 — 여는 쪽은 `conversationOfPath` 로 먼저 가른다.
 */
import type { CheckRun, ConversationReceipt, JournalEntrySummary } from "@/lib/bindings";
import { compareIsoDesc } from "@/lib/format";
import { localIsoDate } from "@/lib/workday";
import type { JournalDay } from "./useJournalDays";

const PREFIX = "receipt:";

export function receiptPath(conversation: string): string {
  return `${PREFIX}${conversation}`;
}

/** 이 경로가 영수증이면 그 대화 번호, 일지면 `null`. */
export function conversationOfPath(path: string | null | undefined): string | null {
  return path?.startsWith(PREFIX) ? path.slice(PREFIX.length) : null;
}

/** 대화의 이름 — Claude 가 붙인 제목, 없으면 마지막 커밋의 제목, 그것도 없으면 첫 파일. */
export function receiptTitle(r: ConversationReceipt, untitled: string): string {
  return r.title || r.commits[r.commits.length - 1]?.subject || r.files[0] || untitled;
}

/** 기록의 시각(UTC)을 일지의 시각과 같은 꼴(이 기기의 벽시계)로 — 목록은 이 글에서 시각을 잘라 쓴다. */
function localStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const two = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, "0");
  const off = -d.getTimezoneOffset();
  const clock = `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
  return `${localIsoDate(d)}T${clock}${off < 0 ? "-" : "+"}${two(off / 60)}:${two(off % 60)}`;
}

/** 목록에 세울 요약. 검증을 요구하지 않는 종류라 「검증 없음」 으로 꾸짖지 않는다 — 앱이 읽은 것이지 주장이 아니다. */
export function receiptEntry(r: ConversationReceipt, untitled: string): JournalEntrySummary {
  return {
    relative_path: receiptPath(r.conversation),
    workday: r.workday ?? "",
    type: "chore",
    slug: r.conversation,
    status: "done",
    difficulty: null,
    title: receiptTitle(r, untitled),
    checkbox: null,
    session_id: r.conversation,
    agent_id: "claude-code",
    agent_version: r.model,
    verified_by_user: false,
    verified_stale: false,
    evidence: 0,
    created_at: localStamp(r.ended_at ?? ""),
    updated_at: null,
    tags: [],
    files_count: r.files.length + r.files_more,
    parse_ok: true,
    parse_warnings: [],
  };
}

/** 일지를 남기지 않은 대화 — 일지가 있으면 그 일지가 대화를 대신한다(대화 하나는 한 번만 선다). */
export function unwritten(rows: readonly ConversationReceipt[]): ConversationReceipt[] {
  return rows.filter((r) => r.journals.length === 0 && r.workday);
}

/** 날짜 묶음에 영수증을 끼운다. `since` 보다 앞선 날은 끼우지 않는다 — 아직 못 받은 쪽의 날이다. */
export function withReceipts(
  days: readonly JournalDay[],
  rows: readonly ConversationReceipt[],
  untitled: string,
  since: string | null = null,
): JournalDay[] {
  const byDay = new Map<string, JournalEntrySummary[]>(days.map((d) => [d.workday, [...d.entries]]));
  for (const r of unwritten(rows)) {
    const day = r.workday as string;
    if (since != null && day < since) continue;
    const list = byDay.get(day);
    if (list) list.push(receiptEntry(r, untitled));
    else byDay.set(day, [receiptEntry(r, untitled)]);
  }
  return [...byDay.entries()]
    .map(([workday, entries]) => ({ workday, entries: entries.sort((a, b) => compareIsoDesc(a.created_at, b.created_at)) }))
    .sort((a, b) => b.workday.localeCompare(a.workday));
}

export type ChecksState = "pass" | "fail" | "none";

/** 대화의 확인 결과 하나 — 하나라도 실패면 실패, 돌린 것이 전부 통과면 통과. 모르는 것이 섞이면 말하지 않는다. */
export function checksState(r: Pick<ConversationReceipt, "checks">): ChecksState {
  if (r.checks.some((c) => c.ok === false)) return "fail";
  return r.checks.length > 0 && r.checks.every((c) => c.ok === true) ? "pass" : "none";
}

/** 이만큼 조용해야 끝난 대화로 본다 — 고치는 도중의 실패는 실패가 아니다. */
const SETTLED_MS = 10 * 60_000;

export interface RedEnd {
  receipt: ConversationReceipt;
  checks: CheckRun[];
}

const ms = (iso: string | null): number => (iso ? Date.parse(iso) : Number.NaN);

/**
 * 확인 명령이 실패한 채 끝난 오늘의 대화. 그 뒤에 **다른 대화**에서 같은 종류가 통과했으면 내린다. 결과를 모르는
 * 명령(종료 코드가 가려짐)은 실패로도 통과로도 치지 않는다.
 */
export function redEnds(rows: readonly ConversationReceipt[], workday: string | null, now: number): RedEnd[] {
  const passedAfter = (kind: string, at: number) =>
    rows.some((r) => r.checks.some((c) => c.ok === true && c.kinds.includes(kind) && ms(c.at) > at));
  return rows
    .filter((r) => r.workday === workday && now - ms(r.ended_at) >= SETTLED_MS)
    .map((receipt) => ({
      receipt,
      checks: receipt.checks.filter((c) => c.ok === false && c.kinds.some((k) => !passedAfter(k, ms(c.at)))),
    }))
    .filter((x) => x.checks.length > 0);
}
