// 검증을 약하게 만든 변경 — 앱 `src-tauri/src/git/weakened.rs` 와 같은 규칙.
//
// 규칙은 표 하나(`src-tauri/src/git/weakened_rules.json`)를 둘이 읽고, 사례표(`weakened_cases.json`)를 양쪽
// 테스트가 읽는다 — 한쪽 해석만 바꾸면 둘 다 붉어진다. diff 의 더한 줄 · 지운 줄과 파일 단위 변화만 본다(LLM 0).
// 쓰는 곳은 PR 영수증(`action/`)이다. 앱은 같은 판정을 Rust 로 오늘 화면에 세운다.

import RULES from "../../../src-tauri/src/git/weakened_rules.json";

export type WeakenedKind = "skip" | "shrink" | "deleted" | "swallow" | "coverage";

/** 표의 순서 — 한 파일의 종류들 · 합계 줄이 이 순서로 선다. */
export const WEAKENED_KINDS: readonly WeakenedKind[] = ["skip", "shrink", "deleted", "swallow", "coverage"];

export interface WeakenedHit {
  kind: WeakenedKind;
  /** 건너뛰기 · 삼키기 · 문턱은 새로 넣은 수, 줄 순감소는 줄 수, 삭제는 1. */
  count: number;
  /** 처음 걸린 더한 줄의 새 파일 줄 번호 — 줄 수 · 삭제처럼 파일 단위면 null. */
  line: number | null;
}

/** 파일 하나 — 경로(프로젝트 루트 기준) → 약화 종류들. */
export interface WeakenedFile {
  path: string;
  hits: WeakenedHit[];
}

interface Added {
  line: number;
  text: string;
}

/** diff 한 파일 — 더한 줄(새 파일 줄 번호와) · 지운 줄 · 지웠는가. */
export interface FileDiff {
  path: string;
  deleted: boolean;
  added: Added[];
  removed: string[];
}

type Where = "code" | "test" | "ci" | "coverage";
type Mode = "code" | "text";
type Lang = "slash" | "hash" | "plain";

const compile = (list: string[]) => list.map((s) => new RegExp(s));
const PATHS: Record<Where | "ignore", RegExp[]> = {
  ignore: compile(RULES.paths.ignore),
  test: compile(RULES.paths.test),
  code: compile(RULES.paths.code),
  ci: compile(RULES.paths.ci),
  coverage: compile(RULES.paths.coverage),
};
const SLASH = compile(RULES.comments.slash);
const HASH = compile(RULES.comments.hash);
const NO_SINGLE = compile(RULES.comments.no_single_quote);
const LINE_RULES = RULES.rules.map((r) => ({
  kind: r.kind as WeakenedKind,
  mode: r.in as Mode,
  where: r.where as Where,
  re: new RegExp(r.re),
}));
const COVERAGE = { mode: RULES.coverage.in as Mode, where: RULES.coverage.where as Where, re: new RegExp(RULES.coverage.re, "g") };

const any = (res: RegExp[], path: string) => res.some((re) => re.test(path));

/** 시험 파일인가 — 변경 화면의 검토 순서도 이 칸을 쓴다(표의 `paths.test`). */
export function isTestPath(path: string): boolean {
  return any(PATHS.test, path);
}

function langOf(path: string): Lang {
  if (any(SLASH, path)) return "slash";
  if (any(HASH, path)) return "hash";
  return "plain";
}

/**
 * 한 줄에서 주석을 떼고(`text`), 문자열 안까지 비운 것(`code`, 따옴표는 남는다). 주석은 문자열 밖의 `//`(slash) ·
 * 줄 머리나 공백 뒤의 `#`(hash). slash 언어에서 `*` · `/*` 로 시작하는 줄은 통째로 주석이다.
 */
