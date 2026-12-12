// 변경 diff 화면의 커맨드 래퍼 (2026-10-01 `{#api-facades}`).
//
// 파일 한 장의 diff·이진 미리보기, 그리고 목록을 일지·플랜으로 묶는 보강 조회
// (영향 범위 조회는 4.0 에서 코드 색인과 함께 걷었다). `call` 을 지나므로 호출부는 `catch` 하나면 되고 오류는
// `tError(toAppError(e))` 로 한 모양이 된다.
import {
  commands,
  type BinaryPreview,
  type ChangeGroup,
  type DiffResult,
} from "@/lib/bindings";
import { call } from "./invoke";

/** `null` = 작업 트리 기준(스냅숏·HEAD), `"last_commit"` = 직전 커밋 기준. */
export type DiffBaselineArg = "last_commit" | null;

export const diffApi = {
  /**
   * 한 파일의 diff. `maxBytes` 를 넘는 본문은 줄 끝에서 잘리고 `truncated` 가 숫자로 말한다. `context` 는 바뀐 줄
   * 둘레의 안 바뀐 줄 수 — `null` 이면 평소 3, 「맥락 펼치기」 는 파일 전체만큼(백엔드가 100000 에서 자른다).
   */
  compute: (
    projectId: number,
    path: string,
    maxBytes: number,
    baseline: DiffBaselineArg,
    ignoreWhitespace = false,
    context: number | null = null,
  ): Promise<DiffResult> =>
    call("compute_diff", commands.computeDiff(projectId, path, maxBytes, baseline, ignoreWhitespace, context)),

  /** 바뀐 파일 가운데 맨 위에 생성 표지 주석(`@generated` · `This file was generated` · `… DO NOT EDIT`)이 든 것. */
  generatedFiles: (projectId: number, paths: string[]): Promise<string[]> =>
    call("diff_generated_files", commands.diffGeneratedFiles(projectId, paths)),

  /** 이미지 같은 이진 파일의 전후 미리보기. */
  binaryPreview: (projectId: number, path: string, baseline: DiffBaselineArg): Promise<BinaryPreview> =>
    call("diff_binary_preview", commands.diffBinaryPreview(projectId, path, baseline)),

  /** 변경 파일들을 그것을 기록한 일지·플랜으로 묶는다. */
  groupChanges: (projectId: number, paths: string[]): Promise<ChangeGroup[]> =>
    call("oculpm_group_changes", commands.oculpmGroupChanges(projectId, paths)),
};
