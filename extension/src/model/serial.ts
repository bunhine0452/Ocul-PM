// 겹쳐 부른 비동기 일을 한 줄로 세운다.

/**
 * 돌려준 함수를 일이 끝나기 전에 또 불러도 앞의 것이 끝난 뒤에 돈다(앞이 실패해도 다음은 돈다).
 * 프로젝트 다시 읽기(`extension.ts` 의 `rebuild`)가 쓴다 — 두 번이 겹치면 먼저 만든 프로젝트 묶음이
 * 치워지지 않은 채 덮여 파일 감시기가 남고, 뒤 묶음에는 다시 그리기가 두 번 걸렸다.
 */
export function serial(run: () => Promise<void>): () => Promise<void> {
  let tail: Promise<void> = Promise.resolve();
  return () => (tail = tail.then(run, run));
}
