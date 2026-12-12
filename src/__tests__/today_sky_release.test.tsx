/**
 * 오늘 화면의 하늘 — 화면을 떠나면 GL 컨텍스트를 돌려준다.
 *
 * 하늘 캔버스는 오늘 탭에서만 선다. 탭을 드나들 때마다 새 캔버스 · 새 컨텍스트가 생기는데, 캔버스를 떼기만 하면
 * 컨텍스트는 GC 가 올 때까지 살아 있다. 웹뷰는 한 페이지의 컨텍스트 수를 넘기면 가장 오래된 것부터 뺏는다 —
 * 그것이 터미널의 것일 수 있다.
 */

import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TodaySky } from "@/features/today/sky/TodaySky";

const h = { lost: 0, made: 0, linkOk: true, draws: 0 };
const original = HTMLCanvasElement.prototype.getContext;

/** 부르는 것마다 아무것도 안 하는 가짜 GL — 셰이더 · 프로그램은 늘 성공한다(`linkOk` 가 꺼지면 링크만 실패). */
function fakeGl(): unknown {
  const fixed: Record<string, unknown> = {
    createShader: () => ({}),
    createProgram: () => ({}),
    createBuffer: () => ({}),
    getShaderParameter: () => true,
    getProgramParameter: () => h.linkOk,
    getUniformLocation: () => ({}),
    getExtension: (name: string) => (name === "WEBGL_lose_context" ? { loseContext: () => void (h.lost += 1) } : null),
    drawArrays: () => void (h.draws += 1),
  };
  return new Proxy(fixed, { get: (t, k: string) => t[k] ?? (() => undefined) });
}

beforeEach(() => {
  h.lost = 0;
  h.made = 0;
  h.draws = 0;
  h.linkOk = true;
  vi.useFakeTimers();
  vi.stubGlobal("WebGLRenderingContext", class {});
  vi.stubGlobal("requestAnimationFrame", (cb: (now: number) => void) => setTimeout(() => cb(performance.now()), 16));
  vi.stubGlobal("cancelAnimationFrame", (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
  HTMLCanvasElement.prototype.getContext = function (id: string) {
    if (id !== "webgl") return null;
    h.made += 1;
    return fakeGl();
  } as unknown as HTMLCanvasElement["getContext"];
});

afterEach(() => {
  cleanup();
  HTMLCanvasElement.prototype.getContext = original;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the Today sky hands its GL context back", () => {
  it("loses the context on unmount, so going in and out of Today does not pile contexts up", () => {
    for (let i = 0; i < 3; i += 1) {
      const { unmount } = render(<TodaySky state={{ weather: "clear", night: false }} />);
      vi.advanceTimersByTime(40);
      expect(h.lost).toBe(i);
      unmount();
      expect(h.lost).toBe(i + 1);
    }
    expect(h.made).toBe(3);
    expect(h.draws).toBeGreaterThan(0);
  });

  it("draws nothing after it is gone", () => {
    const { unmount } = render(<TodaySky state={{ weather: "rain", night: true }} />);
    vi.advanceTimersByTime(40);
    unmount();
    const drawn = h.draws;
    window.dispatchEvent(new Event("focus"));
    vi.advanceTimersByTime(200);
    expect(h.draws).toBe(drawn);
  });

  it("follows 'reduce motion' while the screen is up: one still picture when it turns on, moving again when it turns off", () => {
    const mq = { matches: true, on: [] as Array<() => void>, off: 0 };
    vi.stubGlobal("matchMedia", () => ({
      get matches() {
        return mq.matches;
      },
      addEventListener: (_: string, cb: () => void) => void mq.on.push(cb),
      removeEventListener: (_: string, cb: () => void) => void (mq.off += mq.on.includes(cb) ? 1 : 0),
    }));
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const { unmount } = render(<TodaySky state={{ weather: "cloud", night: false }} />);
    // 설 때의 0.9초 넘어가기가 끝나면 멈춘 그림이다 — 더 그리지 않는다.
    vi.advanceTimersByTime(1200);
    const still = h.draws;
    vi.advanceTimersByTime(300);
    expect(h.draws).toBe(still);

    mq.matches = false;
    mq.on.forEach((cb) => cb());
    vi.advanceTimersByTime(300);
    expect(h.draws).toBeGreaterThan(still + 4);

    mq.matches = true;
    mq.on.forEach((cb) => cb());
    vi.advanceTimersByTime(100);
    const stopped = h.draws;
    vi.advanceTimersByTime(300);
    expect(h.draws).toBe(stopped);

    unmount();
    expect(mq.off).toBe(1);
  });

  it("also lets go when the program fails to link and the two-colour fallback stands in", () => {
    h.linkOk = false;
    render(<TodaySky state={{ weather: "clear", night: false }} />);
    expect(h.made).toBe(1);
    expect(h.lost).toBe(1);
    vi.advanceTimersByTime(40);
    expect(h.draws).toBe(0);
  });
});
