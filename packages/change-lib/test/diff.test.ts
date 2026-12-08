import type { Block } from "@diffwise/types";
import { describe, expect, it } from "vitest";
import { changedKeys, diffBlocks, fingerprintBlocks, isEmptyDiff } from "../src";

const block = (key: string, text: string, hash = text): Block => ({ key, kind: "text", heading: null, text, hash });

describe("diffBlocks", () => {
  it("pairs edits within the same key as modifications", () => {
    const diff = diffBlocks([block("price", "Pro plan $49 per month")], [block("price", "Pro plan $39 per month")]);
    expect(diff.modified).toHaveLength(1);
    expect(diff.added).toHaveLength(0);
    expect(diff.removed).toHaveLength(0);
  });

  it("reports unrelated text as separate add and remove", () => {
    const diff = diffBlocks([block("a", "alpha beta gamma")], [block("a", "totally different words")]);
    expect(diff.modified).toHaveLength(0);
    expect(diff.added).toHaveLength(1);
    expect(diff.removed).toHaveLength(1);
  });

  it("ignores reordering", () => {
    const first = [block("x", "one"), block("y", "two")];
    const diff = diffBlocks(first, [...first].reverse());
    expect(isEmptyDiff(diff)).toBe(true);
    expect(fingerprintBlocks(first)).toBe(fingerprintBlocks([...first].reverse()));
  });

  it("treats duplicate blocks as a multiset", () => {
    const diff = diffBlocks([block("li", "same")], [block("li", "same"), block("li", "same")]);
    expect(diff.added).toHaveLength(1);
  });

  it("collects keys of every changed block", () => {
    const diff = diffBlocks([block("a", "old text here")], [block("a", "old text there"), block("b", "new")]);
    expect([...changedKeys(diff)].sort()).toEqual(["a", "b"]);
  });
});
