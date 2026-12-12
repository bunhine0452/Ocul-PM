/**
 * 변경 화면의 키 (11-15 #diff-keys) — 화면 루트가 듣는다(입력칸 안은 빼고). 치트시트(⌘/)의 DIFF
 * 묶음(`shortcutRegistry`)이 이 표를 그대로 옮겨 적는다: 알린 키 = 듣는 키. 예전 표는 화면에 없는
 * 키 셋(/ · n/N · f)을 알렸고 화면은 j/k 만 들었다.
 *
 *   j / k   파일        [ / ]   일지 묶음       n / p   파일 안 덩이
 *   ⌥n      다음 메모   e       편집기에서 그 줄  v       봤음
 *   c       맥락 펼치기 · 평소 보기 (12-12 #fold-context)
 *   ⌘↩      이 파일을 Claude 에게 보내기 (12-13 — 파일 머리 단추의 키캡이 약속하는 키)
 *
 * 두벌식이면 한 글자 키가 ㅓ · ㅏ · ㅜ · ㅔ · ㄷ · ㅍ · ㅊ 로 온다(`e.key`) — 라틴 글자가 아니면 자리(`e.code`)로
 * 라틴 글자를 되찾는다. `readChord` 는 맥 · 비-mac 무수식 갈래 모두 `e.key` 를 그대로 돌려주므로 이 훅이
 * 직접 한다. 라틴 글자면 `e.key` 를 그대로 쓴다(드보락 · AZERTY 는 자리가 아니라 글자가 맞다).
 */
import { useCallback, useEffect, useRef, type KeyboardEvent, type RefObject } from "react";

import { readChord } from "@/lib/kbd";
import type { RecentChange } from "@/lib/recentChangesStore";
import { groupKey, leadPaths, visiblePaths, type ChangeBuckets, type ListFolds } from "./changeGroups";
import { classifyDiffLines, firstChangedLine, groupIntoHunks, splitLegacyCut } from "./diffParse";

export interface DiffKeyDeps {
  buckets: ChangeBuckets;
  changes: readonly RecentChange[];
  open: ReadonlySet<string>;
  expand: (key: string) => void;
  generated: ReadonlySet<string>;
  generatedOpen: boolean;
  /** 끝의 「본 것」 에 접힌 파일 — 펼쳤을 때만 j/k 가 지난다. 묶음 건너뛰기([ ])는 늘 건너뛴다. */
  viewedFold: ReadonlySet<string>;
  viewedOpen: boolean;
  /** 맨 위 층(시험 · CI) · 끝에 접힌 검증 선 일지 — 목록과 같은 차례를 지나게(12-12 #review-order). */
  lead?: ReadonlySet<string>;
  proven?: ReadonlySet<string>;
  provenOpen?: boolean;
  selected: string | null;
  select: (path: string) => void;
  /** 지금 본문의 패치 — 「e」 가 여는 줄과 덩이 수. 바이너리면 null. */
  patch: string | null;
  /** 메모가 달린 파일 — 「⌥n」 이 지금 파일에 메모가 없을 때 건너갈 곳. */
  notedFiles: ReadonlySet<string>;
  toggleViewed: () => void;
  /** 고른 파일의 「맥락 펼치기」 — 막혀 있으면(새 파일 · 이진 파일) 부르는 쪽이 아무것도 안 한다. */
  toggleWide: () => void;
  /** 고른 파일을 Claude 에게 보내기(⌘↩) — 파일 머리의 「Claude 에게 보내기」 와 같은 일. */
  ask: () => void;
  openEditorAt: (line: number | null) => void;
  listRef: RefObject<HTMLDivElement | null>;
  bodyRef: RefObject<HTMLDivElement | null>;
}

const isTyping = (el: HTMLElement) => el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable;

/**
 * 맥락을 펼친 덩이 안의 바뀐 줄 묶음마다 첫 줄 — 펼치면 덩이가 하나뿐이라 덩이 머리로는 n · p 가 서지 않는다.
 * 한 줄 보기는 `.dl.add` · `.dl.del`, 나란히 보기는 그 안의 `.dl-x.add` · `.dl-x.del` 이 바뀐 줄이다. 접힌 묶음
 * (`.dl-fold`)과 안 바뀐 줄이 묶음을 끊는다.
 */
