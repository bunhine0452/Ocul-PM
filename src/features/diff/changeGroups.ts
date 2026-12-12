// 변경 화면의 순수 모델 (4.0) — 변경 파일을 「일지에 있음」 / 「기록 없음」 둘로 가른다.
// 렌더와 분리해 두는 이유: j/k 이동 순서가 목록에 보이는 순서와 같은 소스여야 하는데, 그 계약을
// 컴포넌트 안에 두면 테스트할 수가 없다.

import { evidenceStateOf } from "@/features/oculpm/evidenceState";
import { normalizeJournalRef } from "@/features/oculpm/useJournalPlanLinks";
import type { ChangeGroup, JournalEntrySummary } from "@/lib/bindings";
import type { RecentChange } from "@/lib/recentChangesStore";

/**
 * 일지·플랜 제목에서 마크다운 마커를 걷어낸다. 제목은 파일에 적힌 그대로라
 * `# ◎ ACP 에이전트 패널` / `한 프로젝트에서 **대화 여러 개**` 처럼 문법 기호를
 * 달고 온다 — 한 줄로 줄여 놓으면 닫는 `**` 가 잘려 나가 더 지저분해진다.
 */
export function cleanTitle(raw: string): string {
  return raw
    .replace(/^\s*#{1,6}\s+/, "")
    .replace(/^\s*[-*+]\s+/, "")
    .replace(/^\s*\[[ xX]\]\s*/, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*/g, "")
    .trim();
}

export interface ChangeBuckets {
  /**
   * 묶음 정보가 있는가. `false` 면(아직 오는 중이거나 조회가 실패했다) 어느 파일도 「기록 없음」 이라고
   * 말하지 않는다 — 모르는 것을 단언하면 이 화면의 약속(믿지 말고 보라)이 거짓이 된다.
   */
  known: boolean;
  /** 어느 일지에도 없는 파일 — 최근 변경이 위. */
  unrecorded: string[];
  /** 일지에 있는 묶음 (최신 일지가 위, 백엔드 순서) — 현재 변경 목록에 남은 파일만. */
  groups: ChangeGroup[];
}

/** `changes` 는 오래된 것이 앞이다 (`mergeChanges`) — 보여 줄 때는 뒤집어 최근이 위. */
export function splitChanges(groups: ChangeGroup[] | null, changes: readonly RecentChange[]): ChangeBuckets {
  if (!groups) return { known: false, unrecorded: [], groups: [] };
  const present = new Set(changes.map((c) => c.path));
  const rank = new Map(changes.map((c, i) => [c.path, i] as const));
  const recorded: ChangeGroup[] = [];
  let unrecorded: string[] = [];
  for (const g of groups) {
    const files = g.files.filter((p) => present.has(p));
    if (g.entry_path == null) {
      unrecorded = files;
    } else if (files.length > 0) {
      recorded.push({ ...g, files });
    }
  }
  unrecorded = [...unrecorded].sort((a, b) => (rank.get(b) ?? 0) - (rank.get(a) ?? 0));
  return { known: true, unrecorded, groups: recorded };
}

const NONE: ReadonlySet<string> = new Set();

/**
 * 목록을 바꾸는 접기 · 층 — 끝에 접히는 「본 것」(11-23 내가 본 뒤로) · 「생성된 파일」 · 「검증 선 일지」(12-12),
 * 그리고 맨 위로 빠지는 시험 · CI(12-12 #review-order). 넷 다 제자리에서 빠진다.
 */
export interface ListFolds {
  generated?: ReadonlySet<string>;
  generatedOpen?: boolean;
  /** 본 것 — 지금 고른 파일은 빼고 넘긴다(고른 줄이 눈앞에서 사라지지 않게). 생성 파일이면 생성 줄이 이긴다. */
  viewed?: ReadonlySet<string>;
  viewedOpen?: boolean;
  /** 맨 위 층(시험 · CI) — 이 경로들은 일지 없음 · 일지 묶음 자리에서 빠져 목록 맨 위에 선다. */
  lead?: ReadonlySet<string>;
  /** 검증 선 일지(묶음 열쇠) — 자리에서 빠져 끝의 「검증 선 일지 N」 한 줄로 접힌다. */
  proven?: ReadonlySet<string>;
  provenOpen?: boolean;
}

/** 맨 위 층(시험 · CI)의 파일들 — 원래 서던 차례대로, 본 것 · 생성 파일은 빼고. */
export function leadPaths(buckets: ChangeBuckets, changes: readonly RecentChange[], folds: ListFolds = {}): string[] {
  const lead = folds.lead ?? NONE;
  if (lead.size === 0) return [];
  const generated = folds.generated ?? NONE;
  const viewed = folds.viewed ?? NONE;
  const order = buckets.known
    ? [...buckets.unrecorded, ...buckets.groups.flatMap((g) => g.files)]
    : changes.map((c) => c.path).reverse();
  return [...new Set(order)].filter((p) => lead.has(p) && !generated.has(p) && !viewed.has(p));
}

/**
 * 화면에 보이는 순서의 파일 경로들 — j/k 이동이 따른다. 시험 · CI 가 맨 위, 그다음 일지 없음, 펼친 묶음의 파일.
 * 본 파일 · 잠금 · 생성 파일 · 검증 선 일지는 제자리에서 빠지고, 끝의 접힌 줄을 펼쳤을 때만 그 차례로 선다.
 */
export function visiblePaths(
  buckets: ChangeBuckets,
  changes: readonly RecentChange[],
  open: ReadonlySet<string>,
  folds: ListFolds = {},
): string[] {
  const generated = folds.generated ?? NONE;
  const viewed = folds.viewed ?? NONE;
  const lead = folds.lead ?? NONE;
  const proven = folds.proven ?? NONE;
  const keep = (p: string) => !generated.has(p) && !viewed.has(p) && !lead.has(p);
  const filesOf = (g: ChangeGroup) => (open.has(groupKey(g)) ? g.files.filter(keep) : []);
  const rows = [...leadPaths(buckets, changes, folds)];
  if (!buckets.known) rows.push(...changes.map((c) => c.path).reverse().filter(keep));
  else {
    rows.push(...buckets.unrecorded.filter(keep));
    rows.push(...buckets.groups.filter((g) => !proven.has(groupKey(g))).flatMap(filesOf));
    if (folds.provenOpen) rows.push(...buckets.groups.filter((g) => proven.has(groupKey(g))).flatMap(filesOf));
  }
  if (folds.viewedOpen) rows.push(...viewedPaths(buckets, changes, generated, viewed));
  if (folds.generatedOpen) rows.push(...generatedPaths(buckets, changes, generated));
  return rows;
}

/** 끝의 「본 것」 에 접힌 파일들 — 원래 서던 차례대로. 생성 파일은 생성 줄에 둔다. */
export function viewedPaths(
  buckets: ChangeBuckets,
  changes: readonly RecentChange[],
  generated: ReadonlySet<string>,
  viewed: ReadonlySet<string>,
): string[] {
  if (viewed.size === 0) return [];
  const order = buckets.known
    ? [...buckets.unrecorded, ...buckets.groups.flatMap((g) => g.files)]
    : changes.map((c) => c.path).reverse();
  return order.filter((p) => viewed.has(p) && !generated.has(p));
}

/** 끝의 「생성된 파일」 에 접힌 파일들 — 원래 서던 차례대로(일지 없음 → 일지 묶음, 모르면 최신 먼저). */
export function generatedPaths(
  buckets: ChangeBuckets,
  changes: readonly RecentChange[],
  generated: ReadonlySet<string>,
): string[] {
  if (generated.size === 0) return [];
  const order = buckets.known
    ? [...buckets.unrecorded, ...buckets.groups.flatMap((g) => g.files)]
    : changes.map((c) => c.path).reverse();
  return order.filter((p) => generated.has(p));
}

export function groupKey(g: ChangeGroup): string {
  return g.entry_path ?? "__untracked";
}

const NO_PLANS: ReadonlySet<string> = new Set();

/**
 * 묶음의 차례 (11-15 #diff-viewed → 12-12 #review-order) — 확인 명령이 실패한 계획에 걸린 일지 → 검증 없음 →
 * 나머지 → 검증 선 일지(명령 증거 · 지금 내용을 읽음). 두 번째 예외(검증 없는 일지)가 접힌 묶음 메타 끝 작은
 * 글자로만 서서, 차례로도 선택으로도 앞에 서지 않던 때가 있었다. 같은 칸 안은 백엔드 차례(최신 일지 먼저) 그대로.
 * 실패한 계획은 묶음의 `plan_refs`(계획 기록의 일지 연결)로 안다 — `failedPlans` 는 오늘 집계의 실패한 계획 id.
 */
export function groupRank(
  g: ChangeGroup,
  summary: JournalEntrySummary | undefined,
  failedPlans: ReadonlySet<string> = NO_PLANS,
): number {
  if (g.plan_refs.some((r) => failedPlans.has(r.plan_id))) return 0;
  const state = summary ? evidenceStateOf(summary) : null;
  if (state === "missing") return 1;
  if (state === "command" || state === "confirmed" || (!summary && g.verified_by_user && !g.verified_stale)) return 3;
  return 2;
}

const summaryIn = (entries: ReadonlyMap<string, JournalEntrySummary>, g: ChangeGroup) =>
  g.entry_path ? entries.get(normalizeJournalRef(g.entry_path)) : undefined;

export function sortGroups(
  groups: readonly ChangeGroup[],
  entries: ReadonlyMap<string, JournalEntrySummary>,
  failedPlans: ReadonlySet<string> = NO_PLANS,
): ChangeGroup[] {
  return groups
    .map((g, i) => ({ g, i, rank: groupRank(g, summaryIn(entries, g), failedPlans) }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((x) => x.g);
}

/** 검증 없는 묶음의 열쇠들 — 처음 펼쳐 둔다. 합치기 전 점검의 「검증 없음」 수다. */
export function missingGroupKeys(
  groups: readonly ChangeGroup[],
  entries: ReadonlyMap<string, JournalEntrySummary>,
): string[] {
  return groups
    .filter((g) => {
      const s = summaryIn(entries, g);
      return g.entry_path != null && s != null && evidenceStateOf(s) === "missing";
    })
    .map(groupKey);
}

/** 확인 명령이 실패한 계획에 걸린 묶음의 열쇠들 — 맨 앞에 서고 처음 펼쳐 둔다. */
export function failedGroupKeys(groups: readonly ChangeGroup[], failedPlans: ReadonlySet<string>): string[] {
  if (failedPlans.size === 0) return [];
  return groups.filter((g) => g.entry_path && g.plan_refs.some((r) => failedPlans.has(r.plan_id))).map(groupKey);
}

/** 검증 선 묶음의 열쇠들 — 끝의 「검증 선 일지 N」 한 줄로 접힌다(일이 증거와 함께면 한 줄로). */
export function provenGroupKeys(
  groups: readonly ChangeGroup[],
  entries: ReadonlyMap<string, JournalEntrySummary>,
  failedPlans: ReadonlySet<string> = NO_PLANS,
): string[] {
  return groups.filter((g) => g.entry_path && groupRank(g, summaryIn(entries, g), failedPlans) === 3).map(groupKey);
}

/**
 * 처음 고를 파일 — 맨 위 층(시험 · CI)의 첫 파일, 없으면 일지 없는 첫 파일, 그다음 예외 묶음(실패한 계획 · 검증
 * 없음)의 첫 파일, 그것도 없으면 가장 최근에 바뀐 파일. 목록 맨 위와 처음 고르기가 같은 차례다. 끝에 접힌 생성
 * 파일은 고르지 않는다(고르면 접은 줄이 다시 펼쳐진다).
 */
export function firstPick(
  buckets: ChangeBuckets,
  missing: ReadonlySet<string>,
  generated: ReadonlySet<string>,
  changes: readonly RecentChange[] = [],
  lead: readonly string[] = [],
): string | null {
  const keep = (p: string) => !generated.has(p);
  const top = lead.find(keep);
  if (top) return top;
  const loose = buckets.unrecorded.find(keep);
  if (loose) return loose;
  for (const g of buckets.groups) {
    if (!missing.has(groupKey(g))) continue;
    const f = g.files.find(keep);
    if (f) return f;
  }
  return [...changes].reverse().find((c) => keep(c.path))?.path ?? null;
}

/** 에이전트에게 붙여 넣을 「이 변경을 일지로 남겨 달라」 요청에 싣는 파일 수의 상한. */
const REQUEST_FILE_CAP = 40;

/**
 * 「기록 요청 복사」 가 클립보드에 넣는 글. 문장은 호출자가 i18n 으로 넘기고(`intro`·`more`),
 * 여기서는 파일 줄을 붙이는 것만 한다 — 영어 모드에 한국어가 새지 않게.
 */
export function recordRequestText(
  files: readonly string[],
  intro: string,
  more: (n: number) => string,
): string {
  const shown = files.slice(0, REQUEST_FILE_CAP);
  const lines = shown.map((p) => `- ${p}`);
  if (files.length > shown.length) lines.push(`- ${more(files.length - shown.length)}`);
  return `${intro}\n\n${lines.join("\n")}`;
}
