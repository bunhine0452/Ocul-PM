// 일지 본문의 「## 검증」 칸을 읽는다 — 증거 등급(`oculpm/evidence.rs`)의 근거가 된 줄들이다.
// 등급 자체는 캐시 투영이 매긴다. 여기는 그 근거를 **보여 주려고** 줄을 꺼낼 뿐이다.

// 끝 경계는 `\b` 가 아니다 — `\b` 는 한글을 낱말 문자로 안 봐서 「## 검증」 뒤에서 영영 맞지 않았다
// (예전 EvidenceCard 가 한국어 일지의 검증 줄을 한 번도 못 읽던 이유). 글자·숫자가 이어지지만 않으면 된다.
// i18n-ignore-next-line -- 일지 본문의 섹션 헤더를 찾는 정규식 (표시 문자열 아님)
const HEADER = /^#{2,4}\s*(검증|Verification)(?![\p{L}\p{N}_])/mu;
const NEXT = /^#{1,4}\s/m;

// 검증 칸의 `미확인: <확인 못 한 것>` 줄 (템플릿 v22, 영어 판 `Unverified:`) — `oculpm/evidence.rs` 의 `unverified_line` 과
// 같은 규칙(사례표 `src-tauri/src/git/receipt_cases.json` 의 unverified). 결과 줄이 아니라 사람이 볼 것이다.
// i18n-ignore-next-line -- 일지 본문의 줄 머리를 찾는 정규식 (표시 문자열 아님)
const UNVERIFIED = /^[ \t]*(?:[-*+][ \t]+)?(?:\*\*)?(?:미확인|[Uu]nverified)(?:\*\*)?[ \t]*[:：](?:\*\*)?[ \t]*(.*?)\r?$/u;
// i18n-ignore-next-line -- 「없음」 류 값 (표시 문자열 아님)
const NOTHING_LEFT = /^(없음|없다|none|n\/?a|-|—|–)\.?$/iu;

/**
 * 검증 칸의 본문 — 다음 헤딩 앞까지. 칸이 없으면 `null`. 머리 줄에 남은 글(「## 검증 결과」 의 「결과」 · 「## 검증 (로컬)」)은
 * 머리의 말이지 칸의 줄이 아니다 — 예전엔 그 조각이 첫 줄로 읽혀 판 아래에 사람 글 한 줄로 섰다. 이음표(`:` · `—` · `-`)
 * 뒤에 적은 것(「## 검증: `pnpm test` → 5 passed」)만 줄로 남긴다(잃지 않는다).
 */
function sectionOf(body: string): string | null {
  const m = HEADER.exec(body);
  if (!m) return null;
  const rest = body.slice(m.index + m[0].length);
  const end = NEXT.exec(rest);
  const section = end ? rest.slice(0, end.index) : rest;
  const nl = section.indexOf("\n");
  const head = (nl < 0 ? section : section.slice(0, nl)).replace(/\r$/, "");
  const said = /^\s*[:：—–-]\s*(.*)$/u.exec(head);
  return (said ? said[1] : "") + (nl < 0 ? "" : section.slice(nl));
}

/** 이 한 줄이 `미확인:` 줄인가. */
export function isUnverifiedLine(line: string): boolean {
  return UNVERIFIED.test(line);
}

/** 검증 칸의 `미확인:` 줄 값들 — 「없음」 류와 빈 값은 뺀다. 상세가 「사람이 볼 것」 으로 따로 세운다. */
export function unverifiedLines(body: string): string[] {
  return (sectionOf(body) ?? "")
    .split("\n")
    .map((l) => UNVERIFIED.exec(l)?.[1].trim().replace(/(\*\*)+$/, "").trim() ?? "")
    .filter((v) => v !== "" && !NOTHING_LEFT.test(v));
}

/** 인라인 마크다운 표식(`` ` ``·`**`)을 벗긴다 — 복사 · 툴팁처럼 글자만 쓰는 자리용. 화면은 `raw` 줄을 그린다. */
function plain(line: string): string {
  return line.replace(/`/g, "").replace(/\*\*/g, "");
}

/**
 * 검증 칸의 줄들 — 목록 표식·코드 울타리·빈 줄 제외, 최대 `cap` 줄. 칸이 없으면 `[]`.
 * `raw` 면 인라인 표식(백틱 · `**`)을 그대로 둔다 — 그리는 쪽(`MachineText`)이 백틱을 기계 글씨로 읽는다(11-15 V-08).
 * `미확인:` 줄은 뺀다 — 결과 줄이 아니다(검증 칸의 끝 줄 `proof_line` 도 건너뛴다). 그 값은 [`unverifiedLines`].
 */
export function verificationLines(body: string, cap = 8, raw = false): string[] {
  return (sectionOf(body) ?? "")
    .split("\n")
    .filter((l) => !isUnverifiedLine(l))
    // 목록 표식은 `-` · `*` 만이 아니다 — `+` · 번호(`1.` · `2)`) · 할 일 칸(`- [x]`)으로 적은 줄은 표식이 머리에 남아
    // 명령으로 읽히지 못하고 판 밖 사람 글로 밀렸다.
    .map((l) => l.replace(/^\s*(?:[-*+]|\d{1,3}[.)])\s+(?:\[[ xX]\]\s+)?/, "").trim())
    .filter((l) => l.length > 0 && !l.startsWith("```"))
    .map((l) => (raw ? l : plain(l)))
    .slice(0, cap);
}

