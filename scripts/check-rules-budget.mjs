#!/usr/bin/env node
/**
 * 규칙 예산 — 매 대화가 읽고 시작하는 글이 다시 불어나지 않게 (플랜 `read-the-trail-20261222`).
 *
 * `CLAUDE.md` 는 반년 만에 7.5KB → 27KB 가 됐고 그 43% 는 걷어낸 기능의 이력이었다. 한 줄씩은 다 옳아서
 * 아무도 막지 않았다. 그래서 상한을 둔다: 한 줄을 더하려면 한 줄을 빼야 한다. 상한을 올리는 것은 이 표를
 * 고치는 일이라 diff 에 남는다.
 *
 * 함께 보는 것 하나 — 규칙이 가리키는 경로가 지금도 있는가. 없는 파일을 가리키는 규칙은 낡은 규칙이다.
 *
 * 의존성 0, Node 18+.
 */
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(import.meta.dirname, "..");
const TPL = "src-tauri/src/oculpm/agents/templates";

/** 파일 → 최대 바이트. 템플릿은 모든 추적 프로젝트의 모든 대화에 실린다. */
export const BUDGET = {
  "CLAUDE.md": 7_000,
  "AGENTS.md": 3_000,
  [`${TPL}/master_ko.md.tpl`]: 3_000,
  [`${TPL}/master_en.md.tpl`]: 3_000,
};

/** 경로가 지금도 있는지 볼 파일 — 템플릿은 남의 프로젝트 경로를 말하므로 뺀다. */
const PATH_CHECKED = ["CLAUDE.md"];

/**
 * 백틱 안의 저장소 경로 — `/` 가 있고 자리표시(`*` · `<` · `{` · `0NN`)나 홈 · 주소가 아닌 것만. 명령
 * (`pnpm lint`)과 이름 하나(`journal_write`)는 경로가 아니다.
 */
export function repoPaths(markdown) {
  const out = new Set();
  for (const [, code] of markdown.replace(/```[\s\S]*?```/g, "").matchAll(/`([^`\n]+)`/g)) {
    if (!/^[\w.@-]+(\/[\w.@-]+)*\/?$/.test(code) || !code.includes("/")) continue;
    if (code.startsWith(".oculpm") || code.includes("0NN")) continue;
    out.add(code);
  }
  return [...out];
}

export function evaluate(files, exists) {
  const problems = [];
  for (const [path, text] of Object.entries(files)) {
    const max = BUDGET[path];
    const size = Buffer.byteLength(text, "utf8");
    if (max && size > max) problems.push(`${path}: ${size} bytes (상한 ${max}) — 한 줄을 더하려면 한 줄을 뺀다`);
    if (PATH_CHECKED.includes(path)) {
      for (const p of repoPaths(text)) if (!exists(p)) problems.push(`${path}: 없는 경로 \`${p}\``);
    }
  }
  return problems;
}

function main() {
  const files = Object.fromEntries(Object.keys(BUDGET).map((p) => [p, readFileSync(join(ROOT, p), "utf8")]));
  const problems = evaluate(files, (p) => existsSync(join(ROOT, p)));
  if (problems.length > 0) {
    console.error(`✗ rules budget\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log("✓ rules budget clean");
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
