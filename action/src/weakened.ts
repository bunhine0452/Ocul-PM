// PR 영수증의 「검증을 약하게 만든 변경」 칸 — 판정은 확장의 모델(`extension/src/model/weakened.ts`)이 앱과 같은
// 규칙표(`src-tauri/src/git/weakened_rules.json`)로 한다. 여기에는 그 칸의 말과, git diff 글을 판정에 넘기는 길만.

import { weakenedFiles, type WeakenedFile, type WeakenedText } from "../../extension/src/model/weakened";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const WEAKENED_TEXT: { en: WeakenedText; ko: WeakenedText } = {
  en: {
    title: (n) => `${n} ${plural(n, "file weakens", "files weaken")} the checks`,
    kind: {
      skip: (n) => `${n} skipped`,
      shrink: (n) => `test lines −${n}`,
      deleted: (n) => `${n} test ${plural(n, "file", "files")} deleted`,
      swallow: (n) => `${n} ${plural(n, "failure", "failures")} swallowed`,
      coverage: (n) => `${n} coverage ${plural(n, "threshold", "thresholds")} lowered`,
    },
    more: (n) => `${n} more`,
  },
  ko: {
    title: (n) => `검증을 약하게 만든 변경 ${n}곳`,
    kind: {
      skip: (n) => `건너뛰기 ${n}`,
      shrink: (n) => `시험 줄 −${n}`,
      deleted: (n) => `시험 파일 삭제 ${n}`,
      swallow: (n) => `실패 삼키기 ${n}`,
      coverage: (n) => `커버리지 문턱 낮춤 ${n}`,
    },
    more: (n) => `외 ${n}곳`,
  },
};

/** `git diff -U0` 글 → 약화가 있는 파일들. 글이 없으면(못 읽음) 빈 목록 — 모르는 것을 약해졌다고 하지 않는다. */
export function weakenedOf(patch: string | undefined): WeakenedFile[] {
  return patch ? weakenedFiles(patch) : [];
}
