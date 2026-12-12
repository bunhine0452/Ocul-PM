/**
 * Claude 의 사용 한도에 걸렸는가 (12-12, 계획 `dev-bench-20261212` #quiet-limit) — 터미널 출력에서 알아본다.
 *
 * 한도에 걸린 Claude 는 OSC 7501 로 따로 알리지 않는다 — 화면에 한 줄을 쓰고 입력을 기다릴 뿐이라, 탭에는 「일하는
 * 중」 이나 평상으로 남았다. 그 줄을 읽어 탭의 예외 낱말 자리에 흐린 「한도 걸림 · 15:00 풀림」 을 세운다.
 * **표시만** 한다 — 풀리면 자동으로 이어 치는 일은 사용자가 「나중」 으로 미뤘다(#limit-auto-resume).
 *
 * 문구는 Claude Code 버전마다 달랐다 — 아래 표 하나(`LIMIT_PHRASES`)에 한 줄씩 더한다. 표의 `samples` 를 시험이
 * 그대로 읽는다(`terminal_usage_limit.test.ts`). 풀리는 시각은 문구 뒤의 「resets …」 에서 뽑고, 못 뽑으면 시각 없이
 * 「한도 걸림」 만 말한다.
 *
 * 전체 화면 렌더러는 화면을 다시 그릴 때 지난 문구를 다시 쓴다. 풀리는 시각이 이미 지난 문구는 낡은 것으로 보고
 * 버린다. 시각이 없는 문구는 Claude 가 다시 일을 시작해 지운 뒤 같은 글이 다시 그려져도 세우지 않는다.
 */

/** 한도 문구 — 버전마다 다르다. `epoch` 는 풀리는 시각을 유닉스 초로 실은 옛 꼴(첫 묶음이 그 초). */
export interface LimitPhrase {
  since: string;
  re: RegExp;
  epoch?: boolean;
  /** 그 버전이 실제로 쓴 줄 — 시험이 읽는다. */
  samples: readonly string[];
}

/** 단어 사이는 `\s*` — 렌더러가 빈칸을 커서 이동으로 건너뛰면 글자만 붙어 온다. 모델을 바꿔 계속하는 안내(「… limit
 * reached, now using Sonnet」)는 걸림이 아니다. */
export const LIMIT_PHRASES: readonly LimitPhrase[] = [
  {
    since: "1.0 (raw)",
    re: /claude\s*ai\s*usage\s*limit\s*reached\|(\d{10})/i,
    epoch: true,
    samples: ["Claude AI usage limit reached|1765519200"],
  },
  {
    since: "1.0",
    re: /claude\s*usage\s*limit\s*reached/i,
    samples: ["Claude usage limit reached. Your limit will reset at 3pm (Asia/Seoul)."],
  },
  {
    since: "2.0",
    re: /\b(?:5-hour|session|weekly)\s*limit\s*reached(?![,.]?\s*now\s*using)/i,
    samples: ["5-hour limit reached ∙ resets 3pm", "Weekly limit reached ∙ resets Dec 15, 9am", "Session limit reached ∙ resets 11:30pm"],
  },
  {
    since: "2.1",
    re: /you(?:'|’)ve\s*hit\s*your\s*(?:usage\s*|session\s*|weekly\s*)?limit/i,
    samples: ["You've hit your limit · resets 3pm (Asia/Seoul)", "You’ve hit your limit · resets Mon 9am"],
  },
  {
    since: "?",
    re: /\busage\s*limit\s*reached(?![,.]?\s*now\s*using)/i,
    samples: ["Usage limit reached"],
  },
];

/** 걸림이 아닌 줄 — 표에 걸리면 안 된다(시험이 읽는다). */
export const NOT_A_LIMIT: readonly string[] = [
  "Approaching usage limit · resets 3pm",
  "Claude Opus 4 limit reached, now using Sonnet 4",
  "Opus limit reached, now using Sonnet",
  "rate limit exceeded, retrying in 5s",
];

/** 문구 뒤에서 풀리는 때를 찾는 거리(글자). */
const RESET_WINDOW = 120;
/** 풀리는 때 — 「reset at 3pm」 · 「resets Oct 6, 1pm」 · 「resets Mon 9am」 · 「resets 15:00」. */
const RESET = /\breset(?:s)?(?:\s*at)?\s*(.{1,48})/i;
const WHEN =
  /^(?:(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s*)?(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{1,2})(?:st|nd|rd|th)?,?\s*(?:at\s*)?)?(\d{1,2})(?::(\d{2}))?\s*(?:([ap])\.?m\b\.?)?/i;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** 이보다 덜 지난 시각은 「지난 것」(낡은 문구), 더 지났으면 다음 날 · 다음 주 · 다음 해의 그 시각이다. 5시간 한도의
 * 새 문구는 몇 시간 뒤를 말하니, 반나절 넘게 지난 시각은 날을 넘긴 것이다(23시의 「resets 2am」). */
const STALE_MS = 12 * 60 * 60_000;

/** 「3pm」 · 「Oct 6, 1pm」 · 「Mon 9am」 → 그 시각(ms, 이 기기의 시간대). 못 읽으면 `null`. */
export function parseReset(text: string, now: number): number | null {
  const m = WHEN.exec(text.trim());
  if (!m) return null;
  const [, wd, mon, day, hour, minute, ap] = m;
  if (!ap && minute == null) return null;
  const min = minute == null ? 0 : Number(minute);
  let h = Number(hour);
  if (min > 59) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (ap.toLowerCase() === "p" ? 12 : 0);
  } else if (h > 23) return null;
  const base = new Date(now);
  const at = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, min, 0, 0);
  const stale = () => at.getTime() < now - STALE_MS;
  if (mon) {
    at.setMonth(MONTHS.indexOf(mon.toLowerCase()), Number(day));
    if (stale()) at.setFullYear(at.getFullYear() + 1);
  } else if (wd) {
    at.setDate(at.getDate() + ((WEEKDAYS.indexOf(wd.toLowerCase()) - at.getDay() + 7) % 7));
    if (stale()) at.setDate(at.getDate() + 7);
  } else if (stale()) {
    at.setDate(at.getDate() + 1);
  }
  return at.getTime();
}

