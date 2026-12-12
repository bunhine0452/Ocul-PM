import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { oculpmApi } from "@/api/oculpm";
import { toAppError } from "@/api/invoke";
import { Disclosure } from "@/components/Disclosure";
import { AppDialog, DialogKey } from "@/components/ui/AppDialog";
import { X, CheckMark } from "@/components/Icons";
import type {
  Difficulty,
  EntryStatus,
  EntryType,
  FileChangeEvent,
  FileTouched,
  JournalEntry,
  ManualEntryDraft,
} from "@/lib/bindings";
import { useT } from "@/i18n";
import { tError } from "@/i18n/errors";
import { blocked } from "@/lib/blocked";
import { isModChord, kbd } from "@/lib/kbd";

// PR-R1 (A4) — 수동 일지 작성 모달 (ui_v2 토큰 셸).
//
// 직전 라운드(PR-UI 3 §0.9)에서 "ManualEntryModal 이 레거시 shadcn 이라 ui_v2 에
// 못 끼움" 으로 보류했던 ⌘N 을 PR-UI 6 의 .set-modal 패턴으로 신규 구현. 로직은
// legacy ManualEntryModal 과 동일(백엔드 oculpm_create_manual_entry 가 권위 —
// slug 검증/session 해석/파일 네이밍 담당). 프론트 slug 검사는 인라인 에러용.
//
// 11-15: 처음 보이는 칸은 셋(종류 · 제목 · 본문)이다 — 칸 여덟이 한꺼번에 서 있으면 직접 쓰는 일지가
// 서류가 됐다. 파일 이름 · 난이도 · 상태 · 태그 · 변경 파일은 「자세히」 안에 둔다(기본값이 이미 맞다).
// ⌘↩ 로 쓴다. 오류는 내부 명령 이름이 아니라 사람의 문장으로 말한다.

const ENTRY_TYPES: EntryType[] = ["bug", "feature", "error", "refactor", "chore"];
const ENTRY_STATUSES: EntryStatus[] = ["planned", "in_progress", "done", "abandoned"];
const DIFFICULTIES: Difficulty[] = ["verylow", "low", "medium", "high", "superhigh"];

// Mirrors backend validate_slug (oculpm/manager.rs). Reject early.
const SLUG_RE = /^[a-z0-9-]{1,60}$/;

/**
 * 제목에서 파일 이름을 짓는다 (화면 검사 11-03) — 예전엔 「slug * kebab-case · ASCII」 칸을 사람이 꼭 채워야
 * 했다. 제목의 영문 · 숫자 낱말을 잇고, 한글뿐이라 남는 게 없으면 `note`. 사람이 칸을 고치면 그 뒤로는 손대지 않는다.
 */
export function slugFromTitle(title: string): string {
  const words = title.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const slug = words.join("-").slice(0, 60).replace(/-+$/, "");
  return slug || "note";
}

/**
 * 태그 칸의 글을 태그로 가른다 — 쉼표로 나누고 앞의 `#` 과 빈 조각은 뗀다. 붙여 넣은 「a, #b」 가 쉼표를 품은 태그
 * 하나가 되지 않게(쉼표는 이 칸에서 태그를 맺는 키다).
 */
