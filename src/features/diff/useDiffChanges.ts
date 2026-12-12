/**
 * 변경 diff 화면의 **목록** 한 벌 — 무엇이 바뀌었는가, 무엇과 비교하는가,
 * 그 변경들이 어느 일지·계획에 묶이고 무엇에 영향을 주는가.
 *
 * `DiffScreenV2` 에서 그대로 들어냈다 (분할 라운드, 플랜 `v3-release`
 * {#planner-diff-split}). 화면 파일이 한계(800줄)에 붙어 새 빈 상태 JSX 를 한
 * 줄로 눌러 담아야 했는데, 그 부피의 대부분은 **그리는 코드가 아니라 물어보는
 * 코드**였다. 규약은 `features/sessions/useSessionBoard.ts` 와 같다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { oculpmApi } from "@/api/oculpm";
import { useT } from "@/i18n";
import { tError } from "@/i18n/errors";
import type { ChangeGroup } from "@/lib/bindings";
import { toAppError } from "@/api/invoke";
import { diffApi } from "@/api/diff";
import { gitApi } from "@/api/git";
import { useRecentChanges, type RecentChange } from "@/lib/recentChangesStore";
import { toast } from "@/lib/toast";
import { autoBaseline, mergeChanges, toBaselineChanges, type DiffBaseline } from "./changeList";

export interface LastCommit {
  sha: string;
  short_sha: string;
  subject: string;
  changes: { path: string; op: string }[];
}

export interface DiffChanges {
  /** 지금 고른 기준선의 변경 목록. */
  changes: RecentChange[];
  workingChanges: RecentChange[];
  lastCommitChanges: RecentChange[];
  baseline: DiffBaseline;
  /** 사용자가 기준선을 고정한다 (자동 선택을 이긴다). */
  pinBaseline: (baseline: DiffBaseline) => void;
  lastCommit: LastCommit | null;
  /** 직전 커밋을 한 번이라도 물었다 — 그 전의 `lastCommit: null` 을 「커밋 없음」 이라 말하지 않는다. */
  lastCommitSettled: boolean;
  /** 작업트리를 보는 중인데 돌아갈 커밋이 있다 — 빈 상태의 탈출구. */
  hasLastCommit: boolean;
  /**
   * 지금 브랜치 (12-12 #branch-head) — `null` 이면 HEAD 가 떨어져 있다(분리). 아직 모르거나 저장소가 아니면
   * `undefined` 다. 백엔드의 `git_status.head_branch` 를 쓰는 첫 자리다(윗줄이 `branch={null}` 을 넘기던 자리).
   */
  branch: string | null | undefined;
  /**
   * 저장소인가 — 빈 목록이 「변경 없음」 인지 「볼 수 없음」(저장소 아님 · git 없음)인지 가른다 (11-23). 모르면
   * `null` 이고 화면은 예전처럼 말한다(못 물었다고 「저장소 아님」 이라 단언하지 않는다).
   */
  repo: RepoState | null;

  /** 첫 답이 오기 전 — 이 동안 "변경 없음" 이라고 단언하면 안 된다. */
  listLoading: boolean;
  listError: string | null;
  retryList: () => void;

  groups: ChangeGroup[] | null;
  /** 곁들이(일지 묶음)의 실패 — 목록 자체는 멀쩡하므로 가리지 않는다. */
  enrichError: string | null;
  retryEnrich: () => void;
  /** 맨 위에 생성 표지가 든 파일 — 못 물으면 빈 집합(잠금 파일은 이름으로 따로 안다). */
  marked: ReadonlySet<string>;
  /** 지금 경로 집합의 표지를 다 물었다 — 처음 고르기가 생성 파일을 피하려면 이것을 기다린다. */
  markedReady: boolean;

  toggleVerified: (relativePath: string, next: boolean) => Promise<void>;
}

export type RepoState = "ok" | "none" | "git_missing";

