import { describe, expect, it } from "vitest";
import { heuristicGoalSpec, isSafePattern, sanitizeGoalSpec } from "../src/goal/sanitize";
import { parsePricingEnv, setModelPricing, usageCost } from "../src/pricing";
import { parseModelRef } from "../src/providers";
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
  it("computes micro-dollar costs from configured prices", () => {
    setModelPricing(parsePricingEnv('{"deepseek-ai:DeepSeek-V4-Flash":{"input":0.2,"output":0.8}}'));
    expect(usageCost("deepseek-ai:DeepSeek-V4-Flash", 1000, 100).costMicroUsd).toBe(1000 * 0.2 + 100 * 0.8);
    expect(usageCost("openai:unpriced", 1000, 100).costMicroUsd).toBe(0);
    expect(() => parsePricingEnv('{"x:y":{"input":1}}')).toThrow();
  });

  it("parses provider-qualified model references", () => {
    expect(parseModelRef("deepseek-ai:DeepSeek-V4-Flash")).toEqual({ provider: "deepseek-ai", model: "DeepSeek-V4-Flash", id: "deepseek-ai:DeepSeek-V4-Flash" });
    expect(parseModelRef("openai-compatible:llama3.1:8b").model).toBe("llama3.1:8b");
    expect(() => parseModelRef("DeepSeek-V4-Flash")).toThrow(/provider:model/);
    expect(() => parseModelRef("nope:model")).toThrow(/Unknown model provider/);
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
