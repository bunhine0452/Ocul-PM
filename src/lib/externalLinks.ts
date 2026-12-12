import { t } from "@/i18n";
import { commands } from "@/lib/bindings";
import { toast } from "@/lib/toast";

// 바깥 링크는 **기본 브라우저로 나간다** (2026-08-16).
//
// 웹뷰에는 뒤로 가기가 없다. 대화에 섞여 온 `https://…` 를 눌러 그 자리에서
// 열리면 앱이 통째로 그 페이지가 되고 돌아올 길이 없다 — 세션도 스크롤도
// 그대로 날아간다. 실제로 Claude Code 화면에서 그렇게 됐다.
//
// 화면마다 `a` 렌더러를 다는 대신 **창 하나에 한 번** 문서에 건다: 마크다운
// 링크든 손으로 쓴 앵커든 통로가 하나뿐이라 새는 곳이 없다.
//
// 버블 단계인 것이 중요하다 — 캡처로 걸면 자기 링크를 직접 처리하는 화면의
// 손을 먼저 뺏는다. 버블이면 React 핸들러가 먼저 돌고, 그쪽이
// `preventDefault()` 했으면 우리는 비켜선다.
//
// **바깥 스킴이 아닌 링크도 웹뷰를 움직이지 못한다** (2026-12-13). 일지 본문의
// `[파일](src/lib/x.ts)` · `[x]()` 를 누르면 웹뷰가 `tauri://localhost/src/lib/x.ts`
// 로 떠나 앱이 통째로 사라졌다 — 상대 링크를 제 손으로 열던 문서 화면은 4.0 에서
// 걷혔고 남은 소비처(일지 상세)는 `a` 를 덮어쓰지 않는다. `//host/x` 는 Windows
// (`http://tauri.localhost`)에서 웹뷰가 그 호스트로 직접 나가는 길이기도 했다 —
// 이미지 자리표시(`MarkdownImpl`)처럼 https 로 읽어 브라우저에 넘긴다. 같은 문서
// 안의 `#자리` 만 그대로 둔다.

/** 밖으로 내보낼 스킴. 백엔드 `open_url` 이 받는 것과 같은 목록이다. */
const EXTERNAL = /^(?:https?|mailto):/i;

/** 클릭 지점에서 가장 가까운 앵커 (없으면 null). */
function anchorOf(target: EventTarget | null): HTMLAnchorElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest("a[href]");
}

function handle(e: MouseEvent): void {
  // 이미 누군가 처리했다 — 두 번 열지 않는다.
  if (e.defaultPrevented) return;
  const anchor = anchorOf(e.target);
  if (!anchor) return;
  const href = anchor.getAttribute("href")?.trim() ?? "";
  // 같은 문서 안의 자리 — 웹뷰는 떠나지 않는다.
  if (href.startsWith("#")) return;
  e.preventDefault();
  const url = href.startsWith("//") ? `https:${href}` : href;
  if (EXTERNAL.test(url)) openOutside(url);
}

/**
 * OS 브라우저로 넘긴다 — 못 넘겼으면 말한다(2026-12-13). 명령은 실패를 오류 봉투로 돌려주는데 예전엔 그것을
 * 버려, 기본 브라우저가 없거나 실행이 막힌 기기에서는 링크를 눌러도 아무 일이 없었다. 같은 실패는 한 장으로 접는다.
 */
function openOutside(url: string): void {
  // 부르는 것은 누른 그 자리에서 — 한 박자 미루면 사용자 손짓(클릭)과 떨어진다.
  void Promise.resolve(commands.openUrl(url))
    .then((res) => {
      if (res?.status !== "error") return;
      toast.warning(t("markdown.linkOpenFailed", { error: String(res.error) }), { dedupKey: "link-open-failed" });
    })
    .catch(() => {
      /* 웹뷰 밖(테스트 · 브라우저 미리보기) — 넘길 브라우저가 없다 */
    });
}

/**
 * 창에 가드를 설치한다. 반환값을 부르면 해제된다(테스트용).
 *
 * `auxclick` 까지 받는 이유: 가운데 클릭은 `click` 을 내지 않는데, 웹뷰는
 * 그것도 내비게이션으로 받는다.
 */
export function installExternalLinkGuard(doc: Document = document): () => void {
  doc.addEventListener("click", handle);
  doc.addEventListener("auxclick", handle);
  return () => {
    doc.removeEventListener("click", handle);
    doc.removeEventListener("auxclick", handle);
  };
}
