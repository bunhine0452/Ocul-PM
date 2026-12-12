import { memo, useMemo, type Ref } from "react";
import { CheckMark, ChevronDown, ChevronRight } from "@/components/Icons";
import { evidenceStateOf, saysUnchecked } from "@/features/oculpm/evidenceState";
import { timeLabel } from "@/features/oculpm/JournalRow";
import { TRIGGER_META } from "@/features/oculpm/triggerMeta";
import { normalizeJournalRef } from "@/features/oculpm/useJournalPlanLinks";
import { useT, type Lang } from "@/i18n";
import type { ChangeGroup, EntryType, JournalEntrySummary, WeakenedHit, WeakenedKind } from "@/lib/bindings";
import { splitPath } from "@/lib/filePath";
import { workdayDate } from "@/lib/workdayLabel";
import type { ChangeOp, RecentChange } from "@/lib/recentChangesStore";
import { cleanTitle, generatedPaths, groupKey, leadPaths, viewedPaths, type ChangeBuckets } from "./changeGroups";
import type { ViewState } from "./diffSessionStore";

// 변경 화면의 왼쪽 목록 (4.0). 「기록 없음」 이 먼저다 — 어느 일지에도 없는 변경이 이 화면의 예외이고,
// 사람이 먼저 봐야 하는 것이다. 그다음 「일지에 있음」 이 일지별로 묶여 선다 (펼치면 그 파일들).
// 11-15: 검증 없는 묶음이 먼저 펼쳐져 서고(차례는 화면이 정한다), 잠금 · 생성 파일은 끝의 접힌 한 줄로
// 가고, 행 끝이 메모 수와 「본 뒤 바뀜」 을 말한다. 본 파일은 흐리게 선다.
// 11-23 「내가 본 뒤로」: 본 뒤 바뀌지 않은 파일은 자리에서 빠져 끝의 「본 것 N」 한 줄로 접힌다 — 하루 동안 쌓인
// 변경에서 그 뒤 바뀐 것만 펼쳐 남는다. 다 본 일지 묶음은 묶음 줄째 접힌다.
// 12-12 검토 순서(#review-order): 시험 · CI 설정 파일이 맨 위 층으로 빠지고(「통과」 를 정하는 파일), 검증 선 일지는
// 끝의 「검증 선 일지 N」 한 줄로 접힌다 — 일이 증거와 함께면 한 줄로. 묶음의 차례는 화면이 정한다(`sortGroups`).
// 12-13 시안 2판(#diff-terminal-settings): 묶음 머리는 한 모양(`.sec-head` — 이름 + 수)이고, 일지 묶음은 차례 그대로
// 「확인 명령이 실패한 일지」 · 「검증 없는 일지」 · 「일지에 있음」 세 칸으로 갈려 선다(칩 머리 둘이던 것). 검증을 약하게 만든
// 파일은 그 줄 아래 한 줄에 「약화」 칩과 무엇이 몇 개인지.

const NO_FOLD: ReadonlySet<string> = new Set();

const OP_KEY = { A: "diff.opAdded", M: "diff.opModified", D: "diff.opDeleted" } as const;

/** 약화 종류의 말 — 오늘 화면의 한 줄 요약과 같은 사전 값(`today.weakened.*`). 차례는 백엔드 표 그대로다. */
const WEAK_KEY: Record<WeakenedKind, "today.weakened.skip" | "today.weakened.shrink" | "today.weakened.deleted" | "today.weakened.swallow" | "today.weakened.coverage"> = {
  skip: "today.weakened.skip",
  shrink: "today.weakened.shrink",
  deleted: "today.weakened.deleted",
  swallow: "today.weakened.swallow",
  coverage: "today.weakened.coverage",
};

