// Claude 의 사용 한도 문구 표 (12-12, #quiet-limit) — 버전마다 다른 문구를 표 하나(`LIMIT_PHRASES`)로 읽고, 풀리는
// 시각을 이 기기의 시간대로 뽑는다. 표시만 한다 — 앱은 아무것도 치지 않는다.
import { beforeEach, describe, expect, it } from "vitest";

import {
  LIMIT_PHRASES,
  NOT_A_LIMIT,
  __resetUsageLimitsForTests,
  clearUsageLimit,
  formatReset,
  noteUsageLimit,
  parseReset,
  readUsageLimit,
  screenText,
  usageLimitOf,
} from "@/features/terminal/usageLimit";

/** 2026-12-12 (토) 13:00, 이 기기의 시간대. */
const NOW = new Date(2026, 11, 12, 13, 0).getTime();
const local = (m: number, d: number, h: number, min = 0, y = 2026) => new Date(y, m - 1, d, h, min).getTime();

beforeEach(() => __resetUsageLimitsForTests());

describe("the phrase table", () => {
  it.each(LIMIT_PHRASES.flatMap((p) => p.samples.map((s) => [p.since, s])))("%s: %s is a limit", (_since, sample) => {
    expect(readUsageLimit(sample, NOW)).not.toBeNull();
  });

  it.each(NOT_A_LIMIT)("%s is not", (line) => {
    expect(readUsageLimit(line, NOW)).toBeNull();
  });

  it("reads the reset time out of each version's line", () => {
    expect(readUsageLimit("Claude usage limit reached. Your limit will reset at 3pm (Asia/Seoul).", NOW)?.resetsAt).toBe(local(12, 12, 15));
    expect(readUsageLimit("5-hour limit reached ∙ resets 3pm", NOW)?.resetsAt).toBe(local(12, 12, 15));
    expect(readUsageLimit("Weekly limit reached ∙ resets Dec 15, 9am", NOW)?.resetsAt).toBe(local(12, 15, 9));
    expect(readUsageLimit("You’ve hit your limit · resets Mon 9am", NOW)?.resetsAt).toBe(local(12, 14, 9));
    expect(readUsageLimit("Usage limit reached", NOW)?.resetsAt).toBeNull();
    // 옛 꼴은 유닉스 초 — 안의 「usage limit reached」 가 그 초를 가로채지 않는다.
    expect(readUsageLimit("Claude AI usage limit reached|1765519200", NOW)?.resetsAt).toBe(1765519200_000);
  });

  it("takes the last line when the tail holds two, and tolerates words glued by cursor moves", () => {
    const text = "5-hour limit reached ∙ resets 1pm\nlater…\nYou'vehit yourlimit · resets 6pm";
    expect(readUsageLimit(text, NOW)?.resetsAt).toBe(local(12, 12, 18));
  });
});

describe("parseReset", () => {
  it.each([
    ["3pm", local(12, 12, 15)],
    ["3 PM (Asia/Seoul)", local(12, 12, 15)],
    ["11:30pm", local(12, 12, 23, 30)],
    ["15:00", local(12, 12, 15)],
    ["Mon 9am", local(12, 14, 9)],
    ["Dec 15, 9am", local(12, 15, 9)],
    ["Jan 3, 1pm", local(1, 3, 13, 0, 2027)],
  ])("%s", (text, want) => {
    expect(parseReset(text, NOW)).toBe(want);
  });

  it("a time a little behind is a stale redraw; one more than half a day behind is the next day", () => {
    expect(parseReset("2am", NOW)).toBe(local(12, 12, 2)); // 11시간 전 — 낡은 문구
    expect(parseReset("2am", local(12, 12, 23))).toBe(local(12, 13, 2)); // 23시의 「2am」 은 내일
  });

  it.each(["in 4 hours", "3", "13pm", "9:75am", ""])("%s is not a time", (text) => {
    expect(parseReset(text, NOW)).toBeNull();
  });
});

describe("formatReset", () => {
  it("is the clock time today and the date with it on another day", () => {
    expect(formatReset(local(12, 12, 15), NOW)).toBe("15:00");
    expect(formatReset(local(12, 14, 9), NOW)).toBe("12/14 09:00");
  });
});

describe("screenText", () => {
  it("drops paint and titles but keeps cursor moves as places — a position is a line break, a skip right a space", () => {
    expect(screenText("a\x1b[5;1Hb\x1b[3Cc\x1b[1;31md\x1b]0;title\x07e\r\nf")).toBe("a\nb cde\n\nf");
    // 조각 끝에서 잘린 순서는 아무 자리도 남기지 않는다.
    expect(screenText("limit\x1b[3")).toBe("limit");
  });
});

describe("noteUsageLimit — per session, from the output stream", () => {
  it("shows once, ignores the same line drawn again, and is gone after its reset time", () => {
    expect(noteUsageLimit(1, "\x1b[31m5-hour limit reached ∙ resets 3pm\x1b[0m", NOW)).toBe(true);
    expect(noteUsageLimit(1, "\x1b[H5-hour limit reached ∙ resets 3pm", NOW)).toBe(false);
    expect(usageLimitOf(1, NOW)?.resetsAt).toBe(local(12, 12, 15));
    expect(usageLimitOf(1, local(12, 12, 15, 1))).toBeNull();
    expect(usageLimitOf(2, NOW)).toBeNull();
  });

  it("a line whose reset already passed is an old screen redrawn — not a limit", () => {
    expect(noteUsageLimit(1, "5-hour limit reached ∙ resets 11am", NOW)).toBe(false);
    expect(usageLimitOf(1, NOW)).toBeNull();
  });

  it("after Claude works again, the same line without a time drawn again does not come back; a new one does", () => {
    expect(noteUsageLimit(1, "Usage limit reached", NOW)).toBe(true);
    expect(clearUsageLimit(1)).toBe(true);
    expect(noteUsageLimit(1, "\r\nUsage limit reached", NOW)).toBe(false);
    expect(usageLimitOf(1, NOW)).toBeNull();
    expect(noteUsageLimit(1, "You've hit your limit · resets 4pm", NOW)).toBe(true);
  });
});
