/**
 * 검토 순서의 첫 층 — 시험 · CI 설정 파일 (12-12 dev-bench #review-order). React 없음.
 *
 * 변경 목록은 시험 · CI → 일지 없는 변경 → 확인 명령이 실패한 계획에 걸린 일지 → 검증 없는 일지 → 나머지 → 검증 선
 * 일지(끝의 접힌 한 줄) 차례로 선다. 시험과 CI 설정이 맨 위인 까닭: 그 파일이 「통과」 가 무엇인지 정한다 — 에이전트가
 * 시험을 지우거나 CI 를 느슨하게 했으면 아래의 ✓ 가 모두 그만큼 약해진다(GitHub 블로그 「에이전트 PR 검토법」: CI 먼저).
 *
 * 규칙은 이 표 하나다 — 경로만 본다(내용은 읽지 않는다). `Cargo.toml` 의 `[dev-dependencies]` 처럼 파일 안 한 칸만
 * 시험에 속하는 것은 뺀다. 표에 줄을 더하면 목록 · j/k · [ ] 가 같이 따른다.
 */

export type ReviewFirstKind = "test" | "ci";

/** 시험 · CI 로 볼 경로 규칙 — 위에서부터 처음 맞는 것. 경로는 프로젝트 기준, `/` 구분. */
export const REVIEW_FIRST_RULES: ReadonlyArray<{ kind: ReviewFirstKind; re: RegExp }> = [
  { kind: "test", re: /(^|\/)__tests__\// },
  { kind: "test", re: /(^|\/)(tests?|e2e)\// },
  { kind: "test", re: /\.(test|spec)\.[^/]+$/ },
  { kind: "test", re: /_tests?\.[^/]+$/ },
  { kind: "ci", re: /(^|\/)\.github\/workflows\// },
  { kind: "ci", re: /(^|\/)\.gitlab-ci\.ya?ml$/ },
  { kind: "ci", re: /(^|\/)\.circleci\// },
  { kind: "ci", re: /(^|\/)(vitest|jest|playwright)\.(config|workspace)\.[^/]+$/ },
];

export function reviewFirstKind(path: string): ReviewFirstKind | null {
  const p = path.replace(/\\/g, "/");
  return REVIEW_FIRST_RULES.find((r) => r.re.test(p))?.kind ?? null;
}

/** 맨 위 층에 설 경로들. */
export function reviewFirstSet(paths: readonly string[]): ReadonlySet<string> {
  return new Set(paths.filter((p) => reviewFirstKind(p) != null));
}
