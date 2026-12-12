import { Fragment, memo, useMemo, useState, type CSSProperties, type MouseEvent } from "react";

import { ChevronDown } from "@/components/Icons";
import type { DiffMode } from "@/contexts/WorkspaceContext";
import { useT } from "@/i18n";
import { formatBytes } from "@/lib/format";
import { useHljs } from "@/lib/hljs";
import { isModKey } from "@/lib/kbd";
import { foldPieces, foldRuns, type FoldPiece } from "./contextFold";
import { NoteAddButton, NoteSlot } from "./DiffNotes";
import { anchorKey, useDiffNotes, type DiffNote, type NoteAnchor } from "./diffNoteStore";
import { isNoNewlineMarker, pairDiffLines, type PatchCut } from "./diffParse";
import { buildPatchModel, type ModelHunk, type ModelLine } from "./patchModel";

// Final UI Update (ui_v2) — shared unified-diff renderer. 변경 화면 · 작업 일지 상세 · 레인 비교가
// 같은 패치를 같은 모양으로 그린다. 순수 파서는 `diffParse`, 줄 모양(번호 · 강조 · 바뀐 단어)은
// `patchModel` 이 갖고 — 이 파일은 마크업만.
//
// 줄 한 칸은 표식(+/−) 칸과 코드 칸 두 칸의 격자다(11-15 #diff-exact): 꺾인 긴 줄이 표식 밑이 아니라
// 코드 칸에서, 그 줄의 들여쓰기만큼 들어가 다시 시작한다. 강조 색은 screens.css 의 .hljs-* 규칙.

/** 줄 메모를 켠 diff — 변경 화면만 준다(일지 상세는 읽기만). */
export interface PatchNotes {
  projectId: number;
  /** 프로젝트 루트 기준 경로 — 메모의 자리. */
  file: string;
}

/** 줄들이 받는 메모 맥락 — `PatchView` 가 한 번 읽어 줄마다 그 줄의 것만 내려 준다. */
interface NoteCtx {
  projectId: number;
  file: string;
  byKey: Map<string, DiffNote>;
  editingKey: string | null;
}

interface RowNote {
  projectId: number;
  anchor: NoteAnchor;
  note: DiffNote | undefined;
  editing: boolean;
}

function rowNote(ctx: NoteCtx | null, side: NoteAnchor["side"], line: number | null, code: string): RowNote | null {
  if (!ctx || line == null) return null;
  const anchor: NoteAnchor = { file: ctx.file, side, line, code };
  const key = anchorKey(anchor);
  return { projectId: ctx.projectId, anchor, note: ctx.byKey.get(key), editing: ctx.editingKey === key };
}

/** 맥락을 펼친 본문의 접기 — 사람이 편 묶음(덩이 순번 · 첫 줄의 새 쪽 번호)과 펴기. */
interface FoldCtx {
  open: ReadonlySet<string>;
  onOpen: (key: string) => void;
}

const NONE: ReadonlySet<string> = new Set();

/** 이 줄에 메모가 있거나 지금 쓰는 중인가 — 그런 줄이 든 묶음은 접지 않는다. 안 바뀐 줄의 메모는 새 쪽에 달린다. */
function isPinned(ctx: NoteCtx | null, l: ModelLine): boolean {
  if (!ctx || l.newNo == null) return false;
  const key = anchorKey({ file: ctx.file, side: "new", line: l.newNo });
  return ctx.byKey.has(key) || ctx.editingKey === key;
}

/** 덩이 한 장을 그릴 조각으로 — 접기가 꺼져 있으면 통째로 한 조각. 편 묶음은 접지 않는다. */
function piecesOf(hunk: ModelHunk, hi: number, notes: NoteCtx | null, fold: FoldCtx | null): FoldPiece<ModelLine>[] {
  if (!fold) return [{ from: 0, lines: hunk.lines }];
  const lines = hunk.lines;
  const runs = foldRuns(
    lines.map((l) => l.kind),
    (i) => isPinned(notes, lines[i]),
  ).filter((r) => !fold.open.has(foldKey(hi, lines[r.start])));
  return foldPieces(lines, runs);
}

/** 편 묶음의 열쇠 — 다시 읽어도(에이전트가 다시 고쳐도) 같은 자리면 편 채로 남는다. */
function foldKey(hi: number, first: ModelLine): string {
  return `${hi}:${first.newNo ?? first.oldNo ?? 0}`;
}

