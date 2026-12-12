/**
 * 변경 화면의 파일 머리줄 (11-15) — 경로 · +N/−M · 켜 둔 보기 · 「다시 바뀜」 · 봤음 · Claude 에게 보내기.
 * `DiffScreenV2` 에서 들어냈다(화면 파일이 배치만 갖게).
 *
 *  - 12-13 시안 2판(#diff-terminal-settings): 보이는 단추는 둘(「봤음 v」 · 「Claude 에게 보내기 ⌘↩」, 조용한 단추 + 키캡).
 *    여섯이던 나머지(한 줄씩/나란히 · 공백 무시 · 맥락 펼치기 · 편집기에서 열기)는 키(c · e)와 ⌘K 「지금 화면」 으로
 *    갔다 — 팔레트는 화면이 그려 둔 단추를 읽으므로(`lib/screenActions`) 그 단추들은 눈에 안 보이는 묶음에 남는다
 *    (Tab 차례에는 들지 않고, 화면 읽기는 그대로 닿는다). 켜 둔 보기는 경로 옆 작은 낱말로 선다(「나란히 · 공백 무시」).
 *  - 두 묶음이다: 이것이 무엇인가(경로 · 숫자)와 동작. 한 줄에 다 서지 못하면 동작 묶음이 다음 줄로 꺾인다.
 *  - 경로는 폴더 · 파일 두 조각 — 폴더가 먼저 줄어 파일 이름이 끝까지 남는다(끝에서 자르면 이름이 잘렸다).
 *  - 0 인 쪽 숫자는 회색(「−0」 이 빨갛게 섰다), 잘린 diff 면 「이상」.
 *  - 「11:42 에 다시 바뀜」 은 시각만 mono(영수증 규칙 2), 움직이지 않는다(규칙 6).
 *  - 150ms 넘게 걸리는 조회만 「diff 계산 중」 — 본문은 이전 것을 그대로 둔다.
 *  - 바뀐 종류(수정됨 · 새 파일)는 목록 줄의 한 글자(M · A · D)가 말한다 — 머리의 칩은 걷었다.
 */
import { CheckMark } from "@/components/Icons";
import { KeyCaps } from "@/components/KeyCaps";
import { LoadingState } from "@/components/LoadingState";
import type { DiffMode } from "@/contexts/WorkspaceContext";
import { useT } from "@/i18n";
import { blocked } from "@/lib/blocked";
import { splitPath } from "@/lib/filePath";
import { isMac } from "@/lib/platform";
import { SCREEN_ACTION_ATTR } from "@/lib/screenActions";
import type { DiffStats } from "./useDiffFile";

/** ⌘K 「지금 화면」 에 오르는 단추 — 화면에 한 번 서는 동작만 단다(`lib/screenActions`). */
const PALETTE = { [SCREEN_ACTION_ATTR]: "" };

/** ms → 「11:42」. */
export function clockOf(ms: number): string {
  return new Date(ms).toTimeString().slice(0, 5);
}

const MARK = "\u0000";

/** 「{time} 에 다시 바뀜」 — 시각만 mono 로. 낱말 차례는 언어마다 달라 사전 문장을 시각 자리에서 가른다. */
function ChangedAgain({ at }: { at: number }) {
  const { t } = useT();
  const [before, after = ""] = t("diff.changedAgain", { time: MARK }).split(MARK);
  return (
    <span className="chg-again">
      {before}
      <span className="mono">{clockOf(at)}</span>
      {after}
    </span>
  );
}