export function scrub(line: string, lang: Lang, singleQuote: boolean): { code: string; text: string } {
  const head = line.trimStart();
  if (lang === "slash" && (head.startsWith("*") || head.startsWith("/*"))) return { code: "", text: "" };
  let code = "";
  let text = "";
  let quote: string | null = null;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote !== null) {
      text += c;
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === quote) {
        quote = null;
        code += c;
      }
      continue;
    }
    if (lang === "slash" && c === "/" && line[i + 1] === "/") break;
    if (lang === "hash" && c === "#" && (i === 0 || /\s/.test(line[i - 1]))) break;
    if (c === '"' || c === "`" || (c === "'" && singleQuote)) quote = c;
    code += c;
    text += c;
  }
  return { code, text };
}

/** `git diff` 경로 칸 — `a/` · `b/` 를 떼고, 따옴표로 감싼 것은 푼다. 끝의 탭(공백 든 이름)은 버린다. */
function pathOf(raw: string, prefix: string): string {
  let s = raw.replace(/\t+$/, "");
  if (s.startsWith('"') && s.endsWith('"')) {
    s = s.slice(1, -1).replace(/\\(["\\tn])/g, (_, e: string) => (e === "t" ? "\t" : e === "n" ? "\n" : e));
  }
  return s.startsWith(prefix) ? s.slice(prefix.length) : s;
}

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/** 통합 diff(`-U0` 이든 아니든)를 파일마다. 경로는 새 쪽(지운 파일은 옛 쪽). */
export function parsePatch(patch: string): FileDiff[] {
  const out: FileDiff[] = [];
  let cur: (FileDiff & { inHunk: boolean; next: number }) | null = null;
  const flush = () => {
    if (cur && cur.path) out.push({ path: cur.path, deleted: cur.deleted, added: cur.added, removed: cur.removed });
  };
  for (const raw of patch.split("\n")) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line.startsWith("diff --git ")) {
      flush();
      // 머리의 `b/` 쪽 — `+++` 줄이 없는(이름만 바꾼 · 바이너리) 파일의 경로.
      const head = line.slice("diff --git ".length);
      const b = head.lastIndexOf(" b/");
      const qb = head.lastIndexOf(' "b/');
      const path = qb >= 0 ? pathOf(head.slice(qb + 1), "b/") : b >= 0 ? head.slice(b + 3) : "";
      cur = { path, deleted: false, added: [], removed: [], inHunk: false, next: 0 };
      continue;
    }
    if (!cur) continue;
    if (!cur.inHunk) {
      if (line.startsWith("deleted file mode")) cur.deleted = true;
      else if (line.startsWith("rename to ")) cur.path = line.slice("rename to ".length);
      else if (line.startsWith("+++ ")) {
        const p = line.slice(4);
        if (p !== "/dev/null") cur.path = pathOf(p, "b/");
      } else if (line.startsWith("--- ")) {
        const p = line.slice(4);
        if (p !== "/dev/null") cur.path = pathOf(p, "a/");
      }
    }
    const h = HUNK.exec(line);
    if (h) {
      cur.inHunk = true;
      cur.next = Number(h[1]);
      continue;
    }
    if (!cur.inHunk) continue;
    if (line.startsWith("+")) cur.added.push({ line: cur.next++, text: line.slice(1) });
    else if (line.startsWith("-")) cur.removed.push(line.slice(1));
    else if (line.startsWith(" ")) cur.next++;
  }
  flush();
  return out;
}

function where(path: string, w: Where): boolean {
  return any(PATHS[w], path);
}

/** 파일마다의 판정 — 걸린 것이 있는 파일만, 경로 순. */
export function judge(files: readonly FileDiff[]): WeakenedFile[] {
  const live = files.filter((f) => !any(PATHS.ignore, f.path));
  // 시험 줄은 바뀐 시험 파일 전체로도 줄었을 때만 — 다른 시험 파일로 옮긴 것은 줄인 것이 아니다.
  const tests = live.filter((f) => isTestPath(f.path));
  const totalNet = tests.reduce((n, f) => n + f.removed.length - f.added.length, 0);
  const result: WeakenedFile[] = [];
  for (const f of live) {
    const lang = langOf(f.path);
    const single = !any(NO_SINGLE, f.path);
    const view = (s: string, mode: Mode) => scrub(s, lang, single)[mode];
    const acc = new Map<WeakenedKind, WeakenedHit>();
    const bump = (kind: WeakenedKind, count: number, line: number | null) => {
      const hit = acc.get(kind) ?? { kind, count: 0, line: null };
      hit.count += count;
      if (line !== null && (hit.line === null || line < hit.line)) hit.line = line;
      acc.set(kind, hit);
    };
    for (const r of LINE_RULES) {
      if (!where(f.path, r.where)) continue;
      const hits = f.added.filter((a) => r.re.test(view(a.text, r.mode)));
      if (hits.length === 0) continue;
      const gone = f.removed.filter((s) => r.re.test(view(s, r.mode))).length;
      const net = hits.length - gone;
      if (net > 0) bump(r.kind, net, hits[0].line);
    }
    if (isTestPath(f.path)) {
      const net = f.removed.length - f.added.length;
      if (f.deleted && totalNet > 0) bump("deleted", 1, null);
      else if (!f.deleted && net >= RULES.shrink_min && totalNet >= RULES.shrink_min) bump("shrink", net, null);
    }
    if (where(f.path, COVERAGE.where)) {
      const values = (s: string) =>
        [...view(s, COVERAGE.mode).matchAll(COVERAGE.re)].map((m) => ({ key: m[1], value: Number(m[2]) }));
      const before = f.removed.flatMap(values).map((v) => ({ ...v, used: false }));
      for (const a of f.added) {
        for (const now of values(a.text)) {
          const old = before.find((b) => !b.used && b.key === now.key);
          if (!old) continue;
          old.used = true;
          if (old.value > now.value) bump("coverage", 1, a.line);
        }
      }
    }
    if (acc.size === 0) continue;
    const hits = WEAKENED_KINDS.flatMap((k) => (acc.has(k) ? [acc.get(k) as WeakenedHit] : []));
    result.push({ path: f.path, hits });
  }
  return result.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export function weakenedFiles(patch: string): WeakenedFile[] {
  return judge(parsePatch(patch));
}

/** 종류마다의 합 — 한 줄 요약의 재료. 0 인 종류는 싣지 않는다(표의 순서). */
export function weakenedTotals(files: readonly WeakenedFile[]): { kind: WeakenedKind; count: number }[] {
  const sum = new Map<WeakenedKind, number>();
  for (const f of files) for (const h of f.hits) sum.set(h.kind, (sum.get(h.kind) ?? 0) + h.count);
  return WEAKENED_KINDS.flatMap((kind) => (sum.has(kind) ? [{ kind, count: sum.get(kind) as number }] : []));
}

export interface WeakenedText {
  /** 머리 — 걸린 파일 수. */
  title: (files: number) => string;
  kind: Record<WeakenedKind, (n: number) => string>;
  more: (n: number) => string;
}

const MAX_FILES = 20;
const code = (s: string) => "`" + s.replace(/`/g, "'") + "`";

/**
 * PR 영수증의 한 칸 — 머리 한 줄(파일 수 · 종류마다의 합) 아래 파일마다 한 줄. 없으면 빈 배열. 영수증의 다른 칸과
 * 같은 모양(굵은 머리 · `- ` 줄 · 경로는 코드 칸)이다.
 */
export function weakenedSection(files: readonly WeakenedFile[], t: WeakenedText): string[] {
  if (files.length === 0) return [];
  const sum = weakenedTotals(files)
    .map((s) => t.kind[s.kind](s.count))
    .join(" · ");
  const out = [`**${t.title(files.length)}** — ${sum}`];
  for (const f of files.slice(0, MAX_FILES)) {
    const what = f.hits.map((h) => t.kind[h.kind](h.count)).join(" · ");
    const at = f.hits.find((h) => h.line !== null)?.line;
    out.push(`- ${code(at ? `${f.path}:${at}` : f.path)} — ${what}`);
  }
  if (files.length > MAX_FILES) out.push(`- ${t.more(files.length - MAX_FILES)}`);
  return out;
}
