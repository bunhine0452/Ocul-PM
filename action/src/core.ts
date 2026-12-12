// PR 영수증의 순수한 몸통 — 바뀐 파일 목록과 파일 읽는 함수만 받는다 (git · 네트워크는 main.ts).
//
// 파서와 영수증 모양은 확장의 것을 그대로 쓴다(`extension/src/model/`). 앱 · 확장 · 이 Action 이 같은
// 사례표(`src-tauri/src/git/receipt_cases.json`)에 묶여 있어, 규칙을 한쪽만 고치면 테스트가 붉어진다.

import { COMMAND } from "../../extension/src/model/evidence";
import { parseJournal, type Journal } from "../../extension/src/model/journal";
import { livePlans } from "../../extension/src/model/overview";
import { journalKey, parsePlan, type Plan } from "../../extension/src/model/plan";
import { receiptMarkdown, type ReceiptText } from "../../extension/src/model/receipt";
import { WEAKENED_TEXT, weakenedOf } from "./weakened";

export interface Branch {
  branch: string;
  baseLabel: string;
  commits: number;
  /** 기준과 갈라진 뒤 바뀐 파일 — 프로젝트 폴더 기준, `/` 구분. */
  changed: string[];
  /** 계획 폴더(`.oculpm/planner`)의 파일 이름들. */
  planFiles: string[];
  /** 프로젝트 폴더 기준 경로의 글 — 없으면 null. */
  read: (path: string) => string | null;
  /** 기준과 갈라진 뒤의 `git diff -U0` 글 — 검증 약화 칸의 재료. 못 읽었으면 없다. */
  patch?: string;
  /** 이 가지의 커밋 문구에 적힌 `Ocul-Journal:` 트레일러 값들 (템플릿 v22) — 없으면 비었다. */
  trailers?: string[];
}

export interface Receipt {
  markdown: string;
  journals: number;
  /** 검증 칸에 돌린 명령이 있는 일지 수. */
  proven: number;
  unrecorded: string[];
  /** 이 PR 의 일지가 걸린 계획 가운데 마지막 확인 명령이 실패한 것의 제목. */
  failing: string[];
  /** 검증을 약하게 만든 변경이 있는 파일 수 — `build` 가 늘 채운다. */
  weakened?: number;
}

export type Lang = "en" | "ko";

/** 댓글 맨 앞의 표식 — 같은 PR 에 댓글을 쌓지 않고 이 하나를 고쳐 쓴다. */
export const MARKER = "<!-- ocul-receipt -->";

const JOURNAL = ".oculpm/journal/";

/**
 * 저장소에서 온 글은 PR 을 올린 사람의 것이다 — 봇 이름으로 댓글이 될 때 멘션 · HTML 이 살지 않게 한다.
 * 코드 칸 안에 들어가는 것(파일 경로 · 확인 명령)은 영수증이 백틱을 바꿔 감싸므로 그대로 둔다.
 */
export function inert(s: string): string {
  return s.replace(/</g, "&lt;").replace(/@/g, "@​");
}

// 시각 칸도 계획 파일에서 온 글이다 — 숫자로 시작하기만 하면 로그 줄로 읽히니(`2 @team …`) 자른 뒤에 죽인다.
const when = (iso: string) => inert(iso.slice(0, 16).replace("T", " "));

const TEXT: Record<Lang, ReceiptText> = {
  en: {
    title: "Ocul receipt",
    meta: (c, f) => `${c} commits · ${f} files changed`,
    plans: "Plan check commands",
    plan: (title) => `“${title}”`,
    noRun: "never run yet",
    noSummary: "no result line",
    journals: (n, m) => `${n} journal entries (${m} with a command run)`,
    noJournals: "No journal entries on this branch",
    noProof: "no command run in verification",
    saysUnchecked: "ran a command but says it did not check something",
    humanCheck: "For a person to check",
    unrecorded: (n) => `${n} changes in no journal entry`,
    more: (n) => `${n} more`,
    footer: "Built by Ocul from this repository's .oculpm/ records, without an LLM",
    when,
  },
  ko: {
    title: "Ocul 영수증",
    meta: (c, f) => `커밋 ${c}개 · 바뀐 파일 ${f}개`,
    plans: "계획의 확인 명령",
    plan: (title) => `「${title}」`,
    noRun: "아직 돌린 적 없음",
    noSummary: "결과 줄 없음",
    journals: (n, m) => `작업 일지 ${n}편 (명령을 돌린 것 ${m}편)`,
    noJournals: "이 가지에 작업 일지가 없습니다",
    noProof: "검증 칸에 돌린 명령 없음",
    saysUnchecked: "명령은 돌렸지만 안 봤다고 적은 것이 있음",
    humanCheck: "사람이 볼 것",
    unrecorded: (n) => `어느 일지에도 없는 변경 ${n}개`,
    more: (n) => `외 ${n}개`,
    footer: "이 저장소의 .oculpm/ 기록으로 Ocul 이 만들었습니다 — LLM 없이",
    when,
  },
};

/** 트레일러는 PR 을 올린 사람이 쓴 글이다 — 읽을 일지 수에 상한을 둔다. */
const MAX_TRAILERS = 200;

