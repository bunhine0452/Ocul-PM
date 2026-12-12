/**
 * ⌘K 에만 서는 동작 (12-13 시안 2판 — 「툴바 테두리 단추는 ⌘K 동작으로」).
 *
 * 화면에 단추를 세우지 않고 팔레트의 「지금 화면」 묶음에만 올린다. 팔레트는 등록 표 없이 화면이 그려 둔
 * `[data-palette-action]` 단추를 읽어 누른다(`lib/screenActions`) — 그래서 이 단추들도 DOM 에는 서되 보이지 않고
 * (`.palette-only`, 시각 숨김), 탭 순서 · 화면 읽기에서 빠진다(`tabIndex=-1` · `aria-hidden`). 팔레트 줄 끝의 키는
 * 단추 안 `<kbd>` 글자이고, 그 키는 화면이 따로 듣는다(알린 키 = 듣는 키).
 */
export interface PaletteOnlyAction {
  label: string;
  /** 팔레트 줄 끝에 설 키 표기(`kbd()` 를 지난 것). */
  shortcut?: string;
  run: () => void;
}

export function PaletteOnly({ actions }: { actions: ReadonlyArray<PaletteOnlyAction | null | false> }) {
  const list = actions.filter((a): a is PaletteOnlyAction => !!a);
  if (list.length === 0) return null;
  return (
    <div className="palette-only" aria-hidden="true">
      {list.map((a) => (
        <button key={a.label} type="button" tabIndex={-1} data-palette-action="" onClick={a.run}>
          {a.label}
          {a.shortcut ? <kbd>{a.shortcut}</kbd> : null}
        </button>
      ))}
    </div>
  );
}