interface ChangeFileListProps {
  changes: readonly RecentChange[];
  buckets: ChangeBuckets;
  /** 일지 요약 (증거 등급) — 키는 일지의 저널 기준 경로. */
  entries: ReadonlyMap<string, JournalEntrySummary>;
  selected: string | null;
  open: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onSelect: (path: string) => void;
  listRef: Ref<HTMLDivElement>;
  /** 잠금 · 생성 파일 — 자리에서 빠져 끝의 「생성된 파일 N개」 로. */
  generated: ReadonlySet<string>;
  generatedOpen: boolean;
  onToggleGenerated: () => void;
  /**
   * 「내가 본 뒤로」(11-23) — 본 뒤 바뀌지 않은 파일. 자리에서 빠져 끝의 「본 것 N」 한 줄로 접힌다(영수증 규칙 5).
   * 지금 고른 파일은 빼고 넘긴다 — 봤음을 누른 줄이 눈앞에서 사라지지 않고, 다른 파일로 옮기면 접힌다.
   */
  viewedFold?: ReadonlySet<string>;
  viewedOpen?: boolean;
  onToggleViewedFold?: () => void;
  viewStateOf: (path: string) => ViewState;
  noteCounts: ReadonlyMap<string, number>;
  /** 최근 커밋을 보는 중이면 그 커밋 — 목록 머리에 「a1b2c3d · 제목」. */
  commit: { short_sha: string; subject: string } | null;
  /** 본 것 n/m — 하나라도 봤을 때만. */
  viewedCount: { n: number; m: number } | null;
  /**
   * 볼 것이 없다(11-22) — 일지 없는 변경이 없고 모든 묶음에 검증이 섰다. 목록 머리에 그 한 줄을 세운다:
   * 파일 200개가 바뀐 날 「검증 없음」 이 하나도 없는지 묶음 메타를 다 훑어야 알 수 있었다.
   */
  allClear?: boolean;
  /** 맨 위 층(시험 · CI) — 자리에서 빠져 목록 맨 위 「시험 · CI」 에 선다. */
  lead?: ReadonlySet<string>;
  /** 검증 선 묶음의 열쇠 — 끝의 「검증 선 일지 N」 한 줄로 접힌다. 고른 파일의 묶음은 빼고 넘긴다. */
  proven?: ReadonlySet<string>;
  provenOpen?: boolean;
  onToggleProven?: () => void;
  /** 확인 명령이 실패한 계획에 걸린 묶음 · 검증 없는 묶음의 열쇠 — 일지 묶음을 세 칸으로 가른다(차례는 이미 그 차례다). */
  failed?: ReadonlySet<string>;
  missing?: ReadonlySet<string>;
  /** 검증을 약하게 만든 파일 → 무엇이 몇 개 — 그 파일 줄 아래 한 줄. */
  weakened?: ReadonlyMap<string, readonly WeakenedHit[]>;
}

const NO_WEAK: ReadonlyMap<string, readonly WeakenedHit[]> = new Map();

/** 묶음 머리 — 이름과 수 한 줄(`.sec-head`). 수는 기계 글씨(영수증 규칙 2 · 5). */
function SecHead({ label, count, title }: { label: string; count: string; title?: string }) {
  return (
    <h3 className="sec-head chg-bh" title={title}>
      <span>{label}</span>
      <span className="chg-gc">{count}</span>
    </h3>
  );
}

/**
 * 오늘이면 시각만, 아니면 날짜와 시각 — 시각만 mono 로 그린다(영수증 규칙 2, 날짜는 사람 말). 날짜 말은 일지 목록 ·
 * 상세와 같은 함수(`workdayDate`)다 — 영어에서 여기만 「11/14」 로 적었다(11-15 RC-23).
 */
function stamp(iso: string | null, lang: Lang): { day: string | null; time: string } | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T/.exec(iso);
  if (!m) return null;
  const today = new Date();
  const same =
    Number(m[1]) === today.getFullYear() && Number(m[2]) === today.getMonth() + 1 && Number(m[3]) === today.getDate();
  return { day: same ? null : workdayDate(`${m[1]}${m[2]}${m[3]}`, lang), time: timeLabel(iso) };
}

