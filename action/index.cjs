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
var UNVERIFIED_LINE = /^[ \t]*(?:[-*+][ \t]+)?(?:\*\*)?(?:미확인|[Uu]nverified)(?:\*\*)?[ \t]*[:：](?:\*\*)?[ \t]*(.*)$/gmu;
var NOTHING_LEFT = /^(없음|없다|none|n\/?a|-|—|–)\.?$/iu;
var ONE_UNVERIFIED_LINE = new RegExp(UNVERIFIED_LINE.source, "mu");
function unverifiedLines(section) {
  return [...section.matchAll(UNVERIFIED_LINE)].map((m) => m[1].trim().replace(/(\*\*)+$/, "").trim()).filter((v) => v !== "" && !NOTHING_LEFT.test(v));
}
function isUnverifiedLine(line) {
  return ONE_UNVERIFIED_LINE.test(line);
}
function admitsUnverified(section) {
  if (unverifiedLines(section).length > 0) return true;
  return SELF_UNVERIFIED.test(section.replace(UNVERIFIED_LINE, ""));
}
function evidenceLevel(body) {
  const section = verificationSection(body);
  if (section === null) return NONE;
  return COMMAND_EVIDENCE.test(section) && !admitsUnverified(section) ? COMMAND : SECTION;
}
var GAP_NONE = 0;
var GAP_NO_COMMAND = 1;
var GAP_SELF_UNVERIFIED = 2;
function evidenceGap(body) {
  const section = verificationSection(body);
  if (section === null) return GAP_NONE;
  if (!COMMAND_EVIDENCE.test(section)) return GAP_NO_COMMAND;
  return admitsUnverified(section) ? GAP_SELF_UNVERIFIED : GAP_NONE;
}
function proofLine(section) {
  const lines = section.split("\n").map((l) => l.trim().replace(/^[-*]+/, "").trim());
  let found = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i] !== "" && !lines[i].startsWith("#") && !isUnverifiedLine(lines[i])) {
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
    gap: evidenceGap(body),
    proof: section === null ? null : proofLine(section),
    unverified: section === null ? [] : unverifiedLines(section)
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

// ../src-tauri/src/git/weakened_rules.json
var weakened_rules_default = {
  _doc: "\uAC80\uC99D\uC744 \uC57D\uD558\uAC8C \uB9CC\uB4E0 \uBCC0\uACBD\uC758 \uADDC\uCE59\uD45C (12-12, GitHub \uBE14\uB85C\uADF8 \u300C\uC5D0\uC774\uC804\uD2B8 PR \uAC80\uD1A0\uBC95\u300D \u2014 \uC2DC\uD5D8\uC774 \uB298\uC5B4\uB3C4 \uAC80\uC99D\uC740 \uC57D\uD574\uC9C8 \uC218 \uC788\uACE0, \uC0AC\uB78C\uC774 \uBA3C\uC800 \uBCFC \uAC83\uC740 \uC2DC\uD5D8 \xB7 CI \uB97C \uC57D\uD558\uAC8C \uB9CC\uB4E0 \uBCC0\uACBD\uC774\uB2E4). \uC571(Rust `git/weakened.rs`)\uACFC PR \uC601\uC218\uC99D(`extension/src/model/weakened.ts` \u2192 `action/`)\uC774 **\uC774 \uD45C \uD558\uB098**\uB97C \uC77D\uACE0, \uC0AC\uB840\uD45C `weakened_cases.json` \uC774 \uB458\uC744 \uBB36\uB294\uB2E4(Rust `git/weakened_cases_tests.rs`, TS `extension/src/model/weakened.spec.ts`). diff \uC758 \uB354\uD55C \uC904 \xB7 \uC9C0\uC6B4 \uC904\uACFC \uD30C\uC77C \uB2E8\uC704 \uBCC0\uD654\uB9CC \uBCF8\uB2E4 \u2014 \uACB0\uC815\uC801, LLM \uC5C6\uC74C. \uB35C \uBD99\uC7A1\uB294 \uCABD\uC73C\uB85C \uD2C0\uB9B0\uB2E4: \uBB38\uC790\uC5F4 \xB7 \uC8FC\uC11D \uC548\uC758 \uD328\uD134\uC740 \uC548 \uBCF4\uACE0(`in: code` \uB294 \uBB38\uC790\uC5F4 \uC548\uC744 \uBE44\uC6B0\uACE0 \uC8FC\uC11D\uC744 \uB5BC\uC5B4 \uBCF8\uB2E4, `in: text` \uB294 \uC8FC\uC11D\uB9CC \uB5C0\uB2E4 \u2014 package.json \uC758 \uC2A4\uD06C\uB9BD\uD2B8\uB294 \uBB38\uC790\uC5F4 \uC548\uC5D0 \uC788\uB2E4), \uAC19\uC740 \uADDC\uCE59\uC5D0 \uAC78\uB9AC\uB294 \uC904\uC744 \uC9C0\uC6B4 \uB9CC\uD07C\uC740 \u300C\uC0C8\uB85C \uB123\uC74C\u300D \uC5D0\uC11C \uBE80\uB2E4(\uC62E\uAE34 \uC904). \uC2DC\uD5D8 \uC904 \uC21C\uAC10\uC18C\uB294 \uD30C\uC77C\uB9C8\uB2E4 `shrink_min` \uC904 \uC774\uC0C1\uC774\uACE0 \uBC14\uB010 \uC2DC\uD5D8 \uD30C\uC77C \uC804\uCCB4\uB85C\uB3C4 \uADF8\uB9CC\uD07C \uC904\uC5C8\uC744 \uB54C\uB9CC, \uC2DC\uD5D8 \uD30C\uC77C \uC0AD\uC81C\uB294 \uC804\uCCB4\uB85C \uC904\uC5C8\uC744 \uB54C\uB9CC \uC13C\uB2E4(\uB2E4\uB978 \uC2DC\uD5D8 \uD30C\uC77C\uB85C \uC62E\uAE34 \uAC83\uC740 \uC904\uC778 \uAC83\uC774 \uC544\uB2C8\uB2E4). \uCEE4\uBC84\uB9AC\uC9C0 \uBB38\uD131\uC740 \uAC19\uC740 \uC774\uB984\uC758 \uC9C0\uC6B4 \uC904 \uAC12\uBCF4\uB2E4 \uB354\uD55C \uC904 \uAC12\uC774 \uC791\uC744 \uB54C. \uACBD\uB85C\uB294 \uD504\uB85C\uC81D\uD2B8 \uB8E8\uD2B8 \uAE30\uC900 `/` \uAD6C\uBD84, \uC815\uADDC\uC2DD\uC740 Rust regex \uC640 JS RegExp \uAC00 \uAC19\uAC8C \uC77D\uB294 \uBAA8\uC591\uB9CC \uC4F4\uB2E4(\uB4A4\uB3CC\uC544\uBCF4\uAE30 \uC5C6\uC74C).",
  paths: {
    ignore: [
      "\\.mdx?$",
      "(^|/)weakened_(rules|cases)\\.json$",
      "^\\.oculpm/",
      "(^|/)node_modules/"
    ],
    test: [
      "\\.(test|spec)\\.[cm]?[jt]sx?$",
      "(^|/)__tests__/.+\\.[cm]?[jt]sx?$",
      "_tests?\\.rs$",
      "(^|/)(tests?|spec)/.+\\.(rs|py|rb|java|kt|swift|[cm]?[jt]sx?)$",
      "_test\\.(go|py)$",
      "(^|/)test_[^/]+\\.py$",
      "_spec\\.rb$",
      "Tests?\\.(java|kt|swift|cs)$"
    ],
    code: [
      "\\.([cm]?[jt]sx?|rs|py|go|java|kt|kts|rb|swift|cs|php|scala|dart)$"
    ],
    ci: [
      "^\\.github/workflows/[^/]+\\.ya?ml$",
      "^\\.github/actions/.+\\.ya?ml$",
      "(^|/)\\.gitlab-ci\\.ya?ml$",
      "^\\.circleci/",
      "^\\.buildkite/",
      "(^|/)azure-pipelines\\.ya?ml$",
      "(^|/)Jenkinsfile$",
      "(^|/)\\.husky/",
      "(^|/)lefthook\\.ya?ml$",
      "\\.(sh|bash|zsh|ps1)$",
      "(^|/)(Makefile|justfile|package\\.json|tox\\.ini|noxfile\\.py)$"
    ],
    coverage: [
      "(^|/)(vitest|vite|jest|karma)\\.config\\.[cm]?[jt]s$",
      "(^|/)vitest\\.workspace\\.[cm]?[jt]s$",
      "(^|/)(package\\.json|\\.coveragerc|setup\\.cfg|pyproject\\.toml|tox\\.ini|pytest\\.ini|tarpaulin\\.toml|Makefile)$",
      "(^|/)\\.nycrc(\\.json|\\.ya?ml)?$",
      "^\\.github/workflows/[^/]+\\.ya?ml$"
    ]
  },
  comments: {
    slash: [
      "\\.([cm]?[jt]sx?|rs|go|java|kt|kts|swift|cs|php|scala|dart|groovy|c|cc|cpp|h|hpp|jsonc|json5)$",
      "(^|/)Jenkinsfile$"
    ],
    hash: [
      "\\.(py|rb|sh|bash|zsh|ya?ml|toml|cfg|ini|ps1|r|pl)$",
      "(^|/)(Makefile|justfile|Dockerfile|\\.coveragerc)$",
      "(^|/)\\.husky/"
    ],
    no_single_quote: ["\\.rs$"]
  },
  shrink_min: 10,
  rules: [
    { kind: "skip", in: "code", where: "code", re: "\\b(?:it|test|describe|suite|context|bench)(?:\\.\\w+)*\\.(?:skip|skipIf|only|todo)\\s*\\(" },
    { kind: "skip", in: "code", where: "test", re: "(?:^|[^\\w.$])(?:xit|xtest|xdescribe|xcontext|fit|fdescribe)\\s*\\(" },
    { kind: "skip", in: "code", where: "code", re: "#\\[ignore\\b" },
    { kind: "skip", in: "code", where: "code", re: "@pytest\\.mark\\.(?:skip|skipif|xfail)\\b" },
    { kind: "skip", in: "code", where: "code", re: "@unittest\\.(?:skip\\w*|expectedFailure)\\b" },
    { kind: "skip", in: "code", where: "code", re: "\\b(?:pytest\\.skip|self\\.skipTest)\\s*\\(" },
    { kind: "skip", in: "code", where: "test", re: "\\bt\\.Skip(?:f|Now)?\\s*\\(" },
    { kind: "skip", in: "code", where: "test", re: "@(?:Disabled|Ignore)\\b" },
    { kind: "swallow", in: "text", where: "ci", re: "\\|\\|\\s*(?:true\\b|:(?:\\s|$)|exit\\s+0\\b)" },
    { kind: "swallow", in: "text", where: "ci", re: "\\bcontinue-on-error:\\s*true\\b" },
    { kind: "swallow", in: "text", where: "ci", re: "\\ballow_failure:\\s*true\\b" },
    { kind: "swallow", in: "text", where: "ci", re: "\\bset\\s+(?:\\+[a-zA-Z]*e[a-zA-Z]*\\b|\\+o\\s+errexit\\b)" },
    { kind: "swallow", in: "text", where: "ci", re: "--pass(?:WithNoTests|-with-no-tests)\\b" },
    { kind: "swallow", in: "text", where: "ci", re: "--exit-zero\\b" }
  ],
  coverage: {
    in: "text",
    where: "coverage",
    re: `\\b(cov-fail-under|fail[_-]under|branches|functions|lines|statements)["']?\\s*[:=]\\s*["']?(\\d+(?:\\.\\d+)?)`
  }
};

// src/model/weakened.ts
var WEAKENED_KINDS = ["skip", "shrink", "deleted", "swallow", "coverage"];
var compile = (list) => list.map((s) => new RegExp(s));
var PATHS = {
  ignore: compile(weakened_rules_default.paths.ignore),
  test: compile(weakened_rules_default.paths.test),
  code: compile(weakened_rules_default.paths.code),
  ci: compile(weakened_rules_default.paths.ci),
  coverage: compile(weakened_rules_default.paths.coverage)
};
var SLASH = compile(weakened_rules_default.comments.slash);
var HASH = compile(weakened_rules_default.comments.hash);
var NO_SINGLE = compile(weakened_rules_default.comments.no_single_quote);
var LINE_RULES = weakened_rules_default.rules.map((r) => ({
  kind: r.kind,
  mode: r.in,
  where: r.where,
  re: new RegExp(r.re)
}));
var COVERAGE = { mode: weakened_rules_default.coverage.in, where: weakened_rules_default.coverage.where, re: new RegExp(weakened_rules_default.coverage.re, "g") };
var any = (res, path) => res.some((re) => re.test(path));
function isTestPath(path) {
  return any(PATHS.test, path);
}
function langOf(path) {
  if (any(SLASH, path)) return "slash";
  if (any(HASH, path)) return "hash";
  return "plain";
}
function scrub(line, lang, singleQuote) {
  const head = line.trimStart();
  if (lang === "slash" && (head.startsWith("*") || head.startsWith("/*"))) return { code: "", text: "" };
  let code3 = "";
  let text = "";
  let quote = null;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote !== null) {
      text += c;
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === quote) {
        quote = null;
        code3 += c;
      }
      continue;
    }
    if (lang === "slash" && c === "/" && line[i + 1] === "/") break;
    if (lang === "hash" && c === "#" && (i === 0 || /\s/.test(line[i - 1]))) break;
    if (c === '"' || c === "`" || c === "'" && singleQuote) quote = c;
    code3 += c;
    text += c;
  }
  return { code: code3, text };
}
function pathOf(raw, prefix) {
  let s = raw.replace(/\t+$/, "");
  if (s.startsWith('"') && s.endsWith('"')) {
    s = s.slice(1, -1).replace(/\\(["\\tn])/g, (_, e) => e === "t" ? "	" : e === "n" ? "\n" : e);
  }
  return s.startsWith(prefix) ? s.slice(prefix.length) : s;
}
var HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
function parsePatch(patch) {
  const out = [];
  let cur = null;
  const flush = () => {
    if (cur && cur.path) out.push({ path: cur.path, deleted: cur.deleted, added: cur.added, removed: cur.removed });
  };
  for (const raw of patch.split("\n")) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line.startsWith("diff --git ")) {
      flush();
      const head = line.slice("diff --git ".length);
      const b = head.lastIndexOf(" b/");
      const qb = head.lastIndexOf(' "b/');
      const path = qb >= 0 ? pathOf(head.slice(qb + 1), "b/") : b >= 0 ? head.slice(b + 3) : "";
      cur = { path, deleted: false, added: [], removed: [], inHunk: false, next: 0 };
      continue;
    }
    if (!cur) continue;
    if (!cur.inHunk) {
      if (line.startsWith("deleted file mode")) cur.deleted = true;
      else if (line.startsWith("rename to ")) cur.path = line.slice("rename to ".length);
      else if (line.startsWith("+++ ")) {
        const p = line.slice(4);
        if (p !== "/dev/null") cur.path = pathOf(p, "b/");
      } else if (line.startsWith("--- ")) {
        const p = line.slice(4);
        if (p !== "/dev/null") cur.path = pathOf(p, "a/");
      }
    }
    const h = HUNK.exec(line);
    if (h) {
      cur.inHunk = true;
      cur.next = Number(h[1]);
      continue;
    }
    if (!cur.inHunk) continue;
    if (line.startsWith("+")) cur.added.push({ line: cur.next++, text: line.slice(1) });
    else if (line.startsWith("-")) cur.removed.push(line.slice(1));
    else if (line.startsWith(" ")) cur.next++;
  }
  flush();
  return out;
}
function where(path, w) {
  return any(PATHS[w], path);
}
function judge(files) {
  const live = files.filter((f) => !any(PATHS.ignore, f.path));
  const tests = live.filter((f) => isTestPath(f.path));
  const totalNet = tests.reduce((n, f) => n + f.removed.length - f.added.length, 0);
  const result = [];
  for (const f of live) {
    const lang = langOf(f.path);
    const single = !any(NO_SINGLE, f.path);
    const view = (s, mode) => scrub(s, lang, single)[mode];
    const acc = /* @__PURE__ */ new Map();
    const bump = (kind, count, line) => {
      const hit = acc.get(kind) ?? { kind, count: 0, line: null };
      hit.count += count;
      if (line !== null && (hit.line === null || line < hit.line)) hit.line = line;
      acc.set(kind, hit);
    };
    for (const r of LINE_RULES) {
      if (!where(f.path, r.where)) continue;
      const hits2 = f.added.filter((a) => r.re.test(view(a.text, r.mode)));
      if (hits2.length === 0) continue;
      const gone = f.removed.filter((s) => r.re.test(view(s, r.mode))).length;
      const net = hits2.length - gone;
      if (net > 0) bump(r.kind, net, hits2[0].line);
    }
    if (isTestPath(f.path)) {
      const net = f.removed.length - f.added.length;
      if (f.deleted && totalNet > 0) bump("deleted", 1, null);
      else if (!f.deleted && net >= weakened_rules_default.shrink_min && totalNet >= weakened_rules_default.shrink_min) bump("shrink", net, null);
    }
    if (where(f.path, COVERAGE.where)) {
      const values = (s) => [...view(s, COVERAGE.mode).matchAll(COVERAGE.re)].map((m) => ({ key: m[1], value: Number(m[2]) }));
      const before = f.removed.flatMap(values).map((v) => ({ ...v, used: false }));
      for (const a of f.added) {
        for (const now of values(a.text)) {
          const old = before.find((b) => !b.used && b.key === now.key);
          if (!old) continue;
          old.used = true;
          if (old.value > now.value) bump("coverage", 1, a.line);
        }
      }
    }
    if (acc.size === 0) continue;
    const hits = WEAKENED_KINDS.flatMap((k) => acc.has(k) ? [acc.get(k)] : []);
    result.push({ path: f.path, hits });
  }
  return result.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}
function weakenedFiles(patch) {
  return judge(parsePatch(patch));
}
function weakenedTotals(files) {
  const sum = /* @__PURE__ */ new Map();
  for (const f of files) for (const h of f.hits) sum.set(h.kind, (sum.get(h.kind) ?? 0) + h.count);
  return WEAKENED_KINDS.flatMap((kind) => sum.has(kind) ? [{ kind, count: sum.get(kind) }] : []);
}
var MAX_FILES = 20;
var code = (s) => "`" + s.replace(/`/g, "'") + "`";
function weakenedSection(files, t) {
  if (files.length === 0) return [];
  const sum = weakenedTotals(files).map((s) => t.kind[s.kind](s.count)).join(" \xB7 ");
  const out = [`**${t.title(files.length)}** \u2014 ${sum}`];
  for (const f of files.slice(0, MAX_FILES)) {
    const what = f.hits.map((h) => t.kind[h.kind](h.count)).join(" \xB7 ");
    const at = f.hits.find((h) => h.line !== null)?.line;
    out.push(`- ${code(at ? `${f.path}:${at}` : f.path)} \u2014 ${what}`);
  }
  if (files.length > MAX_FILES) out.push(`- ${t.more(files.length - MAX_FILES)}`);
  return out;
}

// src/model/receipt.ts
var MAX_FILES2 = 20;
var code2 = (s) => "`" + s.replace(/`/g, "'") + "`";
function receiptMarkdown(r, t) {
  const out = [];
  const head = [code2(r.branch)];
  if (r.baseLabel) head.push("\u2190 " + code2(r.baseLabel));
  out.push(`### ${t.title} \xB7 ${head.join(" ")}`);
  out.push(t.meta(r.commits, r.files));
  if (r.weakened && r.weakened.length > 0 && t.weakened) out.push("", ...weakenedSection(r.weakened, t.weakened));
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
      const parts = [p.check ? code2(p.check) : "", v.summary || t.noSummary, t.when(v.ts)].filter(Boolean);
      out.push(`- ${v.passed ? "\u2713" : "\u2717"} ${t.plan(p.title)} \u2014 ${parts.join(" \u2192 ")}`);
    }
  }
  const ran = r.journals.filter((j) => j.evidence >= COMMAND).length;
  out.push("", `**${t.journals(r.journals.length, ran)}**`);
  if (r.journals.length === 0) out.push(`- ${t.noJournals}`);
  for (const j of r.journals) {
    const proof = j.evidence >= COMMAND && j.proof ? j.proof : j.gap === GAP_SELF_UNVERIFIED ? t.saysUnchecked : t.noProof;
    out.push(`- ${j.evidence >= COMMAND ? "\u2713" : "\xB7"} ${j.title || j.path} \u2014 ${proof}`);
  }
  out.push(...humanChecks(r.journals, t));
  if (r.unrecorded.length > 0) {
    out.push("", `**${t.unrecorded(r.unrecorded.length)}**`);
    for (const f of r.unrecorded.slice(0, MAX_FILES2)) out.push(`- ${code2(f)}`);
    if (r.unrecorded.length > MAX_FILES2) out.push(`- ${t.more(r.unrecorded.length - MAX_FILES2)}`);
  }
  out.push("", `<sub>${t.footer}</sub>`);
  return out.join("\n");
}
function humanChecks(journals, t) {
  const lines = journals.flatMap((j) => j.unverified.map((u) => `- ${j.title || j.path} \u2014 ${u}`));
  return lines.length === 0 ? [] : ["", `**${t.humanCheck}**`, ...lines];
}

// ../action/src/weakened.ts
var plural = (n, one, many) => n === 1 ? one : many;
var WEAKENED_TEXT = {
  en: {
    title: (n) => `${n} ${plural(n, "file weakens", "files weaken")} the checks`,
    kind: {
      skip: (n) => `${n} skipped`,
      shrink: (n) => `test lines \u2212${n}`,
      deleted: (n) => `${n} test ${plural(n, "file", "files")} deleted`,
      swallow: (n) => `${n} ${plural(n, "failure", "failures")} swallowed`,
      coverage: (n) => `${n} coverage ${plural(n, "threshold", "thresholds")} lowered`
    },
    more: (n) => `${n} more`
  },
  ko: {
    title: (n) => `\uAC80\uC99D\uC744 \uC57D\uD558\uAC8C \uB9CC\uB4E0 \uBCC0\uACBD ${n}\uACF3`,
    kind: {
      skip: (n) => `\uAC74\uB108\uB6F0\uAE30 ${n}`,
      shrink: (n) => `\uC2DC\uD5D8 \uC904 \u2212${n}`,
      deleted: (n) => `\uC2DC\uD5D8 \uD30C\uC77C \uC0AD\uC81C ${n}`,
      swallow: (n) => `\uC2E4\uD328 \uC0BC\uD0A4\uAE30 ${n}`,
      coverage: (n) => `\uCEE4\uBC84\uB9AC\uC9C0 \uBB38\uD131 \uB0AE\uCDA4 ${n}`
    },
    more: (n) => `\uC678 ${n}\uACF3`
  }
};
function weakenedOf(patch) {
  return patch ? weakenedFiles(patch) : [];
}

// ../action/src/core.ts
var MARKER = "<!-- ocul-receipt -->";
var JOURNAL = ".oculpm/journal/";
function inert(s) {
  return s.replace(/</g, "&lt;").replace(/@/g, "@\u200B");
}
var when = (iso) => inert(iso.slice(0, 16).replace("T", " "));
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
    saysUnchecked: "ran a command but says it did not check something",
    humanCheck: "For a person to check",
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
    saysUnchecked: "\uBA85\uB839\uC740 \uB3CC\uB838\uC9C0\uB9CC \uC548 \uBD24\uB2E4\uACE0 \uC801\uC740 \uAC83\uC774 \uC788\uC74C",
    humanCheck: "\uC0AC\uB78C\uC774 \uBCFC \uAC83",
    unrecorded: (n) => `\uC5B4\uB290 \uC77C\uC9C0\uC5D0\uB3C4 \uC5C6\uB294 \uBCC0\uACBD ${n}\uAC1C`,
    more: (n) => `\uC678 ${n}\uAC1C`,
    footer: "\uC774 \uC800\uC7A5\uC18C\uC758 .oculpm/ \uAE30\uB85D\uC73C\uB85C Ocul \uC774 \uB9CC\uB4E4\uC5C8\uC2B5\uB2C8\uB2E4 \u2014 LLM \uC5C6\uC774",
    when
  }
};
var MAX_TRAILERS = 200;
function journalTrailerPath(value) {
  let v = value.trim().replace(/^`+|`+$/g, "");
  if (v.startsWith("journal/")) v = `.oculpm/${v}`;
  if (!v.startsWith(JOURNAL) || !v.endsWith(".md") || v.includes("\\")) return null;
  if (v.split("/").some((seg) => seg === "" || seg === "." || seg === "..")) return null;
  return v;
}
function parseTrailerLog(raw) {
  return raw.split(/[\0\n]/).map((s) => s.trim()).filter((s) => s !== "");
}
function receiptJournalPaths(changed, trailers) {
  const out = new Set(changed.filter((f) => f.startsWith(JOURNAL) && f.endsWith(".md")));
  for (const t of trailers.slice(0, MAX_TRAILERS)) {
    const p = journalTrailerPath(t);
    if (p) out.add(p);
  }
  return [...out].sort();
}
function build(b, lang) {
  const journals = receiptJournalPaths(b.changed, b.trailers ?? []).flatMap((f) => {
    const raw = b.read(f);
    if (raw === null) return [];
    const j = parseJournal(f.slice(JOURNAL.length), raw);
    return [{ ...j, title: inert(j.title) || inert(j.path), proof: j.proof === null ? null : inert(j.proof), unverified: j.unverified.map(inert) }];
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
  const weakened = weakenedOf(b.patch);
  const markdown = receiptMarkdown(
    { branch: b.branch, baseLabel: b.baseLabel, commits: b.commits, files: work.length, journals, unrecorded, plans, weakened },
    { ...TEXT[lang], weakened: WEAKENED_TEXT[lang] }
  );
  return {
    markdown: `${MARKER}
${markdown}`,
    journals: journals.length,
    proven: journals.filter((j) => j.evidence >= COMMAND).length,
    unrecorded,
    failing,
    weakened: weakened.length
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
  let patch;
  try {
    patch = git(root, ["diff", "-U0", "--no-color", "--no-ext-diff", "--no-textconv", "-M", "--src-prefix=a/", "--dst-prefix=b/", "--relative", from, "HEAD", "--", "."]);
  } catch {
    patch = void 0;
  }
  const planner = (0, import_node_path.join)(root, ".oculpm", "planner");
  let trailers = [];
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
    planFiles: (0, import_node_fs.existsSync)(planner) ? (0, import_node_fs.readdirSync)(planner) : [],
    patch,
    trailers,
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
weakened=${r.weakened ?? 0}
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
  (code3) => process.exit(code3),
  (e) => {
    notice("error", e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
);
