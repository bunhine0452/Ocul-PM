/**
 * 이 프로젝트 폴더가 git 저장소인가 — 가지 영수증처럼 git 이 있어야만 서는 단추가 묻는다
 * (tech-backlog `#love-receipt-nonrepo`). 저장소가 아닌 폴더의 오늘 화면에 「영수증 복사」 가 서 있었고, 누르면
 * 실패 토스트만 났다. 변경 화면은 같은 답(`git_status`)으로 「저장소가 아니에요」 를 이미 말한다.
 *
 * `null` 은 「아직 모름 · 못 읽음」 이다 — 그때는 감추지 않는다(모르는 것으로 단추를 걷지 않는다).
 */
import { useEffect, useState } from "react";

import { gitApi } from "@/api/git";

export function useIsGitRepo(projectId: number | null): boolean | null {
  const [known, setKnown] = useState<{ projectId: number; repo: boolean } | null>(null);
  useEffect(() => {
    if (projectId == null) return;
    let alive = true;
    void Promise.resolve()
      .then(() => gitApi.status(projectId))
      .then((s) => {
        if (alive) setKnown({ projectId, repo: s.is_git_repo });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [projectId]);
  // 다른 프로젝트의 답을 잠깐이라도 이 프로젝트의 것으로 읽지 않는다.
  return known && known.projectId === projectId ? known.repo : null;
}