/** 파일 한 줄 — 바뀐 종류(M · A · D) · 경로 · 메모 수 · 본 뒤 바뀜 · 시각 (화면 검사 #diff-rows). */
const FileRow = memo(function FileRow({
  path,
  change,
  nested,
  active,
  view,
  notes,
  weak,
  onSelect,
}: {
  path: string;
  change: RecentChange | undefined;
  nested: boolean;
  active: boolean;
  view: ViewState;
  notes: number;
  /** 약화 한 줄(「건너뛰기 2 · 시험 줄 −14」) — 없으면 줄이 없다. */
  weak: string | null;
  onSelect: (path: string) => void;
}) {
  const { t } = useT();
  const op: ChangeOp = change?.op ?? "M";
  const { dir, base } = splitPath(path, "", 3);
  // 시각은 이 앱이 본 변경에만 있다 (`ts: 0` 은 git 이 준 바탕 — 언제인지 모른다).
  const when = change && change.ts > 0 ? new Date(change.ts).toTimeString().slice(0, 5) : "";
  return (
    <button
      type="button"
      className={"chg-item" + (nested ? " nested" : "") + (view === "viewed" ? " is-viewed" : "")}
      data-path={path}
      aria-current={active ? "true" : undefined}
      onClick={() => onSelect(path)}
      title={path}
    >
      <span className="chg-r1">
        <span className="chg-op" data-op={op} title={t(OP_KEY[op])} aria-label={t(OP_KEY[op])}>
          {op}
        </span>
        <span className="chg-name">
          {dir ? <span className="chg-dir"><bdi>{dir}</bdi></span> : null}
          <span className="chg-base">{base}</span>
        </span>
        {notes > 0 || view === "changed" || when ? (
          <span className="chg-end">
            {notes > 0 ? (
              <span className="chg-notes" title={t("diff.notes.count", { n: notes })}>
                {notes}
              </span>
            ) : null}
            {view === "changed" ? (
              <span className="chg-changed" role="img" aria-label={t("diff.changedSinceViewed")} title={t("diff.changedSinceViewed")} />
            ) : null}
            {when ? <span className="chg-when">{when}</span> : null}
          </span>
        ) : null}
      </span>
      {weak ? (
        <span className="chg-sub">
          <span className="chip warn">{t("today.check.kind.weakened")}</span>
          <span className="chg-sub-what">{weak}</span>
        </span>
      ) : null}
    </button>
  );
});

