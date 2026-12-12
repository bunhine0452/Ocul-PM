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

/** 이 한 줄이 `미확인:` 줄인가. */
export function isUnverifiedLine(line: string): boolean {
  return UNVERIFIED.test(line);
}

/** 검증 칸의 `미확인:` 줄 값들 — 「없음」 류와 빈 값은 뺀다. 상세가 「사람이 볼 것」 으로 따로 세운다. */
export function unverifiedLines(body: string): string[] {
  const m = HEADER.exec(body);
  if (!m) return [];
  const rest = body.slice(m.index + m[0].length);
  const end = NEXT.exec(rest);
  return (end ? rest.slice(0, end.index) : rest)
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
  const m = HEADER.exec(body);
  if (!m) return [];
  const rest = body.slice(m.index + m[0].length);
  const end = NEXT.exec(rest);
  const section = end ? rest.slice(0, end.index) : rest;
  return section
    .split("\n")
    .filter((l) => !isUnverifiedLine(l))
    .map((l) => l.replace(/^\s*[-*]\s+/, "").trim())
    .filter((l) => l.length > 0 && !l.startsWith("```"))
    .map((l) => (raw ? l : plain(l)))
    .slice(0, cap);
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
