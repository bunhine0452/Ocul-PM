/**
 * 레인 정리 미리보기 (12-12, 계획 `dev-bench-20261212` #lane-cleanup) — 「모두 정리」 를 누르면 확인 창이 시도마다
 * worktree 의 크기와 마지막으로 바뀐 때, 그리고 지우면 빌 크기를 말한다. 크기는 백엔드가 파일 시스템을 걸어 잰다
 * (`git/race_size.rs` — 새 프로세스 없이, 레인마다 항목 상한). 상한에 닿은 레인은 「넘음」. 지우는 길은 예전 그대로
 * `clearRace` 이고, 위험 확인(⌘↩)을 지나야만 지운다.
 */
import type { LaneSize, RaceLane } from "@/api/race";
import type { ConfirmItem } from "@/hooks/useConfirm";
import type { I18nKey, TVars } from "@/i18n";
import { formatBytes, relativeTime } from "@/lib/format";

type Tr = (key: I18nKey, vars?: TVars) => string;

export interface CleanupPreview {
  /** 확인 창 본문 — 지우면 무엇이 사라지는지 + 빌 크기(못 쟀으면 그 말). */
  message: string;
  /** 시도마다 한 줄 — 「시도 1 · 1.2 GB · 3시간 전 수정」. */
  items: ConfirmItem[];
}

/** 시도 순서(띠의 번호)대로. 크기를 못 쟀으면(`sizes` 가 `null`) 이름만 세우고 그 사실을 본문에 적는다. */
export function cleanupPreview(tr: Tr, lanes: readonly RaceLane[], sizes: readonly LaneSize[] | null, now: number): CleanupPreview {
  const byPath = new Map((sizes ?? []).map((s) => [s.path, s]));
  let total = 0;
  let over = false;
  const items = lanes.map((lane, i) => {
    const size = byPath.get(lane.path);
    const parts = [tr("race.lane", { n: i + 1 })];
    if (size) {
      // `bytes` 는 Rust 의 f64 라 바인딩에서 `number | null` 이다(NaN 은 null 로 온다) — 그러면 그 레인은 못 잰 것으로 친다.
      if (size.bytes != null) {
        total += size.bytes;
        over ||= !size.complete;
        const bytes = formatBytes(size.bytes);
        parts.push(size.complete ? bytes : tr("race.cleanup.over", { size: bytes }));
      } else {
        over = true;
      }
      if (size.modified) parts.push(tr("race.cleanup.modified", { when: relativeTime(size.modified, now) }));
    }
    return { text: parts.join(" · ") };
  });
  const frees =
    sizes == null
      ? tr("race.cleanup.measureFailed")
      : tr(over ? "race.cleanup.freesOver" : "race.cleanup.frees", { size: formatBytes(total) });
  return { message: `${tr("race.clearBody")} ${frees}`, items };
}