export function tagsFromInput(input: string): string[] {
  return input
    .split(/[,，]/)
    .map((s) => s.trim().replace(/^#/, "").trim())
    .filter((s) => s.length > 0);
}

interface ManualEntryModalV2Props {
  projectId: number;
  /** YYYYMMDD — file-change autofill source + sentinel hint. */
  workday: string;
  /**
   * 미리 골라 둘 변경 파일 (4.0 변경 화면의 「직접 기록」) — 기록 없는 변경을 그 파일로 채워 연다.
   * 오늘의 파일 변경 후보에 없어도 후보 칸에 올라온다.
   */
  seedFiles?: string[];
  /** Called after a successful create with the hydrated entry. */
  onCreated: (entry: JournalEntry) => void;
  onClose: () => void;
}

export function ManualEntryModalV2({
  projectId,
  workday,
  seedFiles,
  onCreated,
  onClose,
}: ManualEntryModalV2Props) {
  const { t } = useT();
  const titleId = useId();
  const [type, setType] = useState<EntryType>("feature");
  const [slugDraft, setSlugDraft] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | null>("medium");
  // 직접 쓰는 일지는 대개 이미 끝낸 일이다 — 기본은 「끝남」.
  const [status, setStatus] = useState<EntryStatus>("done");
  const [tagsInput, setTagsInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [bodyMarkdown, setBodyMarkdown] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slugError, setSlugError] = useState<string | null>(null);
  // 변경 파일을 미리 골라 연 모달(변경 화면의 「직접 기록」)은 「자세히」 가 열린 채 선다 — 고른 파일이 보여야 한다.
  const [moreOpen, setMoreOpen] = useState(() => (seedFiles?.length ?? 0) > 0);
  // 파일 이름 — 고치기 전에는 제목을 따라간다.
  const slug = slugDraft ?? slugFromTitle(title);

  const [fileCandidates, setFileCandidates] = useState<string[]>(() => seedFiles ?? []);
  const [filesTouched, setFilesTouched] = useState<Set<string>>(() => new Set(seedFiles ?? []));
  const typeRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Pre-fill candidates from today's tracked file changes (non-fatal).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const changes = await oculpmApi.getFileChanges(projectId, workday);
        if (cancelled) return;
        // 씨앗 파일이 먼저다 — 오늘의 변경 후보에 없어도 고른 채로 남는다.
        setFileCandidates([...new Set([...(seedFiles ?? []), ...uniquePaths(changes).slice(0, 30)])]);
      } catch {
        // no candidates — fine.
      }
    })();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 씨앗은 열릴 때의 초기값이다
  }, [projectId, workday]);

  useEffect(() => {
    if (slug === "") {
      setSlugError(null);
    } else if (!SLUG_RE.test(slug)) {
      setSlugError(t("manual.slugError"));
      // 고칠 칸이 「자세히」 안에 있다 — 숨긴 채 막지 않는다.
      setMoreOpen(true);
    } else {
      setSlugError(null);
    }
  }, [slug, t]);

  // v2 U13 — Esc/포커스 트랩/트리거 복원은 공용 모달 훅으로 (기존: Esc 만
  // 있고 Tab 이 모달 뒤로 샜음). 제출 중 Esc 는 닫지 않는다.
  const titleRef = useRef<HTMLInputElement>(null);
  // 제출 중에는 Esc·백드롭으로 닫지 않는다 — 쓰던 글이 날아간다.
  const dismiss = () => {
    if (!submitting) onClose();
  };

  const canSubmit =
    !submitting && title.trim().length > 0 && slug.trim().length > 0 && slugError == null;

  const toggleFile = (path: string) =>
    setFilesTouched((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  // 칸에 남은 글까지 더한 태그 — 쓰기(⌘↩ · 단추)가 이것을 보낸다. 예전엔 Enter 로 맺은 태그만 보내, 태그를 치고
  // 곧바로 쓰면 그 태그가 말없이 빠졌다.
  const withTyped = (prev: string[]) => {
    const next = [...prev];
    for (const v of tagsFromInput(tagsInput)) if (!next.includes(v)) next.push(v);
    return next;
  };

  const commitTag = () => {
    if (tagsFromInput(tagsInput).length === 0) return;
    setTags(withTyped);
    setTagsInput("");
  };

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const draft: ManualEntryDraft = {
      type,
      slug: slug.trim(),
      title: title.trim(),
      difficulty,
      body_markdown: bodyMarkdown,
      session_id: null,
      files_touched: Array.from(filesTouched).map<FileTouched>((path) => ({
        path,
        op: "update",
        bytes_added: null,
        bytes_removed: null,
        rename_from: null,
      })),
      status,
      tags: withTyped(tags),
      // PR-CI1 — null = 기존 의미 유지 (agent: manual, 사용자 검증 완료).
      agent: null,
      verified_by_user: null,
    };
    try {
      const entry = await oculpmApi.createManualEntry(projectId, draft);
      onCreated(entry);
      onClose();
    } catch (e) {
      setError(t("journal.manualFailed", { error: tError(toAppError(e)) }));
      setSubmitting(false);
    }
  };

  // 종류는 radiogroup — 화살표가 칸을 옮기며 고른다. 고른 칸만 Tab 이 멈춘다.
  const onTypeKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (dir === 0) return;
    e.preventDefault();
    const i = (ENTRY_TYPES.indexOf(type) + dir + ENTRY_TYPES.length) % ENTRY_TYPES.length;
    setType(ENTRY_TYPES[i]);
    typeRefs.current[i]?.focus();
  };

  return (
    <AppDialog
      open
      onClose={dismiss}
      label={t("manual.title")}
      width={560}
      initialFocusRef={titleRef}
      onKeyDown={(e) => {
        // ⌘↩ — 판 어디에 있든 쓴다(본문 칸의 Enter 는 줄바꿈이다). 발의 단추 위에서도 들어야 「쓰기 ⌘↩」 표기가 참이다.
        if (e.key === "Enter" && isModChord(e) && !e.nativeEvent.isComposing) {
          e.preventDefault();
          void submit();
        }
      }}
    >
      <div className="set-modal-body wide">
        <div className="set-modal-title">{t("manual.title")}</div>
        <div className="set-modal-desc">{t("manual.desc")}</div>

        <form
          className="entry-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {/* type */}
          <div className="entry-field">
            <span className="entry-label" id={`${titleId}-type`}>
              {t("manual.trigger")}
            </span>
            <div className="entry-chips" role="radiogroup" aria-labelledby={`${titleId}-type`} onKeyDown={onTypeKey}>
              {ENTRY_TYPES.map((k, i) => (
                <button
                  key={k}
                  ref={(el) => {
                    typeRefs.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={type === k}
                  tabIndex={type === k ? 0 : -1}
                  className={"scope-chip" + (type === k ? " on" : "")}
                  onClick={() => setType(k)}
                >
                  {t(`trigger.${k}`)}
                </button>
              ))}
            </div>
          </div>

          {/* title */}
          <div className="entry-field">
            <label className="entry-label" htmlFor={`${titleId}-title`}>
              {t("manual.titleField")}<span className="req">*</span>
            </label>
            <input
              id={`${titleId}-title`}
              ref={titleRef}
              className="set-modal-input entry-input-text"
              value={title}
              maxLength={140}
              placeholder={t("manual.titlePlaceholder")}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          {/* body */}
          <div className="entry-field">
            <label className="entry-label" htmlFor={`${titleId}-body`}>
              {t("manual.body")}<span className="entry-hint">{t("manual.bodyHint")}</span>
            </label>
            <textarea
              id={`${titleId}-body`}
              className="entry-textarea"
              value={bodyMarkdown}
              placeholder={t("manual.bodyPlaceholder")}
              onChange={(e) => setBodyMarkdown(e.target.value)}
            />
          </div>

          <Disclosure label={t("journal.manualMore")} open={moreOpen} onToggle={setMoreOpen}>
            <div className="entry-form">
              {/* slug */}
              <div className="entry-field">
                <label className="entry-label" htmlFor={`${titleId}-slug`}>
                  {t("manual.slugField")}
                  <span className="entry-hint">{t("manual.slugHint")}</span>
                </label>
                <input
                  id={`${titleId}-slug`}
                  className="set-modal-input"
                  value={slug}
                  maxLength={60}
                  aria-invalid={slugError != null}
                  placeholder="note"
                  onChange={(e) => setSlugDraft(e.target.value)}
                />
                {slugError ? <div className="entry-err">{slugError}</div> : null}
              </div>

              {/* difficulty + status */}
              <div className="entry-row2">
                <div className="entry-field">
                  <label className="entry-label" htmlFor={`${titleId}-diff`}>
                    {t("manual.difficulty")}
                  </label>
                  <span className="select-wrap">
                    <select
                      id={`${titleId}-diff`}
                      className="set-modal-input"
                      value={difficulty ?? "_none"}
                      onChange={(e) =>
                        setDifficulty(e.target.value === "_none" ? null : (e.target.value as Difficulty))
                      }
                    >
                      <option value="_none">{t("manual.none")}</option>
                      {DIFFICULTIES.map((d) => (
                        <option key={d} value={d}>
                          {t(`manual.diff.${d}`)}
                        </option>
                      ))}
                    </select>
                  </span>
                </div>
                <div className="entry-field">
                  <label className="entry-label" htmlFor={`${titleId}-status`}>
                    {t("manual.status")}
                  </label>
                  <span className="select-wrap">
                    <select
                      id={`${titleId}-status`}
                      className="set-modal-input"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as EntryStatus)}
                    >
                      {ENTRY_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {t(`manual.st.${st}`)}
                        </option>
                      ))}
                    </select>
                  </span>
                </div>
              </div>

              {/* tags */}
              <div className="entry-field">
                <label className="entry-label" htmlFor={`${titleId}-tags`}>
                  {t("manual.tags")}<span className="entry-hint">{t("manual.tagsHint")}</span>
                </label>
                {tags.length > 0 ? (
                  <div className="entry-chips">
                    {tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className="entry-tag"
                        onClick={() => setTags((prev) => prev.filter((x) => x !== tag))}
                      >
                        #{tag} <X size={11} />
                      </button>
                    ))}
                  </div>
                ) : null}
                <input
                  id={`${titleId}-tags`}
                  className="set-modal-input entry-input-text"
                  value={tagsInput}
                  placeholder={t("manual.tagsPlaceholder")}
                  onChange={(e) => setTagsInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      commitTag();
                    }
                  }}
                />
              </div>

              {/* files_touched */}
              <div className="entry-field">
                <span className="entry-label">
                  {t("manual.files")}<span className="entry-hint">{t("manual.filesHint")}</span>
                </span>
                {fileCandidates.length === 0 ? (
                  <div className="entry-hint entry-hint-solo">{t("manual.noFiles")}</div>
                ) : (
                  <div className="entry-files">
                    {fileCandidates.map((path) => {
                      const checked = filesTouched.has(path);
                      return (
                        <button
                          key={path}
                          type="button"
                          aria-pressed={checked}
                          className={"scope-chip" + (checked ? " on" : "")}
                          style={{ fontFamily: "var(--mono)" }}
                          onClick={() => toggleFile(path)}
                        >
                          {checked ? <CheckMark size={11} strokeWidth={3} /> : null}
                          {path}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </Disclosure>

          {error ? <div className="entry-err">{error}</div> : null}
        </form>

        {/* 발은 대화상자 한 벌의 약속을 따른다(11-15 RC-10) — 취소 = 테 없는 단추 + Esc, 쓰기 = 채운 단추 + ⌘↩.
            키 표기는 그 키가 정말 그 단추를 누를 때만 붙인다(`DialogKey`). */}
        <div className="set-modal-actions">
          <button type="button" className="btn ghost sm" onClick={onClose} disabled={submitting}>
            {t("common.cancel")}
            <DialogKey>Esc</DialogKey>
          </button>
          <button
            type="button"
            className="btn sm primary"
            onClick={() => void submit()}
            {...blocked(
              !title.trim() ? t("manual.blockedNoTitle") : !slug.trim() ? t("manual.blockedNoSlug") : slugError,
            )}
            disabled={submitting}
          >
            {submitting ? t("manual.submitting") : t("manual.submit")}
            <DialogKey>{kbd("⌘↩")}</DialogKey>
          </button>
        </div>
      </div>
    </AppDialog>
  );
}

function uniquePaths(changes: FileChangeEvent[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of changes) {
    if (!seen.has(c.path)) {
      seen.add(c.path);
      out.push(c.path);
    }
  }
  return out;
}
