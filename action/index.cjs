"use strict";

// ../action/src/main.ts
var import_node_child_process = require("node:child_process");
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");

// src/model/evidence.ts
var NONE = 0;
var SECTION = 1;
var COMMAND = 2;
var W = String.raw`[\p{L}\p{N}_]`;
var HEADER = new RegExp(String.raw`^#{2,4}\s*(검증|Verification)(?!${W})`, "mu");
var NEXT_HEADING = /^#{1,4}\s/mu;
var COMMAND_EVIDENCE = new RegExp(
  String.raw`cargo (test|clippy|build|check|fmt)|pnpm (test|typecheck|lint|build|vitest|tauri build)|vitest|tsc --noEmit|(?<!${W})tsc(?!${W})|pytest|npm (run )?test|exit 0|통과|green|초록`,
  "u"
);
var SELF_UNVERIFIED = /실기기[^\n]{0,20}(미확인|확인 (대기|안|못|전)|미검증)|육안[^\n]{0,15}(대기|미확인|못|안 했|이월)|미검증|검증하지 (못|않)|확인하지 (못|않)|확인 못|not (yet )?verified|unverified|사용자 (육안 )?확인 대기|수동 확인 (필요|대기)|(눈으로|설치본|실기기)[^\n]{0,30}(보지는? 않|안 봤|못 봤)|(눈|육안|실기기|설치본) 확인(은|도)? ?(안 (했|함)|하지는? 않|미완|미실시|아직|전)|확인하지는 않|설치본으로 본 것은 없/u;
function verificationSection(body) {
  const m = HEADER.exec(body);
  if (!m) return null;
  const rest = body.slice(m.index + m[0].length);
  const next = NEXT_HEADING.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
}
function evidenceLevel(body) {
  const section = verificationSection(body);
  if (section === null) return NONE;
  return COMMAND_EVIDENCE.test(section) && !SELF_UNVERIFIED.test(section) ? COMMAND : SECTION;
}
function proofLine(section) {
  const lines = section.split("\n").map((l) => l.trim().replace(/^[-*]+/, "").trim());
  let found = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i] !== "" && !lines[i].startsWith("#")) {
      found = lines[i];
      break;
    }
  }
  if (found === null) return null;
  const chars = Array.from(found.replace(/`/g, ""));
  return chars.length > 120 ? chars.slice(0, 120).join("") + "\u2026" : chars.join("");
}

// src/model/frontmatter.ts
function splitFrontmatter(raw) {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (!text.startsWith("---\n")) return { fm: null, body: text };
  const end = text.indexOf("\n---", 4);
  if (end < 0) return { fm: null, body: text };
  const after = text.indexOf("\n", end + 4);
  return { fm: text.slice(4, end), body: after < 0 ? "" : text.slice(after + 1) };
}
function unquote(v) {
  const s = v.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    return s.slice(1, -1).replace(/\\(["\\])/g, "$1");
  }
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  return s;
}
function scalar(fm, key) {
  if (!fm) return null;
  for (const line of fm.split("\n")) {
    if (!line.startsWith(`${key}:`)) continue;
    const v = unquote(line.slice(key.length + 1));
    return v === "" ? null : v;
  }
  return null;
}
function filesTouched(fm) {
  if (!fm) return [];
  const out = [];
  let inside = false;
  for (const line of fm.split("\n")) {
    if (!inside) {
      if (/^files_touched:\s*$/.test(line)) inside = true;
      continue;
    }
    if (/^[A-Za-z_][\w-]*:/.test(line)) break;
    const item = line.match(/^\s*-\s+(.*)$/);
    if (!item) continue;
    const rest = item[1];
    const path = rest.match(/^path:\s*(.+)$/);
    const value = unquote(path ? path[1] : rest);
    if (value && !/^op:/.test(value)) out.push(value);
  }
  return out;
}

// src/model/journal.ts
function journalTitle(body) {
  const line = body.split("\n").find((l) => l.trim() !== "");
  if (line === void 0) return "";
  const s = line.trimStart();
  const box = s.match(/^\[( |x|X)\] /);
  if (box) return cleanTitle(s.slice(box[0].length).trimStart());
  const heading = s.match(/^#{1,6}(?:\s+|$)/);
  if (heading) return cleanTitle(s.slice(heading[0].length));
  return cleanTitle(s);
}
function cleanTitle(raw) {
  return raw.replace(/\t/g, " ").replace(new RegExp("\\p{Cc}", "gu"), "").trimEnd();
}
function parseJournal(path, raw) {
  const { fm, body } = splitFrontmatter(raw);
  const section = verificationSection(body);
  return {
    path,
    title: journalTitle(body),
    type: scalar(fm, "type") ?? "",
    createdAt: scalar(fm, "created_at") ?? "",
    files: filesTouched(fm),
    evidence: evidenceLevel(body),
    proof: section === null ? null : proofLine(section)
  };
}

// src/model/overview.ts
var CLOSED = /* @__PURE__ */ new Set(["done", "archived", "dropped"]);
function livePlans(plans) {
  return plans.filter((p) => !CLOSED.has(p.status));
}

// src/model/plan.ts
var ITEM = /^(\s*)[-*] \[(.)\] (.*?)\s*\{#([^}\s]+)\}\s*$/;
function planItems(body) {
  const out = [];
  let inLog = false;
  for (const line of body.split("\n")) {
    if (line.includes("<!-- oculpm:plan-log begin")) inLog = true;
    else if (line.includes("<!-- oculpm:plan-log end")) inLog = false;
    if (inLog) continue;
    const m = ITEM.exec(line);
    if (m) out.push({ indent: m[1].replace(/\t/g, "  ").length, glyph: m[2], title: m[3].trim(), id: m[4] });
  }
  return out;
}
function isUserItem(title) {
  const t = title.trimStart();
  return t.startsWith("[\uC0AC\uC6A9\uC790") || t.slice(0, 5).toLowerCase() === "[user";
}
function parentOf(items, i) {
  for (let j = i - 1; j >= 0; j--) if (items[j].indent < items[i].indent) return items[j];
  return null;
}
function nextItem(items) {
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const isParent = i + 1 < items.length && items[i + 1].indent > it.indent;
    if (isParent || it.glyph !== " " || isUserItem(it.title)) continue;
    const parent = parentOf(items, i);
    if (parent && isUserItem(parent.title)) continue;
    return it;
  }
  return null;
}
function parseNote(note) {
  const s = note.trim();
  const rest = s.startsWith("\uD310\uC815 ") ? s.slice(3) : s.startsWith("verdict ") ? s.slice(8) : null;
  if (rest === null) return null;
  let passed;
  let tail;
  if (rest.startsWith("\u2713")) [passed, tail] = [true, rest.slice(1)];
  else if (rest.startsWith("\u2717")) [passed, tail] = [false, rest.slice(1)];
  else return null;
  if (!(tail === "" || tail.startsWith(" "))) return null;
  return { passed, summary: tail.trim() };
}
function lastVerdict(updates) {
  let best = null;
  for (const u of updates) {
    const v = u.note === null ? null : parseNote(u.note);
    if (!v) continue;
    if (best === null || u.ts >= best.ts) best = { ...v, ts: u.ts };
  }
  return best;
}
var CHECK_MARKERS = ["**\uD655\uC778 \uBA85\uB839:**", "**Check:**"];
function checkCommand(md) {
  for (const raw of md.split("\n")) {
    const line = raw.trim();
    for (const m of CHECK_MARKERS) {
      if (!line.startsWith(m)) continue;
      const v = line.slice(m.length).trim();
      if (v) return v;
    }
  }
  return null;
}
function splitCells(line) {
  const inner = line.replace(/^\|+|\|+$/g, "");
  const cells = [];
  let cur = "";
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === "\\" && inner[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (ch === "|") {
      cells.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}
function parseLogRow(line) {
  const s = line.trim();
  if (!s.startsWith("|")) return null;
  const cells = splitCells(s);
  if (!/^\d/.test(cells[0] ?? "") || cells.length < 3) return null;
  const nonEmpty = (v) => v ? v : null;
  return {
    ts: cells[0],
    item: cells[1].replace(/^#+/, ""),
    journal: nonEmpty(cells[4]),
    note: nonEmpty(cells[5])
  };
}
function parsePlan(file, raw) {
  const { fm, body } = splitFrontmatter(raw);
  const updates = [];
  let inLog = false;
  for (const line of body.split("\n")) {
    if (line.includes("<!-- oculpm:plan-log begin")) inLog = true;
    else if (line.includes("<!-- oculpm:plan-log end")) inLog = false;
    else if (inLog) {
      const u = parseLogRow(line);
      if (u) updates.push(u);
    }
  }
  return {
    file,
    id: scalar(fm, "id") ?? file.replace(/\.md$/, ""),
    title: scalar(fm, "title") ?? file,
    status: scalar(fm, "status") ?? "active",
    check: checkCommand(body),
    updates,
    verdict: lastVerdict(updates),
    next: nextItem(planItems(body))
  };
}
function journalKey(ref) {
  return ref.trim().replace(/^\.oculpm\//, "").replace(/^journal\//, "");
}

// src/model/receipt.ts
var MAX_FILES = 20;
var code = (s) => "`" + s.replace(/`/g, "'") + "`";
function receiptMarkdown(r, t) {
  const out = [];
  const head = [code(r.branch)];
  if (r.baseLabel) head.push("\u2190 " + code(r.baseLabel));
  out.push(`### ${t.title} \xB7 ${head.join(" ")}`);
  out.push(t.meta(r.commits, r.files));
  const mine = new Set(r.journals.map((j) => j.path));
  const plans = r.plans.filter((p) => p.updates.some((u) => u.journal !== null && mine.has(journalKey(u.journal))));
  if (plans.length > 0) {
    out.push("", `**${t.plans}**`);
    for (const p of plans) {
      const v = p.verdict;
      if (!v) {
        out.push(`- \xB7 ${t.plan(p.title)} \u2014 ${t.noRun}`);
        continue;
      }
      const parts = [p.check ? code(p.check) : "", v.summary || t.noSummary, t.when(v.ts)].filter(Boolean);
      out.push(`- ${v.passed ? "\u2713" : "\u2717"} ${t.plan(p.title)} \u2014 ${parts.join(" \u2192 ")}`);
    }
  }
  const ran = r.journals.filter((j) => j.evidence >= COMMAND).length;
  out.push("", `**${t.journals(r.journals.length, ran)}**`);
  if (r.journals.length === 0) out.push(`- ${t.noJournals}`);
  for (const j of r.journals) {
    const proof = j.evidence >= COMMAND && j.proof ? j.proof : t.noProof;
    out.push(`- ${j.evidence >= COMMAND ? "\u2713" : "\xB7"} ${j.title || j.path} \u2014 ${proof}`);
  }
  if (r.unrecorded.length > 0) {
    out.push("", `**${t.unrecorded(r.unrecorded.length)}**`);
    for (const f of r.unrecorded.slice(0, MAX_FILES)) out.push(`- ${code(f)}`);
    if (r.unrecorded.length > MAX_FILES) out.push(`- ${t.more(r.unrecorded.length - MAX_FILES)}`);
  }
  out.push("", `<sub>${t.footer}</sub>`);
  return out.join("\n");
}

// ../action/src/core.ts
var MARKER = "<!-- ocul-receipt -->";
var JOURNAL = ".oculpm/journal/";
function inert(s) {
  return s.replace(/</g, "&lt;").replace(/@/g, "@\u200B");
}
var when = (iso) => iso.slice(0, 16).replace("T", " ");
var TEXT = {
  en: {
    title: "Ocul receipt",
    meta: (c, f) => `${c} commits \xB7 ${f} files changed`,
    plans: "Plan check commands",
    plan: (title) => `\u201C${title}\u201D`,
    noRun: "never run yet",
    noSummary: "no result line",
    journals: (n, m) => `${n} journal entries (${m} with a command run)`,
    noJournals: "No journal entries on this branch",
    noProof: "no command run in verification",
    unrecorded: (n) => `${n} changes in no journal entry`,
    more: (n) => `${n} more`,
    footer: "Built by Ocul from this repository's .oculpm/ records, without an LLM",
    when
  },
  ko: {
    title: "Ocul \uC601\uC218\uC99D",
    meta: (c, f) => `\uCEE4\uBC0B ${c}\uAC1C \xB7 \uBC14\uB010 \uD30C\uC77C ${f}\uAC1C`,
    plans: "\uACC4\uD68D\uC758 \uD655\uC778 \uBA85\uB839",
    plan: (title) => `\u300C${title}\u300D`,
    noRun: "\uC544\uC9C1 \uB3CC\uB9B0 \uC801 \uC5C6\uC74C",
    noSummary: "\uACB0\uACFC \uC904 \uC5C6\uC74C",
    journals: (n, m) => `\uC791\uC5C5 \uC77C\uC9C0 ${n}\uD3B8 (\uBA85\uB839\uC744 \uB3CC\uB9B0 \uAC83 ${m}\uD3B8)`,
    noJournals: "\uC774 \uAC00\uC9C0\uC5D0 \uC791\uC5C5 \uC77C\uC9C0\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4",
    noProof: "\uAC80\uC99D \uCE78\uC5D0 \uB3CC\uB9B0 \uBA85\uB839 \uC5C6\uC74C",
    unrecorded: (n) => `\uC5B4\uB290 \uC77C\uC9C0\uC5D0\uB3C4 \uC5C6\uB294 \uBCC0\uACBD ${n}\uAC1C`,
    more: (n) => `\uC678 ${n}\uAC1C`,
    footer: "\uC774 \uC800\uC7A5\uC18C\uC758 .oculpm/ \uAE30\uB85D\uC73C\uB85C Ocul \uC774 \uB9CC\uB4E4\uC5C8\uC2B5\uB2C8\uB2E4 \u2014 LLM \uC5C6\uC774",
    when
  }
};
function build(b, lang) {
  const journals = b.changed.filter((f) => f.startsWith(JOURNAL) && f.endsWith(".md")).sort().flatMap((f) => {
    const raw = b.read(f);
    if (raw === null) return [];
    const j = parseJournal(f.slice(JOURNAL.length), raw);
    return [{ ...j, title: inert(j.title), proof: j.proof === null ? null : inert(j.proof) }];
  });
  const plans = livePlans(
    b.planFiles.filter((f) => f.endsWith(".md")).sort().flatMap((f) => {
      const raw = b.read(`.oculpm/planner/${f}`);
      return raw === null ? [] : [parsePlan(f, raw)];
    })
  ).map((p) => ({
    ...p,
    title: inert(p.title),
    verdict: p.verdict ? { ...p.verdict, summary: inert(p.verdict.summary) } : p.verdict
  }));
  const recorded = new Set(journals.flatMap((j) => j.files));
  const work = b.changed.filter((f) => !f.startsWith(".oculpm/"));
  const unrecorded = work.filter((f) => !recorded.has(f));
  const mine = new Set(journals.map((j) => j.path));
  const failing = plans.filter((p) => p.updates.some((u) => u.journal !== null && mine.has(journalKey(u.journal)))).filter((p) => p.verdict !== null && !p.verdict.passed).map((p) => p.title);
  const markdown = receiptMarkdown(
    { branch: b.branch, baseLabel: b.baseLabel, commits: b.commits, files: work.length, journals, unrecorded, plans },
    TEXT[lang]
  );
  return {
    markdown: `${MARKER}
${markdown}`,
    journals: journals.length,
    proven: journals.filter((j) => j.evidence >= COMMAND).length,
    unrecorded,
    failing
  };
}
function failures(r, failOn, files) {
  const want = new Set(failOn.split(",").map((s) => s.trim()));
  const out = [];
  if (want.has("unrecorded") && r.unrecorded.length > 0) out.push("unrecorded");
  if (want.has("failed-check") && r.failing.length > 0) out.push("failed-check");
  if (want.has("no-journal") && files > 0 && r.journals === 0) out.push("no-journal");
  return out;
}

// ../action/src/main.ts
var input = (name, fallback = "") => (process.env[`INPUT_${name.toUpperCase()}`] ?? "").trim() || fallback;
var notice = (kind, msg) => console.log(`::${kind}::${msg.replace(/\r?\n/g, " ")}`);
function git(cwd, args) {
  return (0, import_node_child_process.execFileSync)("git", ["-c", "core.quotepath=off", ...args], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}
function event() {
  try {
    return JSON.parse((0, import_node_fs.readFileSync)(process.env.GITHUB_EVENT_PATH ?? "", "utf8"));
  } catch {
    return {};
  }
}
function branchOf(root, base, baseLabel, branch) {
  let from;
  try {
    from = git(root, ["merge-base", base, "HEAD"]).trim();
  } catch {
    throw new Error(
      `git cannot find where this branch left ${baseLabel || base}. Check out with full history: actions/checkout with fetch-depth: 0.`
    );
  }
  const changed = git(root, ["diff", "--name-only", "--relative", "-z", from, "HEAD", "--", "."]).split("\0").filter((f) => f !== "");
  const planner = (0, import_node_path.join)(root, ".oculpm", "planner");
  return {
    branch,
    baseLabel,
    commits: Number(git(root, ["rev-list", "--count", `${from}..HEAD`]).trim()) || 0,
    changed,
    planFiles: (0, import_node_fs.existsSync)(planner) ? (0, import_node_fs.readdirSync)(planner) : [],
    read: (path) => {
      try {
        return (0, import_node_fs.readFileSync)((0, import_node_path.join)(root, path), "utf8");
      } catch {
        return null;
      }
    }
  };
}
async function comment(token, pr, body) {
  const api = process.env.GITHUB_API_URL ?? "";
  const repo = process.env.GITHUB_REPOSITORY ?? "";
  if (!api || !repo) return;
  const headers = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json" };
  const base = `${api}/repos/${repo}/issues`;
  let found = null;
  for (let page = 1; page <= 5 && found === null; page++) {
    const res2 = await fetch(`${base}/${pr}/comments?per_page=100&page=${page}`, { headers });
    if (!res2.ok) throw new Error(`list comments: ${res2.status}`);
    const list = await res2.json();
    found = list.find((c) => c.body?.startsWith(MARKER))?.id ?? null;
    if (list.length < 100) break;
  }
  const res = found === null ? await fetch(`${base}/${pr}/comments`, { method: "POST", headers, body: JSON.stringify({ body }) }) : await fetch(`${base}/comments/${found}`, { method: "PATCH", headers, body: JSON.stringify({ body }) });
  if (!res.ok) throw new Error(`write comment: ${res.status}`);
}
async function main() {
  const root = (0, import_node_path.resolve)(process.env.GITHUB_WORKSPACE ?? ".", input("path", "."));
  if (!(0, import_node_fs.existsSync)((0, import_node_path.join)(root, ".oculpm"))) {
    notice("notice", "No .oculpm/ folder here \u2014 nothing for Ocul to read.");
    return 0;
  }
  const pull = event().pull_request;
  const base = input("base", pull?.base.sha ?? "origin/main");
  const baseLabel = input("base") || pull?.base.ref || base;
  const branch = pull?.head.ref ?? process.env.GITHUB_REF_NAME ?? "HEAD";
  const lang = input("lang") === "ko" ? "ko" : "en";
  const b = branchOf(root, base, baseLabel, branch);
  const r = build(b, lang);
  const visible = r.markdown.slice(MARKER.length + 1);
  if (process.env.GITHUB_STEP_SUMMARY) (0, import_node_fs.appendFileSync)(process.env.GITHUB_STEP_SUMMARY, visible + "\n");
  else console.log(visible);
  if (process.env.GITHUB_OUTPUT) {
    (0, import_node_fs.appendFileSync)(
      process.env.GITHUB_OUTPUT,
      `journals=${r.journals}
proven=${r.proven}
unrecorded=${r.unrecorded.length}
failing=${r.failing.length}
`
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
  (code2) => process.exit(code2),
  (e) => {
    notice("error", e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
);
