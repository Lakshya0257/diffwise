import type { GoalSpec, LlmUsage } from "@tripwire/types";
import { z } from "zod";
import { callStructured } from "../client";
import { heuristicGoalSpec, sanitizeGoalSpec } from "./sanitize";

export { heuristicGoalSpec, isSafePattern, sanitizeGoalSpec } from "./sanitize";

const GoalSpecSchema = z.object({
  mode: z.enum(["any", "targeted"]),
  keywords: z.array(z.string()),
  patterns: z.array(z.string()),
  sections: z.array(z.string()),
  rubric: z.string(),
});

const SYSTEM_PROMPT = `You configure a web page change monitor for AI agents. A user describes, in plain language, which changes on one web page they want to be alerted about. You turn that goal into a filter specification.

The specification drives a cheap keyword prefilter that runs before any model sees a change. Only changed text that mentions a keyword, matches a pattern, or sits under a matching section heading moves on to a model judge. A missing term means a missed alert, while an extra term only costs one cheap judge call, so favour recall.

Fields:
- mode: "any" when the user wants every meaningful change on the page, otherwise "targeted".
- keywords: 10 to 40 lowercase words or short phrases likely to appear in the changed text when a relevant change happens. Include synonyms, inflections, abbreviations and domain vocabulary. Example for "pricing changes": price, pricing, plan, per month, /mo, annual, discount, free tier, seat, enterprise, billing.
- patterns: up to 5 simple JavaScript regular expressions, case-insensitive, for structured signals such as currency amounts, version numbers or dates. Use plain character classes and quantifiers only, with no nested quantified groups and no backreferences. Use an empty list when none apply.
- sections: lowercase heading fragments whose sections are relevant regardless of wording, such as "pricing" or "changelog".
- rubric: two or three sentences for the judge that say what counts as a meaningful change for this goal and what should be ignored.`;

export interface CompiledGoal {
  spec: GoalSpec;
  usage: LlmUsage | null;
  source: "model" | "heuristic";
}

export const compileGoal = async (goal: string, url: string, model: string, enabled: boolean): Promise<CompiledGoal> => {
  if (!enabled) return { spec: heuristicGoalSpec(goal), usage: null, source: "heuristic" };
  const result = await callStructured({
    model,
    system: SYSTEM_PROMPT,
    prompt: `<page_url>${url}</page_url>\n<goal>${goal}</goal>`,
    schema: GoalSpecSchema,
    effort: "low",
    maxTokens: 4000,
  });
  if (!result.ok) return { spec: heuristicGoalSpec(goal), usage: result.usage, source: "heuristic" };
  const spec = sanitizeGoalSpec(result.value);
  const merged = sanitizeGoalSpec({ ...spec, keywords: [...spec.keywords, ...heuristicGoalSpec(goal).keywords] });
  return { spec: merged, usage: result.usage, source: "model" };
};
