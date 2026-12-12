// 권한만 바뀐 파일(`chmod +x`)은 덩이가 없다 (12-13 업그레이드 라운드) — 「바뀐 것이 없어요 · 최근 커밋 과 같아요」
// 라고 거짓으로 말했다. 머리 구역의 `old mode` · `new mode` 를 읽어 무엇이 바뀌었는지 말한다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, waitFor } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./helpers/diffFx")).bindingsMock());
vi.mock("@/features/terminal/sendToClaude", async () => (await import("./helpers/diffFx")).sendMock());

import { modeChange } from "@/features/diff/diffParse";
import { t } from "@/i18n";
import { fx, renderDiffScreen, resetFx, seed } from "./helpers/diffScreenFx";

beforeEach(resetFx);
afterEach(cleanup);

describe("a mode-only change", () => {
  const MODE_ONLY = "diff --git a/run.sh b/run.sh\nold mode 100644\nnew mode 100755\n";

  it("reads the two mode lines from the header zone only", () => {
    expect(modeChange(MODE_ONLY)).toEqual({ from: "100644", to: "100755" });
    // CRLF 로 온 머리도 읽는다.
    expect(modeChange(MODE_ONLY.replace(/\n/g, "\r\n"))).toEqual({ from: "100644", to: "100755" });
    // 한쪽뿐이면 권한 변경이 아니다(새 파일의 `new file mode` 도).
    expect(modeChange("diff --git a/x b/x\nnew file mode 100644\n")).toBeNull();
    // 덩이 안의 글은 코드다.
    expect(modeChange("diff --git a/x b/x\n@@ -1,2 +1,2 @@\n-old mode 100644\n+new mode 100755\n")).toBeNull();
    expect(modeChange("")).toBeNull();
  });

  it("says the mode changed instead of 「no changes」", async () => {
    seed([{ path: "run.sh", op: "M" }]);
    fx.diffByPath["run.sh"] = { path: "run.sh", source: { source: "git", patch: MODE_ONLY }, truncated: null };
    const { container } = renderDiffScreen();
    await waitFor(() =>
      expect(container.querySelector(".diff-code")?.textContent).toContain(t("diff.modeOnly", { from: "100644", to: "100755" })),
    );
    expect(container.textContent).not.toContain(t("diff.noChanges", { base: t("diff.baseHead") }));
  });

  it("still says 「no changes」 for an empty patch", async () => {
    seed([{ path: "src/a.ts", op: "M" }]);
    fx.diffByPath["src/a.ts"] = { path: "src/a.ts", source: { source: "git", patch: "" }, truncated: null };
    const { container } = renderDiffScreen();
    await waitFor(() =>
      expect(container.querySelector(".diff-code")?.textContent).toContain(t("diff.noChanges", { base: t("diff.baseHead") })),
    );
  });
});