/**
 * `Ocul-Journal:` 트레일러 값 하나 → 일지 경로 (템플릿 v22, 12-12 `#journal-trailer`). `.oculpm/journal/…md` 또는
 * 계획 로그 모양의 `journal/…md` 만 받는다. 값은 커밋 문구에서 왔으니 `..` · `.` · 빈 마디 · 역슬래시 · 절대 경로는
 * 버린다 — 일지 폴더 밖 파일을 읽어 댓글에 싣지 않게.
 */
export function journalTrailerPath(value: string): string | null {
  let v = value.trim().replace(/^`+|`+$/g, "");
  if (v.startsWith("journal/")) v = `.oculpm/${v}`;
  if (!v.startsWith(JOURNAL) || !v.endsWith(".md") || v.includes("\\")) return null;
  if (v.split("/").some((seg) => seg === "" || seg === "." || seg === "..")) return null;
  return v;
}

/** `git log -z --format=%(trailers:key=Ocul-Journal,valueonly)` 의 출력 → 트레일러 값들 (커밋은 NUL, 값은 줄바꿈으로 갈린다). */
export function parseTrailerLog(raw: string): string[] {
  return raw
    .split(/[\0\n]/)
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

/**
 * 영수증에 실을 일지 — 이 가지가 더하거나 고친 일지에, 커밋 트레일러가 가리킨 일지를 보탠다. 앱은 커밋하지 않으니
 * 커밋을 맡은 에이전트가 남긴 이 줄이 커밋과 일지를 잇는 둘째 길이다: 일지를 다른 가지 · 앞선 PR 에서 커밋했어도
 * 이 PR 의 코드 변경이 그 일지에 잇닿고, 그 일지의 파일은 「어느 일지에도 없는 변경」 에서 빠진다.
 */
export function receiptJournalPaths(changed: readonly string[], trailers: readonly string[]): string[] {
  const out = new Set(changed.filter((f) => f.startsWith(JOURNAL) && f.endsWith(".md")));
  for (const t of trailers.slice(0, MAX_TRAILERS)) {
    const p = journalTrailerPath(t);
    if (p) out.add(p);
  }
  return [...out].sort();
}

export function build(b: Branch, lang: Lang): Receipt {
  const journals: Journal[] = receiptJournalPaths(b.changed, b.trailers ?? [])
    .flatMap((f) => {
      const raw = b.read(f); // 이 PR 이 지운 일지는 없다
      if (raw === null) return [];
      const j = parseJournal(f.slice(JOURNAL.length), raw);
      // 제목이 빈 일지는 영수증이 경로를 대신 보인다 — 파일 이름도 PR 을 올린 사람이 지은 글이라 같이 죽인다
      // (`path` 자체는 계획 로그와 맞대는 열쇠라 그대로 둔다).
      return [{ ...j, title: inert(j.title) || inert(j.path), proof: j.proof === null ? null : inert(j.proof), unverified: j.unverified.map(inert) }];
    });
  const plans: Plan[] = livePlans(
    b.planFiles
      .filter((f) => f.endsWith(".md"))
      .sort()
      .flatMap((f) => {
        const raw = b.read(`.oculpm/planner/${f}`);
        return raw === null ? [] : [parsePlan(f, raw)];
      }),
  ).map((p) => ({
    ...p,
    title: inert(p.title),
    verdict: p.verdict ? { ...p.verdict, summary: inert(p.verdict.summary) } : p.verdict,
  }));

  const recorded = new Set(journals.flatMap((j) => j.files));
  const work = b.changed.filter((f) => !f.startsWith(".oculpm/"));
  const unrecorded = work.filter((f) => !recorded.has(f));
  const mine = new Set(journals.map((j) => j.path));
  const failing = plans
    .filter((p) => p.updates.some((u) => u.journal !== null && mine.has(journalKey(u.journal))))
    .filter((p) => p.verdict !== null && !p.verdict.passed)
    .map((p) => p.title);

  const weakened = weakenedOf(b.patch);
  const markdown = receiptMarkdown(
    { branch: b.branch, baseLabel: b.baseLabel, commits: b.commits, files: work.length, journals, unrecorded, plans, weakened },
    { ...TEXT[lang], weakened: WEAKENED_TEXT[lang] },
  );
  return {
    markdown: `${MARKER}\n${markdown}`,
    journals: journals.length,
    proven: journals.filter((j) => j.evidence >= COMMAND).length,
    unrecorded,
    failing,
    weakened: weakened.length,
  };
}

export type FailOn = "unrecorded" | "failed-check" | "no-journal";

/** `fail-on` 입력(쉼표로 가른 이름들)에 걸린 까닭 — 비면 통과. 기본은 아무것도 막지 않는다. */
export function failures(r: Receipt, failOn: string, files: number): FailOn[] {
  const want = new Set(failOn.split(",").map((s) => s.trim()));
  const out: FailOn[] = [];
  if (want.has("unrecorded") && r.unrecorded.length > 0) out.push("unrecorded");
  if (want.has("failed-check") && r.failing.length > 0) out.push("failed-check");
  if (want.has("no-journal") && files > 0 && r.journals === 0) out.push("no-journal");
  return out;
}