/** 새 쪽 번호의 ⌘클릭 — 편집기에서 그 줄을 연다. 메모 단추는 자기 클릭을 먼저 먹는다. */
type OpenLine = ((line: number) => void) | undefined;

function gutterClick(open: OpenLine, line: number | null) {
  if (!open || line == null) return undefined;
  return (e: MouseEvent) => {
    if (!isModKey(e)) return;
    e.preventDefault();
    open(line);
  };
}

/** Render a raw unified-diff `patch` as hunks (.dl rows). `mode` toggles the
 *  single-gutter unified view vs the side-by-side split. `lang` (highlight.js
 *  id) enables syntax coloring. `notes` turns on line notes (변경 화면). `fold`
 *  folds long unchanged stretches of a widened patch (「맥락 펼치기」). */
export const PatchView = memo(function PatchView({
  patch,
  mode,
  lang = null,
  notes = null,
  cut = null,
  fold = null,
  onOpenLine,
  onOpenEditor,
}: {
  patch: string;
  mode: DiffMode;
  lang?: string | null;
  notes?: PatchNotes | null;
  /** 잘린 패치 — 백엔드가 숫자로 준 것(변경 화면). 없으면 옛 표지 문장을 읽는다(일지 사이드카). */
  cut?: PatchCut | null;
  /**
   * 맥락을 펼쳐 읽은 본문 — 멀리 떨어진 긴 안 바뀐 줄 묶음을 「안 바뀐 줄 N개」 로 접는다(`contextFold`). 값은 편
   * 묶음을 기억할 자리(파일 경로)다: 다른 파일 · 평소 보기로 가면 편 것을 잊는다. `null` 이면 접지 않는다.
   */
  fold?: string | null;
  /** 새 쪽 줄 번호 ⌘클릭 — 변경 화면만 준다. */
  onOpenLine?: (line: number) => void;
  /** 잘렸다는 영수증 줄의 「편집기에서 열기」. */
  onOpenEditor?: () => void;
}) {
  // 하이라이터 · 메모는 여기 한 번만 구독한다 — 줄마다 훅을 붙이면 diff 한 장에 수천 개가 된다.
  const hljs = useHljs();
  const model = useMemo(() => buildPatchModel(patch, lang, hljs), [patch, lang, hljs]);
  const state = useDiffNotes(notes?.projectId ?? null);
  const ctx = useMemo<NoteCtx | null>(() => {
    if (!notes) return null;
    const mine = state.notes.filter((n) => n.file === notes.file);
    const editing = state.editing?.file === notes.file ? anchorKey(state.editing) : null;
    return { ...notes, byKey: new Map(mine.map((n) => [anchorKey(n), n])), editingKey: editing };
  }, [notes, state]);
  const shownCut = cut ?? model.cut;
  // 편 묶음은 그 자리(`fold`)의 것만 — 다른 파일로 가거나 평소 보기로 돌아가면 잊는다.
  const [opened, setOpened] = useState<{ at: string | null; keys: ReadonlySet<string> }>({ at: null, keys: NONE });
  if (fold == null && opened.at != null) setOpened({ at: null, keys: NONE });
  const foldCtx = useMemo<FoldCtx | null>(() => {
    if (fold == null) return null;
    const keys = opened.at === fold ? opened.keys : NONE;
    return { open: keys, onOpen: (key) => setOpened({ at: fold, keys: new Set(keys).add(key) }) };
  }, [fold, opened]);
  return (
    <div className={"diff-content" + (ctx ? " has-notes" : "") + (isWhole(model.hunks) ? " is-whole" : "")}>
      {model.hunks.map((h, hi) => (
        <Hunk key={hi} hunk={h} hi={hi} mode={mode} notes={ctx} fold={foldCtx} onOpenLine={onOpenLine} />
      ))}
      {shownCut ? <CutLine cut={shownCut} onOpenEditor={onOpenEditor} /> : null}
    </div>
  );
});

/** 통째로 더했거나 통째로 지운 파일인가 — 줄이 전부 한 종류(표식 줄은 빼고)다. 그런 diff 는 줄 바탕을 깔지 않는다. */
function isWhole(hunks: readonly ModelHunk[]): boolean {
  let kind: "addition" | "deletion" | null = null;
  for (const h of hunks) {
    for (const l of h.lines) {
      if (l.kind === "meta") continue;
      if (l.kind === "context" || (kind !== null && l.kind !== kind)) return false;
      kind = l.kind;
    }
  }
  return kind !== null;
}

