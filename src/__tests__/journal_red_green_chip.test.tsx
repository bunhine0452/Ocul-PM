/**
 * 「실패 뒤 통과」 칩 (계획 `dev-bench-20261212` #red-green).
 *
 * 명령 원장이 같은 확인 명령의 실패 → 통과를 봤을 때만 중립 칩 하나가 선다. 처음부터 통과했거나(백엔드가 `null`)
 * 못 읽었으면 아무것도 없다 — 영수증 규칙 1: 통과는 조용히. 판정 줄은 이 칩과 무관하다.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";

import type { RedGreen } from "@/lib/bindings";

const fx = vi.hoisted(() => ({ byPath: new Map<string, unknown>() }));

vi.mock("@/api/claudeSurface", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/api/claudeSurface")>();
  return {
    ...orig,
    hooksApi: { ...orig.hooksApi, redGreen: async (_pid: number, path: string) => fx.byPath.get(path) ?? null },
  };
});

import { RedGreenChip } from "@/features/oculpm/RedGreenChip";
import { t } from "@/i18n";

const found: RedGreen = {
  command: "cargo test --lib verdict",
  failed_at: "2026-12-12T13:00:00.000Z",
  passed_at: "2026-12-12T13:09:00.000Z",
};

afterEach(() => {
  cleanup();
  fx.byPath.clear();
});

describe("journal detail · failed, then passed", () => {
  it("shows one neutral chip with the command in its tooltip", async () => {
    fx.byPath.set("a.md", found);
    render(<RedGreenChip projectId={1} relativePath="a.md" />);
    const chip = await screen.findByTestId("red-green");
    expect(chip.textContent).toBe(t("journal.redGreen.chip"));
    expect(chip.className).toBe("chip sm");
    expect(chip.getAttribute("title")).toContain("cargo test --lib verdict");
  });

  it("stays silent for a clean pass, and drops the chip when another entry opens", async () => {
    fx.byPath.set("a.md", found);
    const { rerender } = render(<RedGreenChip projectId={1} relativePath="a.md" />);
    await screen.findByTestId("red-green");
    rerender(<RedGreenChip projectId={1} relativePath="b.md" />);
    expect(screen.queryByTestId("red-green")).toBeNull();
    await waitFor(() => expect(screen.queryByTestId("red-green")).toBeNull());
  });
});
