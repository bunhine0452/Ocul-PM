// 일지 한 건 — `.oculpm/journal/{날짜}/{폴더}/{시각}_{종류}_{slug}.md`.

import { evidenceGap, evidenceLevel, proofLine, unverifiedLines, verificationSection, type Evidence, type Gap } from "./evidence";
import { filesTouched, scalar, splitFrontmatter } from "./frontmatter";

export interface Journal {
  /** 일지 루트 기준 (`20261102/Bugs/2023_bug_x.md`) — 계획 로그의 일지 칸과 대조하는 열쇠. */
  path: string;
  title: string;
  type: string;
  createdAt: string;
  files: string[];
  evidence: Evidence;
  /** 등급 1 의 이유 — 「명령 없음」 과 「안 봤다고 적음」 을 가른다 (`evidence::Gap`). */
  gap: Gap;
  proof: string | null;
  /** 검증 칸의 `미확인:` 줄 값 — 사람이 볼 것 (템플릿 v22, `evidence::unverified_lines`). */
  unverified: string[];
}

/**
 * 일지 루트 기준 경로가 일지인가 — 앱의 `cache::walk_journal` 과 같은 규칙. `_template.md` 같은 `_` 로
 * 시작하는 것, `_attachments/` 아래, `.` 으로 시작하는 폴더 · 파일은 일지가 아니다. 확장만 이것들을 세면
 * 틀의 `files_touched` 가 「기록된 파일」 이 되고 틀이 「최근 일지」 에 선다.
 */
export function isJournalPath(rel: string): boolean {
  if (!rel.endsWith(".md")) return false;
  if (rel.startsWith("_") || rel.includes("/_attachments/")) return false;
  return !rel.split("/").some((seg) => seg.startsWith("."));
}

/** 본문 첫 줄의 제목 — `[x] 제목` · `# 제목` · 맨 첫 줄 (`oculpm::markdown::extract_title`). */
export function journalTitle(body: string): string {
  const line = body.split("\n").find((l) => l.trim() !== "");
  if (line === undefined) return "";
  const s = line.trimStart();
  const box = s.match(/^\[( |x|X)\] /);
  if (box) return cleanTitle(s.slice(box[0].length).trimStart());
  const heading = s.match(/^#{1,6}(?:\s+|$)/);
  if (heading) return cleanTitle(s.slice(heading[0].length));
  return cleanTitle(s);
}

/**
 * 제어 문자를 걷고(탭은 빈칸으로) 끝 공백을 자른다 — 앱의 `markdown::clean_title` 과 같은 규칙. 동료가
 * 커밋한 제목의 `ESC[201~` 같은 바이트를 앱은 목록 · PR 영수증에서 걷는데 확장만 남기면 같은 일지가
 * 다른 영수증이 된다(사례표 `receipt_cases.json` 의 title 이 둘을 함께 문다).
 */
function cleanTitle(raw: string): string {
  return raw.replace(/\t/g, " ").replace(/\p{Cc}/gu, "").trimEnd();
}

export function parseJournal(path: string, raw: string): Journal {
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
    unverified: section === null ? [] : unverifiedLines(section),
  };
}
