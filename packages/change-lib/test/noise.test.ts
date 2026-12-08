import type { Block } from "@tripwire/types";
import { describe, expect, it } from "vitest";
import { filterNoise, isVolatileKey, learnFromProbe, observeChange } from "../src";

const block = (key: string, hash: string): Block => ({ key, kind: "text", heading: null, text: hash, hash });

describe("noise model", () => {
  it("marks keys that differ between two immediate fetches as volatile", () => {
    const state = learnFromProbe({}, [block("ticker", "a"), block("body", "x")], [block("ticker", "b"), block("body", "x")]);
    expect(isVolatileKey(state.ticker)).toBe(true);
    expect(isVolatileKey(state.body)).toBe(false);
    expect(filterNoise(state, [block("ticker", "c"), block("body", "x")]).map((b) => b.key)).toEqual(["body"]);
  });

  it("learns keys that keep changing without ever being relevant", () => {
    let state = {};
    for (let i = 0; i < 10; i++) {
      state = observeChange(state, [block("rotator", `${i}`)], [block("rotator", `${i + 1}`)], new Set(["rotator"]));
    }
    expect(isVolatileKey((state as Record<string, never>).rotator)).toBe(true);
  });

  it("does not suppress keys whose changes were relevant", () => {
    let state = {};
    for (let i = 0; i < 12; i++) {
      state = observeChange(state, [block("news", `${i}`)], [block("news", `${i + 1}`)], new Set());
    }
    expect(isVolatileKey((state as Record<string, never>).news)).toBe(false);
  });
});
