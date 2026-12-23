/**
 * 찍기 계획 — 화면 × 테마 × 크기 × 상태. shots.mjs 가 부른다.
 *
 * 열 때 쓰는 일지 · 계획은 픽스처에서 고른다(저장소가 바뀌어도 깨지지 않게 이름을 박지 않는다).
 * `--only 05-diff,70-` 처럼 이름 조각으로 일부만 찍을 수 있다.
 */
import fs from "node:fs";
import path from "node:path";

const audit = fs.readFileSync(path.join(import.meta.dirname, "audit.js"), "utf8");

/** 셸이 늦게 붙는 첫 로드를 견디게 세 번 쏜다(같은 화면이면 아무 일도 안 한다). */
const view = (v) =>
  `(async () => { for (let i = 0; i < 3; i++) { window.dispatchEvent(new CustomEvent("oculpm:set-view", {detail: ${JSON.stringify(v)}})); ` +
  `await new Promise((r) => setTimeout(r, 500)); } return "ok"; })()`;

const entity = (kind, id) =>
  `window.dispatchEvent(new CustomEvent("oculpm:open-entity", {detail: {kind: ${JSON.stringify(kind)}, id: ${JSON.stringify(id)}}})); "ok"`;

/** 글자가 든 첫 단추를 누른다 — 못 찾으면 'no-button' 을 돌려 shots.mjs 가 보고서에 「단추 못 찾음」 으로 적는다. */
const clickText = (t) =>
  `(() => { const b = [...document.querySelectorAll('button,[role=button],summary')].find((x) => x.innerText.includes(${JSON.stringify(t)})); ` +
  `if (!b) return 'no-button'; b.click(); return 'clicked'; })()`;

