/** 건물 하나를 눌렀을 때의 카드 — 이 파일에 다녀간 작업과 커밋. */
import { useEffect, useRef, useState } from "react";

import { mapApi } from "@/api/map";
import { X } from "@/components/Icons";
import { useOpenInEditor } from "@/features/shell/useOpenInEditor";
import { useT } from "@/i18n";
import type { FileStory } from "@/lib/bindings";
import { formatBytes } from "@/lib/format";
import { whenLabel } from "@/lib/whenLabel";

export function FileCard({
  projectId,
  projectRoot,
  path,
  size,
  changed,
  onOpenEntry,
  onOpenDiff,
  onClose,
}: {
  projectId: number;
  projectRoot: string | null;
  path: string;
  /** 크기와 바뀐 횟수 — 지도에 없는 파일이면 `null`. */
  size: { bytes: number; changes: number } | null;
  /** 오늘 바뀐 파일인가 — 그때만 「바뀐 곳 보기」 가 선다. */
  changed: boolean;
  onOpenEntry: (relativePath: string) => void;
  onOpenDiff: (path: string) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const editor = useOpenInEditor(projectRoot);
  const card = useRef<HTMLElement>(null);
  const [story, setStory] = useState<FileStory | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    card.current?.focus({ preventScroll: true });
    let alive = true;
    setStory(null);
    setFailed(false);
    void Promise.resolve()
      .then(() => mapApi.file(projectId, path))
      .then((s) => alive && setStory(s))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [projectId, path]);

  const cut = path.lastIndexOf("/");
  const nothing = story != null && story.visits.length === 0 && story.commits.length === 0;
  return (
    <section
      ref={card}
      className="map-card"
      tabIndex={-1}
      aria-label={path}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
    >
      <header>
        <div>
          <h2 title={path}>{path.slice(cut + 1)}</h2>
          <p className="mono">{cut < 0 ? t("map.rootFolder") : path.slice(0, cut)}</p>
        </div>
        <button type="button" className="iconbtn" aria-label={t("common.close")} title={t("common.close")} onClick={onClose}>
          <X size={15} aria-hidden="true" />
        </button>
      </header>
      {size ? (
        <p className="map-card-sum">
          {size.changes > 0 ? t("map.file.changes", { n: size.changes }) : t("map.file.still")} · {formatBytes(size.bytes)}
        </p>
      ) : null}
      <div className="map-card-acts">
        {changed ? (
          <button type="button" className="btn sm" onClick={() => onOpenDiff(path)}>
            {t("map.file.diff")}
          </button>
        ) : null}
        <button type="button" className="btn ghost quiet sm" onClick={() => editor.open(path)}>
          {editor.label}
        </button>
      </div>
      {story && story.visits.length > 0 ? (
        <>
          <h3>{t("map.file.visits", { n: story.visits_total })}</h3>
          <ul>
            {story.visits.map((v) => (
              <li key={v.entry}>
                <button type="button" onClick={() => onOpenEntry(v.entry)}>
                  <span>{v.title}</span>
                  <time className="mono">{whenLabel(v.created_at)}</time>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {story && story.commits.length > 0 ? (
        <>
          <h3>{t("map.file.commits")}</h3>
          <ul>
            {story.commits.map((c) => (
              <li key={c.sha} className="map-card-commit">
                <span title={c.subject}>{c.subject}</span>
                <time className="mono">{whenLabel(c.at)}</time>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {nothing ? <p className="map-card-sum">{t("map.file.none")}</p> : null}
      {failed ? <p className="map-card-sum">{t("map.file.failed")}</p> : null}
    </section>
  );
}
