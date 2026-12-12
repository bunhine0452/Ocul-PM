// PR 영수증 — 앱 변경 화면의 「영수증 복사」(`src/features/diff/receipt.ts`)와 같은 모양의 마크다운.
//
// 리뷰어가 Ocul 없이 PR 설명에서 본다: 계획의 확인 명령 결과 · 일지마다 돌린 명령의 끝 줄 · 어느 일지에도
// 없는 변경. 결정적이다(LLM 0). 앱과 다른 점 하나: 「통과 뒤 바뀐 파일 N개」 꼬리는 싣지 않는다 — 앱은
// 저장 시각을 지켜보는 감시기로 그 수를 세고, 확장은 그 기록을 갖지 않는다.

import { COMMAND, GAP_SELF_UNVERIFIED } from "./evidence";
import type { Journal } from "./journal";
import { journalKey, type Plan } from "./plan";
import { weakenedSection, type WeakenedFile, type WeakenedText } from "./weakened";

export interface ReceiptInput {
  branch: string;
  /** `origin/main` 같은 기준 — 못 찾았으면 빈 글자. */
  baseLabel: string;
  commits: number;
  /** 기록 폴더 밖에서 바뀐 파일 수. */
  files: number;
  /** 이 가지에서 더하거나 고친 일지 — 경로 순. */
  journals: Journal[];
  unrecorded: string[];
  /** 살아 있는 계획 전부 — 이 가지의 일지가 걸린 것만 싣는다. */
  plans: Plan[];
  /** 검증을 약하게 만든 변경 — 파일마다(`weakened.ts`). 없거나 비면 그 칸이 없다. */
  weakened?: WeakenedFile[];
}

export interface ReceiptText {
  title: string;
  meta: (commits: number, files: number) => string;
  plans: string;
  plan: (title: string) => string;
  noRun: string;
  noSummary: string;
  journals: (n: number, m: number) => string;
  noJournals: string;
  noProof: string;
  /** 명령은 있는데 스스로 안 봤다고 적은 일지 — 「돌린 명령 없음」 이라 하면 거짓이다 (`evidence::Gap`). */
  saysUnchecked: string;
  /** 검증 칸의 `미확인:` 줄을 모은 묶음의 머리 — 「사람이 볼 것」. */
  humanCheck: string;
  unrecorded: (n: number) => string;
  more: (n: number) => string;
  footer: string;
  when: (iso: string) => string;
  /** 「검증을 약하게 만든 변경」 칸의 말 — 없으면 그 칸을 싣지 않는다. */
  weakened?: WeakenedText;
}

const MAX_FILES = 20;
const code = (s: string) => "`" + s.replace(/`/g, "'") + "`";

export function receiptMarkdown(r: ReceiptInput, t: ReceiptText): string {
  const out: string[] = [];
  const head = [code(r.branch)];
  if (r.baseLabel) head.push("← " + code(r.baseLabel));
  out.push(`### ${t.title} · ${head.join(" ")}`);
  out.push(t.meta(r.commits, r.files));
  // 리뷰어가 가장 먼저 볼 것 — 시험 · CI 를 약하게 만든 변경(12-12). 있을 때만, 머리 바로 아래.
  if (r.weakened && r.weakened.length > 0 && t.weakened) out.push("", ...weakenedSection(r.weakened, t.weakened));

  const mine = new Set(r.journals.map((j) => j.path));
  const plans = r.plans.filter((p) => p.updates.some((u) => u.journal !== null && mine.has(journalKey(u.journal))));
  if (plans.length > 0) {
    out.push("", `**${t.plans}**`);
    for (const p of plans) {
      const v = p.verdict;
      if (!v) {
        out.push(`- · ${t.plan(p.title)} — ${t.noRun}`);
        continue;
      }
      const parts = [p.check ? code(p.check) : "", v.summary || t.noSummary, t.when(v.ts)].filter(Boolean);
      out.push(`- ${v.passed ? "✓" : "✗"} ${t.plan(p.title)} — ${parts.join(" → ")}`);
    }
  }

  const ran = r.journals.filter((j) => j.evidence >= COMMAND).length;
  out.push("", `**${t.journals(r.journals.length, ran)}**`);
  if (r.journals.length === 0) out.push(`- ${t.noJournals}`);
  for (const j of r.journals) {
    const proof = j.evidence >= COMMAND && j.proof ? j.proof : j.gap === GAP_SELF_UNVERIFIED ? t.saysUnchecked : t.noProof;
    out.push(`- ${j.evidence >= COMMAND ? "✓" : "·"} ${j.title || j.path} — ${proof}`);
  }

  out.push(...humanChecks(r.journals, t));

  if (r.unrecorded.length > 0) {
    out.push("", `**${t.unrecorded(r.unrecorded.length)}**`);
    for (const f of r.unrecorded.slice(0, MAX_FILES)) out.push(`- ${code(f)}`);
    if (r.unrecorded.length > MAX_FILES) out.push(`- ${t.more(r.unrecorded.length - MAX_FILES)}`);
  }
  out.push("", `<sub>${t.footer}</sub>`);
  return out.join("\n");
}

/**
 * 「사람이 볼 것」 — 일지들의 검증 칸 `미확인:` 줄을 한 묶음으로 (템플릿 v22, 12-12 `#unverified-line`). 에이전트가
 * 확인 못 했다고 적은 것은 리뷰어가 볼 것이다 — 문장 속에 숨어 있으면 PR 에서 아무도 못 본다. 없으면 빈 배열.
 */
export function humanChecks(journals: readonly Journal[], t: Pick<ReceiptText, "humanCheck">): string[] {
  const lines = journals.flatMap((j) => j.unverified.map((u) => `- ${j.title || j.path} — ${u}`));
  return lines.length === 0 ? [] : ["", `**${t.humanCheck}**`, ...lines];
}