export function buildPlan({ fx, outDir, base, only }) {
  const latest = fx.workdays[fx.workdays.length - 1];
  // 마지막 날에 명령과 결과가 다 있는 일지가 없으면 다른 날에서 찾는다 — 첫 일지로 떨어지면 `03-` 과 `70-`(검증 없는 일지)이 같은 장이 된다.
  const withProof =
    fx.journals.find((j) => j.workday === latest && j.evidence === 2 && j.files_count > 0) ??
    fx.journals.find((j) => j.evidence === 2) ??
    fx.journals[0];
  const noEvidence = fx.journals.find((j) => j.evidence === 0) ?? fx.journals.find((j) => j.evidence < 2) ?? fx.journals[0];
  const plan = fx.plans[0];
  const JOURNAL = withProof?.relative_path;
  const NOEVIDENCE = noEvidence?.relative_path;
  const PLAN = plan?.summary.plan_id;

  const SCREENS = {
    start: [],
    today: [],
    journal: [view("journal"), { wait: 900 }, ...(JOURNAL ? [entity("journal", JOURNAL), { wait: 1200 }] : [])],
    planner: [view("planner"), { wait: 900 }, ...(PLAN ? [entity("plan", PLAN), { wait: 1200 }] : [])],
    diff: [view("diff"), { wait: 1500 }],
    terminal: [view("terminal"), { wait: 2500 }],
    settings: [view("settings"), { wait: 1500 }],
  };

  let shots = [];
  const add = (name, q, screen, { w = 1280, h = 800, dark = false, steps, load = 3500 } = {}) => {
    // 빈 상태(`empty=1`)에는 열 일지 · 계획이 없다 — 열라고 쏘면 「연결된 일지를 찾지 못했어요」 토스트가 빈 화면에 찍힌다(하네스 탓 소견).
    const list = (steps ?? SCREENS[screen] ?? []).filter((st) => !(q.includes("empty=1") && typeof st === "string" && st.includes("oculpm:open-entity")));
    shots.push({ name, q, w, h, dark, load, steps: list, dump: audit });
  };

  // 1280 × 밝게/어둡게
  for (const theme of ["light", "dark"]) {
    const dark = theme === "dark";
    add(`01-start-${theme}`, `start=1&theme=${theme}`, "start", { dark });
    Object.keys(SCREENS)
      .filter((s) => s !== "start")
      .forEach((s, i) => add(`${String(i + 2).padStart(2, "0")}-${s}-${theme}`, `theme=${theme}`, s, { dark }));
  }

  // 설정은 한 쪽이 창 셋 길이다 — 800 높이로는 맨 위 칸만 보여 아래 칸(앱 · 기기를 떠나는 것)의 행이 장에 안 남았다.
  add("08-settings-tall-light", "theme=light", "settings", { h: 1800 });
  add("08-settings-tall-en-dark", "lang=en&theme=dark", "settings", { h: 1800, dark: true });

  // 좁은 창 760x700
  for (const s of ["today", "journal", "planner", "diff", "terminal", "settings"]) add(`20-narrow-${s}-light`, "theme=light", s, { w: 760, h: 700 });
  add("20-narrow-start-light", "start=1&theme=light", "start", { w: 760, h: 700 });
  add("21-narrow-today-dark", "theme=dark", "today", { w: 760, h: 700, dark: true });
  add("21-narrow-journal-dark", "theme=dark", "journal", { w: 760, h: 700, dark: true });

  // 빈 상태
  for (const s of ["today", "journal", "planner", "diff"]) add(`30-empty-${s}-light`, "empty=1&theme=light", s);
  add("30-empty-today-dark", "empty=1&theme=dark", "today", { dark: true });

  // 영어
  for (const s of ["today", "journal", "planner", "settings"]) add(`40-en-${s}-light`, "lang=en&theme=light", s);
  add("40-en-start-light", "lang=en&start=1&theme=light", "start");
  add("41-en-narrow-today-dark", "lang=en&theme=dark", "today", { w: 760, h: 700, dark: true });

  // 예외가 있는 날(Claude 기다림 · 질문 · 판정 실패)
  add("50-exceptions-today-light", "wait=1&fail=1&theme=light", "today");
  add("50-exceptions-today-dark", "wait=1&fail=1&theme=dark", "today", { dark: true });
  add("52-lag-today-light", "lag=1&theme=light", "today");
  add("52-lag-settings-light", "lag=1&theme=light", "settings", { h: 1100 });
  add("52-lag-settings-dark-en", "lag=1&lang=en&theme=dark", "settings", { dark: true, h: 1100 });
  add("52-lag-start-settings-light", "start=1&lag=1&theme=light", undefined, { h: 1100, steps: [`document.querySelector('button[aria-label="설정"]')?.click(); "ok"`, { wait: 1200 }] });
  add("51-exceptions-planner-light", "wait=1&fail=1&theme=light", "planner");

  // ⌘K 팔레트
  add("60-palette-light", "theme=light", undefined, { steps: [{ key: "k", code: "KeyK", vk: 75, mod: 4 }, { wait: 800 }] });

  // 증거 없는 일지 · 「검증 없는 것만」
  add("70-journal-noevidence-light", "theme=light", undefined, {
    steps: [view("journal"), { wait: 900 }, ...(NOEVIDENCE ? [entity("journal", NOEVIDENCE), { wait: 1200 }] : [])],
  });
  add("72-journal-unverified-only-light", "theme=light", undefined, { steps: [view("journal"), { wait: 900 }, clickText("검증 없음만"), { wait: 1000 }] });
  // 일지 없이 끝난 대화의 자동 영수증 (12-22) — 픽스처는 receipts.ts. 통과로 끝난 것과 실패한 채 끝난 것.
  const receipt = (n) => [view("journal"), { wait: 900 }, entity("journal", `receipt:11111111-2222-4333-8444-55555555550${n}`), { wait: 1200 }];
  add("74-journal-receipt-light", "theme=light", undefined, { steps: receipt(1) });
  add("74-journal-receipt-dark", "theme=dark", undefined, { dark: true, steps: receipt(2) });

  // 지도 (12-22) — 파일 카드 · 동네 고르기 · 자주 고치는 곳 · 지난 작업 목록 · 줄을 가리킨 지도 · 파일이 적거나 없는 폴더.
  const underPin = `(() => { const r = document.querySelector('.map-pin .pin').getBoundingClientRect(); return [r.x + r.width / 2, r.bottom + 3]; })()`;
  const rowAt = (sel) => `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + 80, r.y + r.height / 2]; })()`;
  const search = `(() => { const i = document.querySelector('.map-place-pop input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, '해운대'); i.dispatchEvent(new Event('input', { bubbles: true })); i.form.requestSubmit(); return 'ok'; })()`;
  for (const theme of ["light", "dark"]) {
    const o = { dark: theme === "dark" };
    add(`80-map-file-${theme}`, `theme=${theme}`, undefined, { ...o, steps: [{ click: underPin }, { wait: 900 }] });
    add(`81-map-place-${theme}`, `theme=${theme}`, undefined, { ...o, steps: [`document.querySelector('.map-chip').click(); 'ok'`, { wait: 400 }, search, { wait: 600 }] });
    add(`82-map-heat-${theme}`, `theme=${theme}`, undefined, { ...o, steps: [clickText("자주 고치는 곳"), { wait: 500 }] });
    add(`83-journal-list-${theme}`, `theme=${theme}`, undefined, { ...o, steps: [view("journal"), { wait: 1200 }] });
    add(`84-map-row-${theme}`, `theme=${theme}`, undefined, { ...o, steps: [{ move: rowAt(".tdy-ent") }, { wait: 500 }] });
  }
  add("85-map-small-light", "map=small&theme=light", "today");
  add("85-map-empty-light", "map=empty&theme=light", "today");
  add("85-map-fail-light", "map=fail&theme=light", "today");
  add("86-map-stack-light", "theme=light", "today", { w: 560, h: 720 });
  add("86-map-stack-dark", "theme=dark", "today", { w: 480, h: 640, dark: true });

  if (only) {
    const parts = only.split(",").filter(Boolean);
    shots = shots.filter((x) => parts.some((o) => x.name.includes(o)));
  }
  return { base, outDir, shots };
}