function Hunk({
  hunk,
  hi,
  mode,
  notes,
  fold,
  onOpenLine,
}: {
  hunk: ModelHunk;
  hi: number;
  mode: DiffMode;
  notes: NoteCtx | null;
  fold: FoldCtx | null;
  onOpenLine: OpenLine;
}) {
  const { t } = useT();
  const metaLabel = (l: ModelLine) => (isNoNewlineMarker(l.code) ? t("diff.noNewline") : l.code);
  const openTitle = onOpenLine ? t("diff.openLineTitle") : undefined;
  // 안 바뀐 줄 묶음은 짝짓기(나란히 보기)에 끼지 않는다 — 조각마다 따로 짝지어도 같은 줄이 선다.
  const rows = (lines: ModelLine[], from: number) =>
    mode === "split"
      ? pairDiffLines(lines).map((row, i) => (
          <SplitRow key={`${from}:${i}`} row={row} notes={notes} onOpenLine={onOpenLine} openTitle={openTitle} metaLabel={metaLabel} />
        ))
      : lines.map((l, i) =>
          l.kind === "meta" ? (
            <MetaRow key={from + i} label={metaLabel(l)} split={false} />
          ) : (
            <UnifiedRow
              key={from + i}
              line={l}
              note={rowNote(notes, l.kind === "deletion" ? "old" : "new", l.kind === "deletion" ? l.oldNo : l.newNo, l.code)}
              onOpenLine={l.kind === "deletion" ? undefined : onOpenLine}
              openTitle={l.kind === "deletion" ? undefined : openTitle}
            />
          ),
        );
  return (
    // 맥락을 펼친 덩이는 하나라 n · p 가 덩이 머리 대신 바뀐 줄 묶음의 첫 줄로 간다(`useDiffKeys` 의 `hunkHeads`).
    <div className="dl-hunk" data-wide={fold ? "" : undefined}>
      {hunk.header ? <div className="hunk-head">{hunk.header}</div> : null}
      {piecesOf(hunk, hi, notes, fold).map((p) =>
        "fold" in p ? (
          <FoldRow
            key={`fold:${p.fold.start}`}
            n={p.fold.end - p.fold.start}
            onOpen={() => fold?.onOpen(foldKey(hi, hunk.lines[p.fold.start]))}
          />
        ) : (
          <Fragment key={p.from}>{rows(p.lines, p.from)}</Fragment>
        ),
      )}
    </div>
  );
}

/** 접힌 안 바뀐 줄 묶음 — 「안 바뀐 줄 23개」 한 줄. 누르면 그 묶음만 편다(영수증 규칙 5: 접힌 것은 숫자로). */
function FoldRow({ n, onOpen }: { n: number; onOpen: () => void }) {
  const { t } = useT();
  return (
    <button type="button" className="dl-fold" onClick={onOpen}>
      <ChevronDown size={13} aria-hidden="true" />
      {t("diff.foldUnchanged", { n })}
    </button>
  );
}

const MARK = { addition: "+", deletion: "-", context: " ", meta: " " } as const;

/**
 * 한글이 든 줄 (12-13) — 한글 글꼴에는 기울임 꼴이 없어 주석의 `italic` 이 글자를 비스듬히 민 가짜 기울임으로 섰다.
 * 그런 줄은 `ko` 표시를 달아 기울이지 않는다(screens.css `.dl-code.ko`). 자모 · 호환 자모 · 음절.
 */
const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/;

/** 표식 칸 + 코드 칸. 꺾인 줄은 `--ind` 칸만큼 들어가 매달린다. */
function Code({ line, html }: { line: ModelLine; html: string }) {
  const style = line.indent > 0 ? ({ "--ind": `${line.indent}ch` } as CSSProperties) : undefined;
  return (
    <>
      <span className="dl-mark" aria-hidden="true">
        {MARK[line.kind]}
      </span>
      <span
        className={"dl-code" + (HANGUL.test(line.code) ? " ko" : "")}
        style={style}
        dangerouslySetInnerHTML={{ __html: html || " " }}
      />
    </>
  );
}

function MetaRow({ label, split }: { label: string; split: boolean }) {
  return (
    <div className={"dl meta" + (split ? " split" : "")}>
      <span className="dl-gut" />
      <span className="dl-x">
        <span className="dl-mark" />
        <span className="dl-code">{label}</span>
      </span>
      {split ? (
        <>
          <span className="dl-gut" />
          <span className="dl-x" />
        </>
      ) : null}
    </div>
  );
}

