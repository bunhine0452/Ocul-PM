// 오류는 그 파일의 것이다 (12-13 업그레이드 라운드) — 조회가 실패한 파일에서 다른 파일로 넘기면, 새 파일의 답이
// 오기 전까지 앞 파일의 오류 카드가 새 파일 머리 아래 서 있었다.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/lib/bindings", async () => (await import("./helpers/diffFx")).bindingsMock());
vi.mock("@/features/terminal/sendToClaude", async () => (await import("./helpers/diffFx")).sendMock());

import { t } from "@/i18n";
import { fx, renderDiffScreen, resetFx, seed } from "./helpers/diffScreenFx";

beforeEach(resetFx);
afterEach(cleanup);

const row = (container: HTMLElement, path: string) =>
  [...container.querySelectorAll<HTMLElement>(".chg-item")].find((r) => r.dataset.path === path)!;

describe("a failed diff belongs to its file", () => {
  it("drops the error card as soon as another file is picked, before that file's answer arrives", async () => {
    seed([
      { path: "src/a.ts", op: "M" },
      { path: "src/b.ts", op: "M" },
    ]);
    // b(가장 최근 — 처음 골라진다)의 조회는 실패하고, a 의 답은 문이 열릴 때까지 오지 않는다.
    fx.diffByPath["src/b.ts"] = "permission denied";
    let open!: () => void;
    fx.computeGates["src/a.ts"] = new Promise<void>((r) => (open = r));

    const { container } = renderDiffScreen();
    await waitFor(() => expect(container.textContent).toContain(t("diff.failed")));

    fireEvent.click(row(container, "src/a.ts"));
    await waitFor(() => expect(fx.computeCalls.some((c) => c[1] === "src/a.ts")).toBe(true));
    // a 의 답은 아직이다 — b 의 오류가 a 의 머리 아래 남아 있으면 안 된다.
    expect(container.querySelector(".diff-code")?.textContent).not.toContain(t("diff.failed"));

    await act(async () => {
      open();
      await Promise.resolve();
    });
    await waitFor(() => expect(container.querySelector(".diff-code .dl")).not.toBeNull());
    expect(container.textContent).not.toContain(t("diff.failed"));

    // 실패한 파일로 돌아가면 그 파일의 오류가 다시 선다(다시 물어 다시 실패한다).
    fireEvent.click(row(container, "src/b.ts"));
    await waitFor(() => expect(container.querySelector(".diff-code")?.textContent).toContain(t("diff.failed")));
  });
});
