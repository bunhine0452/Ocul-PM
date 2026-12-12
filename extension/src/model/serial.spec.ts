import { describe, expect, it } from "vitest";
import { serial } from "./serial";

describe("serial", () => {
  it("runs overlapping calls one after another, never interleaved", async () => {
    const log: string[] = [];
    let n = 0;
    const run = serial(async () => {
      const id = ++n;
      log.push(`start ${id}`);
      await new Promise((r) => setTimeout(r, id === 1 ? 20 : 0));
      log.push(`end ${id}`);
    });
    await Promise.all([run(), run(), run()]);
    expect(log).toEqual(["start 1", "end 1", "start 2", "end 2", "start 3", "end 3"]);
  });

  it("keeps going after a run that failed, and reports that failure to its caller", async () => {
    let n = 0;
    const run = serial(async () => {
      if (++n === 1) throw new Error("first");
    });
    const first = run();
    const second = run();
    await expect(first).rejects.toThrow("first");
    await expect(second).resolves.toBeUndefined();
    expect(n).toBe(2);
  });
});
