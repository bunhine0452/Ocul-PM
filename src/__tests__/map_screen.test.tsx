// The map screen (12-22) — moving the map to a place you pick, the pins that open what they point at, the file card,
// and the network rule: opening the map asks nobody, only 「find」 and 「pick」 do.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "vitest-axe";

import type { FileStory, PlaceHit, Region } from "@/lib/bindings";

const fx = vi.hoisted(() => ({
  region: null as unknown as Region,
  regionFails: false,
  hits: [] as PlaceHit[],
  findPlace: vi.fn(),
  pickPlace: vi.fn(),
  story: null as unknown as FileStory,
  data: { receipts: [] as unknown[], unrecorded: [] as string[] },
  exceptions: [] as unknown[],
}));

vi.mock("@/lib/bindings", () => ({
  commands: new Proxy({}, { get: () => () => Promise.resolve({ status: "ok", data: null }) }),
  events: new Proxy({}, { get: () => ({ listen: () => Promise.resolve(() => {}) }) }),
}));
vi.mock("@/api/map", () => ({
  mapApi: {
    read: async () => ({ total: 3, files: ["src/a.ts", "src/b.ts", "docs/c.md"].map((path, i) => ({ path, bytes: 900 * (i + 1), changes: i })) }),
    day: async () => [],
    file: async () => fx.story,
    region: async () => {
      if (fx.regionFails) throw { code: "map_region_broken", detail: null };
      return fx.region;
    },
    findPlace: fx.findPlace,
    pickPlace: fx.pickPlace,
  },
}));
vi.mock("@/features/today/useTodayExceptions", () => ({ useTodayExceptions: () => ({ data: fx.data, exceptions: fx.exceptions }) }));
vi.mock("@/features/today/TodayWeather", () => ({ TodayWeather: () => null }));

import MapBackdrop from "@/features/map/MapBackdrop";
import { MapScreen } from "@/features/map/MapScreen";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { t } from "@/i18n";

const near = (place: string, over: Partial<Region> = {}): Region =>
  ({
    place,
    chosen: true,
    reach: 6000,
    buildings: Array.from({ length: 12 }, (_, i) => [(i - 6) * 200, 0, 120, 0, 0, 120, -120, 0]),
    roads: [],
    water: [],
    green: [],
    names: [],
    ...over,
  }) as unknown as Region;

const hit: PlaceHit = { name: "Yeonnam", detail: "Mapo, Seoul", lat: 37.56, lon: 126.92 };
let project = 100;

async function mountMap(over: Partial<React.ComponentProps<typeof MapScreen>> = {}) {
  const props = { onPane: vi.fn(), onOpenEntry: vi.fn() };
  const r = render(
    <WorkspaceProvider projectId={++project}>
      <MapScreen projectId={project} projectRoot="/p" workday="20261222" oculpmReady pane="today" {...props} {...over}>
        <p>sheet</p>
      </MapScreen>
    </WorkspaceProvider>,
  );
  await screen.findByRole("application");
  return { ...r, ...props };
}

const chip = () => document.querySelector<HTMLButtonElement>(".map-chip")!;

beforeEach(() => {
  fx.region = near("Seongsu", { chosen: false });
  fx.regionFails = false;
  fx.story = { visits: [], visits_total: 0, commits: [] } as unknown as FileStory;
  fx.data = { receipts: [], unrecorded: [] };
  fx.exceptions = [];
  fx.findPlace.mockReset().mockResolvedValue([hit]);
  fx.pickPlace.mockReset().mockResolvedValue(near("Yeonnam"));
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800, toJSON: () => ({}) });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the place", () => {
  it("starts on the built-in neighbourhood, invites you to change it, and asks nobody", async () => {
    await mountMap();
    expect(chip().textContent).toContain(t("map.place.builtIn"));
    expect(chip().textContent).toContain(t("map.place.invite"));
    expect(fx.findPlace).not.toHaveBeenCalled();
    expect(fx.pickPlace).not.toHaveBeenCalled();
  });

  it("find → pick moves the map there, and asks for enough houses for this project", async () => {
    await mountMap();
    fireEvent.click(chip());
    const pop = screen.getByRole("dialog", { name: t("map.place.title") });
    // 무엇이 어디로 나가는지 누르기 전에 적혀 있다.
    expect(within(pop).getByText(t("map.place.sends"))).toBeInTheDocument();
    fireEvent.change(within(pop).getByLabelText(t("map.place.input")), { target: { value: "  yeonnam " } });
    fireEvent.submit(pop.querySelector("form")!);
    fireEvent.click(await within(pop).findByRole("button", { name: /Yeonnam/ }));
    await waitFor(() => expect(chip().textContent).toContain("Yeonnam"));
    expect(fx.findPlace).toHaveBeenCalledWith("yeonnam", expect.any(String));
    expect(fx.pickPlace).toHaveBeenCalledWith(project, hit, expect.any(Number));
    expect(fx.pickPlace.mock.calls[0][2]).toBeGreaterThanOrEqual(3);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(chip());
  });

  it("an empty search goes back to the box instead of asking, and Escape closes and returns the focus", async () => {
    await mountMap();
    fireEvent.click(chip());
    const pop = screen.getByRole("dialog");
    fireEvent.click(within(pop).getByRole("button", { name: t("map.place.find") }));
    expect(document.activeElement).toBe(within(pop).getByLabelText(t("map.place.input")));
    expect(fx.findPlace).not.toHaveBeenCalled();
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(chip());
  });

  it("says why when there is no network, and when nothing by that name exists", async () => {
    await mountMap();
    fireEvent.click(chip());
    const box = screen.getByLabelText(t("map.place.input"));
    fireEvent.change(box, { target: { value: "x" } });
    fx.findPlace.mockRejectedValueOnce({ code: "map_offline", detail: "raw words" });
    fireEvent.submit(box.closest("form")!);
    expect((await screen.findByRole("alert")).textContent).toBe(t("err.code.map_offline"));
    fx.findPlace.mockResolvedValueOnce([]);
    fireEvent.submit(box.closest("form")!);
    expect(await screen.findByText(t("map.place.none"))).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("an answer that comes after closing is dropped", async () => {
    await mountMap();
    fireEvent.click(chip());
    let answer: (r: PlaceHit[]) => void = () => {};
    fx.findPlace.mockReturnValueOnce(new Promise((r) => (answer = r)));
    const box = screen.getByLabelText(t("map.place.input"));
    fireEvent.change(box, { target: { value: "x" } });
    fireEvent.submit(box.closest("form")!);
    fireEvent.keyDown(box, { key: "Escape" });
    await act(async () => answer([hit]));
    fireEvent.click(chip());
    expect(screen.queryByRole("button", { name: /Yeonnam/ })).toBeNull();
  });
});