export interface LimitHit {
  /** 풀리는 시각(ms) — 문구에 없으면 `null`. */
  resetsAt: number | null;
  /** 그 줄의 글 — 같은 줄을 다시 그린 것인지 가른다. */
  sig: string;
}

/**
 * 글(제어 문자를 걷은)에서 마지막 한도 문구 — 없으면 `null`. 「마지막」 은 끝나는 자리로 가린다: 옛 꼴
 * 「Claude AI usage limit reached|1765519200」 안의 「usage limit reached」 가 풀리는 초를 가로채지 않게.
 */
export function readUsageLimit(text: string, now: number): LimitHit | null {
  let best: { end: number; phrase: LimitPhrase; m: RegExpExecArray } | null = null;
  for (const phrase of LIMIT_PHRASES) {
    const re = new RegExp(phrase.re.source, "gi");
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const end = m.index + m[0].length;
      if (!best || end > best.end) best = { end, phrase, m };
    }
  }
  if (!best) return null;
  const after = text.slice(best.end, best.end + RESET_WINDOW);
  const resetsAt = best.phrase.epoch
    ? Number(best.m[1]) * 1000
    : (() => {
        const r = RESET.exec(after.split("\n")[0]);
        return r ? parseReset(r[1], now) : null;
      })();
  const sig = (best.m[0] + after.split("\n")[0]).replace(/\s+/g, " ").trim().toLowerCase();
  return { resetsAt, sig };
}

/** 「15:00」(오늘) · 「12/15 09:00」(다른 날) — 이 기기의 시간대. */
export function formatReset(at: number, now: number): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, "0");
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return d.toDateString() === new Date(now).toDateString() ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}

const ESC = 0x1b;
const BEL = 0x07;

/**
 * 화면에 그려지는 글만 — 터미널 제어 순서를 걷되, 커서를 옮기는 것은 자리를 남긴다: 자리 잡기(`H` · `f` · `d`) ·
 * 줄 옮기기는 줄바꿈, 오른쪽으로 건너뛰기(`C` · `G`)는 빈칸. 전체 화면 렌더러는 줄마다 커서를 옮겨 쓰므로, 그냥 걷으면
 * 앞 줄 끝과 다음 줄 머리가 한 낱말로 붙었다(「3pm5-hour」). 정규식이 아니라 글자를 훑는다(`pasteSafe` 와 같은 까닭).
 */
