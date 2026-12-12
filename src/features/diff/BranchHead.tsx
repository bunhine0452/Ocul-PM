import type { ReactNode } from "react";

import { useT } from "@/i18n";
import { toast } from "@/lib/toast";

// 변경 화면 머리의 한 줄 (12-12 #branch-head) — 무엇을 무엇과 견주는가: `main · 3ecb664 · 커밋 전 9`.
//
// 화면 어디에도 브랜치가 없었다 — 윗줄이 `branch={null}` 을 넘겼고 백엔드의 `head_branch` 는 쓰는 곳이 없었다.
// 브랜치 이름과 해시는 기계 글씨(영수증 규칙 2), 「커밋 전 9」 처럼 견주는 기준은 사람 말이다. 해시는 7자이고
// 누르면 온 해시를 복사한다(git 명령에 바로 붙는다). 모르는 칸은 비운다 — 묻는 중에 「커밋 없음」 이라 하지 않는다.
// 12-13 시안 2판: 줄 전체가 기계 글씨 한 줄이고, 오른쪽 끝에 무엇과 무엇을 견주는지(`HEAD ↔ 작업 트리`)를 git 말로 적는다.

/** 견주는 기준 — 커밋 전 변경 n개 · 최근 커밋(앞 커밋과) · 작업 트리 깨끗함. */
export type HeadBase = { kind: "working"; n: number } | { kind: "last_commit" } | { kind: "clean" };

interface BranchHeadProps {
  /** 브랜치 이름 · `null` 은 HEAD 분리 · `undefined` 는 모름(저장소 아님 · 아직 묻는 중). */
  branch: string | null | undefined;
  /** HEAD 커밋. `null` 이면 첫 커밋 전, `undefined` 면 아직 모른다. */
  head: { sha: string; short_sha: string } | null | undefined;
  base: HeadBase;
}

export function BranchHead({ branch, head, base }: BranchHeadProps) {
  const { t } = useT();
  const copy = (sha: string, short: string) => {
    if (!navigator.clipboard) {
      toast.warning(t("diff.head.copyFailed"));
      return;
    }
    void navigator.clipboard.writeText(sha).then(
      () => toast.info(t("diff.head.copied", { sha: short })),
      () => toast.warning(t("diff.head.copyFailed")),
    );
  };

  const parts: Array<{ key: string; node: ReactNode }> = [];
  if (branch === null) parts.push({ key: "b", node: <span className="chg-head-word">{t("diff.head.detached")}</span> });
  else if (branch !== undefined)
    parts.push({
      key: "b",
      node: (
        <span className="mono chg-head-branch" title={branch}>
          {branch}
        </span>
      ),
    });
  if (head === null) parts.push({ key: "h", node: <span className="chg-head-word">{t("diff.head.noCommit")}</span> });
  else if (head)
    parts.push({
      key: "h",
      node: (
        <button
          type="button"
          className="chg-head-sha mono"
          title={t("diff.head.copyTitle")}
          onClick={() => copy(head.sha, head.short_sha)}
        >
          {head.short_sha.slice(0, 7)}
        </button>
      ),
    });
  parts.push({
    key: "base",
    node: (
      <span className="chg-head-base">
        {base.kind === "working"
          ? t("diff.head.working", { n: base.n })
          : base.kind === "last_commit"
            ? t("diff.head.lastCommit")
            : t("diff.head.clean")}
      </span>
    ),
  });

  return (
    <div className="chg-head-row">
      <p className="chg-head" aria-label={t("diff.head.aria")}>
        {parts.map((p, i) => (
          <span key={p.key} className="chg-head-part">
            {i > 0 ? (
              <span className="chg-head-sep" aria-hidden="true">
                {" · "}
              </span>
            ) : null}
            {p.node}
          </span>
        ))}
      </p>
      {/* 첫 커밋 전에는 견줄 HEAD 가 없다 — 그때는 말하지 않는다. */}
      {head !== null ? (
        <span className="chg-head-cmp">
          {base.kind === "last_commit" ? t("diff.head.compareCommit") : t("diff.head.compareWorking")}
        </span>
      ) : null}
    </div>
  );
}
