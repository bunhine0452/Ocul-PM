// Ocul PR 영수증 — GitHub Actions 러너에서 도는 진입점.
//
// 하는 일: 이 PR 이 기준 가지에서 갈라진 뒤 바꾼 파일을 git 으로 읽고, 저장소의 `.oculpm/` 기록으로
// 영수증을 만들어 (1) 잡 요약에 적고 (2) 켜져 있으면 PR 댓글 하나를 고쳐 쓴다. LLM 을 부르지 않고,
// 닿는 바깥은 이 저장소의 GitHub API 하나다(댓글). 앱은 여기에 관여하지 않는다.

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { build, failures, MARKER, parseTrailerLog, type Branch, type Lang } from "./core";

const input = (name: string, fallback = ""): string => (process.env[`INPUT_${name.toUpperCase()}`] ?? "").trim() || fallback;
const notice = (kind: "notice" | "warning" | "error", msg: string) => console.log(`::${kind}::${msg.replace(/\r?\n/g, " ")}`);

function git(cwd: string, args: string[]): string {
  return execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

interface PullEvent {
  pull_request?: { number: number; base: { sha: string; ref: string }; head: { ref: string } };
}

function event(): PullEvent {
  try {
    return JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH ?? "", "utf8")) as PullEvent;
  } catch {
    return {};
  }
}

function branchOf(root: string, base: string, baseLabel: string, branch: string): Branch {
  let from: string;
  try {
    from = git(root, ["merge-base", base, "HEAD"]).trim();
  } catch {
    throw new Error(
      `git cannot find where this branch left ${baseLabel || base}. Check out with full history: actions/checkout with fetch-depth: 0.`,
    );
  }
  const changed = git(root, ["diff", "--name-only", "--relative", "-z", from, "HEAD", "--", "."])
    .split("\0")
    .filter((f) => f !== "");
  // 검증 약화 칸의 재료 — 더한 줄 · 지운 줄. 못 읽으면 그 칸만 빠진다(영수증은 선다).
  let patch: string | undefined;
  try {
    patch = git(root, ["diff", "-U0", "--no-color", "--no-ext-diff", "--no-textconv", "-M", "--src-prefix=a/", "--dst-prefix=b/", "--relative", from, "HEAD", "--", "."]);
  } catch {
    patch = undefined;
  }
  const planner = join(root, ".oculpm", "planner");
  // 커밋 문구의 `Ocul-Journal:` 트레일러 (템플릿 v22) — 못 읽으면(옛 git 등) 빈 채로 둔다. 영수증은 막지 않는다.
  let trailers: string[] = [];
  try {
    trailers = parseTrailerLog(git(root, ["log", "-z", "--format=%(trailers:key=Ocul-Journal,valueonly)", `${from}..HEAD`]));
  } catch {
    trailers = [];
  }
  return {
    branch,
    baseLabel,
    commits: Number(git(root, ["rev-list", "--count", `${from}..HEAD`]).trim()) || 0,
    changed,
    planFiles: existsSync(planner) ? readdirSync(planner) : [],
    patch,
    trailers,
    read: (path) => {
      try {
        return readFileSync(join(root, path), "utf8");
      } catch {
        return null;
      }
    },
  };
}

/** 표식이 든 댓글이 있으면 고치고, 없으면 단다. 실패는 경고로 — 포크 PR 의 토큰은 쓰기 권한이 없다. */
async function comment(token: string, pr: number, body: string): Promise<void> {
  const api = process.env.GITHUB_API_URL ?? "";
  const repo = process.env.GITHUB_REPOSITORY ?? "";
  if (!api || !repo) return;
  const headers = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json" };
  const base = `${api}/repos/${repo}/issues`;
  let found: number | null = null;
  for (let page = 1; page <= 5 && found === null; page++) {
    const res = await fetch(`${base}/${pr}/comments?per_page=100&page=${page}`, { headers });
    if (!res.ok) throw new Error(`list comments: ${res.status}`);
    const list = (await res.json()) as { id: number; body?: string }[];
    found = list.find((c) => c.body?.startsWith(MARKER))?.id ?? null;
    if (list.length < 100) break;
  }
  const res =
    found === null
      ? await fetch(`${base}/${pr}/comments`, { method: "POST", headers, body: JSON.stringify({ body }) })
      : await fetch(`${base}/comments/${found}`, { method: "PATCH", headers, body: JSON.stringify({ body }) });
  if (!res.ok) throw new Error(`write comment: ${res.status}`);
}

async function main(): Promise<number> {
  const root = resolve(process.env.GITHUB_WORKSPACE ?? ".", input("path", "."));
  if (!existsSync(join(root, ".oculpm"))) {
    notice("notice", "No .oculpm/ folder here — nothing for Ocul to read.");
    return 0;
  }
  const pull = event().pull_request;
  const base = input("base", pull?.base.sha ?? "origin/main");
  const baseLabel = input("base") || pull?.base.ref || base;
  const branch = pull?.head.ref ?? process.env.GITHUB_REF_NAME ?? "HEAD";
  const lang: Lang = input("lang") === "ko" ? "ko" : "en";

  const b = branchOf(root, base, baseLabel, branch);
  const r = build(b, lang);
  const visible = r.markdown.slice(MARKER.length + 1);

  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, visible + "\n");
  else console.log(visible);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `journals=${r.journals}\nproven=${r.proven}\nunrecorded=${r.unrecorded.length}\nfailing=${r.failing.length}\nweakened=${r.weakened ?? 0}\n`,
    );
  }

  const token = input("token");
  if (input("comment", "true") === "true" && pull && token) {
    try {
      await comment(token, pull.number, r.markdown);
    } catch (e) {
      notice("warning", `Ocul could not write the PR comment (${e instanceof Error ? e.message : String(e)}). The receipt is in the job summary.`);
    }
  }

  const work = b.changed.filter((f) => !f.startsWith(".oculpm/")).length;
  const why = failures(r, input("fail-on"), work);
  for (const w of why) {
    if (w === "unrecorded") notice("error", `${r.unrecorded.length} changed files are in no journal entry.`);
    if (w === "failed-check") notice("error", `The last check command failed for: ${r.failing.join(", ")}`);
    if (w === "no-journal") notice("error", "This branch changes files but has no journal entry.");
  }
  return why.length > 0 ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    notice("error", e instanceof Error ? e.message : String(e));
    process.exit(1);
  },
);