function NoteBits({ note }: { note: RowNote | null }) {
  return note ? <NoteAddButton projectId={note.projectId} anchor={note.anchor} has={note.note != null} /> : null;
}

function NoteRow({ note }: { note: RowNote | null }) {
  return note ? <NoteSlot projectId={note.projectId} anchor={note.anchor} note={note.note} editing={note.editing} /> : null;
}

const UnifiedRow = memo(function UnifiedRow({ line, note, onOpenLine, openTitle }: RowProps) {
  const kind = line.kind === "addition" ? " add" : line.kind === "deletion" ? " del" : "";
  const no = line.kind === "deletion" ? line.oldNo : line.newNo;
  return (
    <Fragment>
      <div className={"dl" + kind} data-no={line.kind === "deletion" ? undefined : (no ?? undefined)}>
        <span className={"dl-gut" + kind} onClick={gutterClick(onOpenLine, no)} title={openTitle}>
          <NoteBits note={note} />
          {no}
        </span>
        <span className="dl-x">
          <Code line={line} html={line.html} />
        </span>
      </div>
      <NoteRow note={note} />
    </Fragment>
  );
}, sameRow);

type RowProps = { line: ModelLine; note: RowNote | null; onOpenLine: OpenLine; openTitle: string | undefined };

/** 메모 맥락은 줄마다 새 객체라 얕은 비교로는 늘 다르다 — 그 줄의 메모 · 편집 여부만 본다. */
function sameRow(a: RowProps, b: RowProps): boolean {
  if (a.line !== b.line || a.onOpenLine !== b.onOpenLine || a.openTitle !== b.openTitle) return false;
  const an = a.note;
  const bn = b.note;
  if (!an || !bn) return an === bn;
  return an.note === bn.note && an.editing === bn.editing && an.anchor.file === bn.anchor.file && an.projectId === bn.projectId;
}

function SplitRow({
  row,
  notes,
  onOpenLine,
  openTitle,
  metaLabel,
}: {
  row: { left: ModelLine | null; right: ModelLine | null };
  notes: NoteCtx | null;
  onOpenLine: OpenLine;
  openTitle: string | undefined;
  metaLabel: (l: ModelLine) => string;
}) {
  const { left, right } = row;
  if (left && left === right && left.kind === "meta") return <MetaRow label={metaLabel(left)} split />;
  // 메모는 새 쪽 줄에, 새 쪽이 비었으면(지운 줄만) 옛 쪽에.
  const note = right
    ? rowNote(notes, "new", right.newNo, right.code)
    : left
      ? rowNote(notes, "old", left.oldNo, left.code)
      : null;
  const leftKind = left?.kind === "deletion" ? " del" : "";
  const rightKind = right?.kind === "addition" ? " add" : "";
  return (
    <Fragment>
      <div className="dl split" data-no={right?.newNo ?? undefined}>
        <span className={"dl-gut" + leftKind}>
          {right ? null : <NoteBits note={note} />}
          {left?.oldNo ?? ""}
        </span>
        <span className={"dl-x" + leftKind + (left ? "" : " empty")}>
          {left ? <Code line={left} html={left.kind === "context" ? left.oldHtml : left.html} /> : null}
        </span>
        <span className={"dl-gut" + rightKind} onClick={gutterClick(onOpenLine, right?.newNo ?? null)} title={right ? openTitle : undefined}>
          {right ? <NoteBits note={note} /> : null}
          {right?.newNo ?? ""}
        </span>
        <span className={"dl-x" + rightKind + (right ? "" : " empty")}>
          {right ? <Code line={right} html={right.html} /> : null}
        </span>
      </div>
      <NoteRow note={note} />
    </Fragment>
  );
}

/** 잘린 diff 의 영수증 줄 — 「64 KB / 212 KB 만 보여요 · 편집기에서 열기」 (숫자는 mono). */
function CutLine({ cut, onOpenEditor }: { cut: PatchCut; onOpenEditor?: () => void }) {
  const { t } = useT();
  return (
    <div className="diff-cut" role="note">
      <span className="mono">
        {formatBytes(cut.shown)} / {formatBytes(cut.total)}
      </span>
      <span>{t("diff.cutShown")}</span>
      {onOpenEditor ? (
        <>
          <span aria-hidden="true">·</span>
          <button type="button" className="diff-cut-open" onClick={onOpenEditor}>
            {t("diff.openEditor")}
          </button>
        </>
      ) : null}
    </div>
  );
}