// ── 검증 판 (12-13 시안 2판 #journal-screen) ─────────────────────────────────────────────────────────────
// 검증 칸의 줄을 「명령마다 한 줄」 로 가른다 — `$ 명령 · 결과 끝 줄 · ✓/✗`. 한 문단으로 흐르던 때는 명령 · 결과 · 메모가
// 한 줄 안에서 글꼴을 번갈아 바꿨다. 뽑는 것은 확신할 때만이다: 줄(또는 ` · ` · `; ` 로 가른 조각)의 **머리**에 선
// 명령(백틱 · `$ ` · 맨 명령 이름)만 행이 되고, 그러지 못한 조각은 사람 글로 판 아래에 남는다(`rest`).

/** 명령 이름 — `MachineText` 의 명령 목록과 같은 벌에 `rustfmt` 를 더했다. */
const CMD = "(?:pnpm|npm|npx|yarn|bun|cargo|git|node|python3?|pytest|go|make|tsc|vitest|gh|deno|rustc|rustfmt)";
const TICK_CMD = new RegExp(`^\`(?:\\$\\s*)?(${CMD}\\b[^\`]*)\``, "u");
const BARE_CMD = new RegExp(`^(?:\\$\\s+)?(${CMD})\\b`, "u");
/** 맨 명령의 인자 — 플래그 · 경로 · 하위 명령 꼴(글자로 시작). 수 · 한글 · 화살표에서 멈춘다. */
const ARG_WORD = /^[A-Za-z@./_-][\w@./:=+,-]*$/u;
/** 인자에서 사람 말로 넘어가는 낱말(「pnpm test passed」 의 passed). */
const PROSE_WORD = /^(?:passed|failed|ok|on|and|or|with|after|before|then|again|still|locally|clean|green)$/i;
/** 흔한 영어 낱말이기도 한 명령 — 맨 명령일 때는 바로 뒤가 인자 꼴이어야 한다(「make sure」). */
const AMBIGUOUS_CMD = /^(?:go|make|node)$/;
/** 명령과 결과 사이의 이음표. */
const JOINER = /^\s*(?:→|=>|->|—|–|:)?\s*/u;
/** 줄 머리의 짧은 이름표(「레인:」 · 「합류:」) — 바로 뒤에 명령이 설 때만. */
const LABEL = new RegExp(`^([^\`:：]{1,40}?)\\s*[:：]\\s+(?=\`|\\$\\s|${CMD}\\b)`, "u");
/** 결과 토큰 — 수와 함께 선 통과 · 실패 · 끝 코드 · 경고 수. */
const RESULT_TOKEN =
  // i18n-ignore-next-line -- 일지 결과 줄의 한국어 낱말을 찾는 정규식 (표시 문자열 아님)
  /\b\d[\d,]*\s+(?:[a-z]+\s+)?(?:passed|failed|skipped|tests?)\b|\b(?:passed|failed)\s*[=:]\s*\d|\bexit(?:\s+code)?\s*[=:]?\s*\d+\b|\bok\b|\bOK\b|\bsuccess\b|\bFAIL(?:ED)?\b|error\[|통과|실패|(?:경고|오류|에러|차이|문제|warnings?|errors?)\s*[=:]?\s*\d+\b|오류\s*없음|✓|✗/u;
/** 실패의 꼴 — 0 이 아닌 실패 수 · 끝 코드, FAIL, `error[`. 한국어 「실패」 는 「실패 뒤 고침」 같은 말이 많아 보지 않는다. */
const FAIL_MARK =
  /\b[1-9]\d*\s+(?:[a-z]+\s+)?(?:failed|failing|errors?)\b(?!\s*[=:])|\b(?:failed|errors?)\s*[=:]\s*[1-9]|\bexit(?:\s+code)?\s*[=:]?\s*[1-9]\d*\b|\bFAIL(?:ED)?\b|error\[|✗/u;
/** 통과의 꼴 — 실패의 꼴이 없을 때만 본다. */
const PASS_MARK =
  // i18n-ignore-next-line -- 일지 결과 줄의 한국어 낱말을 찾는 정규식 (표시 문자열 아님)
  /\b\d[\d,]*\s+(?:[a-z]+\s+)?passed\b|\bpassed\s*[=:]\s*\d|\bexit(?:\s+code)?\s*[=:]?\s*0\b|\bok\b|\bOK\b|\bsuccess\b|통과|(?:경고|오류|에러|차이|문제|warnings?|errors?)\s*[=:]?\s*0\b|\b0\s+(?:warnings?|errors?|failed)\b|오류\s*없음|✓/u;

export type VerifyMark = "pass" | "fail" | null;

/** 검증 판의 한 줄 — 명령 · 결과 끝 줄 · 표시. */
export interface VerifyRow {
  /** 그 줄 머리의 이름표(「레인」) — 같은 줄에서 뽑은 첫 행에만 붙는다. */
  label?: string;
  command: string;
  /** 결과 끝 줄 — 명령 뒤 결과 토큰이 선 첫 조각과 그 뒤로 이어진 도구 출력 조각 가운데 마지막(없으면 첫 조각). 적힌 것이 없으면 "". */
  result: string;
  /** 명령 뒤에 적힌 조각 전부(툴팁) — 끝 줄만 보이므로 앞 조각은 여기서 읽는다. */
  full: string;
  mark: VerifyMark;
}

export interface VerifyPanel {
  rows: VerifyRow[];
  /** 명령으로 읽지 못한 조각 — 판 아래 사람 글로 선다(백틱은 그대로, 그리는 쪽이 기계 글씨로 읽는다). */
  rest: string[];
}

/** 결과 한 줄의 표시 — 실패가 먼저다. 결과 토큰이 없으면 `null`(표시 없음 — 「적용」 · 「반영」 은 판정이 아니다). */
export function markOf(result: string): VerifyMark {
  if (FAIL_MARK.test(result)) return "fail";
  return PASS_MARK.test(result) ? "pass" : null;
}

/** ` · ` · `; ` 로 조각을 가른다 — 백틱 안 · 괄호 안은 가르지 않는다(「(고치기 전 6 · 11)」 · 「`cold 6 · warm 1`」). */
function clauses(line: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let tick = false;
  let start = 0;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "`") tick = !tick;
    else if (tick) continue;
    else if (c === "(" || c === "（") depth += 1;
    else if ((c === ")" || c === "）") && depth > 0) depth -= 1;
    else if (depth === 0 && (line.startsWith(" · ", i) || line.startsWith("; ", i))) {
      out.push(line.slice(start, i));
      start = i + (line[i] === ";" ? 2 : 3);
      i = start - 1;
    }
  }
  out.push(line.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

/** 조각 머리의 명령 — 백틱으로 감싼 명령이거나 인자를 하나 이상 단 맨 명령. 없으면 `null`. */
function headCommand(clause: string): { command: string; after: string } | null {
  const tick = TICK_CMD.exec(clause);
  if (tick) return { command: tick[1].trim(), after: clause.slice(tick[0].length) };
  const bare = BARE_CMD.exec(clause);
  if (!bare) return null;
  const words = clause.slice(bare[0].length).split(/(\s+)/);
  let end = bare[0].length;
  let args = 0;
  for (let i = 0; i < words.length; i += 2) {
    const sep = words[i - 1] ?? "";
    const w = words[i];
    if (w === "") continue;
    if (!ARG_WORD.test(w) || PROSE_WORD.test(w)) break;
    end += sep.length + w.length;
    args += 1;
  }
  // 인자 없는 맨 이름은 뒤가 한글이 아닐 때만 — 「git 을 다섯 번」 은 사람 말이고 「vitest 52 파일」 은 명령이다.
  if (args === 0 && /^\s*[\p{Script=Hangul}]/u.test(clause.slice(bare[0].length))) return null;
  if (AMBIGUOUS_CMD.test(bare[1]) && !/^\s+(?:-|\S*[/=.]|test\b|build\b|run\b|vet\b|fmt\b)/u.test(clause.slice(bare[0].length))) return null;
  return { command: clause.slice(0, end).replace(/^\$\s+/, "").trim(), after: clause.slice(end) };
}

/** 도구 출력 조각인가 — 백틱 · 괄호 밖에 한글이 없다(「`Tests 2482 passed`(고침 있음)」 은 출력, 「프런트 잡 success」 는 사람 말). */
function isOutputPiece(piece: string): boolean {
  return !/[\p{Script=Hangul}]/u.test(piece.replace(/`[^`]*`/g, "").replace(/\([^()]*\)/g, ""));
}

/** 표시할 글 — 백틱 · `**` 를 벗긴다. */
function bare(s: string): string {
  return plain(s).trim();
}

/** 한 줄(검증 칸의 목록 한 항목)을 행과 남은 조각으로. */
function splitLine(line: string): { rows: VerifyRow[]; rest: string | null } {
  let label: string | undefined;
  let text = line;
  const lab = LABEL.exec(line);
  if (lab) {
    label = bare(lab[1]);
    text = line.slice(lab[0].length);
  }
  const rows: Array<VerifyRow & { pieces: string[] }> = [];
  const leftover: string[] = [];
  for (const clause of clauses(text)) {
    const head = headCommand(clause);
    if (head) {
      const first = head.after.replace(JOINER, "").trim();
      rows.push({ command: bare(head.command), result: "", full: "", mark: null, pieces: first ? [first] : [] });
    } else if (rows.length > 0) rows[rows.length - 1].pieces.push(clause);
    else leftover.push(clause);
  }
  const out: VerifyRow[] = [];
  for (const r of rows) {
    // 끝 줄 — 결과 토큰이 선 첫 조각에서, 바로 뒤로 이어진 도구 출력 조각(토큰이 선)이 있으면 그 마지막까지. 그 뒤의
    // 조각은 다른 것의 결과거나 덧붙인 말이라(「· 프런트 잡 success · bindings 만 실패」) 사람 글로 남긴다. 앞의 출력
    // 조각(「capture 6 files …」)은 툴팁에.
    let at = r.pieces.findIndex((p) => RESULT_TOKEN.test(p));
    if (at < 0) at = r.pieces.length > 0 ? 0 : -1;
    else while (at + 1 < r.pieces.length && isOutputPiece(r.pieces[at + 1]) && RESULT_TOKEN.test(r.pieces[at + 1])) at += 1;
    const result = at >= 0 ? bare(r.pieces[at]) : "";
    leftover.push(...r.pieces.slice(at + 1));
    out.push({ command: r.command, result, full: r.pieces.slice(0, at + 1).map(bare).join(" · "), mark: markOf(result) });
  }
  if (out.length > 0 && label) out[0].label = label;
  if (out.length === 0) return { rows: [], rest: line };
  const rest = leftover.length > 0 ? (label ? `${label}: ` : "") + leftover.join(" · ") : null;
  return { rows: out, rest };
}

/**
 * 검증 판 — 명령마다 한 줄과, 명령으로 읽지 못한 사람 글. `$ 명령` 줄 바로 뒤의 도구 출력 줄(한글 · 백틱 없이 결과 토큰이
 * 선 줄, 코드 울타리 안의 출력)은 그 명령의 결과다 — 여러 줄이면 마지막이 끝 줄. `미확인:` 줄은 여기 없다(`unverifiedLines`).
 */
export function verificationPanel(body: string): VerifyPanel {
  const rows: VerifyRow[] = [];
  const rest: string[] = [];
  let shell: VerifyRow | null = null;
  for (const line of verificationLines(body, Number.MAX_SAFE_INTEGER, true)) {
    if (/^\$\s+\S/.test(line)) {
      shell = { command: bare(line.replace(/^\$\s+/, "")), result: "", full: "", mark: null };
      rows.push(shell);
      continue;
    }
    if (shell && !/[\p{Script=Hangul}`]/u.test(line)) {
      const out = bare(line);
      shell.full = shell.full ? `${shell.full} · ${out}` : out;
      if (RESULT_TOKEN.test(out) || !shell.result) {
        shell.result = out;
        shell.mark = markOf(out);
      }
      continue;
    }
    shell = null;
    const split = splitLine(line);
    rows.push(...split.rows);
    if (split.rest) rest.push(split.rest);
  }
  return { rows, rest };
}

