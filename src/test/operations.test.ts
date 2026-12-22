import { describe, expect, it } from "vitest";
import { comparePack } from "@/lib/operations";

describe("Operations comparison", () => {
  const pack = { bags: 5, reserved: 2, stock: 3, sample: false, code: "HOUSE_BLEND" };
  it("does not subtract holds from store stock twice", () => {
    expect(comparePack(pack)).toEqual({ available: 3, message: "Counts match" });
  });
  it("keeps unknown, unlinked and test packs separate from a measured zero", () => {
    for (const change of [{ bags: null }, { code: null }, { sample: true }]) {
      expect(comparePack({ ...pack, ...change }).available).toBeNull();
    }
    expect(comparePack({ ...pack, bags: 0, reserved: 0 }).available).toBe(0);
  });
  it("flags a physical shortfall", () => {
    expect(comparePack({ ...pack, bags: 1 }).message).toContain("Short by 1");
  });
});
