import { describe, expect, it } from "vitest";
import { heuristicGoalSpec, isSafePattern, sanitizeGoalSpec } from "../src/goal/sanitize";
import { usageCost } from "../src/pricing";
import { renderDiff } from "../src/judge";

describe("goal spec sanitizing", () => {
  it("rejects catastrophic or invalid patterns", () => {
    expect(isSafePattern("\\$\\s?\\d+")).toBe(true);
    expect(isSafePattern("(a+)+$")).toBe(false);
    expect(isSafePattern("(a)\\1")).toBe(false);
    expect(isSafePattern("[unclosed")).toBe(false);
  });

  it("normalizes keywords and drops unsafe patterns", () => {
    const spec = sanitizeGoalSpec({
      mode: "targeted",
      keywords: ["  Pricing ", "pricing", "x"],
      patterns: ["(.*)*", "v\\d+\\.\\d+"],
      sections: ["Changelog"],
      rubric: " rubric ",
    });
    expect(spec).toEqual({ mode: "targeted", keywords: ["pricing"], patterns: ["v\\d+\\.\\d+"], sections: ["changelog"], rubric: "rubric" });
  });

  it("derives a usable heuristic spec", () => {
    expect(heuristicGoalSpec("Tell me about pricing and seat limits").keywords).toEqual(["pricing", "seat", "limits"]);
    expect(heuristicGoalSpec("any change at all").mode).toBe("any");
  });
});

describe("pricing and rendering", () => {
  it("computes micro-dollar costs including cache reads", () => {
    const usage = usageCost("claude-haiku-5-5", { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 1000 });
    expect(usage.costMicroUsd).toBe(1000 * 0.1 + 1000 * 0.01 + 100 * 0.5);
  });

  it("renders diffs for the judge with truncation notice", () => {
    const block = (text: string) => ({ key: "k", kind: "text" as const, heading: "Pricing", text, hash: text });
    const text = renderDiff({
      added: Array.from({ length: 45 }, (_, i) => block(`item ${i}`)),
      removed: [],
      modified: [{ before: block("$49"), after: block("$39") }],
    });
    expect(text).toContain("MODIFIED [section: Pricing]\n  before: $49\n  after: $39");
    expect(text).toContain("(6 further changes not shown)");
  });
});
