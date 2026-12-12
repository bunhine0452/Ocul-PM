/**
 * 딥링크가 **무엇을 바꾸는가** 를 계산하는 순수 함수
 * (Osaurus 라운드 Phase 6 `#deep-link`).
 *
 * 확인 시트의 규약은 "무엇을, 어디서, 무엇이 바뀌는지" 를 보여 주는 것이다.
 * 그 세 줄을 컴포넌트가 아니라 여기서 만든다 — 링크 종류가 늘어도 문구가
 * 빠지지 않는지를 렌더 없이 단언할 수 있어야 한다.
 */

import type { DeepLink } from "@/lib/bindings";
import type { I18nKey } from "@/i18n";
import { getPlatform, type Platform } from "@/lib/platform";

export interface DeepLinkPlan {
  /** 시트 제목 키. */
  titleKey: I18nKey;
  /** "어디서" — 출처를 그대로 보여 준다 (요약하지 않는다). */
  origin: string;
  /** "무엇이 바뀌는지" — 한 줄 설명 키. */
  effectKey: I18nKey;
  /** 승인 버튼 키. */
  actionKey: I18nKey;
}

/** 링크는 여는 것 하나뿐이다 — 디스크를 바꾸지 않는다 (설치 링크는 4.0 에서 걷었다). */
export function planFor(link: DeepLink): DeepLinkPlan {
  return {
    titleKey: "deeplink.open.title",
    origin: [link.project, link.journal ?? link.plan].filter(Boolean).join(" · "),
    effectKey: "deeplink.open.effect",
    actionKey: "deeplink.open.action",
  };
}

/**
 * Windows 경로를 비교 가능한 모양으로 — `\\?\` 접두를 떼고 구분자를 `/` 로, 끝의
 * 구분자를 뗀다(대소문자는 비교하는 쪽이 접는다).
 * 백엔드의 canonicalize 는 확장 길이 접두를 붙이고, 링크를 만드는 쪽은 드라이브
 * 글자를 소문자로(`c:\…`) 줄 수 있다 — 셋 다 같은 폴더다.
 */
function windowsForm(p: string): string {
  let body = p;
  if (/^\\\\\?\\UNC\\/i.test(body)) body = `\\\\${body.slice(8)}`;
  else if (body.startsWith("\\\\?\\") || body.startsWith("\\\\.\\")) body = body.slice(4);
  return body.replace(/\\/g, "/").replace(/\/+$/, "");
}

/** 두 경로가 같은 폴더인가. macOS·Linux 는 끝의 `/` 만 무시하고 대소문자를 가린다(D3). */
function sameFolder(a: string, b: string, platform: Platform): boolean {
  if (platform !== "windows") return a.replace(/\/+$/, "") === b.replace(/\/+$/, "");
  return windowsForm(a).toLowerCase() === windowsForm(b).toLowerCase();
}

/**
 * `open` 은 **이미 등록된** 프로젝트만 연다. 경로가 목록에 없으면 새
 * 프로젝트를 추가하지 않고 거절한다 — 링크 하나로 임의 폴더가 추적 대상이
 * 되는 길을 막는다.
 *
 * Windows 는 구분자(`\`·`/`)·대소문자·`\\?\` 접두가 달라도 같은 폴더로 본다
 * ({#ui-winpath-followups}) — 링크가 실어 오는 경로와 등록 때 저장된 경로의 모양이 다를 수 있다.
 */
export function resolveRegisteredProject(
  projects: Array<{ id: number; root_path: string }>,
  wanted: string,
  platform: Platform = getPlatform(),
): number | null {
  return projects.find((p) => sameFolder(p.root_path, wanted, platform))?.id ?? null;
}

/**
 * 계획 대상은 `WindowNavigate.entry_path` 에 `plan:<id>` 로 싣는다 (2026-11-03, VS Code 확장의 「Ocul 에서
 * 열기」). 새 칸을 창 → 셸 네 겹에 끌고 다니지 않고, 일지 경로가 이미 지나는 길을 함께 쓴다.
 */
export const PLAN_TARGET = "plan:";

/** `entry_path` 가 계획 대상이면 그 id, 아니면 `null`(일지 경로). */
export function planTargetOf(entryPath: string | null | undefined): string | null {
  return entryPath?.startsWith(PLAN_TARGET) ? entryPath.slice(PLAN_TARGET.length) || null : null;
}

/**
 * `open` 의 목적지 — 일지 · 계획 대상이 있으면 그것, 없으면 `view`. 알려진 화면 이름이 아니면 today.
 */
export function openNavFor(
  link: { view: string | null; journal?: string | null; plan?: string | null },
  projectId: number,
  knownViews: readonly string[],
): { view: string; project_id: number; entry_path: string | null } {
  if (link.journal) return { view: "journal", project_id: projectId, entry_path: `journal/${link.journal}` };
  if (link.plan) return { view: "planner", project_id: projectId, entry_path: `${PLAN_TARGET}${link.plan}` };
  const view = link.view && knownViews.includes(link.view) ? link.view : "today";
  return { view, project_id: projectId, entry_path: null };
}

type OpenNav = ReturnType<typeof openNavFor>;

/**
 * 승인된 `open` 을 실행한다 — 목록은 **승인한 그 순간** 다시 읽는다 (2026-12-13). 창이 쥔 목록은 그 창이
 * 프로젝트를 잡을 때와 ⌘O 를 열 때만 새로 읽혀서, 그 뒤 다른 창에서 들인 폴더의 링크가 「등록되지 않은
 * 프로젝트」 로 거절됐다. 다시 읽기가 실패하면 쥐고 있던 목록으로 판단한다. 여는 쪽의 실패는 던진다 —
 * 부르는 쪽이 말한다(예전엔 오류 봉투를 버려 시트만 조용히 닫혔다).
 */
export async function acceptOpen(
  link: { project: string; view: string | null; journal?: string | null; plan?: string | null },
  deps: {
    list: () => Promise<Array<{ id: number; root_path: string }>>;
    fallback: Array<{ id: number; root_path: string }>;
    open: (nav: OpenNav) => Promise<unknown>;
    knownViews: readonly string[];
  },
): Promise<"opened" | "notRegistered"> {
  const projects = await deps.list().catch(() => deps.fallback);
  const id = resolveRegisteredProject(projects, link.project);
  if (id === null) return "notRegistered";
  await deps.open(openNavFor(link, id, deps.knownViews));
  return "opened";
}
