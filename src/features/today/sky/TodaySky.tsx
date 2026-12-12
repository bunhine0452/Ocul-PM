/**
 * 오늘 화면 오른쪽 위 구석의 하늘 (12-06 사용자 결정 — 「부가 기능이니 부각하지 않고」 오른쪽 3분의 1에만).
 *
 * 장식이다: 화면 읽기에는 없고(`aria-hidden`), 누를 수 없고, 글자는 그 위에 서지 않는다. 움직임은 창이 앞에 있고
 * 이 화면이 보일 때만 돈다 — 창이 뒤로 가면 멈춘 그림이다. 시스템의 「동작 줄이기」 가 켜져 있으면 처음부터 멈춘 그림.
 * 장면이 바뀌면(볼 것을 다 봤다 · 해가 졌다) 0.9초에 걸쳐 넘어간다. WebGL 을 못 쓰면 두 색 바탕만 선다.
 */

import { useEffect, useRef } from "react";

import { fallbackGradient, mixScene, sceneOf, type SkyScene, type SkyState } from "./skyModel";
import { SKY_FRAGMENT, SKY_UNIFORMS, SKY_VERTEX } from "./skyShader";
import "./sky.css";

const FADE_MS = 900;
/** 구름은 느리다 — 초당 30장이면 넘친다. */
const FRAME_MS = 1000 / 30;
const MAX_DPR = 1.5;

interface Painter {
  paint: (scene: SkyScene, seconds: number) => void;
  /** GL 컨텍스트를 돌려준다 — 화면을 떠날 때. */
  release: () => void;
}

function createPainter(canvas: HTMLCanvasElement): Painter | null {
  // jsdom 에는 WebGL 이 없다 — `getContext` 를 부르면 「구현 안 됨」 을 콘솔에 적는다.
  if (typeof WebGLRenderingContext === "undefined") return null;
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl) return null;
  // 웹뷰가 한 페이지에 주는 GL 컨텍스트는 몇 개뿐이고, 넘치면 **가장 오래된 것**(터미널의 것일 수 있다)을 뺏는다.
  // 캔버스를 떼기만 하면 컨텍스트는 GC 가 올 때까지 살아 있다 — 오늘 화면을 드나들 때마다 하나씩 쌓였다.
  const release = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  const fail = () => {
    release();
    return null;
  };
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = compile(gl.VERTEX_SHADER, SKY_VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, SKY_FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return fail();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.bindAttribLocation(program, 0, "a");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return fail();
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const uR = at("R");
  const uT = at("T");
  const uniforms = SKY_UNIFORMS.map((name) => [name, at(name)] as const);

  const paint: Painter["paint"] = (scene, seconds) => {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uR, w, h);
    gl.uniform1f(uT, seconds);
    for (const [name, loc] of uniforms) {
      const value = scene[name];
      if (typeof value === "number") gl.uniform1f(loc, value);
      else gl.uniform3f(loc, value[0], value[1], value[2]);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return { paint, release };
}

export function TodaySky({ state }: { state: Pick<SkyState, "weather" | "night"> }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const target = sceneOf(state);
  const targetRef = useRef(target);
  /** 지금 그려진 장면과 넘어가기 시작한 때 — 장면이 바뀌면 여기서부터 잇는다. */
  const shown = useRef<{ from: SkyScene; at: number }>({ from: target, at: -FADE_MS });
  const kick = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const painter = createPainter(canvas);
    if (!painter) return;
    const { paint } = painter;
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
    let still = motion?.matches ?? false;
    let raf = 0;
    let last = 0;
    let current = targetRef.current;

    const frame = (now: number) => {
      raf = 0;
      const k = Math.min((now - shown.current.at) / FADE_MS, 1);
      const moving = !still && document.hasFocus() && !document.hidden;
      if (now - last >= FRAME_MS || k >= 1) {
        last = now;
        const eased = k * k * (3 - 2 * k);
        current = k < 1 ? mixScene(shown.current.from, targetRef.current, eased) : targetRef.current;
        // 멈춘 그림은 늘 같은 때의 하늘이다 — 다시 그려도 구름이 튀지 않는다.
        paint(current, still ? 20 : now / 1000);
      }
      if (k < 1 || moving) raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    kick.current = () => {
      shown.current = { from: current, at: performance.now() };
      start();
    };
    start();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(start);
    ro?.observe(canvas);
    window.addEventListener("focus", start);
    document.addEventListener("visibilitychange", start);
    // 화면을 켠 채 「동작 줄이기」 를 바꿔도 따라간다 — 켜면 멈춘 그림 한 장으로, 끄면 다시 움직인다. 예전엔 설 때
    // 한 번만 읽어, 오늘 화면을 떠났다 돌아오기 전에는 구름이 계속 흘렀다.
    const onMotion = () => {
      still = motion?.matches ?? false;
      start();
    };
    motion?.addEventListener?.("change", onMotion);
    return () => {
      motion?.removeEventListener?.("change", onMotion);
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("focus", start);
      document.removeEventListener("visibilitychange", start);
      kick.current = () => {};
      painter.release();
    };
  }, []);

  useEffect(() => {
    targetRef.current = target;
    kick.current();
  }, [target]);

  return <canvas ref={canvasRef} className="today-sky" aria-hidden="true" style={{ background: fallbackGradient(target) }} />;
}