/** 본문 첫 줄이 제목(`[x] 제목` · `# 제목`)이면 걷는다 — 상세가 제목을 이미 큰 활자로 보였다. */
export function withoutTitle(body: string, title: string): string {
  const lines = body.split("\n");
  let i = 0;
  while (i < lines.length && lines[i].trim() === "") i++;
  if (i >= lines.length) return body;
  const first = lines[i]
    .replace(/^#{1,6}\s*/, "")
    .replace(/^[-*]\s*/, "")
    .replace(/^\[[ xX]\]\s*/, "")
    .trim();
  if (first !== title.trim()) return body;
  const rest = lines.slice(i + 1);
  while (rest.length && rest[0].trim() === "") rest.shift();
  return rest.join("\n");
}

/**
 * 검증 칸을 뺀 본문 — 상세는 검증 줄을 따로 상자에 보이므로 본문에서 다시 읽히지 않게 한다
 * (화면 검사 {#journal-body}: 「전체 본문」을 펼치면 요약과 검증이 한 번 더 나왔다).
 */
export function withoutVerification(body: string): string {
  const m = HEADER.exec(body);
  if (!m) return body;
  const head = body.slice(0, m.index);
  const rest = body.slice(m.index + m[0].length);
  const end = NEXT.exec(rest);
  const tail = end ? rest.slice(end.index) : "";
  return `${head.trimEnd()}\n\n${tail}`.trim();
}