export function ChangeFileList({
  changes,
  buckets,
  entries,
  selected,
  open,
  onToggle,
  onSelect,
  listRef,
  generated,
  generatedOpen,
  onToggleGenerated,
  viewedFold = NO_FOLD,
  viewedOpen = false,
  onToggleViewedFold,
  viewStateOf,
  noteCounts,
  commit,
  viewedCount,
  allClear = false,
  lead = NO_FOLD,
  proven = NO_FOLD,
  provenOpen = false,
  onToggleProven,
  failed = NO_FOLD,
  missing = NO_FOLD,
  weakened = NO_WEAK,
}: ChangeFileListProps) {
  const { t, lang } = useT();
  const weakLine = (path: string): string | null => {
    const hits = weakened.get(path);
    return hits && hits.length > 0 ? hits.map((h) => t(WEAK_KEY[h.kind], { n: h.count })).join(" · ") : null;
  };
  const byPath = useMemo(() => new Map(changes.map((c) => [c.path, c] as const)), [changes]);
  const keep = (p: string) => !generated.has(p) && !viewedFold.has(p) && !lead.has(p);
  const genList = generatedPaths(buckets, changes, generated);
  const seenList = viewedPaths(buckets, changes, generated, viewedFold);
  const leadList = leadPaths(buckets, changes, { lead, generated, viewed: viewedFold });

  const fileRow = (path: string, nested: boolean) => (
    <FileRow
      key={path}
      path={path}
      change={byPath.get(path)}
      nested={nested}
      active={path === selected}
      view={viewStateOf(path)}
      notes={noteCounts.get(path) ?? 0}
      weak={weakLine(path)}
      onSelect={onSelect}
    />
  );

  const groupRow = (g: ChangeGroup) => {
    // 파일을 다 봤으면 묶음 줄도 끝의 「본 것」 으로 간다 — 남은 것만 펼친다. 맨 위 층으로 간 파일도 뺀다.
    const left = g.files.filter((p) => !viewedFold.has(p) && !lead.has(p)).length;
    if (left === 0) return null;
    const key = groupKey(g);
    const isOpen = open.has(key);
    const summary = g.entry_path ? entries.get(normalizeJournalRef(g.entry_path)) : undefined;
    const kind = TRIGGER_META[(g.entry_type ?? "chore") as EntryType] ?? TRIGGER_META.chore;
    const state = summary ? evidenceStateOf(summary) : null;
    const when = stamp(g.created_at, lang);
    return (
      <div className="chg-group" key={key}>
        <button type="button" className="chg-item chg-grp" aria-expanded={isOpen} onClick={() => onToggle(key)}>
          <span className="chg-r1">
            {isOpen ? <ChevronDown size={11} aria-hidden="true" /> : <ChevronRight size={11} aria-hidden="true" />}
            <span className="chg-ti">{cleanTitle(g.entry_title ?? "") || g.entry_path}</span>
            <span className="chg-count">{left}</span>
          </span>
          <span className="chg-meta">
            {t(kind.labelKey)}
            {when ? (
              <>
                {when.day ? ` · ${when.day} ` : " · "}
                <span className="chg-when">{when.time}</span>
              </>
            ) : null}
            {state === "command" ? <span className="chg-ok"> · ✓ {t("diff.evidence.command")}</span> : null}
            {state === "confirmed" ? <span className="chg-ok"> · ✓ {t("entry.verified")}</span> : null}
            {/* 출처(11-23) — 검증을 적었지만 돌린 명령이 없으면 에이전트의 말뿐이다: 일지 목록 · 상세와 같은 말. */}
            {state === "missing" ? (
              <span
                className="chg-warn"
                title={
                  summary?.evidence !== 1
                    ? undefined
                    : saysUnchecked(summary)
                      ? t("journal.evidence.saysUncheckedTitle")
                      : t("journal.evidence.wordsTitle")
                }
              >
                {" · "}
                {summary?.evidence !== 1
                  ? t("journal.evidence.missing")
                  : saysUnchecked(summary)
                    ? t("journal.verify.saysUnchecked")
                    : t("journal.verify.noCommand")}
              </span>
            ) : null}
          </span>
        </button>
        {isOpen ? g.files.filter(keep).map((p) => fileRow(p, true)) : null}
      </div>
    );
  };

  // 자리에 남은 파일 — 본 것 · 시험 · CI 로 간 파일은 빼고 센다(묶음 줄의 수와 같은 셈).
  const leftOf = (g: ChangeGroup) => g.files.filter((p) => !viewedFold.has(p) && !lead.has(p)).length;
  const shownGroups = buckets.groups.filter((g) => leftOf(g) > 0);
  const provenGroups = shownGroups.filter((g) => proven.has(groupKey(g)));
  // 일지 묶음 세 칸 — 묶음은 이미 그 차례(실패 → 검증 없음 → 나머지, `sortGroups`)라 가르기만 해도 j · [ ] 의 차례와 같다.
  const rest = shownGroups.filter((g) => !proven.has(groupKey(g)));
  const isFailed = (g: ChangeGroup) => failed.has(groupKey(g));
  const isMissing = (g: ChangeGroup) => !isFailed(g) && missing.has(groupKey(g));
  const kinds: Array<{ id: string; label: string; groups: ChangeGroup[] }> = [
    { id: "failed", label: t("diff.failedHead"), groups: rest.filter(isFailed) },
    { id: "missing", label: t("diff.missingHead"), groups: rest.filter(isMissing) },
    { id: "recorded", label: t("diff.recorded.label"), groups: rest.filter((g) => !isFailed(g) && !isMissing(g)) },
  ];
  const filesOf = (gs: readonly ChangeGroup[]) => t("diff.groupFiles", { n: gs.reduce((n, g) => n + leftOf(g), 0) });

  return (
    <div className="chg-list" ref={listRef} role="region" aria-label={t("diff.changedFiles")}>
      {commit || viewedCount ? (
        <div className="chg-lh">
          {commit ? (
            <span className="chg-commit" title={commit.subject}>
              <span className="mono">{commit.short_sha}</span>
              <span className="chg-commit-sub"> · {commit.subject}</span>
            </span>
          ) : null}
          {viewedCount ? (
            <span className="chg-viewed">
              {t("diff.viewedHead")} <span className="mono">{viewedCount.n}/{viewedCount.m}</span>
            </span>
          ) : null}
        </div>
      ) : null}
      {allClear ? (
        // 회색 ✓ 한 줄 — 통과는 색으로 외치지 않는다(영수증 규칙 1). 오늘의 「지금은 볼 것이 없어요」 와 같은 자리의 말.
        <p className="chg-clear">
          <CheckMark size={13} aria-hidden="true" />
          <span>{t("diff.allClear")}</span>
        </p>
      ) : null}
      {leadList.length > 0 ? (
        <section aria-label={t("diff.lead.label")}>
          <SecHead label={t("diff.lead.label")} count={String(leadList.length)} title={t("diff.lead.title")} />
          {leadList.map((p) => fileRow(p, false))}
        </section>
      ) : null}
      {buckets.known ? (
        <>
          {/* 자리에 남은 줄이 없으면(전부 시험 · CI 로 갔거나 끝으로 접혔다) 머리만 홀로 서지 않는다 — 수는 점검 줄이 말한다. */}
          {buckets.unrecorded.some(keep) ? (
            <section aria-label={t("diff.unrecorded.label")}>
              {/* 수는 일지 없는 변경 전부 — 끝으로 접은 잠금 · 생성 파일도 센다. */}
              <SecHead label={t("diff.unrecorded.head")} count={String(buckets.unrecorded.length)} />
              {buckets.unrecorded.filter(keep).map((p) => fileRow(p, false))}
            </section>
          ) : null}
          {kinds.map((k) =>
            k.groups.length > 0 ? (
              <section key={k.id} aria-label={k.label} data-kind={k.id}>
                <SecHead label={k.label} count={`${k.groups.length} · ${filesOf(k.groups)}`} />
                {k.groups.map(groupRow)}
              </section>
            ) : null,
          )}
          {provenGroups.length > 0 ? (
            <section className="chg-group" aria-label={t("diff.provenHead")}>
              <button
                type="button"
                className="chg-item chg-grp chg-gen chg-proven"
                aria-expanded={provenOpen}
                onClick={onToggleProven}
                title={t("diff.provenTitle")}
              >
                <span className="chg-r1">
                  {provenOpen ? <ChevronDown size={11} aria-hidden="true" /> : <ChevronRight size={11} aria-hidden="true" />}
                  <span className="chg-ti">{t("diff.provenHead")}</span>
                  <span className="chg-count">{provenGroups.length}</span>
                  <span className="chg-count-files">· {filesOf(provenGroups)}</span>
                  {/* 통과는 회색 ✓ 하나로 조용히(영수증 규칙 1). */}
                  <CheckMark size={13} className="chg-fold-ok" aria-hidden="true" />
                </span>
              </button>
              {provenOpen ? provenGroups.map(groupRow) : null}
            </section>
          ) : null}
        </>
      ) : (
        /* 묶음을 아직 모른다 (오는 중이거나 조회가 실패했다) — 어느 쪽이라고도 말하지 않고 평평하게. */
        <section>
          <SecHead label={t("diff.changedFiles")} count={String(changes.length)} />
          {[...changes].reverse().filter((c) => keep(c.path)).map((c) => fileRow(c.path, false))}
        </section>
      )}
      {seenList.length > 0 ? (
        <div className="chg-group">
          <button
            type="button"
            className="chg-item chg-grp chg-gen chg-seen"
            aria-expanded={viewedOpen}
            onClick={onToggleViewedFold}
            title={t("diff.viewedFoldTitle")}
          >
            <span className="chg-r1">
              {viewedOpen ? <ChevronDown size={11} aria-hidden="true" /> : <ChevronRight size={11} aria-hidden="true" />}
              <span className="chg-ti">{t("diff.viewedHead")}</span>
              <span className="chg-count">{seenList.length}</span>
            </span>
          </button>
          {viewedOpen ? seenList.map((p) => fileRow(p, true)) : null}
        </div>
      ) : null}
      {genList.length > 0 ? (
        <div className="chg-group">
          <button
            type="button"
            className="chg-item chg-grp chg-gen"
            aria-expanded={generatedOpen}
            onClick={onToggleGenerated}
            title={t("diff.generatedTitle")}
          >
            <span className="chg-r1">
              {generatedOpen ? <ChevronDown size={11} aria-hidden="true" /> : <ChevronRight size={11} aria-hidden="true" />}
              <span className="chg-ti">{t("diff.generated")}</span>
              <span className="chg-count">{genList.length}</span>
            </span>
          </button>
          {generatedOpen ? genList.map((p) => fileRow(p, true)) : null}
        </div>
      ) : null}
    </div>
  );
}