export function DiffFileHead({
  selected,
  stats,
  changedAt,
  slow,
  viewed,
  mode,
  ignoreWhitespace,
  wsBlocked,
  wide,
  wideBlocked,
  onToggleViewed,
  onAsk,
  onMode,
  onIgnoreWhitespace,
  onToggleWide,
  onOpenEditor,
}: {
  selected: string | null;
  stats: DiffStats | null;
  changedAt: number | null;
  slow: boolean;
  viewed: boolean;
  mode: DiffMode;
  ignoreWhitespace: boolean;
  /** 공백 무시가 이 본문에 걸리지 않는 이유(스냅샷 · 새 파일) — 있으면 토글을 막고 이유를 말한다. */
  wsBlocked: string | null;
  /** 「맥락 펼치기」 — 바뀐 곳 둘레의 안 바뀐 줄까지. 줄 diff 가 아닌 본문(새 파일 · 이진 파일)이면 막고 이유를 말한다. */
  wide: boolean;
  wideBlocked: string | null;
  onToggleViewed: () => void;
  onAsk: () => void;
  onMode: (mode: DiffMode) => void;
  onIgnoreWhitespace: (next: boolean) => void;
  onToggleWide: () => void;
  onOpenEditor: () => void;
}) {
  const { t } = useT();
  const { dir, base } = selected ? splitPath(selected, "", Infinity) : { dir: "", base: "—" };
  // 켜 둔 보기 — 이 본문에 실제로 걸린 것만(공백 무시가 스냅샷 본문에는 안 걸린다).
  const states = [
    mode === "split" ? t("diff.viewSplit") : null,
    ignoreWhitespace && !wsBlocked ? t("diff.ignoreWhitespace") : null,
    selected && wide && !wideBlocked ? t("diff.wideOn") : null,
  ].filter((w): w is string => w != null);
  return (
    <div className="chg-fh">
      <div className="chg-fh-id">
        <b className="chg-fname" title={selected ?? undefined}>
          {dir ? (
            <span className="chg-fdir">
              <bdi>{dir}</bdi>
            </span>
          ) : null}
          <span className="chg-fbase">{base}</span>
        </b>
        {stats ? (
          <span className="diff-stat" title={stats.atLeast ? t("diff.statsMoreTitle") : t("diff.statsTitle")}>
            <span className={stats.add ? "add" : "zero"}>+{stats.add}</span>
            <span className={stats.del ? "del" : "zero"}>−{stats.del}</span>
            {stats.atLeast ? <span className="more">{t("diff.statsMore")}</span> : null}
          </span>
        ) : null}
        {states.length > 0 ? (
          <span className="chg-fh-state" title={t("diff.stateTitle")}>
            {states.join(" · ")}
          </span>
        ) : null}
        {changedAt != null ? <ChangedAgain at={changedAt} /> : null}
        {slow ? (
          <LoadingState density="compact" align="start" className="chg-fh-wait">
            {t("diff.computing")}
          </LoadingState>
        ) : null}
      </div>
      {selected ? (
        <div className="chg-fh-act">
          <button
            type="button"
            className="btn ghost quiet"
            aria-pressed={viewed}
            aria-keyshortcuts="V"
            title={t("diff.viewedTitle")}
            onClick={onToggleViewed}
            {...PALETTE}
          >
            {viewed ? <CheckMark size={13} aria-hidden="true" /> : null}
            {t("diff.viewed")}
            <KeyCaps keys="v" />
          </button>
          {/* 파일을 Claude 에게 보내는 것 — 일지 상세와 같은 동사 · 같은 단추(영수증 규칙 4). 「맡기기」 는 일지처럼 Claude 가
              결과물을 만드는 동작(위 줄의 「일지 맡기기」)에만 쓴다 (11-23 G2). */}
          <button
            type="button"
            className="btn ghost quiet"
            aria-keyshortcuts={isMac() ? "Meta+Enter" : "Control+Enter"}
            onClick={onAsk}
            {...PALETTE}
          >
            {t("send.title")}
            <KeyCaps keys="⌘↩" />
          </button>
        </div>
      ) : null}
      {/* ⌘K 로 옮긴 동작 — 눈에는 안 보이고 Tab 차례에도 없다. 팔레트가 이 단추를 읽어 「지금 화면」 에 세우고, 고르면
          이 단추를 누른다. 막힌 것(공백 무시 · 맥락 펼치기가 걸리지 않는 본문)은 팔레트에 서지 않는다. */}
      <div className="sr-only" role="group" aria-label={t("diff.moreActs")}>
        <button
          type="button"
          tabIndex={-1}
          aria-pressed={mode === "split"}
          onClick={() => onMode(mode === "split" ? "unified" : "split")}
          {...PALETTE}
        >
          {t("diff.splitView")}
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-pressed={ignoreWhitespace}
          {...blocked(wsBlocked, t("diff.ignoreWhitespaceTitle"))}
          onClick={() => onIgnoreWhitespace(!ignoreWhitespace)}
          {...PALETTE}
        >
          {t("diff.ignoreWhitespace")}
        </button>
        {selected ? (
          <button
            type="button"
            tabIndex={-1}
            aria-pressed={wide}
            aria-keyshortcuts="C"
            {...blocked(wideBlocked, t("diff.wideTitle"))}
            onClick={onToggleWide}
            {...PALETTE}
          >
            {t("diff.wide")}
            <KeyCaps keys="c" />
          </button>
        ) : null}
        <button
          type="button"
          tabIndex={-1}
          aria-keyshortcuts="E"
          {...blocked(selected ? null : t("diff.blockedNoFile"), t("diff.openEditor"))}
          onClick={onOpenEditor}
          {...PALETTE}
        >
          {t("diff.openEditor")}
          <KeyCaps keys="e" />
        </button>
      </div>
    </div>
  );
}