export function screenText(chunk: string): string {
  let out = "";
  let i = 0;
  while (i < chunk.length) {
    const c = chunk.charCodeAt(i);
    if (c === ESC && chunk[i + 1] === "[") {
      let j = i + 2;
      while (j < chunk.length && chunk.charCodeAt(j) >= 0x20 && chunk.charCodeAt(j) <= 0x3f) j += 1;
      const final = chunk[j] ?? "";
      if (final && "HfdABEF".includes(final)) out += "\n";
      else if (final === "C" || final === "G") out += " ";
      i = j + 1;
      continue;
    }
    if (c === ESC && chunk[i + 1] === "]") {
      let j = i + 2;
      while (j < chunk.length && chunk.charCodeAt(j) !== BEL && !(chunk.charCodeAt(j) === ESC && chunk[j + 1] === "\\")) j += 1;
      i = chunk.charCodeAt(j) === BEL ? j + 1 : j + 2;
      continue;
    }
    if (c === ESC) {
      i += 2;
      continue;
    }
    if (c === 0x0d || c === 0x0a) out += "\n";
    else if (c >= 0x20 && c !== 0x7f) out += chunk[i];
    i += 1;
  }
  return out;
}

/** 세션마다 남겨 두는 출력 꼬리 — 문구가 두 조각에 걸쳐 와도 읽는다. */
const TAIL = 600;

interface LimitState {
  tail: string;
  hit: LimitHit | null;
  /** 지운 시각 없는 문구 — 화면이 다시 그려 같은 글이 와도 다시 세우지 않는다. */
  cleared: string | null;
}

// 창(웹뷰) 하나에 하나 — 적는 쪽은 세션의 출력을 받는 엔진(`termStore`), 읽는 쪽은 탭의 판정(`status.sessionView`).
const states = new Map<number, LimitState>();

/**
 * 출력 한 조각 — 한도 문구가 새로 보이면 `true`(화면이 다시 그려야 한다). 엔진이 Claude 가 도는 세션에서만 부른다.
 * 풀리는 시각이 이미 지난 문구 · 지운 뒤 다시 그려진 시각 없는 문구는 세우지 않는다.
 */
export function noteUsageLimit(id: number, chunk: string, now = Date.now()): boolean {
  const st = states.get(id) ?? { tail: "", hit: null, cleared: null };
  states.set(id, st);
  const text = st.tail + screenText(chunk);
  st.tail = text.slice(-TAIL);
  if (!/limit/i.test(text)) return false;
  const found = readUsageLimit(text, now);
  if (!found) return false;
  if (found.resetsAt != null && found.resetsAt <= now) return false;
  if (found.resetsAt == null && found.sig === st.cleared) return false;
  if (st.hit && st.hit.sig === found.sig && st.hit.resetsAt === found.resetsAt) return false;
  st.hit = found;
  return true;
}

/** Claude 가 다시 일을 시작했다 — 한도 표시를 거둔다. 거둔 것이 있으면 `true`. */
export function clearUsageLimit(id: number): boolean {
  const st = states.get(id);
  if (!st) return false;
  st.tail = "";
  if (!st.hit) return false;
  st.cleared = st.hit.resetsAt == null ? st.hit.sig : null;
  st.hit = null;
  return true;
}

/** 지금 걸려 있는 한도 — 풀리는 시각이 지났으면 없다. */
export function usageLimitOf(id: number, now = Date.now()): LimitHit | null {
  const hit = states.get(id)?.hit ?? null;
  if (!hit || (hit.resetsAt != null && hit.resetsAt <= now)) return null;
  return hit;
}

/** 걸린 한도가 있는 세션이 있는가 — 화면의 분 시계가 풀리는 때를 따라가게. */
export function anyUsageLimit(now = Date.now()): boolean {
  for (const id of states.keys()) if (usageLimitOf(id, now)) return true;
  return false;
}

/** 세션을 닫았다 — 그 세션의 것을 버린다. */
export function forgetUsageLimit(id: number): void {
  states.delete(id);
}

/** 테스트 전용. */
export function __resetUsageLimitsForTests(): void {
  states.clear();
}
