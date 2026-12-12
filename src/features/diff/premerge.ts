/**
 * 합치기 전 점검 한 줄의 모델 (12-12 dev-bench #premerge-line) — React 없음.
 *
 * 변경 화면 맨 위가 「이거 합쳐도 되나」 에 답한다: 살아 있는 계획의 마지막 확인 명령 결과 · 일지 없는 변경 ·
 * 검증 없는 일지 · 내 차례 · 막힌 항목. 문제가 있는 것만 칩으로(영수증 규칙 1 · 4), 다 괜찮으면 접힌 회색 ✓ 한 줄.
 * 재료는 이미 있는 것이다 — 계획 쪽은 오늘 화면과 같은 `today_digest`, 변경 쪽은 이 화면의 목록 · 일지 요약.
 * 밖(GitHub CI)은 보지 않는다.
 *
 * 항목은 **목록**으로 받는다: 다른 갈래(예: 검증을 약하게 만든 변경 #weakened-checks)가 `PremergeCheck` 하나를
 * 더하면 줄에 선다. 모르는 항목(`count: null`)이 하나라도 있으면 ✓ 라고 말하지 않는다 — 못 읽은 것을 통과로
 * 단언하면 이 화면의 약속(믿지 말고 보라)이 거짓이 된다.
 */
import type { t as tFn } from "@/i18n";
import type { TodayDigest } from "@/lib/bindings";

export type PremergeTone = "danger" | "warn" | "hairline";

export interface PremergeCheck {
  /** 고정 이름 — 시험 · 다른 갈래가 이것으로 찾는다. */
  id: string;
  /** danger = 실패 · 막힘, warn = 기다리는 것 · 검증이 빈 것 · 내 차례, hairline = 이미 맡긴 상태. */
  tone: PremergeTone;
  /** 걸린 수 — 0 이면 통과, `null` 이면 아직 모른다. */
  count: number | null;
  /** 칩 글 — 수는 뒤에 따로 붙는다(mono 숫자). */
  label: string;
  /** 칩에 올리면 보이는 설명 — 무엇이 걸렸는지. */
  title?: string;
}

export type PremergeState = "unknown" | "clear" | "problems";

/** 걸린 항목 — 수가 1 이상인 것만, 받은 차례 그대로. */
export function premergeProblems(checks: readonly PremergeCheck[]): PremergeCheck[] {
  return checks.filter((c) => (c.count ?? 0) > 0);
}

export function premergeState(checks: readonly PremergeCheck[]): PremergeState {
  if (premergeProblems(checks).length > 0) return "problems";
  if (checks.length === 0 || checks.some((c) => c.count == null)) return "unknown";
  return "clear";
}

export interface PremergeInput {
  /** 계획 집계 — `null` 이면 아직 못 읽었다(계획 쪽 넷은 모름). */
  digest: TodayDigest | null;
  /** 일지 없는 변경 수 — 묶음을 모르면 `null`. */
  unrecorded: number | null;
  /** 일지 없는 변경을 이미 맡겼다 — 칩이 「맡김」 머리카락 선으로 바뀐다. */
  asked: boolean;
  /** 검증 없는 일지 수(묶음 기준) — 일지 요약이 아직이면 `null`. */
  noEvidence: number | null;
  /**
   * 검증을 약하게 만든 파일 경로(#weakened-checks) — `undefined` 면 이 보기에 해당 없음(최근 커밋 보기, 칸이 안 선다),
   * `null` 이면 아직 모른다.
   */
  weakened?: readonly string[] | null;
}

/** 이름을 「, 」 로 — 많으면 앞 셋과 「외 N」. */
function names(list: readonly string[], t: typeof tFn): string {
  const shown = list.slice(0, 3).join(", ");
  return list.length > 3 ? `${shown} ${t("diff.unrecorded.promptMore", { n: list.length - 3 })}` : shown;
}

/** 기본 다섯(+ 통과 뒤 바뀜) — 차례는 계획의 약속(확인 명령) → 변경 → 사람. */
export function buildPremergeChecks(input: PremergeInput, t: typeof tFn): PremergeCheck[] {
  const { digest } = input;
  const plans = digest?.plans ?? [];
  const failed = plans.filter((p) => p.last_verdict && !p.last_verdict.passed);
  const stale = plans.filter((p) => p.last_verdict?.passed && p.stale_files.length > 0);
  // 약화는 판정 다음 — 확인 명령이 통과했어도 그 명령이 약해졌을 수 있다. 해당 없는 보기에서는 칸이 없다.
  const weakened: PremergeCheck[] =
    input.weakened === undefined
      ? []
      : [
          {
            id: "weakened",
            tone: "warn",
            count: input.weakened ? input.weakened.length : null,
            label: t("today.check.kind.weakened"),
            title: input.weakened && input.weakened.length > 0 ? names(input.weakened, t) : undefined,
          },
        ];
  return [
    {
      id: "verdict",
      tone: "danger",
      count: digest ? failed.length : null,
      label: t("diff.pre.verdict"),
      title: failed.length > 0 ? names(failed.map((p) => p.title), t) : undefined,
    },
    {
      id: "stale",
      tone: "warn",
      count: digest ? stale.length : null,
      label: t("diff.pre.stale"),
      title: stale.length > 0 ? names(stale.map((p) => p.title), t) : undefined,
    },
    ...weakened,
    {
      id: "unrecorded",
      tone: input.asked ? "hairline" : "warn",
      count: input.unrecorded,
      label: input.asked ? t("diff.unrecorded.asked") : t("diff.unrecorded.label"),
      title: input.asked ? t("diff.unrecorded.waiting") : t("diff.unrecorded.title"),
    },
    {
      id: "evidence",
      tone: "warn",
      count: input.noEvidence,
      label: t("journal.evidence.missing"),
      title: t("diff.pre.evidenceTitle"),
    },
    {
      id: "mine",
      tone: "warn",
      count: digest ? digest.needs_user.length : null,
      label: t("plan.item.user"),
      title: digest && digest.needs_user.length > 0 ? names(digest.needs_user.map((i) => i.title), t) : undefined,
    },
    {
      id: "blocked",
      tone: "danger",
      count: digest ? digest.blocked.length : null,
      label: t("today.check.kind.blocked"),
      title: digest && digest.blocked.length > 0 ? names(digest.blocked.map((i) => i.title), t) : undefined,
    },
  ];
}
