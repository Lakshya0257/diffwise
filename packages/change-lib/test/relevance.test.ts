import type { Block, GoalSpec } from "@diffwise/types";
import { describe, expect, it } from "vitest";
import { compileGoalMatcher, diffSignature, filterDiffByMatcher } from "../src";

const block = (text: string, heading: string | null = null): Block => ({ key: "k", kind: "text", heading, text, hash: text });

const spec = (overrides: Partial<GoalSpec>): GoalSpec => ({
  mode: "targeted",
  keywords: [],
  patterns: [],
  sections: [],
  rubric: "",
  ...overrides,
});

describe("compileGoalMatcher", () => {
  it("matches keywords on word starts only", () => {
    const matches = compileGoalMatcher(spec({ keywords: ["plan"] }));
    expect(matches(block("New plans announced"))).toBe(true);
    expect(matches(block("Airplane mode"))).toBe(false);
  });

  it("matches symbol keywords and patterns", () => {
    const matches = compileGoalMatcher(spec({ keywords: ["/mo"], patterns: ["\\$\\s?\\d+"] }));
    expect(matches(block("$39"))).toBe(true);
    expect(matches(block("Billed 10/mo"))).toBe(true);
    expect(matches(block("Nothing here"))).toBe(false);
  });

  it("matches any block under a relevant section", () => {
    const matches = compileGoalMatcher(spec({ sections: ["changelog"] }));
    expect(matches(block("Fixed a crash", "Changelog — v2.1"))).toBe(true);
  });

  it("passes everything in any mode", () => {
    expect(compileGoalMatcher(spec({ mode: "any" }))(block("whatever"))).toBe(true);
  });
});

describe("filterDiffByMatcher", () => {
  it("keeps only matching changes and signs them stably", () => {
    const diff = {
      added: [block("Enterprise plan added"), block("Team photo")],
      removed: [],
      modified: [{ before: block("Pro $49"), after: block("Pro $39") }],
    };
    const filtered = filterDiffByMatcher(diff, compileGoalMatcher(spec({ keywords: ["plan"], patterns: ["\\$\\d+"] })));
    expect(filtered.added.map((b) => b.text)).toEqual(["Enterprise plan added"]);
    expect(filtered.modified).toHaveLength(1);
    expect(diffSignature(filtered)).toBe(diffSignature({ ...filtered, added: [...filtered.added] }));
  });
});