describe("what stands on it", () => {
  it("a thing to look at that names files stands as a pin, and pressing it goes to its row", async () => {
    fx.exceptions = [{ kind: "unrecorded", key: "unrecorded", files: ["src/b.ts"] }];
    const { onPane, container } = await mountMap({ pane: "journal" });
    const pin = await waitFor(() => {
      const el = container.querySelector<HTMLButtonElement>(".map-pin");
      expect(el).not.toBeNull();
      return el!;
    });
    expect(pin.dataset.tone).toBe("ask");
    fireEvent.click(pin);
    expect(onPane).toHaveBeenCalledWith("today");
  });

  it("pressing a building opens its card: who came by, and the way to today's change only if there is one", async () => {
    fx.data = { receipts: [], unrecorded: ["src/a.ts", "src/b.ts", "docs/c.md"] };
    fx.story = {
      visits: [{ entry: "20261221/Refactors/1000_x.md", title: "Tidy the map", created_at: "2026-12-21T10:00:00+09:00" }],
      visits_total: 4,
      commits: [],
    } as unknown as FileStory;
    const { onOpenEntry, onPane } = await mountMap();
    const ground = screen.getByRole("application");
    // 첫 시점은 온 동네를 담는다 — 집들은 가로로 한 줄이라 가운데 줄을 훑으면 한 채가 잡힌다.
    let card: HTMLElement | null = null;
    for (let x = 420; x < 1270 && !card; x += 6) {
      for (const y of [370, 382, 394, 406]) {
        const at = new MouseEvent("pointerdown", { bubbles: true, clientX: x, clientY: y, button: 0 });
        fireEvent(ground, at);
        fireEvent(ground, new MouseEvent("pointerup", { bubbles: true, clientX: x, clientY: y, button: 0 }));
        card = document.querySelector<HTMLElement>(".map-card");
        if (card) break;
      }
    }
    expect(card).not.toBeNull();
    fireEvent.click(await within(card!).findByRole("button", { name: /Tidy the map/ }));
    expect(onOpenEntry).toHaveBeenCalledWith("20261221/Refactors/1000_x.md");
    expect(within(card!).getByText(t("map.file.visits", { n: 4 }))).toBeInTheDocument();
    fireEvent.click(within(card!).getByRole("button", { name: t("map.file.diff") }));
    expect(onPane).toHaveBeenCalledWith("diff");
    fireEvent.keyDown(card!, { key: "Escape" });
    expect(document.querySelector(".map-card")).toBeNull();
  });

  it("three panes, the current one marked, and no violations", async () => {
    const { container, onPane } = await mountMap();
    const tabs = [...container.querySelectorAll<HTMLButtonElement>(".map-tab")];
    expect(tabs.map((b) => b.dataset.pane)).toEqual(["today", "journal", "diff"]);
    expect(tabs.map((b) => b.getAttribute("aria-current"))).toEqual(["page", null, null]);
    fireEvent.click(tabs[2]);
    expect(onPane).toHaveBeenCalledWith("diff");
    const seen = await axe(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(seen.violations.map((v) => v.id)).toEqual([]);
  });

  it("a neighbourhood that cannot be read says so, keeps the sheet, and trying again reads it again", async () => {
    fx.regionFails = true;
    render(
      <WorkspaceProvider projectId={++project}>
        <MapScreen projectId={project} projectRoot="/p" workday={null} oculpmReady={false} pane="today" onPane={() => {}} onOpenEntry={() => {}}>
          <p>sheet</p>
        </MapScreen>
      </WorkspaceProvider>,
    );
    expect(await screen.findByText(t("map.failed"))).toBeInTheDocument();
    expect(screen.getByText("sheet")).toBeInTheDocument();
    fx.regionFails = false;
    fireEvent.click(screen.getByRole("button", { name: t("common.retry") }));
    expect(await screen.findByRole("application")).toBeInTheDocument();
    expect(screen.queryByText(t("map.failed"))).toBeNull();
  });
});

describe("the start window's backdrop", () => {
  it("credits the map it draws, and leaves plain ground when it cannot read one", async () => {
    fx.region = near("Yeonnam");
    const { container, unmount } = render(<MapBackdrop projectId={null} />);
    await waitFor(() => expect(container.querySelector(".map-credit")?.textContent).toContain("Yeonnam"));
    unmount();
    fx.regionFails = true;
    const bare = render(<MapBackdrop projectId={null} />);
    await act(async () => {});
    expect(bare.container.querySelector(".map-credit")).toBeNull();
  });
});
