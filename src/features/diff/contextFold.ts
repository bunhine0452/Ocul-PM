/**
 * 「맥락 펼치기」 의 접기 규칙 (12-12 #fold-context, Orca 의 「안 바뀐 줄 접기」) — 순수 함수.
 *
 * 평소 패치는 바뀐 줄 둘레 3줄만 담는다(git `--unified=3`). 맥락을 펼치면 파일을 통째로 다시 묻고(`WIDE_CONTEXT`),
 * 그 패치에서 **바뀐 줄에서 `FOLD_NEAR` 줄 넘게 떨어진 안 바뀐 줄이 `FOLD_MIN` 줄 넘게 이어지면** 한 줄
 * 「안 바뀐 줄 N개」 로 접는다. 그래서 펼친 보기도 바뀐 곳 둘레는 평소와 같고, 바뀐 곳 사이의 짧은 틈은 통째로
 * 보인다 — 접는 줄 하나가 아끼는 것보다 짧은 틈은 접지 않는다.
 *
 * 줄 메모가 달린 줄(또는 지금 메모를 쓰는 줄)이 든 묶음은 접지 않는다: 메모가 접힌 줄 안에 숨으면 ⌥n 이 건너뛰고,
 * 사람이 단 메모를 화면이 가린다.
 */

/** 맥락을 펼친 조회의 맥락 줄 수 — 백엔드가 `0..=100000` 으로 자른다. 사실상 파일 전체. */
export const WIDE_CONTEXT = 100_000;
/** 바뀐 줄에서 이만큼(줄)까지의 안 바뀐 줄은 늘 보인다 — 평소 보기(`--unified=3`)와 같다. */
export const FOLD_NEAR = 3;
/** 이보다 긴 묶음만 접는다. */
export const FOLD_MIN = 8;

/** 접을 묶음 — 덩이 줄 순번의 `[start, end)`. */
export interface FoldRun {
  start: number;
  end: number;
}

type LineKind = "context" | "addition" | "deletion" | "meta";

const isChange = (k: LineKind) => k === "addition" || k === "deletion";

/**
 * 덩이 한 장의 줄 종류에서 접을 묶음들. 표식 줄(`meta`, 「파일 끝 줄바꿈 없음」)은 묶음을 끊는다. 바뀐 줄이 하나도
 * 없는 덩이(잘린 패치의 끝)는 모든 안 바뀐 줄이 멀다. `pinned(i)` 인 줄이 든 묶음은 접지 않는다.
 */
export function foldRuns(kinds: readonly LineKind[], pinned: (i: number) => boolean = () => false): FoldRun[] {
  const n = kinds.length;
  // 줄마다 가장 가까운 바뀐 줄까지의 거리 — 앞에서 한 번, 뒤에서 한 번.
  const dist = new Array<number>(n).fill(Infinity);
  let last = -Infinity;
  for (let i = 0; i < n; i++) {
    if (isChange(kinds[i])) last = i;
    dist[i] = i - last;
  }
  last = Infinity;
  for (let i = n - 1; i >= 0; i--) {
    if (isChange(kinds[i])) last = i;
    dist[i] = Math.min(dist[i], last - i);
  }
  const far = (i: number) => kinds[i] === "context" && dist[i] > FOLD_NEAR;
  const runs: FoldRun[] = [];
  let i = 0;
  while (i < n) {
    if (!far(i)) {
      i++;
      continue;
    }
    let end = i;
    let held = false;
    while (end < n && far(end)) {
      held ||= pinned(end);
      end++;
    }
    if (end - i > FOLD_MIN && !held) runs.push({ start: i, end });
    i = end;
  }
  return runs;
}

/** 줄들과 접힌 묶음을 그릴 차례로 — 줄 조각은 덩이 안 순번(`from`)을 들고 간다(줄의 React 열쇠가 그대로다). */
export type FoldPiece<L> = { from: number; lines: L[] } | { fold: FoldRun };

export function foldPieces<L>(lines: readonly L[], runs: readonly FoldRun[]): FoldPiece<L>[] {
  const out: FoldPiece<L>[] = [];
  let at = 0;
  for (const run of runs) {
    if (run.start > at) out.push({ from: at, lines: lines.slice(at, run.start) });
    out.push({ fold: run });
    at = run.end;
  }
  if (at < lines.length) out.push({ from: at, lines: lines.slice(at) });
  return out;
}