export function useDiffChanges(projectId: number): DiffChanges {
  const { t } = useT();
  // v2 U3 — watcher 버퍼는 전용 스토어 구독. 이 화면만 파일 이벤트에 리렌더한다.
  const recentChanges = useRecentChanges(projectId);

  // Bug 1 fix — persistent change source. The live `recentChanges` watcher
  // buffer is wiped on project switch and never populated while the app was
  // closed, so it loses any change not observed live in the current session.
  // `git status` gives us the full uncommitted set regardless of uptime /
  // active project; we seed the file list from it and merge live edits on top.
  const [gitChanges, setGitChanges] = useState<RecentChange[]>([]);
  // 목록 조회의 첫 프레임 게이트 + 실패 (2026-09-04). 없던 동안 `git status`·직전
  // 커밋 조회가 실패해도, 답이 오기 **전**에도 화면은 "이 브랜치엔 아직 변경이
  // 없어요" 라고 단언했다 — 정상 상태와 글자 하나 다르지 않게. 이 화면은 제품
  // 약속 「믿지 말고 보라」의 본체라 거짓 빈 화면이 특히 비싸다.
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [listNonce, setListNonce] = useState(0);
  // The 변경 diff screen is uncommitted-only by nature: once work is committed
  // `git status` goes clean and the screen would read "변경 없음" even though the
  // change is real (the journal still shows it via its sidecar). So we also fetch
  // the most recent commit and fall back to it when the working tree is clean.
  const [lastCommit, setLastCommit] = useState<LastCommit | null>(null);
  const [lastCommitSettled, setLastCommitSettled] = useState(false);
  // Auto-pick the baseline; the user can pin a choice.
  const [baselinePinned, setBaselinePinned] = useState<DiffBaseline | null>(null);
  const [repo, setRepo] = useState<RepoState | null>(null);
  const [branch, setBranch] = useState<string | null | undefined>(undefined);

  // 프로젝트 전환 시 화면-로컬 상태 리셋. 사이드바 인라인 전환은 이 화면을
  // 리마운트하지 않으므로, 이전 프로젝트의 baseline pin·직전 커밋 정보가 새
  // 프로젝트 위에 그대로 남는 누수를 막는다.
  useEffect(() => {
    setBaselinePinned(null);
    setGitChanges([]);
    setLastCommit(null);
    setLastCommitSettled(false);
    setRepo(null);
    setBranch(undefined);
  }, [projectId]);

  const watcherPathKey = recentChanges.map((c) => c.path).join("\n");
  useEffect(() => {
    let cancelled = false;
    setListLoading(true);
    gitApi
      .uncommittedChanges(projectId)
      .then((data) => {
        if (cancelled) return;
        setGitChanges(toBaselineChanges(data));
        setListError(null);
      })
      .catch((e) => {
        if (cancelled) return;
        setGitChanges([]);
        setListError(tError(toAppError(e)));
      })
      .finally(() => !cancelled && setListLoading(false));
    return () => {
      cancelled = true;
    };
    // Re-seed on project switch and whenever the watcher reports a new edit (a
    // commit / stage / new file changes `git status`); non-git projects yield
    // an empty list and the watcher buffer carries the screen on its own.
  }, [projectId, watcherPathKey, listNonce]);

  useEffect(() => {
    let cancelled = false;
    gitApi
      .lastCommitChanges(projectId)
      .then((data) => {
        if (!cancelled) setLastCommit(data);
      })
      .catch((e) => {
        if (cancelled) return;
        setLastCommit(null);
        // git status 가 이미 말한 실패를 덮지 않는다 — 먼저 온 사유가 더 가깝다.
        setListError((prev) => prev ?? tError(toAppError(e)));
      })
      .finally(() => !cancelled && setLastCommitSettled(true));
    return () => {
      cancelled = true;
    };
  }, [projectId, watcherPathKey, listNonce]);

  // 저장소 · 브랜치 — 워처가 새 경로를 알릴 때도 다시 묻는다(브랜치를 바꾸면 작업 파일도 바뀐다). 다시 묻는 동안은
  // 앞 답을 둔다: 비우면 머리줄의 브랜치가 깜빡인다. 프로젝트가 바뀔 때만 위에서 비운다.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => gitApi.status(projectId))
      .then((s) => {
        if (cancelled) return;
        setRepo(s.is_git_repo ? "ok" : s.git_missing ? "git_missing" : "none");
        setBranch(s.is_git_repo ? s.head_branch : undefined);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [projectId, watcherPathKey, listNonce]);

  // Working-tree changes: persistent git baseline + live edits.
  const workingChanges = useMemo(
    () => mergeChanges(gitChanges, recentChanges),
    [gitChanges, recentChanges],
  );
  const lastCommitChanges = useMemo<RecentChange[]>(
    () => toBaselineChanges(lastCommit?.changes ?? []),
    [lastCommit],
  );

  const baseline =
    baselinePinned ?? autoBaseline(workingChanges.length, lastCommitChanges.length);
  const changes = baseline === "last_commit" ? lastCommitChanges : workingChanges;
  const hasLastCommit = baseline === "working" && lastCommitChanges.length > 0;

  // Dogfooding #3 — group the changed files by the journal entry (and linked
  // plan items) that recorded them. `null` until loaded / on error → the file
  // list falls back to the flat view.
  const [groups, setGroups] = useState<ChangeGroup[] | null>(null);
  // 곁들이(일지 묶음) 조회의 실패 (2026-09-04). 실패하면 `null` 로 접혀
  // 목록이 평면으로 **조용히** 되돌아갔다 — "어느 일지에도 안 묶인 변경"과
  // 구별되지 않는다. 목록 자체는 멀쩡하므로 가리지 않고 카드로만 알린다.
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const [enrichNonce, setEnrichNonce] = useState(0);
  const retryList = useCallback(() => setListNonce((n) => n + 1), []);
  const retryEnrich = useCallback(() => setEnrichNonce((n) => n + 1), []);

  const pathKey = changes.map((c) => c.path).join("\n");
  // 최신 목록을 효과 안에서 읽기 위한 창 — 효과는 경로 **집합**(pathKey)이
  // 바뀔 때만 다시 돌고, 워처가 밀어 넣는 매 이벤트마다 다시 묻지 않는다.
  const changesRef = useRef(changes);
  changesRef.current = changes;

  useEffect(() => {
    if (changesRef.current.length === 0) {
      setGroups(null);
      return;
    }
    let cancelled = false;
    setEnrichError(null);
    const paths = changesRef.current.map((c) => c.path);
    diffApi
      .groupChanges(projectId, paths)
      .then((data) => {
        if (!cancelled) setGroups(data);
      })
      .catch((e) => {
        if (cancelled) return;
        setGroups(null);
        setEnrichError(tError(toAppError(e)));
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, pathKey, enrichNonce]);

  // 생성 표지 — 접기만 바꾸는 곁들이라 실패해도 말하지 않는다(잠금 파일은 이름으로 접힌다). 경로 집합이 바뀔
  // 때만 묻는다: 일지 이벤트(묶음 다시 받기)마다 바뀐 파일 전부의 앞 2KB 를 다시 읽던 것. 다시 묻는 동안은
  // 직전 답을 둔다(생성된 파일 줄이 깜빡이지 않게).
  const [marked, setMarked] = useState<{ key: string; set: ReadonlySet<string> } | null>(null);
  useEffect(() => {
    const paths = changesRef.current.map((c) => c.path);
    if (paths.length === 0) {
      setMarked(null);
      return;
    }
    let cancelled = false;
    const done = (set: ReadonlySet<string>) => !cancelled && setMarked({ key: pathKey, set });
    diffApi
      .generatedFiles(projectId, paths)
      .then((data) => done(new Set(Array.isArray(data) ? data : [])))
      .catch(() => done(new Set()));
    return () => {
      cancelled = true;
    };
  }, [projectId, pathKey]);

  // 그룹 머리글의 확인 토글 — 일지 상세와 같은 쓰기(프런트매터 → 캐시). 성공하면
  // 그룹 상태만 고쳐 다시 묶지 않는다 (검토 루프를 diff 안에서 닫는다, Phase 2).
  const toggleVerified = useCallback(
    async (relativePath: string, next: boolean) => {
      try {
        await oculpmApi.setJournalVerified(projectId, relativePath, next);
        // `true` 는 해시를 지금 본문으로 다시 묶으므로 「확인 뒤 변경됨」도 함께 진다.
        setGroups((prev) =>
          prev
            ? prev.map((g) =>
                g.entry_path === relativePath
                  ? { ...g, verified_by_user: next, verified_stale: false }
                  : g,
              )
            : prev,
        );
      } catch (e) {
        toast.destructive(
          t("entry.verifyFailed", { error: tError(toAppError(e)) }),
        );
      }
    },
    [projectId, t],
  );

  return {
    changes,
    workingChanges,
    lastCommitChanges,
    baseline,
    pinBaseline: setBaselinePinned,
    lastCommit,
    lastCommitSettled,
    hasLastCommit,
    branch,
    repo,
    listLoading,
    listError,
    retryList,
    groups,
    enrichError,
    retryEnrich,
    marked: marked?.set ?? NO_MARKS,
    markedReady: marked?.key === pathKey,
    toggleVerified,
  };
}

const NO_MARKS: ReadonlySet<string> = new Set();