export function changeStarts(hunk: HTMLElement): HTMLElement[] {
  const starts: HTMLElement[] = [];
  let inRun = false;
  for (const el of hunk.querySelectorAll<HTMLElement>(".dl, .dl-fold")) {
    if (el.classList.contains("meta")) continue;
    const changed =
      el.classList.contains("dl") &&
      (el.classList.contains("add") || el.classList.contains("del") || el.querySelector(".dl-x.add, .dl-x.del") !== null);
    if (changed && !inRun) starts.push(el);
    inRun = changed;
  }
  return starts;
}

/** 한 글자 키를 라틴 글자로 — 한글 자모처럼 라틴이 아닌 글자는 자리(`KeyJ` → `j`)로 되찾는다. */
export function latinKey(key: string, code: string | undefined): string {
  if (key.length !== 1 || /^[\x20-\x7e]$/.test(key)) return key;
  const m = /^Key([A-Z])$/.exec(code ?? "");
  return m ? m[1].toLowerCase() : key;
}

export function useDiffKeys(d: DiffKeyDeps): (e: KeyboardEvent<HTMLElement>) => void {
  // 덩이 · 메모 자리 — 레이아웃이 없을 때(또는 첫 덩이에서) 이어 갈 곳. 파일을 바꾸면 처음으로.
  const hunkAt = useRef(0);
  const noteAt = useRef(-1);
  useEffect(() => {
    hunkAt.current = 0;
    noteAt.current = -1;
  }, [d.selected]);

  const focusRow = useCallback(
    (path: string) =>
      requestAnimationFrame(() => {
        for (const row of d.listRef.current?.querySelectorAll<HTMLElement>(".chg-item") ?? []) {
          if (row.dataset.path === path) row.focus({ preventScroll: true });
        }
      }),
    [d.listRef],
  );

  return (e) => {
    const target = e.target as HTMLElement;
    if (isTyping(target)) return;
    const chord = readChord(e);
    if (chord.mod) {
      // ⌘↩ — 줄 단추 위에서 눌러도 그 줄을 다시 고르지 않게 기본 동작(단추 누름)을 막는다.
      if (chord.key !== "Enter" || chord.shift || chord.alt || !d.selected) return;
      e.preventDefault();
      d.ask();
      return;
    }
    const key = latinKey(chord.key, e.code);
    if (chord.alt) {
      if (e.code !== "KeyN" && key.toLowerCase() !== "n") return;
      e.preventDefault();
      nextNote();
      return;
    }
    if (e.shiftKey && key !== "[" && key !== "]") return;
    const paths = visiblePaths(d.buckets, d.changes, d.open, folds());
    const move = (path: string | undefined) => {
      if (!path) return;
      d.select(path);
      // 포커스도 따라간다 — 안 그러면 이전 줄에 남은 포커스에서 Enter 가 옛 줄을 다시 고른다.
      focusRow(path);
    };
    switch (key) {
      case "j":
      case "k": {
        if (paths.length === 0) return;
        e.preventDefault();
        const cur = d.selected ? paths.indexOf(d.selected) : -1;
        move(paths[key === "j" ? Math.min(cur + 1, paths.length - 1) : Math.max(cur - 1, 0)]);
        return;
      }
      case "[":
      case "]": {
        if (!d.buckets.known) return;
        e.preventDefault();
        jumpGroup(key === "]" ? 1 : -1, move);
        return;
      }
      case "n":
      case "p":
        e.preventDefault();
        jumpHunk(key === "n" ? 1 : -1);
        return;
      case "e":
        if (!d.selected) return;
        e.preventDefault();
        d.openEditorAt(currentLine());
        return;
      case "v":
        if (!d.selected) return;
        e.preventDefault();
        d.toggleViewed();
        return;
      case "c":
        if (!d.selected) return;
        e.preventDefault();
        d.toggleWide();
        return;
    }
  };

  function folds(): ListFolds {
    return {
      generated: d.generated,
      generatedOpen: d.generatedOpen,
      viewed: d.viewedFold,
      viewedOpen: d.viewedOpen,
      lead: d.lead,
      proven: d.proven,
      provenOpen: d.provenOpen,
    };
  }

  /** 시험 · CI(있으면) → 일지 없음(있으면) → 일지 묶음들 차례. 그 묶음을 펼치고 보이는 첫 파일로. 접힌 검증 선 일지는 건너뛴다. */
  function jumpGroup(dir: 1 | -1, move: (path: string | undefined) => void) {
    const lead = d.lead ?? new Set<string>();
    const proven = d.proven ?? new Set<string>();
    const keep = (p: string) => !d.generated.has(p) && !d.viewedFold.has(p) && !lead.has(p);
    const stops: Array<{ key: string | null; files: string[] }> = [];
    const top = leadPaths(d.buckets, d.changes, folds());
    if (top.length > 0) stops.push({ key: null, files: top });
    const loose = d.buckets.unrecorded.filter(keep);
    if (loose.length > 0) stops.push({ key: null, files: loose });
    for (const g of d.buckets.groups) {
      if (proven.has(groupKey(g)) && !d.provenOpen) continue;
      const files = g.files.filter(keep);
      if (files.length > 0) stops.push({ key: groupKey(g), files });
    }
    if (stops.length === 0) return;
    const cur = d.selected ? stops.findIndex((s) => s.files.includes(d.selected!)) : -1;
    const next = stops[Math.max(0, Math.min(stops.length - 1, cur < 0 ? (dir > 0 ? 0 : stops.length - 1) : cur + dir))];
    if (next.key) d.expand(next.key);
    move(next.files[0]);
  }

  /** 덩이 머리들과, 레이아웃이 있으면 지금 맨 위에 걸친 덩이의 순번(첫 머리 위면 -1). 레이아웃이 없으면 null. */
  function hunkHeads(): { heads: HTMLElement[]; at: number | null } {
    const box = d.bodyRef.current;
    const wide = box?.querySelector<HTMLElement>(".dl-hunk[data-wide]") ?? null;
    const heads = wide ? changeStarts(wide) : [...(box?.querySelectorAll<HTMLElement>(".hunk-head") ?? [])];
    if (!box || !heads.some((h) => h.getBoundingClientRect().height > 0)) return { heads, at: null };
    const top = box.getBoundingClientRect().top;
    const below = heads.findIndex((h) => h.getBoundingClientRect().top > top + 2);
    return { heads, at: (below < 0 ? heads.length : below) - 1 };
  }

  /** 다음 · 앞 덩이 머리로 — 레이아웃이 있으면 지금 맨 위에 걸친 덩이를 기준으로. */
  function jumpHunk(dir: 1 | -1) {
    const { heads, at } = hunkHeads();
    if (heads.length === 0) return;
    const next = Math.max(0, Math.min(heads.length - 1, (at ?? hunkAt.current) + dir));
    hunkAt.current = next;
    heads[next].scrollIntoView?.({ block: "start" });
  }

  /**
   * 지금 보이는 덩이의 새 쪽에서 처음 바뀐 줄. 「보이는」 은 레이아웃으로 잰다 — 마우스로 스크롤해 다른
   * 덩이를 보고 있는데 n/p 로 마지막에 옮긴 덩이(화면에 없는 줄)를 열던 것. 레이아웃이 없을 때만 그 자리.
   */
  function currentLine(): number | null {
    if (!d.patch) return null;
    if (d.bodyRef.current?.querySelector(".dl-hunk[data-wide]")) {
      const { heads, at } = hunkHeads();
      const head = heads[at == null ? hunkAt.current : Math.max(0, at)] ?? heads[0];
      const no = Number(head?.dataset.no);
      if (Number.isFinite(no) && no > 0) return no;
    }
    const hunks = groupIntoHunks(classifyDiffLines(splitLegacyCut(d.patch).body)).filter((h) => h.header);
    const { at } = hunkHeads();
    const hunk = hunks[at == null ? hunkAt.current : Math.max(0, at)] ?? hunks[0];
    return hunk ? firstChangedLine(hunk) : null;
  }

  /** 이 파일의 다음 메모로, 없으면 메모가 달린 다음 파일로. */
  function nextNote() {
    const notes = [...(d.bodyRef.current?.querySelectorAll<HTMLElement>(".dl-note") ?? [])];
    if (notes.length > 0) {
      noteAt.current = (noteAt.current + 1) % notes.length;
      notes[noteAt.current].scrollIntoView?.({ block: "center" });
      return;
    }
    const order = d.changes.map((c) => c.path).reverse();
    const from = d.selected ? order.indexOf(d.selected) : -1;
    const rest = [...order.slice(from + 1), ...order.slice(0, from + 1)];
    const hit = rest.find((p) => d.notedFiles.has(p));
    if (hit) {
      d.select(hit);
      focusRow(hit);
    }
  }
}
