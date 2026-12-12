/**
 * 설정 다시 읽기의 차례 (12-13) — 늦게 온 옛 읽기가 새 값을 덮지 않는다.
 *
 * 설정 둘을 잇달아 쓰면(날씨: 곳 → 켜기) 변경 이벤트마다 `settingsGetAll` 이 한 벌씩 나간다. 먼저 나간 읽기가
 * 나중에 닿으면 그 옛 값이 화면에 남았다 — 디스크는 「켜짐」 인데 줄은 「꺼짐」 이고, 다음 변경이 올 때까지 그대로다.
 * 실패한 읽기는 차례를 차지하지 않는다: 새 읽기가 실패해도 앞서 나간 읽기가 가져온 값은 쓴다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

type Res = { status: "ok"; data: Array<[string, string]> } | { status: "error"; error: string };

const fx = vi.hoisted(() => ({
  /** 나간 읽기들 — 시험이 원하는 차례로 답한다. */
  pending: [] as Array<(res: unknown) => void>,
  changed: null as null | (() => void),
}));

vi.mock("@/lib/bindings", () => ({
  commands: new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === "settingsGetAll") return () => new Promise((resolve) => fx.pending.push(resolve));
        return () => Promise.resolve({ status: "ok", data: null });
      },
    },
  ),
  events: new Proxy(
    {},
    {
      get: (_t, prop) => ({
        listen: (cb: () => void) => {
          if (prop === "settingsChanged") fx.changed = cb;
          return Promise.resolve(() => {});
        },
      }),
    },
  ),
}));

import { SettingsProvider, useSettings } from "@/contexts/SettingsContext";

function Probe() {
  const { settings, loaded, ready } = useSettings();
  return <output data-testid="probe">{`${settings.weather}|${loaded}|${ready}`}</output>;
}

const answer = (index: number, res: Res) => act(async () => fx.pending[index](res));
const weather = (value: string): Res => ({ status: "ok", data: [["weather", value]] });
const shown = () => screen.getByTestId("probe").textContent;

beforeEach(() => {
  fx.pending = [];
  fx.changed = null;
});
afterEach(cleanup);

describe("settings reload order", () => {
  it("an older read that lands late does not overwrite the newer one", async () => {
    render(
      <SettingsProvider>
        <Probe />
      </SettingsProvider>,
    );
    await act(async () => {});
    expect(fx.pending).toHaveLength(1);
    // 첫 읽기가 아직 돌아오지 않았는데 변경 이벤트가 와서 둘째 읽기가 나간다.
    await act(async () => fx.changed?.());
    expect(fx.pending).toHaveLength(2);

    await answer(1, weather("on"));
    expect(shown()).toBe("on|true|true");
    await answer(0, weather("off"));
    expect(shown()).toBe("on|true|true");
  });

  it("a failed newer read does not throw away what the older read brings", async () => {
    render(
      <SettingsProvider>
        <Probe />
      </SettingsProvider>,
    );
    await act(async () => {});
    await act(async () => fx.changed?.());

    await answer(1, { status: "error", error: "db locked" });
    expect(shown()).toBe("off|true|false");
    await answer(0, weather("on"));
    expect(shown()).toBe("on|true|true");
  });
});
